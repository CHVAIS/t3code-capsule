import { existsSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { antigravityProfileHash, resolveT3UserDataDir } from './paths.mjs';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVE_STEP_STATUSES = new Set([1, 2, 8, 9, 11]);
const dbCache = new Map();

function readVarint(buf, offset) {
  let val = 0n;
  let shift = 0n;
  let i = offset;
  while (i < buf.length && i - offset < 10) {
    const b = buf[i++];
    if (i - offset === 10 && b > 1) throw new RangeError('Invalid 64-bit protobuf varint');
    val |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) return [Number(val), i];
    shift += 7n;
  }
  throw new RangeError('Truncated protobuf varint');
}

export function parsePbMap(buf) {
  const fields = new Map();
  let i = 0;
  while (i < buf.length) {
    try {
      const [tag, nextI] = readVarint(buf, i);
      i = nextI;
      const fn = tag >>> 3;
      const wt = tag & 7;
      if (fn === 0) break;
      if (!fields.has(fn)) fields.set(fn, []);
      if (wt === 0) {
        const [val, nI] = readVarint(buf, i);
        i = nI;
        fields.get(fn).push(val);
      } else if (wt === 2) {
        const [len, nI] = readVarint(buf, i);
        i = nI;
        if (len < 0 || i + len > buf.length) break;
        fields.get(fn).push(buf.subarray(i, i + len));
        i += len;
      } else if (wt === 5) {
        fields.get(fn).push(buf.subarray(i, i + 4));
        i += 4;
      } else if (wt === 1) {
        fields.get(fn).push(buf.subarray(i, i + 8));
        i += 8;
      } else {
        break;
      }
    } catch {
      break;
    }
  }
  return fields;
}

function durationSec(m1, field) {
  if (!m1.has(field)) return null;
  const f = parsePbMap(m1.get(field)[0]);
  return (f.get(1)?.[0] || 0) + (f.get(2)?.[0] || 0) / 1e9;
}

function epochMsFromPb(buf) {
  if (!buf || !buf.length) return 0;
  const f = parsePbMap(buf);
  return f.has(1) ? (f.get(1)[0] || 0) * 1000 + (f.get(2)?.[0] || 0) / 1e6 : 0;
}

export function summarizeGeneration(raw = null) {
  const num = v => (v !== null && v !== undefined && Number.isFinite(Number(v)) && Number(v) >= 0 ? Number(v) : null);
  const ttft = num(raw?.ttft);
  const streaming = num(raw?.streaming);
  const duration = ttft !== null && streaming !== null ? ttft + streaming : null;
  const output = num(raw?.output);
  const reply = num(raw?.reply);
  const thinking = num(raw?.thinking);
  const splitOk = output !== null && reply !== null && thinking !== null && output === reply + thinking;
  return {
    requestIndex: raw?.requestIndex ?? null,
    ttft,
    streaming,
    duration,
    output,
    reply: splitOk ? reply : null,
    thinking: splitOk ? thinking : null,
    tps: output !== null && output > 0 && duration !== null && duration > 0 ? output / duration : null,
  };
}

export function parseGenRow(idx, data) {
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data || []);
  const top = parsePbMap(buf);
  if (!top.has(1)) return null;

  const stepIndices = [];
  for (const val of top.get(2) || []) {
    if (typeof val === 'number') stepIndices.push(val);
    else {
      for (let off = 0; off < val.length;) {
        const [stepIdx, next] = readVarint(val, off);
        stepIndices.push(stepIdx);
        off = next;
      }
    }
  }

  const m1 = parsePbMap(top.get(1)[0]);
  const usage = parsePbMap(m1.has(4) ? m1.get(4)[0] : Buffer.alloc(0));
  const uncachedIn = usage.has(2) ? usage.get(2)[0] : 0;
  const cachedIn = usage.has(5) ? usage.get(5)[0] : 0;
  const thinkTokens = usage.has(9) ? usage.get(9)[0] : 0;
  const outTokens = usage.has(10) ? usage.get(10)[0] : 0;
  const contextTokens = uncachedIn + cachedIn;

  const ttft = durationSec(m1, 11);
  const streaming = durationSec(m1, 12);
  const lastRetry = m1.get(17)?.at(-1);
  const retryError = lastRetry ? parsePbMap(lastRetry).get(3)?.[0] : null;
  const hasRetryError = Boolean(Buffer.isBuffer(retryError) && retryError.toString('utf8').trim());
  const hasOutput = m1.has(4) && (usage.has(3) || (ttft !== null && streaming !== null));

  let maxContextTokens = 0;
  if (m1.has(9)) {
    const m9 = parsePbMap(m1.get(9)[0]);
    if (m9.has(10)) {
      const m10 = parsePbMap(m9.get(10)[0]);
      if (m10.has(4)) maxContextTokens = m10.get(4)[0];
    }
  }

  let lastStepIndex = -1;
  if (m1.has(20)) {
    for (const kvBuf of m1.get(20)) {
      const kv = parsePbMap(kvBuf);
      const key = kv.has(1) ? kv.get(1)[0].toString('utf8') : '';
      if (key === 'last_step_index' && kv.has(2)) {
        const n = Number(kv.get(2)[0].toString('utf8'));
        if (Number.isFinite(n)) lastStepIndex = n;
        break;
      }
    }
  }

  return {
    turn: idx,
    uncachedIn,
    cachedIn,
    contextTokens,
    outTokens,
    thinkTokens,
    maxContextTokens,
    lastStepIndex,
    stepIndices,
    hasRetryError,
    modelDisplayName: Buffer.isBuffer(m1.get(21)?.[0]) ? m1.get(21)[0].toString('utf8').trim() : '',
    generation: {
      requestIndex: idx,
      ttft,
      streaming,
      output: hasOutput ? usage.get(3)?.[0] || 0 : null,
      reply: hasOutput ? outTokens : null,
      thinking: hasOutput ? thinkTokens : null,
    },
  };
}

function fileSignature(filePath) {
  const st = statSync(filePath, { throwIfNoEntry: false });
  if (!st?.isFile()) return '';
  const wal = statSync(`${filePath}-wal`, { throwIfNoEntry: false });
  return `${st.mtimeMs}:${st.size}:${wal?.mtimeMs || 0}:${wal?.size || 0}`;
}

export function readAntigravityConversationDb(dbPath) {
  const sig = fileSignature(dbPath);
  if (!sig) return null;
  const cached = dbCache.get(dbPath);
  if (cached && cached.sig === sig) return cached.result;

  const db = new DatabaseSync(dbPath, { readOnly: true });
  let rawRows = [];
  let cpRows = [];
  let userStepIndex = null;
  let steps = [];
  let lastStepEpochMs = 0;

  try {
    db.exec('PRAGMA busy_timeout = 150');
    const tables = new Set(
      db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name)
    );
    if (tables.has('gen_metadata')) {
      rawRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
    }
    if (tables.has('steps')) {
      cpRows = db.prepare('SELECT idx FROM steps WHERE step_type = 23 ORDER BY idx DESC').all();
      userStepIndex = db.prepare('SELECT idx FROM steps WHERE step_type = 14 AND status != 11 ORDER BY idx DESC LIMIT 1').get()?.idx ?? null;
      const tailFrom = userStepIndex ?? 0;
      steps = db.prepare('SELECT idx, step_type, status, metadata FROM steps WHERE idx >= ? ORDER BY idx ASC').all(tailFrom).map(row => {
        const sm = parsePbMap(Buffer.from(row.metadata || []));
        const completedAtMs = epochMsFromPb(sm.get(7)?.[0]) || epochMsFromPb(sm.get(8)?.[0]);
        return { idx: row.idx, step_type: row.step_type, status: row.status, completedAtMs };
      });
      const lastRow = db.prepare('SELECT metadata FROM steps ORDER BY idx DESC LIMIT 1').get();
      if (lastRow?.metadata) {
        const sm = parsePbMap(Buffer.from(lastRow.metadata));
        lastStepEpochMs = epochMsFromPb(sm.get(1)?.[0]);
      }
    }
  } finally {
    db.close();
  }

  if (!lastStepEpochMs) {
    try {
      const st = statSync(dbPath);
      const wal = statSync(`${dbPath}-wal`, { throwIfNoEntry: false });
      lastStepEpochMs = Math.max(st.mtimeMs, wal?.mtimeMs || 0);
    } catch {
      lastStepEpochMs = 0;
    }
  }

  const parsedRequests = [];
  const turns = [];
  let maxContextTokens = 0;
  let latestGeneration = null;

  for (const row of rawRows) {
    const parsed = parseGenRow(row.idx, row.data);
    if (!parsed) continue;
    parsedRequests.push(parsed);
    latestGeneration = parsed.generation;
    if (parsed.maxContextTokens > 0) maxContextTokens = parsed.maxContextTokens;
    if (parsed.contextTokens > 0) turns.push(parsed);
  }

  let epochStart = 0;
  if (turns.length > 0) {
    for (const cp of cpRows) {
      const postIdx = turns.findIndex(t => t.lastStepIndex >= cp.idx);
      if (postIdx >= 0) {
        epochStart = postIdx;
        break;
      }
    }
    for (let i = epochStart + 1; i < turns.length; i++) {
      if (turns[i].contextTokens < turns[i - 1].contextTokens * 0.7) {
        epochStart = i;
      }
    }
  }

  const latest = turns.at(-1) || {
    uncachedIn: 0,
    cachedIn: 0,
    contextTokens: 0,
    outTokens: 0,
    thinkTokens: 0,
    modelDisplayName: '',
  };
  if (turns.length === 0 || latest.contextTokens === 0) lastStepEpochMs = 0;

  let rawOut = 0;
  let rawThink = 0;
  for (let i = epochStart; i < turns.length - 1; i++) {
    rawOut += turns[i].outTokens;
    rawThink += turns[i].thinkTokens;
  }

  const turn0Tokens = Math.min(turns[epochStart]?.contextTokens || 0, latest.contextTokens);
  const availGen = Math.max(0, latest.contextTokens - turn0Tokens);
  const genSum = rawOut + rawThink;
  const genScale = genSum > availGen && genSum > 0 ? availGen / genSum : 1;
  const totalOutputTokens = Math.round(rawOut * genScale);
  const totalThinkingTokens = Math.round(rawThink * genScale);
  const readTokens = Math.max(0, latest.contextTokens - turn0Tokens - totalOutputTokens - totalThinkingTokens);

  const stepMap = new Map(steps.map(s => [s.idx, s]));
  let completedGen = null;
  for (const req of parsedRequests) {
    if (userStepIndex !== null && req.lastStepIndex >= 0 && req.lastStepIndex < userStepIndex) continue;
    if (req.hasRetryError) continue;
    const donePlanner = req.stepIndices.map(idx => stepMap.get(idx)).find(
      s => s?.step_type === 15 && (userStepIndex === null || s.idx > userStepIndex) && s.status === 3
    );
    if (!donePlanner) continue;
    const summary = summarizeGeneration(req.generation);
    if (summary.tps !== null) completedGen = summary;
  }

  const fallbackGen = summarizeGeneration(latestGeneration);
  const generation = completedGen || (fallbackGen.tps !== null ? fallbackGen : fallbackGen);
  const hasActiveStep = userStepIndex !== null && steps.some(
    s => s.idx > userStepIndex && s.step_type !== 14 && ACTIVE_STEP_STATUSES.has(s.status)
  );

  const result = {
    modelDisplayName: parsedRequests.at(-1)?.modelDisplayName || '',
    cachedIn: latest.cachedIn,
    uncachedIn: latest.uncachedIn,
    contextTokens: latest.contextTokens,
    maxContextTokens,
    lastStepEpochMs,
    turn0Tokens,
    readTokens,
    totalOutputTokens,
    totalThinkingTokens,
    generation,
    hasActiveStep,
  };

  dbCache.set(dbPath, { sig, result });
  if (dbCache.size > 32) {
    const firstKey = dbCache.keys().next().value;
    dbCache.delete(firstKey);
  }
  return result;
}

function tryJson(text) {
  if (typeof text !== 'string' || !text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function resolveThreadMapping(threadId, userDataDir = resolveT3UserDataDir()) {
  if (!threadId || typeof threadId !== 'string') return null;
  const stateDbPath = join(userDataDir, 'statev2.sqlite');
  if (!existsSync(stateDbPath)) return null;

  const db = new DatabaseSync(stateDbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 150');
    const threadRow = db.prepare(
      'SELECT thread_id, default_provider, provider_instance_id, active_provider_thread_id FROM orchestration_v2_projection_threads WHERE thread_id = ? LIMIT 1'
    ).get(threadId);

    const runRow = db.prepare(
      'SELECT run_id, provider, provider_instance_id, provider_thread_id, status, payload_json FROM orchestration_v2_projection_runs WHERE thread_id = ? ORDER BY ordinal DESC LIMIT 1'
    ).get(threadId);

    const attemptRow = db.prepare(
      'SELECT provider_instance_id, provider_thread_id, payload_json FROM orchestration_v2_projection_run_attempts WHERE thread_id = ? ORDER BY rowid DESC LIMIT 1'
    ).get(threadId);

    const providerThreadRows = db.prepare(
      'SELECT provider_thread_id, provider_instance_id, driver, status FROM orchestration_v2_projection_provider_threads WHERE thread_id = ? ORDER BY updated_at DESC LIMIT 5'
    ).all(threadId);

    let turnTokenUsage = null;
    try {
      const turnRows = db.prepare(
        'SELECT * FROM orchestration_v2_projection_provider_turns WHERE thread_id = ? ORDER BY rowid DESC LIMIT 5'
      ).all(threadId);
      for (const row of turnRows) {
        const p = tryJson(row.payload_json);
        const tu = p?.tokenUsage || tryJson(row.token_usage_json);
        const used = tu?.usedTokens ?? row.used_tokens;
        const max = tu?.maxTokens ?? row.max_tokens;
        if (Number.isFinite(Number(used)) && Number(used) > 0) {
          turnTokenUsage = {
            usedTokens: Number(used),
            maxTokens: Number.isFinite(Number(max)) && Number(max) > 0 ? Number(max) : 0,
            updatedAtMs: Date.parse(tu?.updatedAt || row.updated_at || '') || 0,
          };
          break;
        }
      }
    } catch {
      // Optional table columns may differ across T3 Code versions.
    }

    const attemptPayload = tryJson(attemptRow?.payload_json);
    const runPayload = tryJson(runRow?.payload_json);

    const providerInstanceId =
      runRow?.provider_instance_id ||
      attemptRow?.provider_instance_id ||
      attemptPayload?.providerInstanceId ||
      threadRow?.provider_instance_id ||
      threadRow?.default_provider ||
      '';

    let nativeThreadId = attemptPayload?.nativeThreadId && UUID_RE.test(attemptPayload.nativeThreadId)
      ? attemptPayload.nativeThreadId
      : '';

    if (!nativeThreadId) {
      for (const candidate of [
        runRow?.provider_thread_id,
        attemptRow?.provider_thread_id,
        threadRow?.active_provider_thread_id,
        ...providerThreadRows.map(r => r.provider_thread_id),
      ]) {
        if (typeof candidate !== 'string') continue;
        const match = /:native-thread:([0-9a-f-]{36})$/i.exec(candidate);
        if (match) {
          nativeThreadId = match[1];
          break;
        }
      }
    }

    const driver = providerThreadRows.find(r => r.provider_instance_id === providerInstanceId)?.driver ||
      providerThreadRows[0]?.driver ||
      (providerInstanceId.startsWith('antigravity') ? 'antigravity' : '');

    return {
      threadId,
      providerInstanceId,
      driver,
      model: runPayload?.modelSelection?.model || '',
      isRunning: runRow?.status === 'running',
      nativeThreadId,
      turnTokenUsage,
    };
  } finally {
    db.close();
  }
}

export function findAntigravityDbPath(userDataDir, providerInstanceId, nativeThreadId) {
  if (!nativeThreadId || !UUID_RE.test(nativeThreadId)) return null;
  const base = join(userDataDir, 'providers', 'antigravity');
  if (providerInstanceId) {
    const primary = join(base, antigravityProfileHash(providerInstanceId), 'antigravity-acp', 'conversations', `${nativeThreadId}.db`);
    if (existsSync(primary)) return primary;
  }
  if (!existsSync(base)) return null;
  for (const entry of readdirSync(base, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = join(base, entry.name, 'antigravity-acp', 'conversations', `${nativeThreadId}.db`);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

export function inspectThread(threadId, userDataDir = resolveT3UserDataDir()) {
  const empty = {
    threadId: threadId || '',
    providerInstanceId: '',
    driver: '',
    model: '',
    isRunning: false,
    cachedIn: 0,
    uncachedIn: 0,
    contextTokens: 0,
    maxContextTokens: 0,
    lastStepEpochMs: 0,
    turn0Tokens: 0,
    readTokens: 0,
    totalOutputTokens: 0,
    totalThinkingTokens: 0,
    generation: summarizeGeneration(),
    hasActiveStep: false,
    source: 'empty',
  };
  if (!threadId) return empty;

  const mapping = resolveThreadMapping(threadId, userDataDir);
  if (!mapping) return empty;

  const dbPath = findAntigravityDbPath(userDataDir, mapping.providerInstanceId, mapping.nativeThreadId);
  if (dbPath) {
    const snap = readAntigravityConversationDb(dbPath);
    if (snap) {
      return {
        ...empty,
        threadId,
        providerInstanceId: mapping.providerInstanceId,
        driver: mapping.driver || 'antigravity',
        model: mapping.model || snap.modelDisplayName,
        isRunning: mapping.isRunning || snap.hasActiveStep,
        ...snap,
        source: 'antigravity-db',
      };
    }
  }

  if (mapping.turnTokenUsage) {
    const { usedTokens, maxTokens, updatedAtMs } = mapping.turnTokenUsage;
    return {
      ...empty,
      threadId,
      providerInstanceId: mapping.providerInstanceId,
      driver: mapping.driver,
      model: mapping.model,
      isRunning: mapping.isRunning,
      uncachedIn: usedTokens,
      contextTokens: usedTokens,
      maxContextTokens: maxTokens,
      lastStepEpochMs: updatedAtMs,
      readTokens: usedTokens,
      source: 't3-turns',
    };
  }

  return {
    ...empty,
    threadId,
    providerInstanceId: mapping.providerInstanceId,
    driver: mapping.driver,
    model: mapping.model,
    isRunning: mapping.isRunning,
  };
}
