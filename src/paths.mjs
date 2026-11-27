import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CONFIG = {
  language: 'en',
  showSpeed: true,
  speedEffects: true,
  showCacheWarnings: true,
  cacheWarnMin: 3,
  cacheColdMin: 4,
  showContextWarnings: true,
  quotaIndicator: 'ring',
  enableAntigravityCdpBridge: true,
  quotaUrl: '',
  quotaToken: '',
  httpBridgePort: 47831,
  t3CdpPort: 0,
  pollIntervalMs: 1000,
};

export function resolvePackageRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}

export function resolveT3UserDataDir(env = process.env) {
  return env.T3_USERDATA_DIR?.trim() || join(homedir(), '.t3', 'userdata');
}

function appDataBase(platform = process.platform, env = process.env) {
  if (platform === 'win32') return env.APPDATA || join(homedir(), 'AppData', 'Roaming');
  if (platform === 'darwin') return join(homedir(), 'Library', 'Application Support');
  return env.XDG_CONFIG_HOME || join(homedir(), '.config');
}

export function resolveT3DevToolsPortFile(platform = process.platform, env = process.env) {
  return join(appDataBase(platform, env), 't3code-v2', 'DevToolsActivePort');
}

export function resolveAntigravityDevToolsPortFile(platform = process.platform, env = process.env) {
  return join(appDataBase(platform, env), 'Antigravity', 'DevToolsActivePort');
}

/** Exact SHA-256 directory hash used by T3 Code's resolveAntigravityInstanceDirectories. */
export function antigravityProfileHash(instanceId) {
  return createHash('sha256').update(String(instanceId || '')).digest('hex');
}

export function loadConfig(rootDir = resolvePackageRoot(), env = process.env) {
  let fileConfig = {};
  const configPath = join(rootDir, 'config.json');
  if (existsSync(configPath)) {
    try {
      const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) fileConfig = parsed;
    } catch {
      // Ignore malformed user config and keep defaults.
    }
  }
  const merged = { ...DEFAULT_CONFIG, ...fileConfig };
  if (env.T3_CDP_PORT) {
    const port = Number(env.T3_CDP_PORT);
    if (Number.isInteger(port) && port >= 0 && port <= 65535) merged.t3CdpPort = port;
  }
  if (env.T3_CAPSULE_QUOTA_URL !== undefined) merged.quotaUrl = String(env.T3_CAPSULE_QUOTA_URL).trim();
  if (env.T3_CAPSULE_QUOTA_TOKEN !== undefined) merged.quotaToken = String(env.T3_CAPSULE_QUOTA_TOKEN).trim();
  return merged;
}
