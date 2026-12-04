import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { basename, delimiter, dirname, join } from 'node:path';
import {
  emailHashOf,
  resolveAgyCliBinary,
  resolveAntigravityDevToolsPortFile,
  resolvePackageRoot,
} from './paths.mjs';
import { classifyQuotaFailure, createQuotaScheduler } from './quota_scheduler.mjs';

const QUOTA_CACHE_TTL_MS = 5_000;
const FRESH_MS = 45_000;

export function normalizeGroups(rawGroups) {
  if (!Array.isArray(rawGroups)) return [];
  const out = [];
  for (const g of rawGroups) {
    if (!g || typeof g !== 'object') continue;
    const buckets = [];
    for (const b of g.buckets || []) {
      const win = b?.window === '5h' || b?.window === 'weekly'
        ? b.window
        : /5\s*h|five\s*hour/i.test(String(b?.displayName || b?.label || ''))
          ? '5h'
          : /week|7\s*d/i.test(String(b?.displayName || b?.label || ''))
            ? 'weekly'
            : '';
      if (!win) continue;
      let frac = b?.remaining?.case === 'remainingFraction' ? b.remaining.value : b?.remainingFraction;
      if (frac === undefined && typeof b?.usedPercent === 'number') {
        frac = Math.max(0, Math.min(1, 1 - b.usedPercent / 100));
      }
      if (!Number.isFinite(frac) || frac < 0 || frac > 1) continue;
      let resetTime = typeof b?.resetTime === 'string' ? b.resetTime : undefined;
      if (!resetTime && b?.resetTime?.seconds !== undefined) {
        const ms = Number(b.resetTime.seconds) * 1000;
        if (ms > 0 && ms < 4e12) resetTime = new Date(ms).toISOString();
      } else if (!resetTime && typeof b?.resetsAt === 'string') {
        resetTime = b.resetsAt;
      }
      buckets.push({
        window: win,
        displayName: b.displayName || b.label || win,
        remainingFraction: frac,
        resetTime,
      });
    }
    if (buckets.length > 0) {
      out.push({
        displayName: String(g.displayName || g.title || 'Model').trim(),
        description: String(g.description || ''),
        buckets,
      });
    }
  }
  return out;
}

export function normalizeFromHttp(payload) {
  if (!payload || typeof payload !== 'object') return [];
  if (Array.isArray(payload.groups)) return normalizeGroups(payload.groups);
  if (Array.isArray(payload.response?.groups)) return normalizeGroups(payload.response.groups);
  if (payload.version === 1 && Array.isArray(payload.accounts)) {
    return normalizeGroups(
      payload.accounts.map(acc => ({
        displayName: acc.label || acc.id || 'Quota',
        description: '',
        buckets: (acc.windows || []).map(w => ({
          window: w.kind === 'fiveHour' || /5h|5 hour/i.test(w.label || w.id || '') ? '5h'
            : w.kind === 'weekly' || /week|7d/i.test(w.label || w.id || '') ? 'weekly' : w.label,
          displayName: w.label || w.id,
          usedPercent: w.usedPercent,
          resetsAt: w.resetsAt,
        })),
      }))
    );
  }
  return [];
}

export function normalizeFromT3Native(nativeAccounts) {
  if (!Array.isArray(nativeAccounts) || nativeAccounts.length === 0) return [];
  return normalizeGroups(
    nativeAccounts.map(acc => ({
      displayName: acc.label || 'Provider',
      description: acc.description || '',
      buckets: acc.windows || [],
    }))
  );
}

export function normalizeFromAgyCliStatusLine(quotaObj) {
  if (!quotaObj || typeof quotaObj !== 'object' || Array.isArray(quotaObj)) return [];
  const grouped = new Map();
  for (const [key, b] of Object.entries(quotaObj)) {
    const m = /^([a-z0-9_]+)-(5h|weekly)$/i.exec(String(key || ''));
    if (!m || !b || typeof b !== 'object' || b.disabled === true) continue;

    const rawFrac = b.remaining_fraction;
    const frac = (typeof rawFrac === 'number' || (typeof rawFrac === 'string' && rawFrac.trim() !== ''))
      ? Number(rawFrac)
      : NaN;
    if (!Number.isFinite(frac) || frac < 0 || frac > 1) continue;

    let resetTime;
    const ms = typeof b.reset_time === 'string' ? Date.parse(b.reset_time) : NaN;
    if (Number.isFinite(ms) && ms > 86_400_000 && ms < 4e12) {
      resetTime = new Date(ms).toISOString();
    } else {
      const sec = Number(b.reset_in_seconds);
      if (Number.isFinite(sec) && sec > 0 && sec < 365 * 86_400) {
        resetTime = new Date(Date.now() + sec * 1000).toISOString();
      }
    }

    const prefix = m[1].toLowerCase();
    const win = m[2].toLowerCase();
    let meta;
    if (prefix === 'gemini') {
      meta = { key: 'gemini', displayName: 'Gemini Models', description: 'Gemini models', rank: 0 };
    } else if (prefix === '3p' || prefix === 'claude' || prefix === 'partner') {
      meta = { key: '3p', displayName: 'Claude and GPT models', description: 'Third-party partner models (Claude, GPT)', rank: 1 };
    } else {
      meta = { key: prefix, displayName: prefix, description: '', rank: 2 };
    }

    if (!grouped.has(meta.key)) {
      grouped.set(meta.key, { ...meta, buckets: [] });
    }
    grouped.get(meta.key).buckets.push({
      window: win,
      displayName: win === '5h' ? '5 Hours' : 'Weekly',
      remainingFraction: frac,
      resetTime,
    });
  }

  const ordered = [...grouped.values()].sort((a, b) => a.rank - b.rank || a.displayName.localeCompare(b.displayName));
  return normalizeGroups(ordered);
}

export function formatGroupTitle(raw) {
  const s = String(raw || '').trim();
  if (/^gemini\b/i.test(s)) return 'Gemini';
  if (/^claude\b/i.test(s)) return 'Claude';
  if (/^codex\b/i.test(s) || /^openai\b/i.test(s)) return 'Codex';
  return s || 'Model';
}

export function matchQuotaPool(groups, modelText = '') {
  if (!Array.isArray(groups) || groups.length === 0) {
    return { group: null, pct5h: null, pctWeekly: null, frac5h: null, fracWeekly: null };
  }
  const text = String(modelText || '').toLowerCase();
  const findBy = re => groups.find(g => {
    const title = formatGroupTitle(g.displayName).toLowerCase();
    const desc = String(g.description || '').toLowerCase();
    return re.test(title) || re.test(String(g.displayName || '').toLowerCase()) || re.test(desc);
  });

  let matched = null;
  if (/claude|opus|sonnet|haiku/.test(text)) matched = findBy(/claude/);
  else if (/gpt|codex|o1|o3|o4/.test(text)) matched = findBy(/codex|gpt|openai/) || findBy(/claude/);
  else if (/gemini|neon|hydrogen|carbon|argon|orchestrator|flash|pro/.test(text)) matched = findBy(/gemini/);
  matched ||= groups[0];

  const b5h = matched.buckets.find(b => b.window === '5h');
  const bWk = matched.buckets.find(b => b.window === 'weekly');
  const pct = b => (b && Number.isFinite(b.remainingFraction) ? Math.round(b.remainingFraction * 100) : null);

  return {
    group: matched,
    pct5h: pct(b5h),
    pctWeekly: pct(bWk),
    frac5h: b5h?.remainingFraction ?? null,
    fracWeekly: bWk?.remainingFraction ?? null,
  };
}

export function toT3HttpQuotaResponse(groups) {
  const accounts = (groups || []).map(g => {
    const idSlug = formatGroupTitle(g.displayName).toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return {
      id: `t3-capsule-${idSlug}`,
      label: formatGroupTitle(g.displayName),
      windows: (g.buckets || []).map(b => ({
        id: `${idSlug}-${b.window}`,
        kind: b.window === '5h' ? 'fiveHour' : 'weekly',
        label: b.window === '5h' ? '5 Hours' : 'Weekly',
        usedPercent: Math.max(0, Math.min(100, Math.round((1 - (b.remainingFraction || 0)) * 100))),
        resetsAt: b.resetTime || null,
      })),
    };
  });
  return { version: 1, accounts };
}

const ANTIGRAVITY_FIBER_QUOTA_EXPR = `(async () => {
  const btn = document.querySelector('button[data-testid="model-selector-trigger"]') || document.querySelector('textarea, [contenteditable="true"], main button, button');
  const key = btn && Object.keys(btn).find(k => k.startsWith('__reactFiber$'));
  let client = null;
  for (let f = key && btn[key], d = 0; f && !client && d < 120; f = f.return, d++) {
    const cands = [f.memoizedProps?.value, f.memoizedProps];
    for (let dep = f.dependencies?.firstContext; dep; dep = dep.next) cands.push(dep.memoizedValue);
    client = cands.find(v => typeof v?.retrieveUserQuotaSummary === 'function');
  }
  if (!client) return null;
  const quotaPromise = Promise.race([
    client.retrieveUserQuotaSummary(),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
  ]);
  const statusPromise = typeof client.getUserStatus === 'function'
    ? Promise.race([client.getUserStatus(), new Promise(r => setTimeout(() => r(null), 2500))]).catch(() => null)
    : Promise.resolve(null);
  const [reply, statusReply] = await Promise.all([quotaPromise, statusPromise]);
  const groups = reply?.response?.groups ?? reply?.groups;
  if (!Array.isArray(groups)) return null;
  const email = String(statusReply?.response?.userStatus?.email ?? statusReply?.userStatus?.email ?? '').trim().toLowerCase();
  const normalized = groups.flatMap(g => {
    const buckets = (g.buckets || []).flatMap(b => {
      if (!['5h', 'weekly'].includes(b.window)) return [];
      const frac = b.remaining?.case === 'remainingFraction' ? b.remaining.value : b.remainingFraction;
      if (!Number.isFinite(frac) || frac < 0 || frac > 1) return [];
      const sec = Number(b.resetTime?.seconds);
      const ms = typeof b.resetTime === 'string' ? Date.parse(b.resetTime) : sec * 1000;
      return [{
        window: b.window,
        displayName: b.displayName || b.window,
        remainingFraction: frac,
        resetTime: ms > 0 && ms < 4e12 ? new Date(ms).toISOString() : undefined,
      }];
    });
    return buckets.length ? [{ displayName: g.displayName || 'Model', description: g.description || '', buckets }] : [];
  });
  return normalized.length ? { email, groups: normalized } : null;
})()`;

async function cdpEval(wsUrl, expression) {
  const ws = new WebSocket(wsUrl);
  let nextId = 1;
  const pending = new Map();
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('ws connect timeout')), 2500);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('ws error')); };
    });
    ws.onmessage = ev => {
      try {
        const msg = JSON.parse(ev.data);
        const cb = pending.get(msg.id);
        if (cb) { pending.delete(msg.id); cb(msg); }
      } catch {}
    };
    const call = (method, params) => new Promise((resolve, reject) => {
      const id = nextId++;
      const timer = setTimeout(() => { pending.delete(id); reject(new Error(method + ' timeout')); }, 6000);
      pending.set(id, msg => {
        clearTimeout(timer);
        if (msg.error) reject(new Error(msg.error.message || method + ' failed'));
        else resolve(msg.result);
      });
      ws.send(JSON.stringify({ id, method, params }));
    });
    const res = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    return res?.result?.value ?? null;
  } finally {
    for (const cb of pending.values()) cb({ error: { message: 'closed' } });
    pending.clear();
    try { ws.close(); } catch {}
  }
}

export async function fetchAntigravityCdpQuotaDetailed(portFile = resolveAntigravityDevToolsPortFile()) {
  let port = '';
  try {
    port = readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
  } catch {
    return { status: 'missing-port', emailHash: '', groups: null };
  }
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) {
    return { status: 'missing-port', emailHash: '', groups: null };
  }
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { status: 'unreachable', emailHash: '', groups: null };
    const targets = await res.json();
    const pages = (Array.isArray(targets) ? targets : []).filter(t =>
      t?.type === 'page' &&
      typeof t.webSocketDebuggerUrl === 'string' &&
      t.url && !t.url.startsWith('devtools://') && !t.url.startsWith('chrome-extension://')
    );
    for (const page of pages) {
      const payload = await cdpEval(page.webSocketDebuggerUrl, ANTIGRAVITY_FIBER_QUOTA_EXPR).catch(() => null);
      if (payload && Array.isArray(payload.groups) && payload.groups.length > 0) {
        const groups = normalizeGroups(payload.groups);
        if (groups.length > 0) {
          return { status: 'ok', emailHash: emailHashOf(payload.email), groups };
        }
      } else if (Array.isArray(payload) && payload.length > 0) {
        const groups = normalizeGroups(payload);
        if (groups.length > 0) return { status: 'ok', emailHash: '', groups };
      }
    }
    return { status: 'no-data', emailHash: '', groups: null };
  } catch {
    return { status: 'unreachable', emailHash: '', groups: null };
  }
}

export async function fetchAntigravityCdpQuota(portFile = resolveAntigravityDevToolsPortFile()) {
  const res = await fetchAntigravityCdpQuotaDetailed(portFile);
  return res.groups;
}

export function buildCleanAgyCliEnv(env = process.env) {
  const clean = {};
  for (const [k, v] of Object.entries(env || {})) {
    if (/^(SSH_|AGY_ACP_|ANTIGRAVITY_|GEMINI_HOME)/i.test(k)) continue;
    clean[k] = v;
  }
  const nodeDir = dirname(process.execPath);
  const pathKey = Object.keys(clean).find(k => k.toLowerCase() === 'path') || 'PATH';
  const curPath = String(clean[pathKey] || '');
  const parts = curPath ? curPath.split(delimiter) : [];
  const norm = p => (process.platform === 'win32' ? p.toLowerCase() : p);
  if (!parts.some(p => norm(p) === norm(nodeDir))) {
    clean[pathKey] = curPath ? `${nodeDir}${delimiter}${curPath}` : nodeDir;
  }
  return clean;
}

export async function fetchAgyCliQuotaDetailed(opts = {}) {
  const {
    agyBin = resolveAgyCliBinary(),
    bridgeScript = join(resolvePackageRoot(), 'scripts', 'agy-statusline-bridge.mjs'),
    timeoutMs = 12_000,
    settleAfterPlanMs = 500,
    settleWithoutPlanMs = 3000,
    env = process.env,
  } = opts;

  const nonce = randomBytes(12).toString('hex');
  const expectedPath = `/${nonce}`;
  let best = null;
  let sawAuthError = false;
  let spawnFailed = false;
  let settled = false;
  let server = null;
  let child = null;
  let hardTimer = null;
  let settleTimer = null;
  let noPlanTimer = null;

  return await new Promise(resolve => {
    const finish = result => {
      if (settled) return;
      settled = true;
      clearTimeout(hardTimer);
      clearTimeout(settleTimer);
      clearTimeout(noPlanTimer);
      try { child?.kill(); } catch {}
      try { server?.closeAllConnections?.(); } catch {}
      try { server?.close(); } catch {}
      resolve(result);
    };

    const failResult = () => ({
      status: sawAuthError ? 'cli-unauthenticated' : spawnFailed ? 'cli-unavailable' : 'cli-no-data',
      emailHash: '',
      groups: null,
    });

    server = createServer((req, res) => {
      if (req.method !== 'POST' || req.url !== expectedPath) {
        res.statusCode = 404;
        res.end();
        return;
      }
      let size = 0;
      const chunks = [];
      req.on('data', chunk => {
        size += chunk.length;
        if (size <= 262_144) chunks.push(chunk);
      });
      req.on('end', () => {
        res.statusCode = 200;
        res.end('ok');
        if (settled || size > 262_144) return;
        try {
          const payload = JSON.parse(Buffer.concat(chunks).toString('utf8'));
          const groups = normalizeFromAgyCliStatusLine(payload?.quota);
          if (groups.length > 0) {
            best = {
              status: 'ok',
              emailHash: emailHashOf(payload.email),
              planTier: String(payload.plan_tier || ''),
              groups,
            };
            if (best.planTier) {
              clearTimeout(noPlanTimer);
              noPlanTimer = null;
              clearTimeout(settleTimer);
              settleTimer = setTimeout(() => finish(best), settleAfterPlanMs);
            } else if (!noPlanTimer && !settleTimer) {
              noPlanTimer = setTimeout(() => finish(best), settleWithoutPlanMs);
            }
          }
        } catch {}
      });
    });

    server.on('error', () => {
      spawnFailed = true;
      finish(best || failResult());
    });

    server.listen(0, '127.0.0.1', () => {
      if (settled) return;
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      if (!port) {
        spawnFailed = true;
        finish(failResult());
        return;
      }
      const url = `http://127.0.0.1:${port}${expectedPath}`;
      const hasSpace = /\s/.test(bridgeScript);
      // Avoid double quotes in statusLine.command: Windows agy CLI fails when quotes are present.
      const command = !hasSpace
        ? `node ${bridgeScript} ${url}`
        : process.platform === 'win32'
          ? `node ${basename(bridgeScript)} ${url}`
          : `node '${bridgeScript.replace(/'/g, "'\\''")}' ${url}`;
      const nullLog = process.platform === 'win32' ? 'NUL' : '/dev/null';
      const args = [
        '--log-file',
        nullLog,
        '--settings',
        JSON.stringify({ statusLine: { type: 'command', command, enabled: true } }),
      ];

      try {
        child = spawn(agyBin, args, {
          cwd: dirname(bridgeScript),
          env: buildCleanAgyCliEnv(env),
          stdio: ['pipe', 'ignore', 'pipe'],
          windowsHide: true,
        });
      } catch {
        spawnFailed = true;
        finish(failResult());
        return;
      }

      hardTimer = setTimeout(() => finish(best || failResult()), timeoutMs);

      child.on('error', () => {
        spawnFailed = true;
        finish(best || failResult());
      });

      child.stderr?.on('data', chunk => {
        if (/Authentication required|Please sign in/i.test(chunk.toString('utf8'))) {
          sawAuthError = true;
          finish({ status: 'cli-unauthenticated', emailHash: '', groups: null });
        }
      });

      child.on('close', () => {
        setTimeout(() => finish(best || failResult()), 100);
      });

      try {
        child.stdin?.end();
      } catch {}
    });
  });
}

function cloneGroups(groups) {
  return (groups || []).map(g => ({
    displayName: g.displayName,
    description: g.description || '',
    buckets: (g.buckets || []).map(b => ({ ...b })),
  }));
}

export function createQuotaProvider(
  config,
  antigravityPortFile = resolveAntigravityDevToolsPortFile(),
  cacheFile = join(resolvePackageRoot(), '.quota-cache.json'),
  nowFn = Date.now,
  deps = {}
) {
  const managed = deps.managed === true;
  const maxStaleMs = Math.max(60, Number(config.quotaStaleLimitSec) || 180) * 1000;
  const cliIntervalMs = Math.max(30, Number(config.agyCliQuotaIntervalSec) || 60) * 1000;
  const fetchCdp = deps.fetchCdp || fetchAntigravityCdpQuotaDetailed;
  const fetchCli = deps.fetchCli || fetchAgyCliQuotaDetailed;

  const entries = new Map();
  try {
    const raw = JSON.parse(readFileSync(cacheFile, 'utf8'));
    if (raw?.version === 2 && raw.entries && typeof raw.entries === 'object') {
      for (const [key, item] of Object.entries(raw.entries)) {
        const groups = normalizeGroups(item?.groups);
        const at = Number(item?.at) || 0;
        if (groups.length > 0 && at > 0) {
          entries.set(key, {
            groups,
            at,
            source: String(item?.source || (key.startsWith('cli:') ? 'agy-cli-statusline' : 'antigravity-cdp')),
            emailHash: String(item?.emailHash || ''),
          });
        }
      }
    }
  } catch {}

  let lastFetchMs = 0;
  let lastCliFetchMs = 0;
  let lastCliStatus = 'init';
  let cliAuthBackoffUntilMs = 0;
  let inFlight = null;
  let lastCdpStatus = 'init';
  let lastActiveAccount = null;
  let lastResolved = {
    groups: [],
    source: 'none',
    at: 0,
    stale: false,
    paused: false,
    pausedUntil: 0,
    reason: '',
    expiredAt: 0,
    accountLabel: '',
    cooldownAccounts: [],
  };

  function persistEntries() {
    try {
      const obj = {};
      for (const [k, v] of entries) obj[k] = v;
      writeFileSync(cacheFile, JSON.stringify({ version: 2, entries: obj }), 'utf8');
    } catch {}
  }

  async function refresh(activeAccount = null, { forceCli = false } = {}) {
    const now = nowFn();
    let anySuccess = false;
    let rateLimited = false;

    if (config.quotaUrl) {
      try {
        const headers = { Accept: 'application/json' };
        if (config.quotaToken) headers.Authorization = `Bearer ${config.quotaToken}`;
        const res = await fetch(config.quotaUrl, { headers, signal: AbortSignal.timeout(4000) });
        if (res.ok) {
          const groups = normalizeFromHttp(await res.json());
          if (groups.length > 0) {
            entries.set('http', { groups, at: now, source: 'http', emailHash: '' });
            persistEntries();
            lastFetchMs = now;
            return { ok: true };
          }
        } else {
          let body = null;
          try { body = await res.json(); } catch {}
          if (classifyQuotaFailure({ status: res.status, body }) === 'rate_limited') {
            lastFetchMs = now;
            return { ok: false, kind: 'rate_limited' };
          }
        }
      } catch (err) {
        if (classifyQuotaFailure({ error: err }) === 'rate_limited') {
          rateLimited = true;
        }
        // Fall through to Antigravity bridge.
      }
    }

    let cdpRes = null;
    if (config.enableAntigravityCdpBridge !== false) {
      cdpRes = await fetchCdp(antigravityPortFile);
      lastCdpStatus = cdpRes.status;
      if (Array.isArray(cdpRes.groups) && cdpRes.groups.length > 0) {
        const key = cdpRes.emailHash ? `cdp:${cdpRes.emailHash}` : 'cdp:default';
        entries.set(key, {
          groups: cdpRes.groups,
          at: now,
          source: 'antigravity-cdp',
          emailHash: cdpRes.emailHash || '',
        });
        persistEntries();
        anySuccess = true;
      }
    }

    if (config.enableAgyCliQuotaBridge !== false) {
      const cdpSatisfied = Boolean(cdpRes?.groups?.length) &&
        (!activeAccount?.emailHash || cdpRes.emailHash === activeAccount.emailHash);
      const cliDue = forceCli || (now >= cliAuthBackoffUntilMs && (lastCliFetchMs === 0 || now - lastCliFetchMs >= cliIntervalMs));
      if (!cdpSatisfied && cliDue) {
        const cliRes = await fetchCli();
        const fetchedAt = nowFn();
        lastCliFetchMs = fetchedAt;
        lastCliStatus = cliRes?.status || 'cli-no-data';
        if (lastCliStatus === 'cli-unauthenticated') {
          cliAuthBackoffUntilMs = fetchedAt + 5 * 60_000;
        }
        if (Array.isArray(cliRes?.groups) && cliRes.groups.length > 0) {
          const key = cliRes.emailHash ? `cli:${cliRes.emailHash}` : 'cli:default';
          entries.set(key, {
            groups: cliRes.groups,
            at: fetchedAt,
            source: 'agy-cli-statusline',
            emailHash: cliRes.emailHash || '',
          });
          persistEntries();
          anySuccess = true;
        }
      } else if (!cdpSatisfied && !forceCli && lastCliFetchMs > 0 && now - lastCliFetchMs < cliIntervalMs) {
        for (const [k, v] of entries) {
          if (k.startsWith('cli:') && now - v.at < Math.max(cliIntervalMs + 30_000, maxStaleMs)) {
            if (!activeAccount?.emailHash || v.emailHash === activeAccount.emailHash) {
              anySuccess = true;
              break;
            }
          }
        }
      }
    }

    lastFetchMs = nowFn();
    if (anySuccess) return { ok: true };
    return { ok: false, kind: rateLimited ? 'rate_limited' : 'transient' };
  }

  const scheduler = createQuotaScheduler({
    fetcher: ({ reason, force }) => refresh(lastActiveAccount, { forceCli: force && reason === 'manual' }),
    initialActive: false,
    now: nowFn,
    ...(deps.schedulerOptions || {}),
  });

  return {
    async getQuota(context = null) {
      const opts = Array.isArray(context)
        ? { nativeAccounts: context }
        : (context && typeof context === 'object' ? context : {});
      const {
        nativeAccounts = null,
        activeAccount = null,
        activeDriver = '',
        antigravityInstanceCount = 0,
        exhaustions = [],
      } = opts;

      lastActiveAccount = activeAccount;
      const now = nowFn();
      if (managed) {
        const st = scheduler.getState();
        if (lastFetchMs === 0 && !st.paused && !st.inFlight) {
          await scheduler.refreshNow({ reason: 'init', force: true });
        }
      } else if (now - lastFetchMs >= QUOTA_CACHE_TTL_MS && !inFlight) {
        inFlight = refresh(activeAccount).finally(() => { inFlight = null; });
        const hasAnyFresh = [...entries.values()].some(e => now - e.at < maxStaleMs);
        if (!hasAnyFresh || lastFetchMs === 0) await inFlight;
      }

      let groups = [];
      let source = 'none';
      let at = 0;
      let stale = false;
      let reason = '';
      let expiredAt = 0;

      const allowCdp = config.enableAntigravityCdpBridge !== false;
      const allowCli = config.enableAgyCliQuotaBridge !== false;

      const httpEntry = config.quotaUrl ? entries.get('http') : null;
      if (httpEntry && now - httpEntry.at < maxStaleMs) {
        groups = cloneGroups(httpEntry.groups);
        source = 'http';
        at = httpEntry.at;
        stale = now - httpEntry.at >= FRESH_MS;
      } else if ((allowCdp || allowCli) && (!activeDriver || activeDriver === 'antigravity')) {
        const bridgeEntries = [...entries.entries()]
          .filter(([k]) => (allowCdp && k.startsWith('cdp:')) || (allowCli && k.startsWith('cli:')))
          .map(([, v]) => v);
        const pickNewest = list => list.reduce((best, cur) => (!best || cur.at > best.at ? cur : best), null);
        let matched = null;

        if (activeAccount?.emailHash) {
          matched = pickNewest(bridgeEntries.filter(e => e.emailHash === activeAccount.emailHash));
          if (!matched) {
            const hasDifferentFresh = bridgeEntries.some(
              e => e.emailHash && e.emailHash !== activeAccount.emailHash && now - e.at < maxStaleMs
            );
            if (hasDifferentFresh) reason = 'account-mismatch';
            else if (allowCli && lastCliStatus === 'cli-unauthenticated') reason = 'cli-unauthenticated';
            else reason = lastCdpStatus === 'missing-port' && !allowCli ? 'cdp-missing-port' : 'cdp-offline';
          }
        } else if (antigravityInstanceCount <= 1) {
          const defaults = bridgeEntries.filter(e => !e.emailHash);
          const distinctHashes = new Set(bridgeEntries.map(e => e.emailHash).filter(Boolean));
          matched = pickNewest(defaults) || (distinctHashes.size <= 1 ? pickNewest(bridgeEntries) : null);
          if (!matched) {
            if (allowCli && lastCliStatus === 'cli-unauthenticated') reason = 'cli-unauthenticated';
            else reason = lastCdpStatus === 'missing-port' && !allowCli ? 'cdp-missing-port' : 'cdp-offline';
          }
        } else {
          if (allowCli && lastCliStatus === 'cli-unauthenticated') reason = 'cli-unauthenticated';
          else reason = lastCdpStatus === 'missing-port' && !allowCli ? 'cdp-missing-port' : 'account-mismatch';
        }

        if (matched) {
          if (now - matched.at < maxStaleMs) {
            groups = cloneGroups(matched.groups);
            source = matched.source || 'antigravity-cdp';
            at = matched.at;
            const freshWindow = matched.source === 'agy-cli-statusline'
              ? Math.max(FRESH_MS, cliIntervalMs + 30_000)
              : FRESH_MS;
            stale = now - matched.at >= freshWindow;
          } else {
            expiredAt = matched.at;
            if (allowCli && lastCliStatus === 'cli-unauthenticated') reason = 'cli-unauthenticated';
            else reason = lastCdpStatus === 'missing-port' && !allowCli ? 'cdp-missing-port' : 'cdp-stale-expired';
          }
        }
      }

      if (groups.length === 0 && Array.isArray(nativeAccounts) && nativeAccounts.length > 0) {
        const filteredNative = nativeAccounts.filter(acc => {
          if (!acc) return false;
          if (activeDriver === 'antigravity' && activeAccount?.instanceId) {
            return !acc.instanceId || acc.instanceId === activeAccount.instanceId;
          }
          if (activeAccount?.instanceId && acc.instanceId) {
            return acc.instanceId === activeAccount.instanceId;
          }
          return true;
        });
        const nativeGroups = normalizeFromT3Native(filteredNative);
        if (nativeGroups.length > 0) {
          groups = nativeGroups;
          source = 't3-native';
          at = now;
          stale = false;
          reason = '';
        }
      }

      const activeEx = (Array.isArray(exhaustions) ? exhaustions : []).filter(ex => {
        const ms = Date.parse(ex?.resetTime || '');
        return Number.isFinite(ms) && ms > now;
      });
      const activeId = activeAccount?.instanceId || '';
      const ownExhaustions = activeId ? activeEx.filter(ex => ex.instanceId === activeId) : [];
      const otherExhaustions = activeEx.filter(ex => !activeId || ex.instanceId !== activeId);

      for (const ex of ownExhaustions) {
        let grp = groups.find(g => formatGroupTitle(g.displayName) === ex.pool);
        if (!grp) {
          grp = { displayName: ex.pool, description: '', buckets: [] };
          groups.push(grp);
        }
        const idx = grp.buckets.findIndex(b => b.window === ex.window);
        const bucket = {
          window: ex.window,
          displayName: ex.window === '5h' ? '5 Hours' : 'Weekly',
          remainingFraction: 0,
          resetTime: ex.resetTime,
        };
        if (idx >= 0) grp.buckets[idx] = bucket;
        else grp.buckets.push(bucket);
        if (source === 'none') {
          source = 't3-statev2-error';
          stale = false;
          at = now;
        }
      }

      const cdMap = new Map();
      for (const ex of otherExhaustions) {
        const key = ex.instanceId || ex.displayName || 'other';
        if (!cdMap.has(key)) {
          cdMap.set(key, {
            instanceId: ex.instanceId || '',
            displayName: ex.displayName || ex.instanceId || 'Other',
            buckets: [],
          });
        }
        cdMap.get(key).buckets.push({
          pool: ex.pool,
          window: ex.window,
          remainingFraction: 0,
          resetTime: ex.resetTime,
        });
      }

      const schedState = scheduler.getState();
      const paused = Boolean(schedState.paused);
      if (paused && groups.length > 0) stale = true;

      lastResolved = {
        groups,
        source,
        at,
        stale,
        paused,
        pausedUntil: schedState.pausedUntil || 0,
        reason: groups.length > 0 ? '' : reason,
        expiredAt,
        accountLabel: activeAccount?.displayName || '',
        cooldownAccounts: [...cdMap.values()],
      };
      return lastResolved;
    },
    peekCached() {
      const schedState = scheduler.getState();
      return {
        ...lastResolved,
        paused: Boolean(schedState.paused),
        pausedUntil: schedState.pausedUntil || 0,
      };
    },
    setActive(active) {
      scheduler.setActive(active);
    },
    notifyCompletion() {
      scheduler.notifyCompletion();
    },
    requestManualRefresh() {
      if (managed) {
        scheduler.requestManualRefresh();
      } else {
        void refresh(lastActiveAccount, { forceCli: true });
      }
    },
    getSchedulerState() {
      return scheduler.getState();
    },
    dispose() {
      scheduler.dispose();
    },
  };
}
