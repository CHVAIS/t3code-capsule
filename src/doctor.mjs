import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { promisify } from 'node:util';
import {
  loadConfig,
  resolveAgyCliBinary,
  resolvePackageRoot,
  resolveT3AsarPath,
  resolveT3DevToolsPortFile,
  resolveT3StateDbPath,
  resolveT3UserDataDir,
  resolveT3WindowsExecutable,
  resolveUsageDirectories,
} from './paths.mjs';
import { readAsarPackageVersion, resolveT3SqliteTables } from './t3_adapter.mjs';
import { getAntigravityDbHealth } from './telemetry.mjs';

const execFileAsync = promisify(execFile);

function isNodeSupported(ver = process.versions?.node || '0.0.0') {
  const [maj, min] = String(ver).split('.').map(Number);
  return maj > 22 || (maj === 22 && min >= 5);
}

function inspectInstall(env = process.env) {
  const exe = process.platform === 'win32' ? resolveT3WindowsExecutable(env) : null;
  const asarPath = resolveT3AsarPath(process.platform, env);
  const t3Version = asarPath ? readAsarPackageVersion(asarPath) : '';
  const agyCliBin = resolveAgyCliBinary(process.platform, env);
  return {
    executable: exe?.path || '',
    asarPath,
    t3Version,
    agyCliBin,
    ok: Boolean(asarPath || exe?.path),
  };
}

async function inspectWindowsShortcuts() {
  if (process.platform !== 'win32') return { supported: false };
  const script = `
    $roots = @(
      "$env:USERPROFILE\\Desktop",
      "$env:PUBLIC\\Desktop",
      "$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs",
      "$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs",
      "$env:APPDATA\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\TaskBar",
      "$env:APPDATA\\Microsoft\\Internet Explorer\\Quick Launch\\User Pinned\\StartMenu"
    ) | Where-Object { Test-Path $_ }
    $shortcuts = @(foreach ($r in $roots) {
      Get-ChildItem -Path $r -Recurse -Filter '*T3 Code*.lnk' -ErrorAction SilentlyContinue
    }) | Sort-Object -Property FullName -Unique
    $shell = New-Object -ComObject WScript.Shell
    $missing = @()
    $enabled = 0
    $total = $shortcuts.Count
    foreach ($item in $shortcuts) {
      $lnk = $shell.CreateShortcut($item.FullName)
      if ([string]$lnk.Arguments -match '--remote-debugging-port=\\d+') { $enabled++ }
      else { $missing += $item.FullName }
    }
    $runPath = 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Run'
    if (Test-Path $runPath) {
      $runProps = Get-ItemProperty -Path $runPath -ErrorAction SilentlyContinue
      if ($runProps) {
        foreach ($prop in $runProps.PSObject.Properties) {
          if ($prop.Name -like 'PS*' -or $prop.Name -eq 'T3CodeCapsule') { continue }
          $val = [string]$prop.Value
          if ($val -match '(?i)(?:^|["''\\\\])T3\\s*Code[^"''\\\\]*\\.exe\\b' -and $val -notmatch '(?i)Uninstall|Setup|Update|Installer') {
            $total++
            if ($val -match '--remote-debugging-port=\\d+') { $enabled++ }
            else { $missing += "HKCU Run\\$($prop.Name)" }
          }
        }
      }
    }
    $task = Get-ScheduledTask -TaskName 'T3CodeCapsule' -ErrorAction SilentlyContinue
    $keepAlive = if ($task) {
      ($task.Triggers | ForEach-Object { $_.Repetition.Interval } | Where-Object { $_ } | Select-Object -First 1)
    } else { '' }
    [PSCustomObject]@{
      total = $total
      enabled = $enabled
      missing = $missing
      taskExists = [bool]$task
      taskState = if ($task) { [string]$task.State } else { '' }
      keepAliveInterval = [string]$keepAlive
    } | ConvertTo-Json -Compress
  `;
  try {
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 8000,
    });
    const data = JSON.parse(String(stdout || '').trim() || '{}');
    const missing = Array.isArray(data.missing) ? data.missing : (data.missing ? [data.missing] : []);
    return {
      supported: true,
      total: Number(data.total) || 0,
      enabled: Number(data.enabled) || 0,
      missing,
      taskExists: Boolean(data.taskExists),
      taskState: String(data.taskState || ''),
      keepAliveInterval: String(data.keepAliveInterval || ''),
    };
  } catch (err) {
    return {
      supported: true,
      total: 0,
      enabled: 0,
      missing: [],
      taskExists: false,
      taskState: '',
      keepAliveInterval: '',
      error: err.message || 'PowerShell inspection failed',
    };
  }
}

async function inspectCdp(portFile) {
  let port = '';
  try {
    const { readFileSync } = await import('node:fs');
    const raw = readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
    if (/^\d{1,5}$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 65535) port = raw;
  } catch {}
  if (!port) {
    return { status: 'missing-port', portFile, port: '', pageCount: 0, firstPageWsUrl: '' };
  }
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { status: `http-${res.status}`, portFile, port, pageCount: 0, firstPageWsUrl: '' };
    const targets = await res.json();
    const pages = (Array.isArray(targets) ? targets : []).filter(t =>
      t?.type === 'page' &&
      typeof t.webSocketDebuggerUrl === 'string' &&
      typeof t.url === 'string' &&
      !t.url.startsWith('devtools://') &&
      !t.url.startsWith('chrome-extension://')
    );
    return {
      status: 'ok',
      portFile,
      port,
      pageCount: pages.length,
      firstPageWsUrl: pages[0]?.webSocketDebuggerUrl || '',
    };
  } catch {
    return { status: 'unreachable', portFile, port, pageCount: 0, firstPageWsUrl: '' };
  }
}

function inspectSqlite(userDataDir) {
  const dbPath = resolveT3StateDbPath(userDataDir);
  if (!existsSync(dbPath)) {
    return { status: 'missing', dbPath, schemaVersion: 0, prefix: '', missing: ['state*.sqlite'] };
  }
  const db = new DatabaseSync(dbPath, { readOnly: true });
  try {
    db.exec('PRAGMA busy_timeout = 150');
    const schema = resolveT3SqliteTables(db);
    return {
      status: schema.missing.length ? 'incomplete' : 'ok',
      dbPath,
      schemaVersion: schema.schemaVersion,
      prefix: schema.prefix,
      missing: schema.missing,
    };
  } catch (err) {
    return { status: 'error', dbPath, schemaVersion: 0, prefix: '', missing: [err.message || 'sqlite error'] };
  } finally {
    db.close();
  }
}

async function inspectDomViaCdp(wsUrl) {
  if (!wsUrl) return null;
  const ws = new WebSocket(wsUrl);
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('ws timeout')), 2500);
      ws.onopen = () => { clearTimeout(timer); resolve(); };
      ws.onerror = () => { clearTimeout(timer); reject(new Error('ws error')); };
    });
    const expression = `(() => {
      if (globalThis.__t3CapsuleDeck?.diagnose) return { attached: true, ...globalThis.__t3CapsuleDeck.diagnose() };
      const shells = document.querySelectorAll('[data-slot="composer-shell"], form[data-chat-composer-form="true"]').length;
      const controls = document.querySelectorAll('[data-chat-composer-footer="true"], [data-chat-composer-resting-controls="true"]').length;
      return { attached: false, ok: shells > 0 && controls > 0, composerCount: shells, missingNote: 'capsule-not-injected' };
    })()`;
    const reply = await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('eval timeout')), 3000);
      ws.onmessage = ev => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.id === 1) { clearTimeout(timer); resolve(msg?.result?.result?.value ?? null); }
        } catch {}
      };
      ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression, returnByValue: true } }));
    });
    return reply;
  } catch (err) {
    return { attached: false, ok: false, error: err.message || 'cdp eval failed' };
  } finally {
    try { ws.close(); } catch {}
  }
}

async function inspectBridgeQuota(config) {
  if (!(config?.httpBridgePort > 0)) {
    return { reachable: false, disabled: true };
  }
  try {
    const res = await fetch(`http://127.0.0.1:${config.httpBridgePort}/api/status`, {
      signal: AbortSignal.timeout(2500),
    });
    if (!res.ok) return { reachable: false, status: res.status };
    const body = await res.json();
    return {
      reachable: true,
      cdp: body.status?.cdp || '',
      pages: body.status?.pages ?? 0,
      quotaSource: body.quota?.source || 'none',
      quotaStale: Boolean(body.quota?.stale),
      quotaReason: body.quota?.reason || '',
      groupsCount: Array.isArray(body.quota?.groups) ? body.quota.groups.length : 0,
      enableAgyCliQuotaBridge: body.settings?.enableAgyCliQuotaBridge !== false,
      autoLaunchAntigravityForQuota: body.settings?.autoLaunchAntigravityForQuota === true,
    };
  } catch (err) {
    return { reachable: false, error: err.message || 'unreachable' };
  }
}

export async function runDoctor({
  rootDir = resolvePackageRoot(),
  userDataDir = resolveT3UserDataDir(),
  config = loadConfig(rootDir),
  liveDomDiag = null,
  checkBridgeHttp = true,
  env = process.env,
} = {}) {
  const portFile = config?.t3CdpPort > 0
    ? join(rootDir, `override-port-${config.t3CdpPort}`)
    : resolveT3DevToolsPortFile(process.platform, env);

  const install = inspectInstall(env);
  const shortcuts = await inspectWindowsShortcuts();
  const cdp = config?.t3CdpPort > 0
    ? await (async () => {
        try {
          const res = await fetch(`http://127.0.0.1:${config.t3CdpPort}/json/list`, { signal: AbortSignal.timeout(2500) });
          const targets = res.ok ? await res.json() : [];
          const pages = (Array.isArray(targets) ? targets : []).filter(t => t?.type === 'page' && t.webSocketDebuggerUrl && !t.url?.startsWith('devtools://'));
          return { status: res.ok ? 'ok' : `http-${res.status}`, portFile: '(t3CdpPort override)', port: String(config.t3CdpPort), pageCount: pages.length, firstPageWsUrl: pages[0]?.webSocketDebuggerUrl || '' };
        } catch {
          return { status: 'unreachable', portFile: '(t3CdpPort override)', port: String(config.t3CdpPort), pageCount: 0, firstPageWsUrl: '' };
        }
      })()
    : await inspectCdp(portFile);
  const sqlite = inspectSqlite(userDataDir);
  const domFiber = liveDomDiag || (cdp.status === 'ok' ? await inspectDomViaCdp(cdp.firstPageWsUrl) : null);
  const bridgeQuota = checkBridgeHttp ? await inspectBridgeQuota(config) : null;
  const usageDirs = resolveUsageDirectories(userDataDir, config?.usageScope || 't3');
  const dbHealth = getAntigravityDbHealth();
  const health = dbHealth
    || (sqlite.status !== 'ok' && usageDirs.length === 0 ? { code: 'S3' } : null)
    || (domFiber && domFiber.ok === false ? { code: domFiber.attached ? 'F3' : 'F4' } : null);

  const nodeOk = isNodeSupported(process.versions?.node);
  const ok = Boolean(
    nodeOk &&
    sqlite.status === 'ok' &&
    (cdp.status !== 'ok' || !domFiber || domFiber.ok !== false)
  );

  return {
    ok,
    generatedAt: new Date().toISOString(),
    platform: process.platform,
    nodeVersion: process.versions?.node || '',
    nodeSupported: nodeOk,
    health,
    checks: {
      install,
      shortcuts,
      cdp,
      sqlite,
      domFiber,
      bridgeQuota,
      usageDirCount: usageDirs.length,
    },
  };
}
