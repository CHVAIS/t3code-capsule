import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { antigravityProfileHash, emailHashOf, resolveT3StateDbPath, resolveT3UserDataDir } from './paths.mjs';
import { resolveT3SqliteTables } from './t3_adapter.mjs';
import { classifyRequestError, visibleLocalRequestError } from './errors.mjs';
import { summarizeConversationSpeed, summarizeGeneration, summarizeTurnQueue, summarizeTurnSpeed } from './metrics.mjs';
import { createSqliteSnapshotCache } from './sqlite_cache.mjs';

export { summarizeGeneration };

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ACTIVE_STEP_STATUSES = new Set([1, 2, 8, 9, 11]);
const TURN_TOKEN_KEYS = ['read', 'cachedRead', 'uncachedRead', 'write', 'thinking'];
const MIN_USAGE_EPOCH_S = 1577836800; // 2020-01-01T00:00:00Z
const accountsCache = new Map();
const exhaustionCache = new Map();

export function classifyModelPool(modelText = '') {
  const text = String(modelText || '').toLowerCase();
  if (/claude|opus|sonnet|haiku/.test(text)) return 'Claude';
  if (/gpt|codex|o1|o3|o4/.test(text)) return 'Codex';
  return 'Gemini';
}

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

function epochMsNullable(buf) {
  if (!buf || !buf.length) return null;
  const f = parsePbMap(buf);
  return f.has(1) ? (f.get(1)[0] || 0) * 1000 + (f.get(2)?.[0] || 0) / 1e6 : null;
}

const validEpoch = value => (Number.isFinite(value) && value > 0 ? value : null);
const isValidEpochSec = value => Number.isSafeInteger(value) && value >= MIN_USAGE_EPOCH_S && value < 4e9;

function recordedTokenUsage(fields, confirmedZero = false) {
  const reported = confirmedZero || [2, 3, 5, 9, 10].some(key => fields.has(key));
  const value = key => fields.get(key)?.[0] || 0;
  const splitMatches = value(3) === value(9) + value(10);
  return {
    read: reported ? value(2) + value(5) : null,
    cachedRead: reported ? value(5) : null,
    uncachedRead: reported ? value(2) : null,
    write: reported && splitMatches ? value(10) : null,
    thinking: reported && splitMatches ? value(9) : null,
  };
}

export function parseGenRow(idx, data, includeTurnMetrics = true) {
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
  const retryErrorText = Buffer.isBuffer(retryError) ? retryError.toString('utf8').trim() : '';
  const hasRetryError = Boolean(retryErrorText);
  const requestError = classifyRequestError(retryErrorText);
  const hasOutput = m1.has(4) && (usage.has(3) || (ttft !== null && streaming !== null));

  let attempts = [];
  let missingAttempts = 0;
  let pendingAttempt = false;
  if (includeTurnMetrics) {
    const retries = m1.get(17) || [];
    const count = m1.get(14)?.[0];
    const retryCount = Number.isInteger(count) && count >= 0 && count <= 0x7fffffff ? count : 0;
    const hasAttempt = retries.length > 0 || hasOutput || ttft !== null || streaming !== null || top.has(5) || retryCount > 0;
    attempts = retries.map((value, index) => {
      const info = parsePbMap(value);
      const counters = parsePbMap(info.get(2)?.[0] || Buffer.alloc(0));
      const finalSuccess = index === retries.length - 1 && !info.get(3)?.[0]?.length && hasOutput;
      const reported = [2, 3, 5, 9, 10].some(key => counters.has(key));
      return { usage: recordedTokenUsage(finalSuccess && !reported ? usage : counters, finalSuccess) };
    });
    if (hasAttempt && attempts.length === 0) attempts.push({ usage: recordedTokenUsage(usage, hasOutput) });
    if (hasAttempt) missingAttempts = Math.max(0, retryCount + 1 - attempts.length);
    pendingAttempt = !hasAttempt && stepIndices.length > 0;
  }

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
    requestError,
    attempts,
    missingAttempts,
    pendingAttempt,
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

function summarizeAttempts(attributable, ambiguous) {
  const attempts = attributable.flatMap(request => request.attempts || []);
  const missing = attributable.reduce((sum, request) => sum + (request.missingAttempts || 0), 0);
  const pending = attributable.some(request => request.pendingAttempt);
  const knownTotals = Object.fromEntries(
    TURN_TOKEN_KEYS.map(key => [key, attempts.reduce((sum, attempt) => sum + (attempt.usage[key] ?? 0), 0)])
  );
  const totals = Object.fromEntries(
    TURN_TOKEN_KEYS.map(key => [
      key,
      ambiguous || pending || missing || attempts.some(attempt => attempt.usage[key] === null) ? null : knownTotals[key],
    ])
  );
  return {
    requestCount: ambiguous || pending ? null : attempts.length + missing,
    knownRequestCount: attempts.length + missing,
    missingUsageRequests: missing + attempts.filter(attempt => TURN_TOKEN_KEYS.some(key => attempt.usage[key] === null)).length,
    pending,
    associationIncomplete: ambiguous,
    knownTotals,
    ...totals,
  };
}

function summarizeTurnMetrics(requests, steps, userStepIndex, executors = []) {
  const user = steps.find(step => step.idx === userStepIndex && step.step_type === 14);
  if (!user) return null;
  const scope = steps.filter(step => step.idx >= userStepIndex);
  const attributable = requests.filter(request => request.lastStepIndex >= userStepIndex);
  const ambiguous = requests.some(request => request.lastStepIndex < 0 && request.stepIndices?.some(idx => idx > userStepIndex));
  let state = 'unknown';
  let endedAtMs = null;
  const active = scope.some(step => step.step_type !== 14 && ACTIVE_STEP_STATUSES.has(step.status));
  const executor = executors.filter(item => item.lastStepIndex >= userStepIndex).at(-1);
  const finalStep = executor && scope.find(step => step.idx === executor.lastStepIndex);
  const laterExecution = executor && scope.some(step => step.idx > executor.lastStepIndex && ![14, 101, 17].includes(step.step_type));
  const executionMatches = finalStep && (!executor.executionId || !finalStep.executionId || executor.executionId === finalStep.executionId);
  if (user.status === 11) state = 'queued';
  else if (active) state = 'running';
  else if (executor && executionMatches && !laterExecution && ![0, 7, 12].includes(executor.reason)) {
    state = executor.reason === 1 ? 'failed' : [2, 3, 6, 11].includes(executor.reason) ? 'interrupted' : 'completed';
    if (executor.reason === 2) {
      const lastCompleted = validEpoch(finalStep.recordedCompletedAtMs) || validEpoch(finalStep.terminalAtMs);
      const cancellations = scope
        .filter(step => [6, 12].includes(step.status) && (!executor.executionId || !step.executionId || step.executionId === executor.executionId))
        .map(step => validEpoch(step.terminalAtMs) || validEpoch(step.recordedCompletedAtMs))
        .filter(value => value && (!lastCompleted || value >= lastCompleted));
      endedAtMs = cancellations.length ? Math.max(...cancellations) : null;
    } else {
      const errorStep = executor.reason === 1 && scope.findLast(step => step.step_type === 17 && step.idx >= executor.lastStepIndex);
      const end = errorStep || finalStep;
      endedAtMs = validEpoch(end?.recordedCompletedAtMs) || validEpoch(end?.terminalAtMs);
    }
  } else if ([6, 12].includes(user.status) && scope.every(step => step.step_type === 14)) {
    state = 'interrupted';
    endedAtMs = validEpoch(user.terminalAtMs);
  }
  const startedAtMs = validEpoch(user.createdAtMs);
  if (startedAtMs && endedAtMs && endedAtMs < startedAtMs) endedAtMs = null;
  return {
    userStepIndex,
    state,
    startedAtMs,
    endedAtMs,
    duration: startedAtMs && endedAtMs ? (endedAtMs - startedAtMs) / 1000 : null,
    ...summarizeAttempts(attributable, ambiguous),
  };
}

function summarizeSubagentExecution(steps, executors) {
  if (!steps.length) return null;
  const first = steps[0];
  const lastWork = steps.findLast(step => ![17, 23, 101].includes(step.step_type));
  const executor = executors.at(-1);
  const finalStep = executor && steps.find(step => step.idx === executor.lastStepIndex);
  const confirmed = finalStep && (!lastWork || lastWork.idx <= finalStep.idx) && ![0, 7, 12].includes(executor.reason);
  const cancelTime = step => validEpoch(step.terminalAtMs) || validEpoch(step.recordedCompletedAtMs);
  const doneTime = step => validEpoch(step.recordedCompletedAtMs) || validEpoch(step.terminalAtMs);
  let state = 'unknown';
  let endedAtMs = null;
  if (confirmed) {
    state = executor.reason === 1 ? 'failed' : [2, 3, 6, 11].includes(executor.reason) ? 'interrupted' : 'completed';
    if (state === 'interrupted') {
      const lastDoneAt = [6, 12].includes(finalStep.status) ? null : doneTime(finalStep);
      for (const step of steps) {
        const time = [6, 12].includes(step.status) && step.idx >= finalStep.idx ? cancelTime(step) : null;
        if (time && (!lastDoneAt || time >= lastDoneAt)) endedAtMs = Math.max(endedAtMs || 0, time);
      }
    } else {
      const end = state === 'failed' && steps.findLast(step => step.step_type === 17 && step.idx >= finalStep.idx);
      endedAtMs = doneTime(end || finalStep);
    }
  } else if (lastWork && [6, 12].includes(lastWork.status)) {
    state = 'interrupted';
    endedAtMs = cancelTime(lastWork);
  } else if (steps.some(step => ACTIVE_STEP_STATUSES.has(step.status))) {
    state = first.status === 11 ? 'queued' : 'running';
  }
  const startedAtMs = validEpoch(first.createdAtMs);
  if (startedAtMs && endedAtMs && endedAtMs < startedAtMs) endedAtMs = null;
  return {
    executionId: first.executionId,
    state,
    startedAtMs,
    endedAtMs,
    duration: startedAtMs && endedAtMs ? (endedAtMs - startedAtMs) / 1000 : null,
  };
}

function fileSignature(filePath) {
  const st = statSync(filePath, { throwIfNoEntry: false });
  if (!st?.isFile()) return '';
  const wal = statSync(`${filePath}-wal`, { throwIfNoEntry: false });
  return `${st.mtimeMs}:${st.size}:${wal?.mtimeMs || 0}:${wal?.size || 0}`;
}

function readAntigravityConversationDbUncached(dbPath, _includeTurnMetrics = true, { hasActiveWal = false } = {}) {
  const useImmutable = !hasActiveWal;
  let location = dbPath;
  if (useImmutable) {
    location = pathToFileURL(dbPath);
    location.searchParams.set('immutable', '1');
  }
  const db = new DatabaseSync(location, { readOnly: true, timeout: 150 });
  let rawRows = [];
  let cpRows = [];
  let userStepIndex = null;
  let metricsUserStepIndex = null;
  let steps = [];
  let executors = [];
  let lastStepEpochMs = 0;
  let subagent = false;

  try {
    if (!useImmutable) db.exec('PRAGMA busy_timeout = 150');
    const tables = new Set(
      db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name)
    );
    if (tables.has('trajectory_metadata_blob')) {
      const blob = db.prepare("SELECT data FROM trajectory_metadata_blob WHERE id='main'").get()?.data;
      const meta = parsePbMap(Buffer.from(blob || []));
      subagent = Boolean(meta.get(5)?.[0]?.length && meta.get(8)?.[0]?.length);
    }
    if (tables.has('gen_metadata')) {
      rawRows = db.prepare('SELECT idx, data FROM gen_metadata ORDER BY idx ASC').all();
    }
    if (tables.has('steps')) {
      cpRows = db.prepare('SELECT idx FROM steps WHERE step_type = 23 ORDER BY idx DESC').all();
      userStepIndex = db.prepare('SELECT idx FROM steps WHERE step_type = 14 AND status != 11 ORDER BY idx DESC LIMIT 1').get()?.idx ?? null;
      metricsUserStepIndex = db.prepare('SELECT idx FROM steps WHERE step_type = 14 ORDER BY idx DESC LIMIT 1').get()?.idx ?? null;
      const tailFrom = subagent ? 0 : (userStepIndex ?? metricsUserStepIndex);
      if (tailFrom !== null) {
        steps = db.prepare('SELECT idx, step_type, status, metadata FROM steps WHERE idx >= ? ORDER BY idx ASC').all(tailFrom).map(row => {
          const sm = parsePbMap(Buffer.from(row.metadata || []));
          const transitions = (parsePbMap(sm.get(26)?.[0] || Buffer.alloc(0)).get(1) || []).map(v => parsePbMap(v));
          const generating = transitions.filter(it => it.get(1)?.[0] === 8).map(it => epochMsNullable(it.get(2)?.[0])).filter(v => v !== null);
          const terminal = transitions.filter(it => [3, 6, 7, 12].includes(it.get(1)?.[0])).map(it => epochMsNullable(it.get(2)?.[0])).filter(v => v !== null);
          const completedAtMs = epochMsFromPb(sm.get(7)?.[0]) || epochMsFromPb(sm.get(8)?.[0]);
          const recordedCompletedAtMs = epochMsNullable(sm.get(8)?.[0]);
          const createdAtMs = epochMsNullable(sm.get(1)?.[0]);
          const terminalAtMs = terminal.length ? Math.max(...terminal) : null;
          let inputStartedAtMs = null;
          if (row.step_type === 14) {
            for (const item of transitions) {
              const st = item.get(1)?.[0];
              if (st === 11) inputStartedAtMs = null;
              else if (st === 2 || st === 3) inputStartedAtMs ??= epochMsNullable(item.get(2)?.[0]);
            }
          }
          return {
            idx: row.idx,
            step_type: row.step_type,
            status: row.status,
            completedAtMs,
            recordedCompletedAtMs,
            createdAtMs,
            inputStartedAtMs,
            generatingAtMs: generating.length ? Math.min(...generating) : null,
            terminalAtMs,
            executionId: sm.get(12)?.[0]?.toString('utf8') || '',
          };
        });
      }
      if (tables.has('executor_metadata')) {
        executors = db.prepare('SELECT data FROM executor_metadata ORDER BY idx').all().map(row => {
          const fields = parsePbMap(Buffer.from(row.data || []));
          return {
            reason: fields.get(1)?.[0] || 0,
            lastStepIndex: fields.size ? (fields.get(3)?.[0] ?? 0) : -1,
            executionId: fields.get(9)?.[0]?.toString('utf8') || '',
          };
        });
      }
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
  let latestTurnRequest = null;

  for (const row of rawRows) {
    const parsed = parseGenRow(row.idx, row.data, true);
    if (!parsed) continue;
    parsedRequests.push(parsed);
    latestGeneration = parsed.generation;
    const earlierRequest = userStepIndex !== null && parsed.lastStepIndex >= 0 && parsed.lastStepIndex < userStepIndex;
    if (!earlierRequest) latestTurnRequest = parsed;
    if (parsed.maxContextTokens > 0) maxContextTokens = parsed.maxContextTokens;
    if (parsed.contextTokens > 0) turns.push(parsed);
  }

  let epochStart = 0;
  const compactionIndices = new Set();
  if (turns.length > 0) {
    let foundLatestCp = false;
    for (const cp of cpRows) {
      const postIdx = turns.findIndex(t => t.lastStepIndex >= cp.idx);
      if (postIdx >= 0) {
        compactionIndices.add(postIdx);
        if (!foundLatestCp) {
          epochStart = postIdx;
          foundLatestCp = true;
        }
      }
    }
    for (let i = epochStart + 1; i < turns.length; i++) {
      if (turns[i].contextTokens < turns[i - 1].contextTokens * 0.7) {
        compactionIndices.add(i);
        epochStart = i;
      }
    }
  }
  const compactionCount = Math.max(cpRows.length, compactionIndices.size);

  const latest = turns.at(-1) || {
    uncachedIn: 0,
    cachedIn: 0,
    contextTokens: 0,
    outTokens: 0,
    thinkTokens: 0,
    modelDisplayName: '',
  };
  if (turns.length === 0 || latest.contextTokens === 0) lastStepEpochMs = 0;
  const latestCpIdx = cpRows[0]?.idx ?? -1;
  const latestTurnMaxStep = turns.length > 0
    ? Math.max(latest.lastStepIndex ?? -1, ...(latest.stepIndices || [-1]))
    : -1;
  const compactedAwaitingNextTurn = turns.length > 0 && latestCpIdx > latestTurnMaxStep;
  const hasPostCompactionTurn = latestCpIdx >= 0 && latestTurnMaxStep > latestCpIdx;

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
  let speedCompletedAtMs = 0;
  for (const req of parsedRequests) {
    if (userStepIndex !== null && req.lastStepIndex >= 0 && req.lastStepIndex < userStepIndex) continue;
    if (req.hasRetryError) continue;
    const donePlanner = req.stepIndices.map(idx => stepMap.get(idx)).find(
      s => s?.step_type === 15 && (userStepIndex === null || s.idx > userStepIndex) && s.status === 3
    );
    if (!donePlanner) continue;
    const summary = summarizeGeneration(req.generation);
    if (summary.tps !== null) {
      completedGen = summary;
      speedCompletedAtMs = donePlanner.recordedCompletedAtMs || donePlanner.terminalAtMs || donePlanner.completedAtMs || 0;
    }
  }

  const fallbackGen = summarizeGeneration(latestGeneration);
  const generation = completedGen || fallbackGen;
  const hasActiveStep = userStepIndex !== null && steps.some(
    s => s.idx > userStepIndex && s.step_type !== 14 && ACTIVE_STEP_STATUSES.has(s.status)
  );

  let turnMetrics = null;
  let turnQueue = null;
  let turnSpeed = null;
  let requestError = classifyRequestError();
  let cacheMissCount = 0;
  if (subagent) {
    const latestStep = steps.findLast(step => ![17, 23].includes(step.step_type));
    const executionId = latestStep?.executionId;
    const subSteps = executionId ? steps.filter(step => step.executionId === executionId) : [];
    const executionByStep = new Map(steps.map(step => [step.idx, step.executionId]));
    const childRequests = executionId ? parsedRequests.filter(request => {
      if (!request.stepIndices.length) return executionByStep.get(request.lastStepIndex) === executionId;
      const linked = request.stepIndices.map(idx => executionByStep.get(idx)).filter(Boolean);
      return linked.length > 0 && linked.every(id => id === executionId);
    }) : [];
    cacheMissCount = childRequests.filter(r => r.contextTokens > 0 && r.cachedIn === 0).length;
    const childExecutors = executors.filter(item => item.executionId === executionId);
    turnQueue = subSteps.length ? summarizeTurnQueue(childRequests, subSteps, subSteps[0]?.idx, childExecutors, true) : null;
    requestError = visibleLocalRequestError(childRequests.at(-1), subSteps);
    const execution = summarizeSubagentExecution(subSteps, childExecutors);
    if (execution) {
      let associationIncomplete = false;
      const executionRequests = parsedRequests.filter(request => {
        const fromCurrentInput = executionByStep.get(request.lastStepIndex) === executionId;
        if (!request.stepIndices.length) return fromCurrentInput;
        const linked = request.stepIndices.map(idx => executionByStep.get(idx));
        if (linked.every(id => id === executionId)) return true;
        if (
          linked.includes(executionId) ||
          (linked.includes(undefined) && fromCurrentInput) ||
          (linked.every(id => !id) && request.stepIndices.some(idx => idx >= subSteps[0].idx))
        ) {
          associationIncomplete = true;
        }
        return false;
      });
      turnMetrics = { ...execution, ...summarizeAttempts(executionRequests, associationIncomplete) };
    }
  } else {
    turnQueue = summarizeTurnQueue(parsedRequests, steps, userStepIndex, executors, false);
    turnSpeed = summarizeTurnSpeed(parsedRequests, steps, userStepIndex);
    requestError = visibleLocalRequestError(latestTurnRequest, steps);
    cacheMissCount = parsedRequests.filter(r =>
      r.contextTokens > 0
      && (userStepIndex === null || r.lastStepIndex < 0 || r.lastStepIndex >= userStepIndex)
      && r.cachedIn === 0
    ).length;
    if (metricsUserStepIndex !== null) {
      turnMetrics = summarizeTurnMetrics(parsedRequests, steps, metricsUserStepIndex, executors);
    }
  }

  const conversationSpeed = summarizeConversationSpeed(parsedRequests);
  const conversationUsage = { uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0, total: 0, requests: 0 };
  const seenUsageIds = new Set();
  for (const row of rawRows) {
    const parsed = parseUsageRow(row.data, () => undefined);
    if (!parsed) continue;
    if (parsed.id) {
      if (seenUsageIds.has(parsed.id)) continue;
      seenUsageIds.add(parsed.id);
    }
    conversationUsage.uncached += parsed.uncached;
    conversationUsage.cacheRead += parsed.cacheRead;
    conversationUsage.cacheWrite += parsed.cacheWrite;
    conversationUsage.output += parsed.output;
    conversationUsage.total += parsed.uncached + parsed.cacheRead + parsed.cacheWrite + parsed.output;
    conversationUsage.requests++;
  }

  return {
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
    speedCompletedAtMs,
    avgTps: conversationSpeed.avgTps,
    tpsStdDev: conversationSpeed.tpsStdDev,
    measuredSpeedRequests: conversationSpeed.measuredRequests,
    compactionCount,
    cacheMissCount,
    conversationUsage,
    turnMetrics,
    turnSpeed,
    turnQueue,
    requestError,
    hasActiveStep,
    compactedAwaitingNextTurn,
    hasPostCompactionTurn,
  };
}

const antigravityDbCache = createSqliteSnapshotCache(readAntigravityConversationDbUncached, 32);

export function readAntigravityConversationDb(dbPath, includeTurnMetrics = true) {
  return antigravityDbCache.read(dbPath, includeTurnMetrics);
}

export function getAntigravityDbHealth(dbPath = '') {
  return dbPath ? antigravityDbCache.health(dbPath) : antigravityDbCache.maxHealth();
}

export function parseUsageRow(data, stepMetadata) {
  const bytes = value => (value instanceof Uint8Array ? Buffer.from(value.buffer, value.byteOffset, value.byteLength) : Buffer.alloc(0));
  const top = parsePbMap(bytes(data));
  const chat = parsePbMap(bytes(top.get(1)?.[0]));
  const usage = parsePbMap(bytes(chat.get(4)?.[0]));
  const count = field => (Number.isSafeInteger(usage.get(field)?.[0]) ? usage.get(field)[0] : 0);
  const text = field => bytes(usage.get(field)?.[0]).toString('utf8');
  const tokens = { uncached: count(2), cacheRead: count(5), cacheWrite: count(4), output: count(3) };
  if (!Object.values(tokens).some(Boolean)) return null;

  const seconds = stamp => parsePbMap(bytes(stamp)).get(1)?.[0];
  let startedAt = seconds(parsePbMap(bytes(chat.get(9)?.[0])).get(4)?.[0]);
  if (!isValidEpochSec(startedAt)) {
    startedAt = null;
    for (const entry of top.get(2) || []) {
      if (typeof entry === 'number') {
        const candidate = seconds(parsePbMap(bytes(stepMetadata(entry))).get(1)?.[0]);
        if (isValidEpochSec(candidate)) { startedAt = candidate; break; }
      } else if (entry?.length) {
        let offset = 0;
        while (offset < entry.length) {
          let stepIndex;
          try {
            [stepIndex, offset] = readVarint(entry, offset);
          } catch { break; }
          const candidate = seconds(parsePbMap(bytes(stepMetadata(stepIndex))).get(1)?.[0]);
          if (isValidEpochSec(candidate)) { startedAt = candidate; break; }
        }
        if (startedAt !== null) break;
      }
    }
  }

  const responseId = text(11);
  const messageId = text(7);
  const name = field => bytes(chat.get(field)?.[0]).toString('utf8').trim().slice(0, 80);
  return {
    at: isValidEpochSec(startedAt) ? startedAt * 1000 : null,
    id: responseId ? `r${count(6)}:${responseId}` : messageId ? `m${count(6)}:${messageId}` : '',
    model: name(21) || name(19),
    ...tokens,
  };
}

export function readConversationUsage(dbPath, { immutable = true } = {}) {
  const hasActiveWal = (statSync(dbPath + '-wal', { throwIfNoEntry: false })?.size || 0) > 0;
  const useImmutable = immutable && !hasActiveWal;
  let location = dbPath;
  if (useImmutable) {
    location = pathToFileURL(dbPath);
    location.searchParams.set('immutable', '1');
  }
  const db = new DatabaseSync(location, { readOnly: true, timeout: 150 });
  try {
    if (!useImmutable) db.exec('PRAGMA busy_timeout = 150');
    if (!db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='gen_metadata'").get()) return [];
    const hasSteps = Boolean(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='steps'").get());
    let stepStmt = null;
    const stepMetadata = hasSteps
      ? index => (stepStmt ??= db.prepare('SELECT metadata FROM steps WHERE idx = ?')).get(index)?.metadata
      : () => undefined;
    return db.prepare('SELECT data FROM gen_metadata ORDER BY idx ASC').all()
      .map(row => parseUsageRow(row.data, stepMetadata))
      .filter(Boolean);
  } finally {
    db.close();
  }
}

export function readT3FallbackUsage(userDataDir = resolveT3UserDataDir()) {
  const stateDbPath = resolveT3StateDbPath(userDataDir);
  if (!existsSync(stateDbPath)) return [];
  const db = new DatabaseSync(stateDbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 150');
    const schema = resolveT3SqliteTables(db);
    if (!schema.present.has(schema.tables.providerTurns) || !schema.present.has(schema.tables.runs)) {
      return [];
    }
    const rows = db.prepare(`
      SELECT pt.*, r.provider, r.provider_instance_id, r.payload_json AS run_payload_json
      FROM "${schema.tables.providerTurns}" pt
      LEFT JOIN "${schema.tables.runs}" r ON r.run_id = pt.run_id
      ORDER BY pt.rowid ASC
    `).all();

    const out = [];
    for (const row of rows) {
      const provider = String(row.provider || row.provider_instance_id || '').toLowerCase();
      if (provider.startsWith('antigravity')) continue;
      const p = tryJson(row.payload_json);
      const tu = p?.tokenUsage || tryJson(row.token_usage_json);
      const used = Number(tu?.usedTokens ?? row.used_tokens ?? 0);
      if (!Number.isFinite(used) || used <= 0) continue;
      const runPayload = tryJson(row.run_payload_json);
      const model = String(runPayload?.modelSelection?.model || p?.model || provider || 'External').trim();
      const atMs = Date.parse(tu?.updatedAt || row.updated_at || '');
      const turnId = String(row.provider_turn_id || row.turn_id || row.run_id || '');
      out.push({
        at: Number.isFinite(atMs) && atMs > 0 ? atMs : null,
        id: turnId ? `t3:${turnId}` : '',
        model,
        uncached: Math.round(used),
        cacheRead: 0,
        cacheWrite: 0,
        output: 0,
        source: stateDbPath,
      });
    }
    return out;
  } catch {
    return [];
  } finally {
    db.close();
  }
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
  const stateDbPath = resolveT3StateDbPath(userDataDir);
  if (!existsSync(stateDbPath)) return null;

  const db = new DatabaseSync(stateDbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 150');
    const schema = resolveT3SqliteTables(db);
    const { tables } = schema;
    const threadCols = new Set(db.prepare(`PRAGMA table_info("${tables.threads}")`).all().map(c => c.name));
    const threadSelectCols = [
      'thread_id',
      threadCols.has('project_id') ? 'project_id' : "'' AS project_id",
      threadCols.has('title') ? 'title' : "'' AS title",
      'default_provider',
      'provider_instance_id',
      'active_provider_thread_id',
    ].join(', ');
    const threadRow = db.prepare(
      `SELECT ${threadSelectCols} FROM "${tables.threads}" WHERE thread_id = ? LIMIT 1`
    ).get(threadId);

    const runRow = db.prepare(
      `SELECT run_id, provider, provider_instance_id, provider_thread_id, status, payload_json FROM "${tables.runs}" WHERE thread_id = ? ORDER BY ordinal DESC LIMIT 1`
    ).get(threadId);

    const attemptRows = db.prepare(
      `SELECT provider_instance_id, provider_thread_id, payload_json FROM "${tables.runAttempts}" WHERE thread_id = ? ORDER BY rowid DESC LIMIT 8`
    ).all(threadId);
    const attemptRow = attemptRows[0] || null;

    const providerThreadRows = db.prepare(
      `SELECT provider_thread_id, provider_instance_id, driver, status FROM "${tables.providerThreads}" WHERE thread_id = ? ORDER BY updated_at DESC LIMIT 8`
    ).all(threadId);

    let turnTokenUsage = null;
    try {
      const turnRows = db.prepare(
        `SELECT * FROM "${tables.providerTurns}" WHERE thread_id = ? ORDER BY rowid DESC LIMIT 5`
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

    let compactionRunning = false;
    let compactedAwaitingNextTurn = false;
    try {
      const convItems = db.prepare(`
        SELECT type, status
        FROM "${tables.turnItems}"
        WHERE thread_id = ?
          AND type NOT IN ('command_execution', 'reasoning', 'file_change', 'file_search', 'web_search', 'dynamic_tool')
        ORDER BY ordinal DESC
        LIMIT 12
      `).all(threadId);
      for (const item of convItems) {
        if (item.type === 'compaction' && (item.status === 'running' || item.status === 'pending')) {
          compactionRunning = true;
          break;
        }
      }
      for (const item of convItems) {
        if (item.type === 'compaction' && item.status === 'completed') {
          compactedAwaitingNextTurn = true;
          break;
        }
        if (item.type === 'assistant_message') {
          compactedAwaitingNextTurn = false;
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

    const candidateNativeThreads = [];
    const seenCandidateKeys = new Set();
    const addCandidate = (instId, nativeId) => {
      if (typeof nativeId !== 'string' || !UUID_RE.test(nativeId)) return;
      const pInst = typeof instId === 'string' ? instId.trim() : '';
      const key = `${pInst}:${nativeId}`;
      if (seenCandidateKeys.has(key)) return;
      seenCandidateKeys.add(key);
      candidateNativeThreads.push({ providerInstanceId: pInst, nativeThreadId: nativeId });
    };
    const extractNativeFromRef = ref => {
      if (typeof ref !== 'string') return '';
      const match = /:native-thread:([0-9a-f-]{36})$/i.exec(ref);
      return match ? match[1] : '';
    };

    for (const a of attemptRows) {
      const p = tryJson(a?.payload_json);
      const aInst = a?.provider_instance_id || p?.providerInstanceId || providerInstanceId;
      if (p?.nativeThreadId && UUID_RE.test(p.nativeThreadId)) {
        addCandidate(aInst, p.nativeThreadId);
      } else {
        addCandidate(aInst, extractNativeFromRef(a?.provider_thread_id));
      }
    }
    addCandidate(runRow?.provider_instance_id || providerInstanceId, extractNativeFromRef(runRow?.provider_thread_id));
    addCandidate(threadRow?.provider_instance_id || providerInstanceId, extractNativeFromRef(threadRow?.active_provider_thread_id));
    for (const r of providerThreadRows) {
      addCandidate(r?.provider_instance_id || providerInstanceId, extractNativeFromRef(r?.provider_thread_id));
    }

    const nativeThreadId = candidateNativeThreads[0]?.nativeThreadId || '';

    const driver = providerThreadRows.find(r => r.provider_instance_id === providerInstanceId)?.driver ||
      providerThreadRows[0]?.driver ||
      (providerInstanceId.startsWith('antigravity') ? 'antigravity' : '');

    return {
      threadId,
      projectId: threadRow?.project_id || '',
      threadTitle: threadRow?.title || '',
      providerInstanceId,
      driver,
      model: runPayload?.modelSelection?.model || '',
      runStatus: runRow?.status || '',
      isRunning: runRow?.status === 'running',
      nativeThreadId,
      candidateNativeThreads,
      turnTokenUsage,
      compactionRunning,
      compactedAwaitingNextTurn,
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

export function readAntigravityAccounts(userDataDir = resolveT3UserDataDir()) {
  const settingsPath = join(userDataDir, 'settings.json');
  const settingsSig = fileSignature(settingsPath);
  const cached = accountsCache.get(userDataDir);

  let rawSettings = null;
  const instanceMap = new Map();
  if (settingsSig) {
    if (cached && cached.settingsSig === settingsSig) {
      let sigOk = true;
      for (const [id, tokenSig] of cached.tokenSigs) {
        const tokenPath = join(userDataDir, 'providers', 'antigravity', antigravityProfileHash(id), 'antigravity-acp', 'antigravity-oauth-token');
        if (fileSignature(tokenPath) !== tokenSig) { sigOk = false; break; }
      }
      if (sigOk) return cached.accounts;
    }
    try {
      rawSettings = JSON.parse(readFileSync(settingsPath, 'utf8'));
    } catch {
      rawSettings = null;
    }
  }

  const provInstances = rawSettings?.providerInstances && typeof rawSettings.providerInstances === 'object'
    ? rawSettings.providerInstances
    : {};
  for (const [id, cfg] of Object.entries(provInstances)) {
    if (cfg?.driver === 'antigravity' || id === 'antigravity' || id.startsWith('antigravity_')) {
      instanceMap.set(id, {
        instanceId: id,
        displayName: String(cfg?.displayName || id).trim(),
        enabled: cfg?.enabled !== false,
      });
    }
  }

  const defaultDir = join(userDataDir, 'providers', 'antigravity', antigravityProfileHash('antigravity'));
  if (!instanceMap.has('antigravity') && existsSync(defaultDir)) {
    instanceMap.set('antigravity', {
      instanceId: 'antigravity',
      displayName: 'antigravity',
      enabled: true,
    });
  }

  const tokenSigs = new Map();
  const accounts = new Map();
  for (const [id, meta] of instanceMap) {
    const tokenPath = join(userDataDir, 'providers', 'antigravity', antigravityProfileHash(id), 'antigravity-acp', 'antigravity-oauth-token');
    const tokenSig = fileSignature(tokenPath);
    tokenSigs.set(id, tokenSig);
    let emailHash = '';
    if (tokenSig) {
      try {
        const obj = JSON.parse(readFileSync(tokenPath, 'utf8'));
        emailHash = emailHashOf(obj?.id_token_email);
      } catch {
        emailHash = '';
      }
    }
    accounts.set(id, { ...meta, emailHash });
  }

  accountsCache.set(userDataDir, { settingsSig, tokenSigs, accounts });
  return accounts;
}

function parseRelativeResetTime(message, detectedAtMs) {
  if (!message || !(detectedAtMs > 0)) return '';
  const m = /Resets?\s+in\s+(?:(\d+)\s*d)?\s*(?:(\d+)\s*h)?\s*(?:(\d+)\s*m)?\s*(?:(\d+)\s*s)?/i.exec(message);
  if (!m || (!m[1] && !m[2] && !m[3] && !m[4])) return '';
  const addMs = (
    Number(m[1] || 0) * 86400 +
    Number(m[2] || 0) * 3600 +
    Number(m[3] || 0) * 60 +
    Number(m[4] || 0)
  ) * 1000;
  return addMs > 0 ? new Date(detectedAtMs + addMs).toISOString() : '';
}

export function readUsageLimitExhaustions(userDataDir = resolveT3UserDataDir(), now = Date.now()) {
  const stateDbPath = resolveT3StateDbPath(userDataDir);
  const sig = fileSignature(stateDbPath);
  if (!sig) return [];

  let cached = exhaustionCache.get(stateDbPath);
  if (!cached || cached.sig !== sig) {
    const dedup = new Map();
    const db = new DatabaseSync(stateDbPath, { readOnly: true });
    try {
      db.exec('PRAGMA busy_timeout = 150');
      const { tables } = resolveT3SqliteTables(db);
      const rows = db.prepare(`
        SELECT ti.updated_at, ti.payload_json,
               r.provider_instance_id, r.payload_json AS run_payload_json
        FROM "${tables.turnItems}" ti
        LEFT JOIN "${tables.runs}" r ON r.run_id = ti.run_id
        WHERE ti.type = 'error'
        ORDER BY ti.rowid DESC
        LIMIT 50
      `).all();
      for (const row of rows) {
        const p = tryJson(row.payload_json);
        const failure = p?.failure;
        if (!failure || typeof failure !== 'object') continue;
        const msg = String(failure.message || '');
        const code = String(failure.code || '');
        const isQuota = failure.class === 'usage_limit' ||
          /quota\s*(?:reached|exceeded|exhausted)|RESOURCE_EXHAUSTED/i.test(`${code} ${msg}`);
        if (!isQuota) continue;

        const runPayload = tryJson(row.run_payload_json);
        const instanceId = String(row.provider_instance_id || runPayload?.providerInstanceId || '').trim();
        if (!instanceId) continue;

        const model = String(runPayload?.modelSelection?.model || '');
        const pool = classifyModelPool(model);
        const detectedAtMs = Date.parse(p?.completedAt || p?.updatedAt || row.updated_at || '') || 0;

        let resetTime = '';
        if (typeof failure.resetAt === 'string') {
          const parsedMs = Date.parse(failure.resetAt);
          if (Number.isFinite(parsedMs)) resetTime = new Date(parsedMs).toISOString();
        }
        if (!resetTime) resetTime = parseRelativeResetTime(msg, detectedAtMs);
        const resetMs = Date.parse(resetTime);
        if (!Number.isFinite(resetMs)) continue;

        const window = (/week|7\s*d/i.test(msg) || (detectedAtMs > 0 && resetMs - detectedAtMs > 24 * 3600_000))
          ? 'weekly'
          : '5h';

        const key = `${instanceId}:${pool}:${window}`;
        const prev = dedup.get(key);
        if (!prev || detectedAtMs > prev.detectedAtMs) {
          dedup.set(key, { instanceId, pool, window, resetTime, detectedAtMs });
        }
      }
    } catch {
      // Optional table columns may differ across T3 Code versions.
    } finally {
      db.close();
    }
    cached = { sig, records: [...dedup.values()] };
    exhaustionCache.set(stateDbPath, cached);
  }

  const accounts = readAntigravityAccounts(userDataDir);
  return cached.records
    .filter(r => Date.parse(r.resetTime) > now)
    .map(r => ({
      ...r,
      displayName: accounts.get(r.instanceId)?.displayName || r.instanceId,
    }));
}

/**
 * Reads the latest unresolved error item from T3 Code's turn_items table for a thread,
 * so non-Antigravity providers (Claude/Codex/etc.) and streamed T3 failures also surface in grpError.
 */
export function readLatestT3TurnError(threadId, userDataDir = resolveT3UserDataDir()) {
  if (!threadId) return classifyRequestError();
  const stateDbPath = resolveT3StateDbPath(userDataDir);
  if (!existsSync(stateDbPath)) return classifyRequestError();
  const db = new DatabaseSync(stateDbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 150');
    const { tables } = resolveT3SqliteTables(db);
    const items = db.prepare(`
      SELECT type, payload_json
      FROM "${tables.turnItems}"
      WHERE thread_id = ?
      ORDER BY rowid DESC
      LIMIT 12
    `).all(threadId);
    for (const row of items) {
      if (row.type === 'error') {
        const p = tryJson(row.payload_json);
        const failure = p?.failure || p?.error || p;
        const rawText = [failure?.code, failure?.message || p?.message || ''].filter(Boolean).join(': ');
        const parsed = classifyRequestError(rawText);
        if (parsed.kind !== 'none' && parsed.kind !== 'canceled') return parsed;
        return classifyRequestError();
      }
      // A newer user message or non-trivial completed assistant output supersedes older errors.
      if (row.type === 'user-message' || row.type === 'assistant-message') break;
    }
  } catch {
    // Optional columns/table shape across T3 Code versions.
  } finally {
    db.close();
  }
  return classifyRequestError();
}

export function inspectThread(threadId, userDataDir = resolveT3UserDataDir(), selectedModel = null) {
  const accounts = readAntigravityAccounts(userDataDir);
  const exhaustions = readUsageLimitExhaustions(userDataDir);
  const mapping = threadId ? resolveThreadMapping(threadId, userDataDir) : null;

  const activeInstanceId = selectedModel?.instanceId || mapping?.providerInstanceId || '';
  const activeDriver = selectedModel?.driver || mapping?.driver || (activeInstanceId.startsWith('antigravity') ? 'antigravity' : '');
  const activeAccount = activeInstanceId
    ? (accounts.get(activeInstanceId) || {
        instanceId: activeInstanceId,
        displayName: selectedModel?.displayName || activeInstanceId,
        enabled: true,
        emailHash: '',
      })
    : null;

  const empty = {
    threadId: threadId || '',
    projectId: mapping?.projectId || '',
    threadTitle: mapping?.threadTitle || '',
    providerInstanceId: activeInstanceId,
    driver: activeDriver,
    model: selectedModel?.model || mapping?.model || '',
    runStatus: mapping?.runStatus || '',
    isRunning: Boolean(mapping?.isRunning),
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
    speedCompletedAtMs: 0,
    avgTps: null,
    tpsStdDev: null,
    measuredSpeedRequests: 0,
    compactionCount: 0,
    cacheMissCount: 0,
    conversationUsage: null,
    turnMetrics: null,
    turnSpeed: null,
    turnQueue: null,
    requestError: classifyRequestError(),
    hasActiveStep: false,
    compactionRunning: Boolean(mapping?.compactionRunning),
    compactedAwaitingNextTurn: Boolean(mapping?.compactedAwaitingNextTurn),
    activeAccount,
    antigravityInstanceCount: accounts.size,
    exhaustions,
    health: null,
    source: 'empty',
  };
  if (!threadId || !mapping) return empty;

  const t3Error = readLatestT3TurnError(threadId, userDataDir);

  const makeDbResult = (snap, srcInstId, isPrimary, snapHealth = null) => ({
    ...empty,
    threadId,
    providerInstanceId: activeInstanceId || mapping.providerInstanceId || srcInstId || '',
    driver: activeDriver || 'antigravity',
    model: selectedModel?.model || mapping.model || snap.modelDisplayName,
    ...snap,
    requestError: snap.requestError?.kind && snap.requestError.kind !== 'none'
      ? snap.requestError
      : (t3Error || classifyRequestError()),
    health: snapHealth,
    isRunning: Boolean(mapping.isRunning || (isPrimary && snap.hasActiveStep) || mapping.compactionRunning),
    compactionRunning: Boolean(mapping.compactionRunning),
    compactedAwaitingNextTurn: snap.compactedAwaitingNextTurn
      ? true
      : (isPrimary && snap.hasPostCompactionTurn)
        ? false
        : Boolean(mapping.compactedAwaitingNextTurn),
    source: 'antigravity-db',
  });

  const primaryDbPath = findAntigravityDbPath(userDataDir, mapping.providerInstanceId, mapping.nativeThreadId);
  const primarySnap = primaryDbPath ? readAntigravityConversationDb(primaryDbPath) : null;
  const primaryHealth = primaryDbPath ? antigravityDbCache.health(primaryDbPath) : null;
  if (primarySnap && primarySnap.contextTokens > 0) {
    return makeDbResult(primarySnap, mapping.providerInstanceId, true, primaryHealth);
  }

  if (!mapping.compactedAwaitingNextTurn && Array.isArray(mapping.candidateNativeThreads)) {
    for (const cand of mapping.candidateNativeThreads) {
      if (!cand?.nativeThreadId) continue;
      const candInst = cand.providerInstanceId || mapping.providerInstanceId;
      if (cand.nativeThreadId === mapping.nativeThreadId && candInst === mapping.providerInstanceId && primaryDbPath) {
        continue;
      }
      const candPath = findAntigravityDbPath(userDataDir, candInst, cand.nativeThreadId);
      if (!candPath || candPath === primaryDbPath) continue;
      const candSnap = readAntigravityConversationDb(candPath);
      const candHealth = antigravityDbCache.health(candPath);
      if (candSnap && candSnap.contextTokens > 0) {
        return makeDbResult(candSnap, candInst, false, candHealth || primaryHealth);
      }
    }
  }

  if (primarySnap) {
    return makeDbResult(primarySnap, mapping.providerInstanceId, true, primaryHealth);
  }

  if (mapping.turnTokenUsage) {
    const { usedTokens, maxTokens, updatedAtMs } = mapping.turnTokenUsage;
    return {
      ...empty,
      threadId,
      providerInstanceId: activeInstanceId || mapping.providerInstanceId,
      driver: activeDriver,
      model: selectedModel?.model || mapping.model,
      isRunning: Boolean(mapping.isRunning || mapping.compactionRunning),
      uncachedIn: usedTokens,
      contextTokens: usedTokens,
      maxContextTokens: maxTokens,
      lastStepEpochMs: updatedAtMs,
      readTokens: usedTokens,
      requestError: t3Error || classifyRequestError(),
      health: primaryHealth,
      source: 't3-turns',
    };
  }

  if (t3Error && t3Error.kind !== 'none') {
    return { ...empty, requestError: t3Error, health: primaryHealth };
  }
  return primaryHealth ? { ...empty, health: primaryHealth } : empty;
}

export function readThreadTimeline(threadId, userDataDir = resolveT3UserDataDir()) {
  if (!threadId) return [];
  const stateDbPath = resolveT3StateDbPath(userDataDir);
  if (!existsSync(stateDbPath)) return [];
  const db = new DatabaseSync(stateDbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 150');
    const { tables, present } = resolveT3SqliteTables(db);
    if (!tables.messages || !present.has(tables.messages)) return [];
    const rows = db.prepare(
      `SELECT message_id, created_at, payload_json FROM "${tables.messages}" WHERE thread_id = ? AND role = 'user' ORDER BY created_at ASC, rowid ASC`
    ).all(threadId);
    return rows.map((row, idx) => {
      const p = tryJson(row.payload_json);
      const raw = String(p?.text ?? '').replace(/\r/g, '\n');
      let summary = '';
      for (const part of raw.split('\n')) {
        const line = part.replace(/\s+/g, ' ').trim();
        if (line) {
          summary = line.length > 64 ? line.slice(0, 63) + '…' : line;
          break;
        }
      }
      const parsedMs = Date.parse(row.created_at || '');
      const createdAtMs = Number.isFinite(parsedMs) ? parsedMs : 0;
      return { idx, id: row.message_id || '', createdAtMs, summary };
    });
  } catch {
    return [];
  } finally {
    db.close();
  }
}
