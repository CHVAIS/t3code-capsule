import { execFileSync, spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildRuntimeBundle } from './capsule_ui.mjs';
import {
  loadConfig,
  resolveAntigravityDevToolsPortFile,
  resolvePackageRoot,
  resolveT3DevToolsPortFile,
  resolveT3UserDataDir,
} from './paths.mjs';
import { createQuotaProvider, toT3HttpQuotaResponse } from './quota.mjs';
import { inspectThread } from './telemetry.mjs';

class CdpPageClient {
  constructor(target) {
    this.target = target;
    this.ws = null;
    this.pending = new Map();
    this.nextId = 1;
    this.lastPayload = '';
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

  call(method, params = {}) {
    if (this.closed || this.ws?.readyState !== 1) return Promise.resolve(undefined);
    const id = this.nextId++;
    return new Promise(resolve => {
      const timer = setTimeout(() => { this.pending.delete(id); resolve(undefined); }, 3000);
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

  close() {
    if (this.closed) return;
    this.closed = true;
    for (const cb of this.pending.values()) cb(undefined);
    this.pending.clear();
    try { this.ws?.close(); } catch {}
  }
}

export function startHttpBridge({ port = 47831, getStatus, getQuota }) {
  if (port === null || port === undefined || port === false || port < 0) return null;
  const server = createServer((req, res) => {
    const url = new URL(req.url || '/', 'http://127.0.0.1');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    if (url.pathname === '/health') {
      res.end(JSON.stringify({ ok: true, ...getStatus() }));
      return;
    }
    if (url.pathname === '/t3-quota.json') {
      const cached = getQuota();
      res.end(JSON.stringify(toT3HttpQuotaResponse(cached?.groups || [])));
      return;
    }
    if (url.pathname === '/api/status') {
      res.end(JSON.stringify({ status: getStatus(), quota: getQuota() || { groups: [] } }));
      return;
    }
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'Not found' }));
  });
  server.on('error', err => {
    console.warn(`[t3code-capsule] HTTP bridge skipped (${err.code || err.message})`);
  });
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

export async function runInjector(argv = process.argv.slice(2)) {
  const ensureT3 = argv.includes('--ensure-t3');
  const rootDir = resolvePackageRoot();
  const config = loadConfig(rootDir);
  const userDataDir = resolveT3UserDataDir();
  const t3PortFile = resolveT3DevToolsPortFile();
  const agyPortFile = resolveAntigravityDevToolsPortFile();
  const ownerTs = Date.now();
  const bundle = buildRuntimeBundle(ownerTs);
  const quotaProvider = createQuotaProvider(config, agyPortFile);
  const clients = new Map();
  let lastNotice = '';
  let lastLaunchAttemptMs = 0;
  let lastSummary = { cdp: 'init', pages: 0, threadId: '' };

  function maybeEnsureWindowsT3() {
    if (!ensureT3 || process.platform !== 'win32') return;
    const now = Date.now();
    if (now - lastLaunchAttemptMs < 25_000) return;
    const exe = join(process.env.LOCALAPPDATA || '', 'Programs', 't3code', 'T3 Code (Beta).exe');
    if (!existsSync(exe)) return;
    lastLaunchAttemptMs = now;
    try {
      const psCheck = `
        $p = Get-CimInstance Win32_Process -Filter "Name = 'T3 Code (Beta).exe'" |
             Where-Object { $_.CommandLine -notlike '*--type=*' -and $_.CommandLine -notlike '*server.asar*' }
        if (-not $p) { 'stopped' }
        elseif ($p.CommandLine -match '--remote-debugging-port=') { 'has-flag' }
        else {
          $p | ForEach-Object { Stop-Process -Id $_.ProcessId -ErrorAction SilentlyContinue }
          Start-Sleep -Milliseconds 1500
          Get-Process 'T3 Code (Beta)' -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
          Start-Sleep -Milliseconds 800
          'restarted'
        }
      `;
      const state = execFileSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', psCheck], {
        encoding: 'utf8',
        windowsHide: true,
        timeout: 10_000,
      }).trim().split(/\r?\n/).pop();
      if (state === 'stopped' || state === 'restarted') {
        console.log(`[t3code-capsule] Launching T3 Code with --remote-debugging-port=0 (${state})...`);
        const child = spawn(exe, ['--remote-debugging-port=0', '--remote-debugging-address=127.0.0.1'], {
          detached: true,
          stdio: 'ignore',
          windowsHide: false,
        });
        child.unref();
      }
    } catch (err) {
      console.warn('[t3code-capsule] Auto-launch skipped:', err.message);
    }
  }

  const bridge = config.httpBridgePort > 0
    ? startHttpBridge({
        port: config.httpBridgePort,
        getStatus: () => lastSummary,
        getQuota: () => quotaProvider.peekCached(),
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
          state = await client.evalValue(`globalThis.__t3CapsuleDeck?.readState()??null`);
        }
        if (!state?.hasFooter) continue;

        lastSummary.threadId = state.threadId || '';
        const telemetry = inspectThread(state.threadId, userDataDir);
        const quota = await quotaProvider.getQuota(state.nativeLimits);
        const payload = {
          ...telemetry,
          modelText: state.modelText || telemetry.model,
          quota,
          prefs: {
            language: config.language,
            showSpeed: config.showSpeed,
            speedEffects: config.speedEffects,
            showCacheWarnings: config.showCacheWarnings,
            cacheWarnMin: config.cacheWarnMin,
            cacheColdMin: config.cacheColdMin,
            showContextWarnings: config.showContextWarnings,
            quotaIndicator: config.quotaIndicator,
          },
        };
        const json = JSON.stringify(payload);
        if (json !== client.lastPayload) {
          const applied = await client.evalValue(`globalThis.__t3CapsuleDeck?.apply(${json})??false`);
          if (applied) {
            client.lastPayload = json;
            const attachedMsg = `[t3code-capsule] Attached to T3 Code (thread=${state.threadId || 'draft'}, quota=${quota.source})`;
            if (lastNotice !== attachedMsg) { console.log(attachedMsg); lastNotice = attachedMsg; }
          }
        }
      }
    } finally {
      busy = false;
    }
  }

  const timer = setInterval(tick, Math.max(400, Number(config.pollIntervalMs) || 1000));
  void tick();

  async function shutdown(reason) {
    if (stopped) return;
    stopped = true;
    clearInterval(timer);
    for (const c of clients.values()) {
      try { await c.evalValue(`globalThis.__t3CapsuleDeck?.dispose?.()`); } catch {}
      c.close();
    }
    clients.clear();
    bridge?.close();
    console.log(`[t3code-capsule] stopped (${reason})`);
    process.exit(0);
  }

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

const isEntry = (() => {
  try {
    return Boolean(process.argv[1]) && pathToFileURL(realpathSync(resolve(process.argv[1]))).href === import.meta.url;
  } catch {
    return false;
  }
})();
if (isEntry) void runInjector();
