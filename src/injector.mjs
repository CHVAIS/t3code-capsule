import { execFile, execFileSync, spawn } from 'node:child_process';
import {
  appendFileSync,
  closeSync,
  existsSync,
  openSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { uptime } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { pathToFileURL } from 'node:url';
import { buildRuntimeBundle, createNodePresentation, THEME_ACCENTS } from './capsule_ui.mjs';
import { createBubbleColorStore } from './bubble_colors.mjs';
import { createDesktopPet } from './desktop_pet.mjs';
import { runDoctor } from './doctor.mjs';
import { buildPetView, createPetImageStore, PET_STATES, petSignature } from './input_pet.mjs';
import { buildLaunchView, createWallpaperStore, launchSignature } from './launch_panel.mjs';
import {
  loadConfig,
  resolveAntigravityDevToolsPortFile,
  resolveCapsuleDataDir,
  resolvePackageRoot,
  resolveT3AsarPath,
  resolveT3DevToolsPortFile,
  resolveT3StateDbPath,
  resolveT3UserDataDir,
  resolveT3WindowsExecutable,
  resolveUsageDirectories,
  saveConfig,
} from './paths.mjs';
import { createQuotaProvider, toT3HttpQuotaResponse } from './quota.mjs';
import { readAsarPackageVersion, resolveT3SqliteTables } from './t3_adapter.mjs';
import { getAntigravityDbHealth, inspectThread, readConversationUsage, readT3FallbackUsage, readThreadTimeline } from './telemetry.mjs';
import { createUsageHistory } from './usage_history.mjs';

const SAFE_UI_PATCH_KEYS = new Set([
  'language', 'settingsLanguage', 'fontFamily', 'customLatinFont', 'customCjkFont', 'customFont',
  'panelLayout', 'density', 'panelAnimation', 'panelShadow', 'hoverModelMenu',
  'quotaIndicator', 'cacheIndicator', 'labelCase', 'resetFormat',
  'contextLayout', 'turnLayout', 'contextMarker', 'turnMarker',
  'showContextBreakdown', 'columnLabel', 'columnValue', 'columnPercent', 'columnOrder',
  'highlightActiveModel', 'hideUnavailableQuota',
  'showCacheInFooter', 'showCacheHitInFooter', 'cacheHitDecimal',
  'showSpeed', 'speedEffects', 'speedAnimation',
  'showCacheWarnings', 'cacheWarnMin', 'cacheColdMin',
  'showContextWarnings', 'contextWarnPct', 'contextCriticalPct',
  'showRequestErrors', 'showQueueWarnings', 'queueWarnSec',
  'autoCompactEnabled', 'autoCompactThresholdPct', 'autoCompactThresholdK',
  'showRightSidebar', 'rightSidebarWidth', 'showSideChatCapsules', 'showTimeline', 'showWeeklyInCompact',
  'showRequestMetrics', 'showAvgTps', 'showTurnMetrics', 'showCompactionCount', 'showConversationUsage',
  'showUsageActivity', 'showModelUsage', 'usageTooltipDelay', 'usageScope',
  'themeColor', 'customBubbleColorEnabled', 'showModelDots',
  'modelEffortPicker', 'hideModelTags', 'hideDefaultEffort', 'customizeModelList', 'hiddenModels', 'showEffortBar',
  'effortTheme', 'geminiTheme', 'claudeTheme', 'codexTheme',
  'orchestratorMode', 'orchestrator3dStyle', 'orchestratorIcon',
  'effortMotion', 'effortTicks', 'theme', 'motion', 'ticks',
  'launchPanel', 'launchLayout', 'launchArrangement', 'launchStyle', 'launchHeaderStyle', 'launchImageEdge',
  'launchWallpaper', 'launchShowQuota', 'launchShowUsage', 'launchShowHeatmap', 'launchShowModels',
  'launchModelsStyle', 'launchPanelWidth', 'launchPanelHeight', 'launchInfoWidth', 'launchFocusX', 'launchFocusY', 'launchImageZoom', 'launchGreeting',
  'inputPet', 'inputPetKind', 'inputPetSize', 'inputPetImages', 'showDesktopPet',
]);

export function sanitizePublicSettings(config = {}) {
  const copy = { ...config };
  delete copy.quotaToken;
  return copy;
}

export function filterUiSettingsPatch(patch = {}) {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) return {};
  const out = {};
  for (const key of SAFE_UI_PATCH_KEYS) {
    if (key in patch) out[key] = patch[key];
  }
  return out;
}

class CdpPageClient {
  constructor(target) {
    this.target = target;
    this.ws = null;
    this.pending = new Map();
    this.nextId = 1;
    this.lastPayload = '';
    this.lastUsageSig = '';
    this.lastBubbleSig = '';
    this.lastTimelineSig = '';
    this.lastManualQuotaRefreshSeq = 0;
    this.closed = false;
  }

  async connect() {
    const ws = new WebSocket(this.target.webSocketDebuggerUrl);
    this.ws = ws;
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('ws connect timeout')), 3000);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('ws error')); };
    });
    ws.onmessage = ev => {
      try {
        const msg = JSON.parse(ev.data);
        const cb = this.pending.get(msg.id);
        if (cb) {
          this.pending.delete(msg.id);
          cb(msg);
        }
      } catch {}
    };
    ws.onclose = ws.onerror = () => this.close();
  }

  call(method, params = {}, timeoutMs = 3000) {
    if (this.closed || this.ws?.readyState !== 1) return Promise.resolve(undefined);
    const id = this.nextId++;
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.pending.delete(id); resolve(undefined); }, timeoutMs);
      this.pending.set(id, msg => { clearTimeout(timer); resolve(msg?.result); });
      try {
        this.ws.send(JSON.stringify({ id, method, params }));
      } catch {
        clearTimeout(timer);
        this.pending.delete(id);
        resolve(undefined);
      }
    });
  }

  async evalValue(expression) {
    const res = await this.call('Runtime.evaluate', { expression, returnByValue: true });
    return res?.result?.value;
  }

  async evalAsyncValue(expression, timeoutMs = 6000) {
    const res = await this.call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true }, timeoutMs);
    return res?.result?.value;
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const cb of this.pending.values()) cb(undefined);
    this.pending.clear();
    try { this.ws?.close(); } catch {}
  }
}

function readJsonBody(req, limitBytes = 32_768) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', chunk => {
      size += chunk.length;
      if (size > limitBytes) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8').trim();
        resolve(text ? JSON.parse(text) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

function defaultIsPidAlive(targetPid) {
  if (!Number.isInteger(targetPid) || targetPid <= 0) return false;
  try {
    process.kill(targetPid, 0);
    return true;
  } catch (err) {
    return err?.code === 'EPERM';
  }
}

/**
 * Acquires an exclusive process lockfile using O_CREAT|O_EXCL ('wx'),
 * automatically reclaiming locks left behind by dead PIDs or prior OS boots.
 */
export function acquireSingleInstanceLock(lockPath, opts = {}) {
  const {
    pid = process.pid,
    nowMs = () => Date.now(),
    uptimeSec = () => uptime(),
    isPidAlive = defaultIsPidAlive,
  } = opts;

  const release = () => {
    try {
      const raw = JSON.parse(readFileSync(lockPath, 'utf8'));
      if (Number(raw?.pid) === pid) {
        unlinkSync(lockPath);
      }
    } catch {}
  };

  for (let attempt = 0; attempt < 2; attempt++) {
    const now = Number(nowMs()) || Date.now();
    let fd = null;
    try {
      fd = openSync(lockPath, 'wx');
      const payload = JSON.stringify({
        pid,
        startedAt: new Date(now).toISOString(),
        startedAtMs: now,
      }) + '\n';
      writeFileSync(fd, payload, 'utf8');
      closeSync(fd);
      fd = null;
      return { acquired: true, existingPid: null, release };
    } catch (err) {
      if (fd !== null) {
        try { closeSync(fd); } catch {}
        fd = null;
      }
      if (err?.code !== 'EEXIST') {
        // Fail-open on unexpected FS errors so the sidecar still runs.
        return { acquired: true, existingPid: null, release: () => {} };
      }

      let existingPid = 0;
      let startedAtMs = 0;
      try {
        const raw = JSON.parse(readFileSync(lockPath, 'utf8'));
        existingPid = Number(raw?.pid);
        startedAtMs = Number(raw?.startedAtMs) || 0;
      } catch {}

      const bootMs = now - Math.floor(Math.max(0, Number(uptimeSec()) || 0) * 1000);
      const staleByPid = !Number.isInteger(existingPid) || existingPid <= 0 || !isPidAlive(existingPid);
      const staleByBoot = startedAtMs > 0 && startedAtMs < bootMs - 60_000;
      if (staleByPid || staleByBoot) {
        try { unlinkSync(lockPath); } catch {}
        continue;
      }
      return { acquired: false, existingPid, release: () => {} };
    }
  }

  return { acquired: true, existingPid: null, release: () => {} };
}

export function startHttpBridge({
  port = 47831,
  getStatus,
  getQuota,
  onQuotaRefresh = null,
  getSettings = () => ({}),
  saveSettings = null,
  getUsage = null,
  getDoctor = null,
  onLaunchWallpaper = null,
  onPetImage = null,
  getBubbleColors = null,
  onBubbleColors = null,
}) {
  if (port === null || port === undefined || port === false || port < 0) return null;
  const server = createServer(async (req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    res.setHeader('Cache-Control', 'no-store');

    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    if (url.pathname === '/health') {
      res.end(JSON.stringify({ ok: true, pid: process.pid, ...getStatus() }));
      return;
    }
    if (url.pathname === '/t3-quota.json') {
      const cached = getQuota();
      res.end(JSON.stringify(toT3HttpQuotaResponse(cached?.groups || [])));
      return;
    }
    if (url.pathname === '/api/quota/refresh' && typeof onQuotaRefresh === 'function') {
      if (req.method === 'POST') {
        try { onQuotaRefresh(); } catch {}
        res.end(JSON.stringify({ ok: true }));
        return;
      }
    }
    if (url.pathname === '/api/status') {
      res.end(JSON.stringify({
        status: getStatus(),
        quota: getQuota() || { groups: [] },
        settings: sanitizePublicSettings(getSettings()),
      }));
      return;
    }
    if (url.pathname === '/api/settings') {
      if (req.method === 'GET') {
        res.end(JSON.stringify(sanitizePublicSettings(getSettings())));
        return;
      }
      if (req.method === 'POST' && typeof saveSettings === 'function') {
        try {
          const body = await readJsonBody(req);
          const updated = saveSettings(filterUiSettingsPatch(body));
          res.end(JSON.stringify(sanitizePublicSettings(updated)));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: err.message || 'Bad request' }));
        }
        return;
      }
    }
    if (url.pathname === '/api/usage' && typeof getUsage === 'function') {
      try {
        let scope = url.searchParams.get('scope') || undefined;
        if (req.method === 'POST') {
          const body = await readJsonBody(req).catch(() => ({}));
          if (body?.scope) scope = body.scope;
        }
        const usage = await getUsage(scope);
        res.end(JSON.stringify(usage));
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: err.message || 'Usage error' }));
      }
      return;
    }
    if (url.pathname === '/api/launch-wallpaper' && typeof onLaunchWallpaper === 'function') {
      if (req.method === 'POST') {
        try {
          const body = await readJsonBody(req, 22 * 1024 * 1024);
          const result = await onLaunchWallpaper(body);
          if (result?.error) res.statusCode = 400;
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: err.message || 'size' }));
        }
        return;
      }
    }
    if (url.pathname === '/api/pet-image' && typeof onPetImage === 'function') {
      if (req.method === 'POST') {
        try {
          const body = await readJsonBody(req, 4 * 1024 * 1024);
          const result = await onPetImage(body);
          if (result?.error) res.statusCode = 400;
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: err.message || 'size' }));
        }
        return;
      }
    }
    if (url.pathname === '/api/bubble-colors') {
      if (req.method === 'GET' && typeof getBubbleColors === 'function') {
        const convId = url.searchParams.get('convId') || '';
        res.end(JSON.stringify(getBubbleColors(convId)));
        return;
      }
      if (req.method === 'POST' && typeof onBubbleColors === 'function') {
        try {
          const body = await readJsonBody(req, 64 * 1024);
          const result = onBubbleColors(body);
          res.end(JSON.stringify(result));
        } catch (err) {
          res.statusCode = 400;
          res.end(JSON.stringify({ error: err.message || 'Bad request' }));
        }
        return;
      }
    }
    if (url.pathname === '/api/doctor' && typeof getDoctor === 'function') {
      try {
        const report = await getDoctor();
        res.end(JSON.stringify(report));
      } catch (err) {
        res.statusCode = 500;
        res.end(JSON.stringify({ error: err.message || 'Doctor error' }));
      }
      return;
    }

    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found' }));
  });
  let retryTimer = null;
  let closedByUs = false;
  server.on('error', err => {
    console.warn(`[t3code-capsule] HTTP bridge skipped (${err.code || err.message})`);
    // A superseded/older instance may still hold the port for a moment during a
    // hot restart; keep retrying so the surviving instance regains the bridge.
    if (err.code === 'EADDRINUSE' && !closedByUs && !retryTimer) {
      retryTimer = setTimeout(() => {
        retryTimer = null;
        if (!closedByUs && !server.listening) server.listen(port, '127.0.0.1');
      }, 15_000);
      retryTimer.unref?.();
    }
  });
  const origClose = server.close.bind(server);
  server.close = cb => {
    closedByUs = true;
    if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
    return server.listening ? origClose(cb) : (cb?.(), server);
  };
  server.listen(port, '127.0.0.1');
  return server;
}

function readT3CdpPort(config, portFile) {
  if (config.t3CdpPort > 0) return String(config.t3CdpPort);
  try {
    const raw = readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
    return /^\d{1,5}$/.test(raw) ? raw : '';
  } catch {
    return '';
  }
}

async function listT3Pages(port) {
  if (!port) return { status: 'missing-port', pages: [] };
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { status: `http-${res.status}`, pages: [] };
    const targets = await res.json();
    const pages = (Array.isArray(targets) ? targets : []).filter(t =>
      t?.type === 'page' &&
      typeof t.id === 'string' &&
      typeof t.webSocketDebuggerUrl === 'string' &&
      typeof t.url === 'string' &&
      !t.url.startsWith('devtools://') &&
      !t.url.startsWith('chrome-extension://')
    );
    return { status: 'ok', pages };
  } catch {
    return { status: 'unreachable', pages: [] };
  }
}

export function createAutoCompactController({
  now = () => Date.now(),
  settleMs = 1500,
  cooldownMs = 60_000,
  recentWindowMs = 180_000,
} = {}) {
  const threads = new Map();

  function recordFor(threadId) {
    let rec = threads.get(threadId);
    if (!rec) {
      if (threads.size >= 64) {
        const oldest = threads.keys().next().value;
        threads.delete(oldest);
      }
      rec = {
        sawLiveTurn: false,
        lastContextTokens: 0,
        idleSinceMs: 0,
        lockedAtTokens: 0,
        lastTriggeredAtMs: 0,
      };
      threads.set(threadId, rec);
    }
    return rec;
  }

  return {
    evaluate({
      enabled,
      thresholdPct = 85,
      thresholdK = 0,
      threadId,
      contextTokens = 0,
      maxContextTokens = 0,
      isRunning = false,
      compactionRunning = false,
      compactedAwaitingNextTurn = false,
      canCompact = false,
      lastStepEpochMs = 0,
    }) {
      if (!threadId) return { shouldTrigger: false, status: 'no-thread', usedPctNum: 0 };
      const rec = recordFor(threadId);
      const nowMs = now();
      const ctx = Number(contextTokens) || 0;
      const maxCtx = Number(maxContextTokens) || 0;
      const hasMax = maxCtx > 0 && ctx > 0;
      const usedPctNum = hasMax ? Math.min(100, Math.round((ctx / maxCtx) * 100)) : 0;

      if (rec.lockedAtTokens > 0 && ctx > 0 && !compactedAwaitingNextTurn && ctx < rec.lockedAtTokens * 0.85) {
        rec.lockedAtTokens = 0;
      }

      if (isRunning || compactionRunning) {
        rec.sawLiveTurn = true;
      } else if (rec.lastContextTokens > 0 && ctx > rec.lastContextTokens) {
        rec.sawLiveTurn = true;
      } else if (lastStepEpochMs > 0 && (nowMs - lastStepEpochMs) <= recentWindowMs) {
        rec.sawLiveTurn = true;
      }
      if (ctx > 0) rec.lastContextTokens = ctx;

      if (!enabled) {
        rec.idleSinceMs = 0;
        return { shouldTrigger: false, status: 'disabled', usedPctNum };
      }
      if (compactionRunning) {
        rec.idleSinceMs = 0;
        return { shouldTrigger: false, status: 'compacting', usedPctNum };
      }
      if (compactedAwaitingNextTurn) {
        rec.idleSinceMs = 0;
        if (ctx > 0) rec.lockedAtTokens = Math.max(rec.lockedAtTokens, ctx);
        return { shouldTrigger: false, status: 'compacted', usedPctNum };
      }

      // Two thresholds, whichever is hit first: % of the model window, or an
      // absolute token budget (thresholdK * 1000; 0 = off). The absolute one
      // matters on 1M-window models where 85% would only fire at ~850k.
      const limit = Math.max(50, Math.min(95, Math.round(Number(thresholdPct) || 85)));
      const kTokens = Math.max(0, Math.round(Number(thresholdK) || 0)) * 1000;
      const overPct = hasMax && usedPctNum >= limit;
      const overAbs = kTokens > 0 && ctx >= kTokens;
      if (!overPct && !overAbs) {
        rec.idleSinceMs = 0;
        return { shouldTrigger: false, status: 'below-threshold', usedPctNum };
      }
      if (isRunning || !canCompact) {
        rec.idleSinceMs = 0;
        return { shouldTrigger: false, status: isRunning ? 'waiting-turn' : 'unavailable', usedPctNum };
      }
      if (rec.lockedAtTokens > 0) {
        return { shouldTrigger: false, status: 'locked-same-epoch', usedPctNum };
      }
      if (!rec.sawLiveTurn) {
        return { shouldTrigger: false, status: 'historical-idle', usedPctNum };
      }
      if (rec.lastTriggeredAtMs > 0 && (nowMs - rec.lastTriggeredAtMs) < cooldownMs) {
        return { shouldTrigger: false, status: 'cooldown', usedPctNum };
      }
      if (rec.idleSinceMs === 0) rec.idleSinceMs = nowMs;
      if ((nowMs - rec.idleSinceMs) < settleMs) {
        return { shouldTrigger: false, status: 'settling', usedPctNum };
      }
      return { shouldTrigger: true, status: 'trigger', usedPctNum };
    },
    markTriggered(threadId, contextTokens = 0) {
      if (!threadId) return;
      const rec = recordFor(threadId);
      rec.lockedAtTokens = Math.max(1, Number(contextTokens) || 1);
      rec.lastTriggeredAtMs = now();
      rec.idleSinceMs = 0;
    },
    markAttemptFailed(threadId) {
      if (!threadId) return;
      const rec = recordFor(threadId);
      rec.lastTriggeredAtMs = now();
      rec.idleSinceMs = 0;
    },
  };
}

// Flagless T3 Code is auto-restarted only within this window after it starts
// (and only when idle); after that we only log a hint, never close the window.
export const FLAGLESS_RESTART_WINDOW_MS = 60_000;
export const RESTART_COOLDOWN_MS = 10 * 60_000;
export const SHORTCUT_RECHECK_MS = 5 * 60_000;

// Fail-safe: any uncertainty (DB missing/locked/renamed schema) counts as "busy"
// so the flagless-relaunch path can never kill T3 Code in the middle of a task.
function hasActiveT3Runs(userDataDir) {
  const dbPath = resolveT3StateDbPath(userDataDir);
  if (!existsSync(dbPath)) return true;
  let db = null;
  try {
    db = new DatabaseSync(dbPath, { readOnly: true });
    const { tables, present } = resolveT3SqliteTables(db);
    if (!present.has(tables.runs)) return true;
    const row = db
      .prepare(
        `SELECT count(*) AS n FROM "${tables.runs}" WHERE status IN ('running','starting','preparing','queued','waiting')`
      )
      .get();
    return Number(row?.n || 0) > 0;
  } catch {
    return true;
  } finally {
    try { db?.close(); } catch {}
  }
}

export async function runInjector(argv = process.argv.slice(2)) {
  const ensureT3 = argv.includes('--ensure-t3');
  const relaunchIfNoCdp = ensureT3 || argv.includes('--relaunch-if-no-cdp');
  const rootDir = resolvePackageRoot();
  const lock = acquireSingleInstanceLock(join(rootDir, '.injector.lock'));
  if (!lock.acquired) {
    console.log(`[t3code-capsule] Already running (pid=${lock.existingPid}); exiting duplicate instance.`);
    return;
  }
  const releaseLock = () => lock.release();
  process.once('exit', releaseLock);

  let config = loadConfig(rootDir);
  const userDataDir = resolveT3UserDataDir();
  let t3PortFile = resolveT3DevToolsPortFile();
  const agyPortFile = resolveAntigravityDevToolsPortFile();
  const ownerTs = Date.now();
  const bundle = buildRuntimeBundle(ownerTs);
  const quotaProvider = createQuotaProvider(config, agyPortFile, undefined, Date.now, { managed: true });
  const autoCompact = createAutoCompactController();
  const threadTurnState = new Map();
  const clients = new Map();
  let activeNativeIds = [];
  const dataDir = resolveCapsuleDataDir(rootDir);
  const bubbleColorStore = createBubbleColorStore(join(dataDir, 'bubble-colors.json'));
  const wallpaperStore = createWallpaperStore(dataDir);
  const petImageStore = createPetImageStore(dataDir);
  const presentation = createNodePresentation();
  const desktopPetSupported = process.platform === 'win32';
  let latestPetContext = { conversationId: '', projectId: '' };
  const latestTurnSnapshots = new Map();
  const rememberTurnSnapshot = (id, snap) => {
    if (!id || !snap) return;
    if (latestTurnSnapshots.has(id)) latestTurnSnapshots.delete(id);
    latestTurnSnapshots.set(id, snap);
    if (latestTurnSnapshots.size > 32) {
      latestTurnSnapshots.delete(latestTurnSnapshots.keys().next().value);
    }
  };
  let lastLaunchUsageAt = 0;
  let launchUsageScope = '';
  let launchUsageInFlight = false;
  const desktopPet = desktopPetSupported
    ? createDesktopPet({
        getPrefs: () => config,
        getContext: () => latestPetContext,
        getTurn: id => latestTurnSnapshots.get(id) || inspectThread(id, userDataDir),
        newConversation: async message => {
          const first = [...clients.values()].find(c => !c.closed);
          if (!first) return '';
          return (await first.evalAsyncValue(`globalThis.__t3CapsuleDeck?.startNewChat?.(${JSON.stringify(message)})??''`)) || '';
        },
        openConversation: async id => {
          const first = [...clients.values()].find(c => !c.closed);
          if (!first) return false;
          return Boolean(await first.evalValue(`globalThis.__t3CapsuleDeck?.openThread?.(${JSON.stringify(id)})??false`));
        },
        disable: () => applySettingsPatch({ showDesktopPet: false }),
      })
    : null;
  const usageHistory = createUsageHistory({
    getDirectories: scope => resolveUsageDirectories(userDataDir, scope),
    readRequests: readConversationUsage,
    readExtraRequests: () => readT3FallbackUsage(userDataDir),
    getActiveIds: () => activeNativeIds,
  });

  let lastUsageReadAt = 0;
  let lastUsageScope = '';
  let lastNotice = '';
  let lastLaunchAttemptMs = 0;
  let lastShortcutCheckMs = 0;
  let shortcutRepairInFlight = false;
  let lastInstallSig = '';
  try {
    lastInstallSig = String(JSON.parse(readFileSync(join(rootDir, '.t3-install-state.json'), 'utf8'))?.signature || '');
  } catch {}
  let lastRestartMs = 0;
  let antigravityAutoLaunched = false;
  let pendingContractProbeVersion = '';
  let lastContractHealth = null;
  let lastSummary = { cdp: 'init', pages: 0, threadId: '', composers: 0, autoCompactEvents: 0, lastAutoCompact: null };

  function updateInstallStateFile(patch) {
    const statePath = join(rootDir, '.t3-install-state.json');
    let prev = {};
    try {
      const raw = JSON.parse(readFileSync(statePath, 'utf8'));
      if (raw && typeof raw === 'object' && !Array.isArray(raw)) prev = raw;
    } catch {}
    writeFileSync(statePath, JSON.stringify({ ...prev, ...patch }, null, 2) + '\n', 'utf8');
  }

  function applySettingsPatch(patch) {
    const safe = filterUiSettingsPatch(patch);
    if (!Object.keys(safe).length) return config;
    const prevScope = config.usageScope;
    config = saveConfig(safe, rootDir);
    if (config.usageScope !== prevScope) {
      lastUsageReadAt = 0;
    }
    for (const c of clients.values()) {
      c.lastPayload = '';
      c.lastBubbleSig = '';
      c.lastTimelineSig = '';
    }
    desktopPet?.sync();
    return config;
  }

  // Keeps every T3 Code entry point (Desktop / Start Menu / pinned TaskBar &
  // StartMenu .lnk) carrying --remote-debugging-port so the capsule always
  // follows T3 Code. Only .lnk files are touched (never the running app), it
  // runs asynchronously (never blocks tick()), and is idempotent: shortcuts
  // that already carry the flag are left untouched. Re-checks every 5 min and
  // immediately after a T3 Code update (installers often rewrite shortcuts).
  function maybeAutoRepairWindowsShortcuts() {
    if (process.platform !== 'win32' || shortcutRepairInFlight) return;
    const now = Date.now();
    const exe = resolveT3WindowsExecutable();
    const asarPath = exe ? resolveT3AsarPath('win32') : '';
    const t3Version = asarPath ? readAsarPackageVersion(asarPath) : '';
    const sig = exe ? `${exe.path}|${exe.size}|${Math.trunc(exe.mtimeMs)}|${t3Version}` : '';
    const updated = Boolean(sig && lastInstallSig && sig !== lastInstallSig);
    if (updated) pendingContractProbeVersion = t3Version || 'new-build';
    if (!updated && lastShortcutCheckMs > 0 && now - lastShortcutCheckMs < SHORTCUT_RECHECK_MS) return;
    lastShortcutCheckMs = now;
    if (sig) lastInstallSig = sig;

    const setupScript = join(rootDir, 'scripts', 'setup-windows.ps1');
    if (!existsSync(setupScript)) return;
    shortcutRepairInFlight = true;
    execFile(
      'powershell.exe',
      ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', setupScript, '-NoAutoStart'],
      { encoding: 'utf8', windowsHide: true, timeout: 15_000 },
      (err, stdout) => {
        shortcutRepairInFlight = false;
        if (err) {
          console.warn('[t3code-capsule] Shortcut auto-repair skipped:', err.message);
          return;
        }
        const fixed = String(stdout || '').split(/\r?\n/).filter(l => l.startsWith('[UPDATE]'));
        if (fixed.length) console.log(`[t3code-capsule] Restored --remote-debugging-port on ${fixed.length} T3 Code shortcut(s)${updated ? ` after update (${t3Version || 'new build'})` : ''}.`);
        try {
          updateInstallStateFile({
            signature: sig,
            t3Version,
            checkedAt: new Date().toISOString(),
            repaired: fixed.length,
          });
        } catch {}
      }
    );
  }

  function maybeEnsureWindowsT3() {
    if (!relaunchIfNoCdp || process.platform !== 'win32') return;
    const now = Date.now();
    if (now - lastLaunchAttemptMs < 25_000) return;
    const exe = resolveT3WindowsExecutable();
    if (!exe || !existsSync(exe.path)) return;
    const procBase = basename(exe.path, '.exe');
    try {
      const psInspect = `
        $p = Get-CimInstance Win32_Process -Filter "Name LIKE 'T3 Code%.exe'" |
             Where-Object { $_.Name -notmatch 'Uninstall|Setup|Update|Installer' -and $_.CommandLine -notlike '*--type=*' -and $_.CommandLine -notlike '*server.asar*' } |
             Select-Object -First 1
        if (Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^(T3[ -]?Code).*(Setup|Update|Installer)' }) { 'updating' }
        elseif (-not $p) { 'stopped' }
        elseif ($p.CommandLine -match '--remote-debugging-port=') { 'has-flag' }
        elseif (((Get-Date) - $p.CreationDate).TotalSeconds -gt ${Math.round(FLAGLESS_RESTART_WINDOW_MS / 1000)}) { 'flagless-old' }
        else { 'flagless' }
      `;
      const probe = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psInspect], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 10_000,
      }).trim().split(/\r?\n/).pop();

      if (probe === 'has-flag' || probe === 'updating') return;
      // Only restart a flagless T3 Code that was *just* launched (login autostart,
      // post-update self-relaunch) and is confirmed idle. A window the user has
      // been working in is never closed; we just log how to enable the capsule.
      const notice = msg => { if (lastNotice !== msg) { console.log(msg); lastNotice = msg; } };
      if (probe === 'flagless-old') {
        notice('[t3code-capsule] T3 Code is running without CDP; not restarting an in-use window. Reopen T3 Code from a patched shortcut to show the capsule.');
        lastLaunchAttemptMs = now;
        return;
      }
      if (probe === 'stopped' && !ensureT3) return;
      if (probe === 'flagless') {
        // At most one automatic restart per RESTART_COOLDOWN_MS so a relaunch
        // that somehow still lacks the flag can never cause a restart loop.
        if (lastRestartMs > 0 && now - lastRestartMs < RESTART_COOLDOWN_MS) {
          notice('[t3code-capsule] T3 Code was already restarted recently; skipping another automatic restart.');
          return;
        }
        if (hasActiveT3Runs(userDataDir)) {
          notice('[t3code-capsule] T3 Code started without CDP but a task is active; not restarting.');
          return;
        }
      }

      lastLaunchAttemptMs = now;
      let state = probe;
      if (probe === 'flagless') {
        lastRestartMs = now;
        const escapedProc = procBase.replace(/'/g, "''");
        const psStop = `
          Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'T3 Code*' -and $_.ProcessName -notmatch 'Uninstall|Setup|Update|Installer' } | ForEach-Object { try { $_.CloseMainWindow() | Out-Null } catch {} }
          Start-Sleep -Milliseconds 1500
          Get-Process -Name '${escapedProc}' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
          Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -like 'T3 Code*' -and $_.ProcessName -notmatch 'Uninstall|Setup|Update|Installer' } | Stop-Process -Force -ErrorAction SilentlyContinue
          Start-Sleep -Milliseconds 800
          'restarted'
        `;
        state = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psStop], {
          encoding: 'utf8',
          windowsHide: true,
          timeout: 10_000,
        }).trim().split(/\r?\n/).pop();
      }
      if (state === 'stopped' || state === 'restarted') {
        console.log(`[t3code-capsule] Launching ${exe.name} with --remote-debugging-port=0 (${state})...`);
        execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            `Start-Process -FilePath '${exe.path.replace(/'/g, "''")}' -ArgumentList '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1' -WindowStyle Normal`,
          ],
          { encoding: 'utf8', windowsHide: true, timeout: 10_000 }
        );
      }
    } catch (err) {
      console.warn('[t3code-capsule] Auto-launch skipped:', err.message);
    }
  }

  function maybeAutoLaunchAntigravity(quotaReason, activeDriver) {
    if (process.platform !== 'win32' || antigravityAutoLaunched) return;
    if (config.autoLaunchAntigravityForQuota !== true || config.enableAntigravityCdpBridge === false) return;
    if (activeDriver && activeDriver !== 'antigravity') return;
    if (!['cdp-offline', 'cdp-stale-expired', 'cdp-missing-port'].includes(quotaReason)) return;
    antigravityAutoLaunched = true;
    const exe = join(process.env.LOCALAPPDATA || '', 'Programs', 'antigravity', 'Antigravity.exe');
    if (!existsSync(exe)) return;
    try {
      const running = execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          "if (Get-Process 'Antigravity' -ErrorAction SilentlyContinue) { 'running' } else { 'stopped' }",
        ],
        { encoding: 'utf8', windowsHide: true, timeout: 5000 }
      ).trim().split(/\r?\n/).pop();
      if (running !== 'stopped') return;
      console.log('[t3code-capsule] Launching Antigravity Desktop minimized with --remote-debugging-port=0 for live quota...');
      execFileSync(
        'powershell.exe',
        [
          '-NoProfile',
          '-NonInteractive',
          '-Command',
          `Start-Process -FilePath '${exe.replace(/'/g, "''")}' -ArgumentList '--remote-debugging-port=0','--remote-debugging-address=127.0.0.1' -WindowStyle Minimized`,
        ],
        { encoding: 'utf8', windowsHide: true, timeout: 10_000 }
      );
    } catch (err) {
      console.warn('[t3code-capsule] Antigravity auto-launch skipped:', err.message);
    }
  }

  maybeAutoRepairWindowsShortcuts();

  const resolveActiveWallpaperId = (cfg = config) => {
    const wpId = cfg?.launchWallpaper;
    if (!wpId || wpId === 'none') return 'none';
    const entry = wallpaperStore.read(wpId);
    return entry?.id || 'none';
  };
  const publicSettingsPayload = (cfg = config) => sanitizePublicSettings({
    ...cfg,
    launchWallpaper: resolveActiveWallpaperId(cfg),
    inputPetImages: petImageStore.present(),
  });
  const invalidateClientPayloads = () => {
    for (const c of clients.values()) c.lastPayload = '';
  };
  const observeThreadTurnCompletion = (tid, telemetry) => {
    if (!tid || !telemetry) return;
    const running = Boolean(telemetry.isRunning || telemetry.turnSpeed?.hasActiveStep);
    const completedAtMs = Number(telemetry.speedCompletedAtMs || telemetry.turnSpeed?.completedAtMs || 0);
    const prev = threadTurnState.get(tid);
    if (prev && ((prev.running && !running) || (!running && completedAtMs > prev.completedAtMs))) {
      quotaProvider.notifyCompletion();
    }
    if (threadTurnState.size > 64 && !threadTurnState.has(tid)) threadTurnState.clear();
    threadTurnState.set(tid, { running, completedAtMs });
  };

  const bridge = config.httpBridgePort > 0
    ? startHttpBridge({
        port: config.httpBridgePort,
        getStatus: () => lastSummary,
        getQuota: () => quotaProvider.peekCached(),
        onQuotaRefresh: () => quotaProvider.requestManualRefresh(),
        getSettings: () => publicSettingsPayload(config),
        saveSettings: applySettingsPatch,
        getUsage: scope => usageHistory.read({ scope: scope || config.usageScope }),
        onLaunchWallpaper: (body = {}) => {
          const action = body?.action || (body?.read === true ? 'read' : body?.remove === true ? 'remove' : 'add');
          if (action === 'list') {
            return { items: wallpaperStore.list(), activeId: resolveActiveWallpaperId(config) };
          }
          if (action === 'read') {
            const id = typeof body?.id === 'string' && body.id ? body.id : config.launchWallpaper;
            const file = wallpaperStore.read(id);
            return {
              id: file?.id || '',
              key: file?.key || '',
              kind: file?.kind || '',
              dataUrl: file?.dataUrl || '',
              focusX: file?.focusX ?? 50,
              focusY: file?.focusY ?? 20,
              zoom: file?.zoom ?? 100,
            };
          }
          if (action === 'select') {
            const id = typeof body?.id === 'string' ? body.id : 'none';
            if (id === 'none') {
              config = saveConfig({ launchWallpaper: 'none' }, rootDir);
              invalidateClientPayloads();
              return { ...publicSettingsPayload(config), items: wallpaperStore.list() };
            }
            const file = wallpaperStore.read(id);
            if (!file) return { error: 'not_found' };
            config = saveConfig({ launchWallpaper: file.id, launchFocusX: file.focusX, launchFocusY: file.focusY, launchImageZoom: file.zoom }, rootDir);
            invalidateClientPayloads();
            return { ...publicSettingsPayload(config), items: wallpaperStore.list() };
          }
          if (action === 'crop') {
            const id = typeof body?.id === 'string' && body.id ? body.id : resolveActiveWallpaperId(config);
            const focusX = Number.isFinite(Number(body?.focusX)) ? Math.round(Number(body.focusX)) : config.launchFocusX;
            const focusY = Number.isFinite(Number(body?.focusY)) ? Math.round(Number(body.focusY)) : config.launchFocusY;
            const zoom = Number.isFinite(Number(body?.zoom)) ? Math.round(Number(body.zoom)) : config.launchImageZoom;
            if (id && id !== 'none') wallpaperStore.updateMeta(id, { focusX, focusY, zoom });
            if (id === resolveActiveWallpaperId(config)) {
              config = saveConfig({ launchFocusX: focusX, launchFocusY: focusY, launchImageZoom: zoom }, rootDir);
              invalidateClientPayloads();
            }
            return { ...publicSettingsPayload(config), items: wallpaperStore.list() };
          }
          if (action === 'remove') {
            const id = typeof body?.id === 'string' && body.id ? body.id : undefined;
            const currentId = resolveActiveWallpaperId(config);
            const res = wallpaperStore.remove(id);
            if (!id || currentId === id || config.launchWallpaper === 'custom') {
              const fallback = res.items[0];
              config = fallback
                ? saveConfig({ launchWallpaper: fallback.id, launchFocusX: fallback.focusX, launchFocusY: fallback.focusY, launchImageZoom: fallback.zoom }, rootDir)
                : saveConfig({ launchWallpaper: 'none' }, rootDir);
              invalidateClientPayloads();
            }
            return { ...publicSettingsPayload(config), items: res.items };
          }
          const res = wallpaperStore.add({ dataUrl: body?.dataUrl, html: body?.html, name: body?.name, thumb: body?.thumb });
          if (res?.error) return { error: res.error };
          const item = res.item;
          config = saveConfig({ launchWallpaper: item.id, launchFocusX: item.focusX, launchFocusY: item.focusY, launchImageZoom: item.zoom }, rootDir);
          invalidateClientPayloads();
          return { ...publicSettingsPayload(config), item, items: wallpaperStore.list() };
        },
        onPetImage: body => {
          const st = String(body?.state || '');
          if (!PET_STATES.includes(st)) return { error: 'state' };
          if (body?.remove) {
            petImageStore.remove(st);
          } else {
            const res = petImageStore.save(st, body?.dataUrl);
            if (res?.error) return res;
          }
          const present = petImageStore.present();
          config = saveConfig({ inputPetImages: present }, rootDir);
          for (const c of clients.values()) c.lastPayload = '';
          return { ok: true, inputPetImages: present };
        },
        getBubbleColors: convId => (convId ? bubbleColorStore.readConversation(convId) : bubbleColorStore.readAll()),
        onBubbleColors: body => {
          const patches = Array.isArray(body?.patches)
            ? body.patches
            : (body?.convId && body?.turnKey ? [{ convId: body.convId, turnKey: body.turnKey, colorId: body.colorId || '' }] : []);
          if (patches.length) {
            bubbleColorStore.applyPatches(patches);
            for (const c of clients.values()) c.lastBubbleSig = '';
          }
          return { ok: true };
        },
        getDoctor: async () => {
          let liveDomDiag = null;
          const firstClient = [...clients.values()].find(c => !c.closed);
          if (firstClient) {
            liveDomDiag = await firstClient.evalValue('globalThis.__t3CapsuleDeck?.diagnose?.() ?? null').catch(() => null);
            if (liveDomDiag) liveDomDiag = { attached: true, ...liveDomDiag };
          }
          const report = await runDoctor({
            rootDir,
            userDataDir,
            config,
            liveDomDiag,
            checkBridgeHttp: false,
          });
          return {
            ...report,
            status: lastSummary,
            quota: quotaProvider.peekCached(),
          };
        },
      })
    : null;

  console.log('[t3code-capsule] started');
  console.log(`  userDataDir: ${userDataDir}`);
  console.log(`  t3PortFile : ${t3PortFile}`);
  if (config.httpBridgePort > 0) {
    console.log(`  httpBridge : http://127.0.0.1:${config.httpBridgePort}/t3-quota.json`);
  }

  let stopped = false;
  let busy = false;

  async function tick() {
    if (stopped || busy) return;
    busy = true;
    try {
      const port = readT3CdpPort(config, t3PortFile);
      const { status, pages } = await listT3Pages(port);
      lastSummary.cdp = status;
      lastSummary.pages = pages.length;

      if (status !== 'ok') {
        quotaProvider.setActive(false);
        t3PortFile = resolveT3DevToolsPortFile();
        maybeAutoRepairWindowsShortcuts();
        maybeEnsureWindowsT3();
        const msg = `[t3code-capsule] Waiting for T3 Code CDP (${status}). Run setup script and relaunch T3 Code from shortcut.`;
        if (lastNotice !== msg) { console.log(msg); lastNotice = msg; }
        for (const [id, c] of clients) { c.close(); clients.delete(id); }
        return;
      }

      const activeIds = new Set(pages.map(p => p.id));
      for (const [id, c] of clients) {
        if (!activeIds.has(id) || c.closed) { c.close(); clients.delete(id); }
      }

      let anyPageActive = false;
      for (const page of pages) {
        let client = clients.get(page.id);
        if (!client) {
          client = new CdpPageClient(page);
          try {
            await client.connect();
            clients.set(page.id, client);
          } catch {
            continue;
          }
        }
        let state = await client.evalValue(`globalThis.__t3CapsuleDeck?.readState()??null`);
        if (!state || state.owner !== ownerTs || state.version !== bundle.version) {
          const ok = await client.evalValue(bundle.code);
          if (ok === 'superseded') { await shutdown('superseded'); return; }
          if (!ok) continue;
          client.lastPayload = '';
          client.lastUsageSig = '';
          client.lastBubbleSig = '';
          client.lastTimelineSig = '';
          client.lastManualQuotaRefreshSeq = 0;
          state = await client.evalValue(`globalThis.__t3CapsuleDeck?.readState()??null`);
        }

        if (state?.pageActive === true) anyPageActive = true;
        const refreshSeq = Number(state?.manualQuotaRefreshSeq) || 0;
        if (refreshSeq > (client.lastManualQuotaRefreshSeq || 0)) {
          client.lastManualQuotaRefreshSeq = refreshSeq;
          quotaProvider.requestManualRefresh();
        }

        if (state?.hasPendingSettings) {
          const patch = await client.evalValue(`globalThis.__t3CapsuleDeck?.consumePendingSettings()??null`);
          if (patch && Object.keys(patch).length) {
            applySettingsPatch(patch);
          }
        }

        if (!state?.hasFooter && !state?.hasRightPanel && !state?.hasTopbar) {
          lastSummary.composers = 0;
          continue;
        }

        if (pendingContractProbeVersion && state?.hasFooter) {
          const probeVer = pendingContractProbeVersion;
          pendingContractProbeVersion = '';
          const diag = await client.evalValue(`globalThis.__t3CapsuleDeck?.diagnose?.()??null`).catch(() => null);
          console.log(`[t3code-capsule] Post-upgrade contract check (T3 ${probeVer}): ok=${Boolean(diag?.ok)} effortContract=${Boolean(diag?.effortContractOk)}`);
          try {
            updateInstallStateFile({
              lastContractCheck: {
                t3Version: probeVer,
                checkedAt: new Date().toISOString(),
                ok: Boolean(diag?.ok),
                effortContractOk: Boolean(diag?.effortContractOk),
                fiber: diag?.fiber || null,
              },
            });
          } catch {}
          lastContractHealth = diag && diag.ok === false ? { code: 'F3' } : null;
        }

        const composers = Array.isArray(state.composers) && state.composers.length
          ? state.composers
          : state.hasFooter
            ? [{
                slotId: 'slot-1',
                isSidePane: false,
                threadId: state.threadId,
                modelText: state.modelText,
                modelSelection: state.modelSelection,
                nativeLimits: state.nativeLimits,
              }]
            : [];

        const slots = {};
        const byThread = {};
        let primarySlot = null;
        let lastQuotaSource = 'none';
        const seenNative = [];

        if (composers.length) {
          for (const comp of composers) {
            const telemetry = inspectThread(comp.threadId, userDataDir, comp.modelSelection);
            observeThreadTurnCompletion(telemetry.threadId, telemetry);
            if (telemetry.threadId) seenNative.push(telemetry.threadId);
            const quota = await quotaProvider.getQuota({
              nativeAccounts: comp.nativeLimits,
              activeAccount: telemetry.activeAccount,
              activeDriver: telemetry.driver,
              antigravityInstanceCount: telemetry.antigravityInstanceCount,
              exhaustions: telemetry.exhaustions,
            });
            if (quota.groups.length === 0) {
              maybeAutoLaunchAntigravity(quota.reason, telemetry.driver);
            }
            lastQuotaSource = quota.source;
            const entry = {
              ...telemetry,
              autoCompactStatus: 'below-threshold',
              modelText: comp.modelSelection?.model || comp.modelText || telemetry.model,
              quota,
              prefs: sanitizePublicSettings(config),
            };
            const ac = autoCompact.evaluate({
              enabled: config.autoCompactEnabled !== false,
              thresholdPct: config.autoCompactThresholdPct,
              thresholdK: config.autoCompactThresholdK,
              threadId: telemetry.threadId,
              contextTokens: telemetry.contextTokens,
              maxContextTokens: telemetry.maxContextTokens,
              isRunning: telemetry.isRunning || Boolean(comp.isSendBusy),
              compactionRunning: telemetry.compactionRunning,
              compactedAwaitingNextTurn: telemetry.compactedAwaitingNextTurn,
              canCompact: Boolean(comp.canCompact),
              lastStepEpochMs: telemetry.lastStepEpochMs,
            });
            let autoCompactStatus = ac.status;
            if (ac.shouldTrigger) {
              const trig = await client.evalValue(
                `globalThis.__t3CapsuleDeck?.triggerCompact(${JSON.stringify(telemetry.threadId)})??null`
              );
              if (trig?.ok) {
                autoCompact.markTriggered(telemetry.threadId, telemetry.contextTokens);
                autoCompactStatus = 'compacting';
                lastSummary.autoCompactEvents = (lastSummary.autoCompactEvents || 0) + 1;
                lastSummary.lastAutoCompact = {
                  threadId: telemetry.threadId,
                  usedPct: ac.usedPctNum,
                  at: new Date().toISOString(),
                };
                console.log(`[t3code-capsule] Auto-compacted thread ${telemetry.threadId} at ${ac.usedPctNum}% / ${telemetry.contextTokens} tok (>= ${config.autoCompactThresholdPct}% or ${config.autoCompactThresholdK || 0}k)`);
              } else {
                autoCompact.markAttemptFailed(telemetry.threadId);
              }
            }
            entry.autoCompactStatus = autoCompactStatus;
            slots[comp.slotId] = entry;
            if (comp.threadId && !byThread[comp.threadId]) byThread[comp.threadId] = entry;
            if (!comp.isSidePane && !primarySlot) primarySlot = entry;
          }
        } else {
          const telemetry = inspectThread(state.threadId, userDataDir, state.modelSelection);
          observeThreadTurnCompletion(telemetry.threadId, telemetry);
          const quota = await quotaProvider.getQuota({
            nativeAccounts: state.nativeLimits,
            activeAccount: telemetry.activeAccount,
            activeDriver: telemetry.driver,
            antigravityInstanceCount: telemetry.antigravityInstanceCount,
            exhaustions: telemetry.exhaustions,
          });
          if (quota.groups.length === 0) {
            maybeAutoLaunchAntigravity(quota.reason, telemetry.driver);
          }
          lastQuotaSource = quota.source;
          primarySlot = {
            ...telemetry,
            modelText: state.modelSelection?.model || state.modelText || telemetry.model,
            quota,
            prefs: sanitizePublicSettings(config),
          };
        }
        if (seenNative.length) activeNativeIds = seenNative;

        const freshPrefs = publicSettingsPayload(config);
        const primaryOut = primarySlot || Object.values(slots)[0] || null;
        if (primaryOut) {
          primaryOut.desktopPetSupported = desktopPetSupported;
          primaryOut.prefs = freshPrefs;
          if (primaryOut.threadId) rememberTurnSnapshot(primaryOut.threadId, primaryOut);
        }
        for (const slotEntry of Object.values(slots)) {
          if (slotEntry) {
            slotEntry.prefs = freshPrefs;
            if (slotEntry.threadId) rememberTurnSnapshot(slotEntry.threadId, slotEntry);
          }
        }
        latestPetContext = {
          conversationId: primaryOut?.threadId || state.threadId || '',
          projectId: primaryOut?.projectId || '',
        };
        if (primaryOut && !primaryOut.health) {
          const s4 = getAntigravityDbHealth();
          if (s4) primaryOut.health = s4;
          else if (lastContractHealth) primaryOut.health = lastContractHealth;
          else if (!existsSync(resolveT3StateDbPath(userDataDir)) && resolveUsageDirectories(userDataDir, config.usageScope).length === 0) {
            primaryOut.health = { code: 'S3' };
          }
        }
        if (lastContractHealth) {
          for (const slotEntry of Object.values(slots)) {
            if (slotEntry && !slotEntry.health) slotEntry.health = lastContractHealth;
          }
        }
        lastSummary.threadId = state.threadId || '';
        lastSummary.composers = composers.length;

        const json = JSON.stringify({
          slots,
          byThread,
          primary: primaryOut,
          prefs: freshPrefs,
          bridgePort: config.httpBridgePort,
        });
        if (json !== client.lastPayload || state.missingMount || state.missingTopbar) {
          const applied = await client.evalValue(`globalThis.__t3CapsuleDeck?.apply(${json})??false`);
          if (applied) {
            client.lastPayload = json;
            const attachedMsg = `[t3code-capsule] Attached to T3 Code (thread=${state.threadId || 'draft'}, composers=${composers.length}, right=${state.rightPanelMode}, quota=${lastQuotaSource})`;
            if (lastNotice !== attachedMsg) { console.log(attachedMsg); lastNotice = attachedMsg; }
          }
        }

        const nowMs = Date.now();
        if (Array.isArray(state.bubbleColorSync?.patches) && state.bubbleColorSync.patches.length > 0) {
          bubbleColorStore.applyPatches(state.bubbleColorSync.patches);
          for (const c of clients.values()) c.lastBubbleSig = '';
          await client.evalValue(`globalThis.__t3CapsuleDeck?.ackBubbleColorSync(${Number(state.bubbleColorSync.rev) || 0})??false`);
        }

        const convId = state.threadId || primaryOut?.threadId || '';
        const defaultBubble = config.customBubbleColorEnabled ? (config.themeColor || 'blue') : 'none';
        const convColors = convId ? bubbleColorStore.readConversation(convId) : {};
        const bubbleSig = JSON.stringify([convId, convColors, defaultBubble]);
        if (bubbleSig !== client.lastBubbleSig) {
          const ok = await client.evalValue(
            `globalThis.__t3CapsuleDeck?.applyBubbleColors(${JSON.stringify(convId)},${JSON.stringify(convColors)},${JSON.stringify(defaultBubble)})??false`
          );
          if (ok) client.lastBubbleSig = bubbleSig;
        }

        const tlEnabled = config.showTimeline !== false;
        const tlAccent = THEME_ACCENTS[config.themeColor] || THEME_ACCENTS.blue;
        const tlTurns = tlEnabled && convId ? readThreadTimeline(convId, userDataDir) : [];
        const tlSig = JSON.stringify([convId, tlEnabled, tlAccent, tlTurns]);
        if (tlSig !== client.lastTimelineSig) {
          const ok = await client.evalValue(
            `globalThis.__t3CapsuleDeck?.applyTimeline(${JSON.stringify(convId)},${JSON.stringify(tlTurns)},${JSON.stringify(tlEnabled)},${JSON.stringify(tlAccent)})??false`
          );
          if (ok) client.lastTimelineSig = tlSig;
        }

        if (config.launchPanel) {
          const wantLpUsage = config.launchShowUsage !== false || config.launchShowHeatmap !== false || config.launchShowModels !== false;
          if (wantLpUsage && !launchUsageInFlight && (launchUsageScope !== config.usageScope || nowMs - lastLaunchUsageAt >= 30_000)) {
            launchUsageInFlight = true;
            launchUsageScope = config.usageScope;
            lastLaunchUsageAt = nowMs;
            void usageHistory.read({ scope: config.usageScope }).catch(() => {}).finally(() => { launchUsageInFlight = false; });
          }
          const cachedLaunchUsage = wantLpUsage ? usageHistory.peekCached(config.usageScope) : null;
          const lpUsage = cachedLaunchUsage?.ready ? cachedLaunchUsage : null;
          const wp = freshPrefs.launchWallpaper && freshPrefs.launchWallpaper !== 'none' ? wallpaperStore.read(freshPrefs.launchWallpaper) : null;
          const wpKey = wp?.key || '';
          const lpView = buildLaunchView({
            prefs: freshPrefs,
            quotaGroups: primaryOut?.quota?.groups || [],
            usage: lpUsage,
            wallpaperKey: wpKey,
            presentation,
            now: nowMs,
          });
          const lpSig = launchSignature(lpView);
          if (state.launchPanelState?.sig !== lpSig) {
            await client.evalValue(`globalThis.__t3CapsuleDeck?.applyLaunchPanel(${JSON.stringify(lpView)},${JSON.stringify(lpSig)})??false`);
          }
          if (wpKey && state.launchPanelState?.wallpaperKey !== wpKey) {
            await client.evalValue(`globalThis.__t3CapsuleDeck?.applyLaunchWallpaper(${JSON.stringify(wpKey)},${JSON.stringify(wp.dataUrl)})??false`);
          } else if (!wpKey && state.launchPanelState?.wallpaperKey) {
            await client.evalValue(`globalThis.__t3CapsuleDeck?.applyLaunchWallpaper('','')??false`);
          }
        } else if (state.launchPanelState?.sig) {
          await client.evalValue(`globalThis.__t3CapsuleDeck?.applyLaunchPanel(null,'')??false`);
        }

        if (config.inputPet) {
          const imgMeta = {};
          const imgUrls = {};
          if (config.inputPetKind === 'custom') {
            for (const st of PET_STATES) {
              const pic = petImageStore.read(st);
              if (pic) {
                imgMeta[st] = { key: pic.key };
                imgUrls[st] = pic.dataUrl;
              }
            }
          }
          const petView = buildPetView({ prefs: freshPrefs, presentation, images: imgMeta });
          const petSig = petSignature(petView);
          if (state.inputPetState?.sig !== petSig) {
            await client.evalValue(
              `globalThis.__t3CapsuleDeck?.applyInputPet(${JSON.stringify(petView)},${JSON.stringify(imgUrls)},${JSON.stringify(petSig)})??false`
            );
          }
        } else if (state.inputPetState?.sig) {
          await client.evalValue(`globalThis.__t3CapsuleDeck?.applyInputPet(null,{},'')??false`);
        }

        const usageEnabled = config.showUsageActivity !== false || config.showModelUsage !== false;
        const needUsageRefresh = usageEnabled && Boolean(state.wantUsage) && (
          lastUsageScope !== config.usageScope ||
          nowMs - lastUsageReadAt >= 15_000 ||
          !client.lastUsageSig
        );
        if (needUsageRefresh) {
          lastUsageReadAt = nowMs;
          lastUsageScope = config.usageScope;
          const usage = await usageHistory.read({ scope: config.usageScope });
          const uJson = JSON.stringify(usage);
          if (uJson !== client.lastUsageSig) {
            await client.evalValue(`globalThis.__t3CapsuleDeck?.applyUsage(${uJson})??false`);
            client.lastUsageSig = uJson;
          }
        } else if (usageEnabled && !client.lastUsageSig) {
          const cachedUsage = usageHistory.peekCached(config.usageScope);
          if (cachedUsage.ready) {
            const uJson = JSON.stringify(cachedUsage);
            await client.evalValue(`globalThis.__t3CapsuleDeck?.applyUsage(${uJson})??false`);
            client.lastUsageSig = uJson;
          }
        }
      }
      quotaProvider.setActive(anyPageActive);
      desktopPet?.sync();
    } catch (err) {
      // Never let one bad tick (SQLite busy at boot, CDP hiccup, etc.) become an
      // unhandled rejection that silently kills the hidden autostart process.
      const msg = `[t3code-capsule] tick error: ${err?.stack || err?.message || err}`;
      if (lastNotice !== msg) { console.warn(msg); lastNotice = msg; }
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(tick, Math.max(400, Number(config.pollIntervalMs) || 1000));
  const petTimer = desktopPet ? setInterval(() => desktopPet.sync(), 1500) : null;
  void tick();

  async function shutdown(reason) {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    if (petTimer) clearInterval(petTimer);
    quotaProvider.dispose();
    desktopPet?.stop();
    for (const c of clients.values()) {
      try { await c.evalValue(`globalThis.__t3CapsuleDeck?.dispose?.()`); } catch {}
      c.close();
    }
    clients.clear();
    bridge?.close();
    lock.release();
    console.log(`[t3code-capsule] stopped (${reason})`);
    process.exit(0);
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

// Hidden autostart (wscript, no console): persist logs to capsule.log (1 MB
// rotation, gitignored) and keep the process alive on stray errors, because
// nothing restarts it once it dies until the next Windows logon.
function installBackgroundSafety(rootDir) {
  // wscript window-style 0 still gives node a hidden console (isTTY=true), so
  // always tee to the file rather than gating on TTY.
  {
    const logPath = join(rootDir, 'capsule.log');
    try {
      if (existsSync(logPath) && statSync(logPath).size > 1_000_000) renameSync(logPath, logPath + '.1');
    } catch {}
    let written = 0;
    for (const level of ['log', 'warn', 'error']) {
      const orig = console[level].bind(console);
      console[level] = (...args) => {
        try { orig(...args); } catch {}
        if (written > 5_000_000) return;
        try {
          const line = `${new Date().toISOString()} ${level.toUpperCase()} ${args.map(a => (typeof a === 'string' ? a : (a?.stack || JSON.stringify(a)))).join(' ')}\n`;
          written += line.length;
          appendFileSync(logPath, line, 'utf8');
        } catch {}
      };
    }
  }
  process.on('uncaughtException', err => console.error('[t3code-capsule] uncaughtException:', err?.stack || String(err)));
  process.on('unhandledRejection', err => console.error('[t3code-capsule] unhandledRejection:', err?.stack || String(err)));
}

const isEntry = (() => {
  try {
    return Boolean(process.argv[1]) && pathToFileURL(realpathSync(resolve(process.argv[1]))).href === import.meta.url;
  } catch {
    return false;
  }
})();
if (isEntry) {
  installBackgroundSafety(resolvePackageRoot());
  void runInjector();
}
