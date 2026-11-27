import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { resolveAntigravityDevToolsPortFile, resolvePackageRoot } from './paths.mjs';

const QUOTA_CACHE_TTL_MS = 15_000;
const STALE_LIMIT_MS = 120_000;
const DISK_CACHE_LIMIT_MS = 6 * 3600_000;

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
  const btn = document.querySelector('button[data-testid="model-selector-trigger"]');
  const key = btn && Object.keys(btn).find(k => k.startsWith('__reactFiber$'));
  let client = null;
  for (let f = key && btn[key], d = 0; f && !client && d < 120; f = f.return, d++) {
    const cands = [f.memoizedProps?.value, f.memoizedProps];
    for (let dep = f.dependencies?.firstContext; dep; dep = dep.next) cands.push(dep.memoizedValue);
    client = cands.find(v => typeof v?.retrieveUserQuotaSummary === 'function');
  }
  if (!client) return null;
  const reply = await Promise.race([
    client.retrieveUserQuotaSummary(),
    new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000)),
  ]);
  const groups = reply?.response?.groups ?? reply?.groups;
  if (!Array.isArray(groups)) return null;
  return groups.flatMap(g => {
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

export async function fetchAntigravityCdpQuota(portFile = resolveAntigravityDevToolsPortFile()) {
  let port = '';
  try {
    port = readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
  } catch {
    return null;
  }
  if (!/^\d{1,5}$/.test(port) || Number(port) < 1 || Number(port) > 65535) return null;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return null;
    const targets = await res.json();
    const pages = (Array.isArray(targets) ? targets : []).filter(t =>
      t?.type === 'page' &&
      typeof t.webSocketDebuggerUrl === 'string' &&
      t.url && !t.url.startsWith('devtools://') && !t.url.startsWith('chrome-extension://')
    );
    for (const page of pages) {
      const groups = await cdpEval(page.webSocketDebuggerUrl, ANTIGRAVITY_FIBER_QUOTA_EXPR).catch(() => null);
      if (Array.isArray(groups) && groups.length > 0) return normalizeGroups(groups);
    }
    return null;
  } catch {
    return null;
  }
}

export function createQuotaProvider(
  config,
  antigravityPortFile = resolveAntigravityDevToolsPortFile(),
  cacheFile = join(resolvePackageRoot(), '.quota-cache.json')
) {
  let cached = (() => {
    try {
      const raw = JSON.parse(readFileSync(cacheFile, 'utf8'));
      const groups = normalizeGroups(raw?.groups);
      const at = Number(raw?.at) || 0;
      if (groups.length > 0 && at > 0 && Date.now() - at < DISK_CACHE_LIMIT_MS) {
        return { groups, at, source: String(raw?.source || 'disk-cache') };
      }
    } catch {}
    return null;
  })();
  let lastFetchMs = 0;
  let inFlight = null;

  function saveCache(next) {
    cached = next;
    try {
      writeFileSync(cacheFile, JSON.stringify(next), 'utf8');
    } catch {}
  }

  async function refresh() {
    const now = Date.now();
    if (config.quotaUrl) {
      try {
        const headers = { Accept: 'application/json' };
        if (config.quotaToken) headers.Authorization = `Bearer ${config.quotaToken}`;
        const res = await fetch(config.quotaUrl, { headers, signal: AbortSignal.timeout(4000) });
        if (res.ok) {
          const groups = normalizeFromHttp(await res.json());
          if (groups.length > 0) {
            saveCache({ groups, at: now, source: 'http' });
            lastFetchMs = now;
            return;
          }
        }
      } catch {
        // Fall through to Antigravity bridge.
      }
    }

    if (config.enableAntigravityCdpBridge !== false) {
      const groups = await fetchAntigravityCdpQuota(antigravityPortFile);
      if (Array.isArray(groups) && groups.length > 0) {
        saveCache({ groups, at: now, source: 'antigravity-cdp' });
        lastFetchMs = now;
        return;
      }
    }
    lastFetchMs = now;
  }

  return {
    async getQuota(nativeAccounts = null) {
      const now = Date.now();
      if (now - lastFetchMs >= QUOTA_CACHE_TTL_MS && !inFlight) {
        inFlight = refresh().finally(() => { inFlight = null; });
        if (!cached) await inFlight;
      }
      if (cached && now - cached.at < STALE_LIMIT_MS) {
        return {
          groups: cached.groups,
          source: cached.source,
          at: cached.at,
          stale: now - cached.at >= 30_000,
        };
      }
      const nativeGroups = normalizeFromT3Native(nativeAccounts);
      if (nativeGroups.length > 0) {
        return { groups: nativeGroups, source: 't3-native', at: now, stale: false };
      }
      if (cached && now - cached.at < DISK_CACHE_LIMIT_MS) {
        return {
          groups: cached.groups,
          source: cached.source,
          at: cached.at,
          stale: true,
        };
      }
      return { groups: [], source: 'none', at: 0, stale: false };
    },
    peekCached() {
      return cached;
    },
  };
}
