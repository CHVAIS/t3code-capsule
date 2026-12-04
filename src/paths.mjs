import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const DEFAULT_CONFIG = Object.freeze({
  language: 'en',
  settingsLanguage: 'zh-CN',
  fontFamily: 'sourceHan',
  customLatinFont: '',
  customCjkFont: '',
  panelLayout: 'natural',
  density: 'compact',
  panelAnimation: 'fast',
  panelShadow: 'rich',
  hoverModelMenu: false,
  quotaIndicator: 'ring',
  cacheIndicator: 'icon',
  labelCase: 'lowercase',
  resetFormat: 'compact',
  contextLayout: 'columns',
  turnLayout: 'columns',
  contextMarker: 'square',
  turnMarker: 'square',
  showContextBreakdown: true,
  columnLabel: true,
  columnValue: true,
  columnPercent: false,
  columnOrder: 'label,value,percent',
  highlightActiveModel: false,
  hideUnavailableQuota: true,
  showCacheInFooter: true,
  cacheHitDecimal: false,
  showSpeed: true,
  speedEffects: true,
  showCacheWarnings: true,
  cacheWarnMin: 3,
  cacheColdMin: 4,
  showContextWarnings: true,
  contextWarnPct: 75,
  contextCriticalPct: 90,
  showRequestErrors: true,
  showQueueWarnings: true,
  queueWarnSec: 30,
  autoCompactEnabled: true,
  autoCompactThresholdPct: 85,
  autoCompactThresholdK: 200,
  showRightSidebar: true,
  rightSidebarWidth: 332,
  showSideChatCapsules: true,
  showTimeline: true,
  showWeeklyInCompact: false,
  showRequestMetrics: true,
  showAvgTps: false,
  showTurnMetrics: false,
  showCompactionCount: false,
  showConversationUsage: false,
  showUsageActivity: true,
  showModelUsage: true,
  usageTooltipDelay: false,
  usageScope: 't3',
  themeColor: 'blue',
  customBubbleColorEnabled: false,
  modelEffortPicker: true,
  hideModelTags: false,
  hideDefaultEffort: false,
  customizeModelList: false,
  hiddenModels: Object.freeze([]),
  showEffortBar: true,
  showModelDots: true,
  effortTheme: 'auto',
  geminiTheme: 'physical',
  claudeTheme: 'matrix',
  codexTheme: 'nebula',
  orchestratorMode: 'follow',
  orchestrator3dStyle: 'helix',
  orchestratorIcon: 'prism',
  effortMotion: 'fast',
  effortTicks: 'highlight',
  launchPanel: false,
  launchLayout: 'bottom-right',
  launchArrangement: 'horizontal-fill',
  launchStyle: 'split',
  launchHeaderStyle: 'poster',
  launchImageEdge: 'crisp',
  launchWallpaper: 'none',
  launchShowQuota: true,
  launchShowUsage: true,
  launchShowHeatmap: true,
  launchShowModels: true,
  launchModelsStyle: 'vertical',
  launchPanelWidth: 780,
  launchPanelHeight: 0,
  launchInfoWidth: 60,
  launchFocusX: 50,
  launchFocusY: 20,
  launchImageZoom: 100,
  launchGreeting: '',
  inputPet: false,
  inputPetKind: 'sprite',
  inputPetSize: 64,
  inputPetImages: Object.freeze([]),
  showDesktopPet: false,
  quotaStaleLimitSec: 180,
  enableAntigravityCdpBridge: true,
  enableAgyCliQuotaBridge: true,
  agyCliQuotaIntervalSec: 60,
  autoLaunchAntigravityForQuota: false,
  quotaUrl: '',
  quotaToken: '',
  httpBridgePort: 47831,
  t3CdpPort: 0,
  pollIntervalMs: 1000,
});

const CONFIG_CHOICES = Object.freeze({
  language: ['en', 'zh-CN', 'zh-TW'],
  settingsLanguage: ['en', 'zh-CN', 'zh-TW'],
  fontFamily: ['sourceHan', 'googleSans', 'system', 'custom'],
  panelLayout: ['natural', 'matched'],
  density: ['compact', 'standard', 'spacious'],
  panelAnimation: ['none', 'slow', 'fast'],
  panelShadow: ['none', 'subtle', 'rich'],
  quotaIndicator: ['ring', 'bar'],
  cacheIndicator: ['icon', 'ring', 'bar'],
  labelCase: ['lowercase', 'titlecase'],
  resetFormat: ['compact', 'localized'],
  contextLayout: ['columns', 'rows'],
  turnLayout: ['columns', 'rows'],
  contextMarker: ['square', 'dot'],
  turnMarker: ['square', 'dot'],
  columnOrder: [
    'label,value,percent',
    'label,percent,value',
    'value,label,percent',
    'value,percent,label',
    'percent,label,value',
    'percent,value,label',
  ],
  usageScope: ['t3', 'all'],
  themeColor: ['blue', 'green', 'amber', 'rose', 'violet', 'teal'],
  effortTheme: ['auto', 'gemini', 'claude', 'codex'],
  geminiTheme: ['physical', 'ribbon', 'nebula'],
  claudeTheme: ['matrix', 'bars', 'spark'],
  codexTheme: ['nebula', 'beam', 'orb'],
  orchestratorMode: ['follow', 'dock', 'custom3d'],
  orchestrator3dStyle: ['chamber', 'helix', 'orbital', 'c-matrix', 'c-louver', 'c-spark', 'nebula', 'beam', 'orb'],
  orchestratorIcon: ['prism', 'gravity', 'semicircle', 'none'],
  effortMotion: ['fast', 'full'],
  effortTicks: ['highlight', 'dim', 'hidden'],
  launchLayout: ['top-left', 'bottom-left', 'top-right', 'bottom-right'],
  launchArrangement: ['vertical', 'horizontal-compact', 'horizontal-fill'],
  launchStyle: ['glass', 'dock', 'split'],
  launchHeaderStyle: ['poster', 'poster-bottom', 'pill'],
  launchImageEdge: ['crisp', 'frame'],
  launchModelsStyle: ['vertical', 'horizontal'],
  inputPetKind: ['sprite', 'custom'],
});

const CONFIG_BOOLEANS = Object.freeze([
  'hoverModelMenu',
  'showCacheInFooter',
  'cacheHitDecimal',
  'showSpeed',
  'speedEffects',
  'showCacheWarnings',
  'showContextWarnings',
  'showRequestErrors',
  'showQueueWarnings',
  'autoCompactEnabled',
  'showContextBreakdown',
  'columnLabel',
  'columnValue',
  'columnPercent',
  'highlightActiveModel',
  'hideUnavailableQuota',
  'showRightSidebar',
  'showSideChatCapsules',
  'showTimeline',
  'showWeeklyInCompact',
  'showRequestMetrics',
  'showAvgTps',
  'showTurnMetrics',
  'showCompactionCount',
  'showConversationUsage',
  'showUsageActivity',
  'showModelUsage',
  'usageTooltipDelay',
  'customBubbleColorEnabled',
  'modelEffortPicker',
  'hideModelTags',
  'hideDefaultEffort',
  'customizeModelList',
  'showEffortBar',
  'showModelDots',
  'launchPanel',
  'launchShowQuota',
  'launchShowUsage',
  'launchShowHeatmap',
  'launchShowModels',
  'inputPet',
  'showDesktopPet',
  'enableAntigravityCdpBridge',
  'enableAgyCliQuotaBridge',
  'autoLaunchAntigravityForQuota',
]);

const CONFIG_INTEGERS = Object.freeze({
  cacheWarnMin: [1, 998],
  cacheColdMin: [2, 999],
  contextWarnPct: [1, 98],
  contextCriticalPct: [2, 99],
  queueWarnSec: [1, 999],
  autoCompactThresholdPct: [50, 95],
  autoCompactThresholdK: [0, 2000],
  rightSidebarWidth: [260, 620],
  launchPanelWidth: [560, 1440],
  launchPanelHeight: [0, 960],
  launchInfoWidth: [18, 76],
  launchFocusX: [0, 100],
  launchFocusY: [0, 100],
  launchImageZoom: [100, 300],
  inputPetSize: [40, 112],
  quotaStaleLimitSec: [60, 3600],
  agyCliQuotaIntervalSec: [30, 600],
  httpBridgePort: [0, 65535],
  t3CdpPort: [0, 65535],
  pollIntervalMs: [400, 60000],
});

const CONFIG_STRINGS = Object.freeze(['quotaUrl', 'quotaToken']);
const PET_IMAGE_STATES = Object.freeze(['idle', 'running', 'done', 'failed', 'sleeping']);
const cleanFontString = value => String(value).replace(/[;{}\r\n]/g, '').trim().slice(0, 120);
const cleanGreeting = value => String(value).replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, 200);

export function validateConfigPatch(raw = {}) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const aliased = { ...raw };
  if (typeof aliased.showCacheHitInFooter === 'boolean' && typeof aliased.showCacheInFooter !== 'boolean') {
    aliased.showCacheInFooter = aliased.showCacheHitInFooter;
  }
  if (typeof aliased.speedAnimation === 'boolean' && typeof aliased.speedEffects !== 'boolean') {
    aliased.speedEffects = aliased.speedAnimation;
  }
  if (typeof aliased.theme === 'string' && !aliased.effortTheme) aliased.effortTheme = aliased.theme;
  if (typeof aliased.motion === 'string' && !aliased.effortMotion) aliased.effortMotion = aliased.motion;
  if (typeof aliased.ticks === 'string' && !aliased.effortTicks) aliased.effortTicks = aliased.ticks;
  if (typeof aliased.customFont === 'string' && typeof aliased.customLatinFont !== 'string') {
    aliased.customLatinFont = aliased.customFont;
  }
  const out = {};
  for (const [key, allowed] of Object.entries(CONFIG_CHOICES)) {
    if (allowed.includes(aliased[key])) out[key] = aliased[key];
  }
  for (const key of CONFIG_BOOLEANS) {
    if (typeof aliased[key] === 'boolean') out[key] = aliased[key];
  }
  for (const [key, [min, max]] of Object.entries(CONFIG_INTEGERS)) {
    const val = aliased[key];
    if (typeof val === 'number' && Number.isInteger(val) && val >= min && val <= max) {
      out[key] = val;
    }
  }
  for (const key of CONFIG_STRINGS) {
    if (typeof aliased[key] === 'string') out[key] = aliased[key].trim().slice(0, 1024);
  }
  for (const key of ['customLatinFont', 'customCjkFont']) {
    if (typeof aliased[key] === 'string') out[key] = cleanFontString(aliased[key]);
  }
  if (typeof aliased.launchGreeting === 'string') {
    out.launchGreeting = cleanGreeting(aliased.launchGreeting);
  }
  if (typeof aliased.launchWallpaper === 'string') {
    const wp = aliased.launchWallpaper.trim();
    if (wp === 'none' || wp === 'custom' || /^wp-[a-z0-9_-]{1,56}$/i.test(wp)) {
      out.launchWallpaper = wp;
    }
  }
  if (Array.isArray(aliased.hiddenModels)) {
    const seen = new Set();
    const list = [];
    for (const item of aliased.hiddenModels) {
      if (typeof item !== 'string') continue;
      const trimmed = item.trim().slice(0, 120);
      if (!trimmed || seen.has(trimmed)) continue;
      seen.add(trimmed);
      list.push(trimmed);
      if (list.length >= 200) break;
    }
    out.hiddenModels = list;
  }
  if (Array.isArray(aliased.inputPetImages)) {
    out.inputPetImages = PET_IMAGE_STATES.filter(state => aliased.inputPetImages.includes(state));
  }
  return out;
}

export function normalizeConfig(raw = {}) {
  const valid = validateConfigPatch(raw);
  const next = { ...DEFAULT_CONFIG, ...valid };
  if (next.cacheColdMin <= next.cacheWarnMin) {
    if (next.cacheWarnMin < 999) next.cacheColdMin = next.cacheWarnMin + 1;
    else next.cacheWarnMin = next.cacheColdMin - 1;
  }
  if (next.contextCriticalPct <= next.contextWarnPct) {
    if (next.contextWarnPct < 99) next.contextCriticalPct = next.contextWarnPct + 1;
    else next.contextWarnPct = next.contextCriticalPct - 1;
  }
  if (next.showSpeed === false) next.speedEffects = false;
  next.hiddenModels = [...(next.hiddenModels || [])];
  next.inputPetImages = [...(next.inputPetImages || [])];
  return next;
}

export function resolvePackageRoot() {
  return resolve(dirname(fileURLToPath(import.meta.url)), '..');
}

export function resolveCapsuleDataDir(rootDir = resolvePackageRoot()) {
  return join(rootDir, '.capsule-data');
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
  const explicit = env.T3_DEVTOOLS_PORT_FILE?.trim();
  if (explicit) return explicit;
  const base = appDataBase(platform, env);
  const candidates = [];
  if (existsSync(base)) {
    try {
      for (const entry of readdirSync(base, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const m = /^(?:t3code(?:-v(\d+))?|t3\s*code(?:\s*\(beta\))?)$/i.exec(entry.name);
        if (!m) continue;
        const portPath = join(base, entry.name, 'DevToolsActivePort');
        const st = statSync(portPath, { throwIfNoEntry: false });
        if (!st?.isFile()) continue;
        candidates.push({
          path: portPath,
          mtimeMs: st.mtimeMs,
          ver: m[1] ? Number(m[1]) : 1,
          isV2: entry.name.toLowerCase() === 't3code-v2' ? 1 : 0,
        });
      }
    } catch {}
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs || b.ver - a.ver || b.isV2 - a.isV2);
    return candidates[0].path;
  }
  return join(base, 't3code-v2', 'DevToolsActivePort');
}

export function resolveT3StateDbPath(userDataDir = resolveT3UserDataDir()) {
  const fallback = join(userDataDir, 'statev2.sqlite');
  if (!existsSync(userDataDir)) return fallback;
  const candidates = [];
  try {
    for (const entry of readdirSync(userDataDir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const m = /^state(?:v(\d+))?\.sqlite$/i.exec(entry.name);
      if (!m) continue;
      const fullPath = join(userDataDir, entry.name);
      const st = statSync(fullPath, { throwIfNoEntry: false });
      if (!st?.isFile() || st.size <= 0) continue;
      const walSt = statSync(`${fullPath}-wal`, { throwIfNoEntry: false });
      candidates.push({
        path: fullPath,
        mtimeMs: Math.max(st.mtimeMs, walSt?.mtimeMs || 0),
        ver: m[1] ? Number(m[1]) : 1,
        isV2: entry.name.toLowerCase() === 'statev2.sqlite' ? 1 : 0,
      });
    }
  } catch {}
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs || b.ver - a.ver || b.isV2 - a.isV2);
    return candidates[0].path;
  }
  return fallback;
}

export function resolveT3WindowsExecutable(env = process.env) {
  const explicit = env.T3_EXECUTABLE?.trim();
  if (explicit) {
    const st = statSync(explicit, { throwIfNoEntry: false });
    if (st?.isFile()) {
      return { path: explicit, name: basename(explicit), mtimeMs: st.mtimeMs, size: st.size };
    }
  }
  const localAppData = env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
  const programFiles = env.ProgramFiles || env.PROGRAMFILES || 'C:\\Program Files';
  const rawDirs = [
    join(localAppData, 'Programs', 't3code'),
    join(localAppData, 'Programs', 'T3 Code'),
    join(localAppData, 'Programs', 'T3 Code (Beta)'),
    join(programFiles, 't3code'),
    join(programFiles, 'T3 Code'),
  ];
  const seen = new Set();
  const candidates = [];
  for (const dir of rawDirs) {
    const key = dir.toLowerCase();
    if (seen.has(key) || !existsSync(dir)) continue;
    seen.add(key);
    try {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile()) continue;
        if (!/^T3\s*Code.*\.exe$/i.test(entry.name) || /^Uninstall/i.test(entry.name)) continue;
        const fullPath = join(dir, entry.name);
        const st = statSync(fullPath, { throwIfNoEntry: false });
        if (!st?.isFile()) continue;
        candidates.push({
          path: fullPath,
          name: entry.name,
          mtimeMs: st.mtimeMs,
          size: st.size,
          nonBeta: /beta/i.test(entry.name) ? 0 : 1,
        });
      }
    } catch {}
  }
  if (candidates.length > 0) {
    candidates.sort((a, b) => b.mtimeMs - a.mtimeMs || b.nonBeta - a.nonBeta);
    const { path, name, mtimeMs, size } = candidates[0];
    return { path, name, mtimeMs, size };
  }
  return null;
}

export function resolveT3AsarPath(platform = process.platform, env = process.env) {
  if (platform === 'win32') {
    const exe = resolveT3WindowsExecutable(env);
    if (!exe) return '';
    const asar = join(dirname(exe.path), 'resources', 'app.asar');
    return existsSync(asar) ? asar : '';
  }
  if (platform === 'darwin') {
    const appRoots = ['/Applications', join(homedir(), 'Applications')];
    const candidates = [];
    for (const root of appRoots) {
      if (!existsSync(root)) continue;
      try {
        for (const entry of readdirSync(root, { withFileTypes: true })) {
          if (!entry.isDirectory() || !/^T3\s*Code.*\.app$/i.test(entry.name)) continue;
          const asar = join(root, entry.name, 'Contents', 'Resources', 'app.asar');
          const st = statSync(asar, { throwIfNoEntry: false });
          if (!st?.isFile()) continue;
          candidates.push({
            path: asar,
            mtimeMs: st.mtimeMs,
            nonBeta: /beta/i.test(entry.name) ? 0 : 1,
          });
        }
      } catch {}
    }
    if (candidates.length > 0) {
      candidates.sort((a, b) => b.nonBeta - a.nonBeta || b.mtimeMs - a.mtimeMs);
      return candidates[0].path;
    }
  }
  return '';
}

export function resolveAntigravityDevToolsPortFile(platform = process.platform, env = process.env) {
  return join(appDataBase(platform, env), 'Antigravity', 'DevToolsActivePort');
}

export function resolveAgyCliBinary(platform = process.platform, env = process.env) {
  const custom = env.T3_AGY_CLI_BIN?.trim();
  if (custom && existsSync(custom)) return custom;
  if (platform === 'win32') {
    const localAppData = env.LOCALAPPDATA || join(homedir(), 'AppData', 'Local');
    const winBin = join(localAppData, 'agy', 'bin', 'agy.exe');
    return existsSync(winBin) ? winBin : 'agy.exe';
  }
  const candidates = [
    join(homedir(), '.local', 'bin', 'agy'),
    '/opt/homebrew/bin/agy',
    '/usr/local/bin/agy',
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  return 'agy';
}

/** Exact SHA-256 directory hash used by T3 Code's resolveAntigravityInstanceDirectories. */
export function antigravityProfileHash(instanceId) {
  return createHash('sha256').update(String(instanceId || '')).digest('hex');
}

/** Short irreversible SHA-256 hash of a normalized account email (never logs or stores raw emails). */
export function emailHashOf(email) {
  const norm = String(email || '').trim().toLowerCase();
  if (!norm || !norm.includes('@')) return '';
  return createHash('sha256').update(norm).digest('hex').slice(0, 16);
}

export function resolveUsageDirectories(userDataDir = resolveT3UserDataDir(), usageScope = 't3') {
  const dirs = [];
  const seen = new Set();
  const addDir = dirPath => {
    if (!dirPath) return;
    const norm = resolve(dirPath);
    const key = process.platform === 'win32' ? norm.toLowerCase() : norm;
    if (seen.has(key)) return;
    if (existsSync(norm)) {
      seen.add(key);
      dirs.push(norm);
    }
  };

  const t3AgyRoot = join(userDataDir, 'providers', 'antigravity');
  if (existsSync(t3AgyRoot)) {
    try {
      for (const entry of readdirSync(t3AgyRoot, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        addDir(join(t3AgyRoot, entry.name, 'antigravity-acp', 'conversations'));
      }
    } catch {}
  }

  if (usageScope === 'all') {
    for (const product of ['antigravity', 'antigravity-ide', 'antigravity-cli']) {
      addDir(join(homedir(), '.gemini', product, 'conversations'));
    }
  }

  return dirs;
}

function readRawConfigFile(configPath) {
  if (!existsSync(configPath)) return {};
  try {
    const parsed = JSON.parse(readFileSync(configPath, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

export function loadConfig(rootDir = resolvePackageRoot(), env = process.env) {
  const configPath = join(rootDir, 'config.json');
  const merged = normalizeConfig(readRawConfigFile(configPath));
  if (env.T3_CDP_PORT) {
    const port = Number(env.T3_CDP_PORT);
    if (Number.isInteger(port) && port >= 0 && port <= 65535) merged.t3CdpPort = port;
  }
  if (env.T3_CAPSULE_QUOTA_URL !== undefined) merged.quotaUrl = String(env.T3_CAPSULE_QUOTA_URL).trim();
  if (env.T3_CAPSULE_QUOTA_TOKEN !== undefined) merged.quotaToken = String(env.T3_CAPSULE_QUOTA_TOKEN).trim();
  return merged;
}

export function saveConfig(patch = {}, rootDir = resolvePackageRoot(), env = process.env) {
  const configPath = join(rootDir, 'config.json');
  const current = normalizeConfig(readRawConfigFile(configPath));
  const valid = validateConfigPatch(patch);
  if ('cacheColdMin' in valid && !('cacheWarnMin' in valid) && valid.cacheColdMin <= current.cacheWarnMin) {
    valid.cacheWarnMin = Math.max(1, valid.cacheColdMin - 1);
  } else if ('cacheWarnMin' in valid && !('cacheColdMin' in valid) && valid.cacheWarnMin >= current.cacheColdMin) {
    valid.cacheColdMin = Math.min(999, valid.cacheWarnMin + 1);
  }
  if ('contextCriticalPct' in valid && !('contextWarnPct' in valid) && valid.contextCriticalPct <= current.contextWarnPct) {
    valid.contextWarnPct = Math.max(1, valid.contextCriticalPct - 1);
  } else if ('contextWarnPct' in valid && !('contextCriticalPct' in valid) && valid.contextWarnPct >= current.contextCriticalPct) {
    valid.contextCriticalPct = Math.min(99, valid.contextWarnPct + 1);
  }
  const next = normalizeConfig({ ...current, ...valid });
  mkdirSync(dirname(configPath), { recursive: true });
  const tmpPath = `${configPath}.${process.pid}.tmp`;
  writeFileSync(tmpPath, JSON.stringify(next, null, 2) + '\n', 'utf8');
  renameSync(tmpPath, configPath);
  return loadConfig(rootDir, env);
}
