import { closeSync, openSync, readSync } from 'node:fs';

/**
 * Centralized T3 Code UI/DB adapter definitions.
 * When a T3 Code upgrade alters DOM attributes, React Fiber props, or SQLite table versions,
 * updating the lists here propagates automatically to the runtime bundle and diagnostics.
 */
export const T3_DOM_SELECTORS = Object.freeze({
  composerShells: ['[data-slot="composer-shell"]', 'form[data-chat-composer-form="true"]'],
  composerFooter: ['[data-chat-composer-footer="true"]'],
  composerFooterControls: ['[data-chat-composer-controls="footer"]', '[data-chat-composer-footer-controls="true"]'],
  composerRestingControls: ['[data-chat-composer-resting-controls="true"]'],
  sideChatPane: ['[data-side-chat-pane]', '[data-testid="side-thread-pane"]'],
  rightPanel: ['[data-workspace-area="panel"]'],
  rightPanelTabList: ['[data-right-panel-tab-list="true"]'],
  rightPanelSurface: ['[data-right-panel-surface-content="true"]'],
  conversationArea: ['[data-workspace-area="conversation"]'],
  topbarControls: ['[data-panel-layout-controls="true"]', '[data-workspace-titlebar-controls="true"]'],
  modelTrigger: ['button[data-chat-provider-model-picker="true"]', 'button[class*="model-trigger"]', 'button'],
  modelTriggerIcon: ['[data-chat-provider-model-picker-icon]'],
  userMessage: ['[data-message-role="user"]'],
  userBubble: ['[data-user-message-bubble]', '[data-message-role="user"]'],
  assistantMessage: ['[data-message-role="assistant"]'],
  timelineRoot: ['[data-timeline-root="true"]'],
  timelineScroll: ['.messages-timeline-scroll'],
  chatCanvas: ['[data-chat-canvas="true"]', '[data-workspace-area="conversation"]'],
  timelineRow: ['[data-timeline-row-kind="message"]', '[data-timeline-row-kind="turn-fold"]'],
  composerEditor: ['[data-testid="composer-editor"][contenteditable="true"]', '[contenteditable="true"]'],
  newThreadButton: ['button[aria-label="New thread"]', 'button[aria-label="新建会话"]'],
});

export const T3_FIBER_PROPS = Object.freeze({
  threadId: ['activeThreadId', 'threadId'],
  threadRef: ['routeThreadRef', 'composerDraftTarget', 'threadRef', 'activeThread'],
  modelSelection: ['selectedModelSelection', 'activeThreadModelSelection', 'reportedModelSelection', 'activeProjectDefaultModelSelection'],
  modelSelectFn: ['onProviderModelSelect'],
  compactFn: ['onCompactContext'],
  providerStatuses: ['providerStatuses'],
  usage: ['usage'],
  composerModelOptions: ['composerModelOptions'],
  draftId: ['draftId'],
  routeKind: ['routeKind'],
  routeThreadRef: ['routeThreadRef'],
  composerDraftTarget: ['composerDraftTarget'],
  draftModelOptionsChangePaths: [
    ['onDraftModelOptionsChange'],
    ['effortColumn', 'props', 'traits', 'onDraftModelOptionsChange'],
  ],
});

export const T3_DRAFT_STORE_MATCHERS = Object.freeze({
  setModelSelection: [
    ['modelSelectionByProvider', 'replaceOptions'],
    ['modelSelectionByProvider', 'explicit'],
  ],
  setStickyModelSelection: [
    ['stickyModelSelectionByProvider', 'stickyActiveProvider'],
    ['stickyModelSelectionByProvider'],
  ],
});

export function buildNativeModelBubbleCss(selectors = T3_DOM_SELECTORS) {
  const iconSels = Array.isArray(selectors?.modelTriggerIcon) && selectors.modelTriggerIcon.length
    ? selectors.modelTriggerIcon
    : ['[data-chat-provider-model-picker-icon]'];
  const hideTagSelectors = iconSels
    .map(sel => `[data-t3-hide-tags="true"] ${sel} span[aria-hidden="true"]`)
    .join(',\n  ');
  return `
  [data-t3-composer-picker="enhanced"] button[data-t3-native-model-trigger="true"] {
    position: absolute !important; width: 0 !important; min-width: 0 !important; max-width: 0 !important;
    height: 0 !important; overflow: hidden !important; padding: 0 !important; margin: 0 !important;
    border: 0 !important; opacity: 0 !important; pointer-events: none !important;
  }
  ${hideTagSelectors} {
    display: none !important;
  }
`;
}

export const T3_SQLITE_TABLE_SUFFIXES = Object.freeze([
  'threads',
  'runs',
  'run_attempts',
  'provider_threads',
  'provider_turns',
  'turn_items',
]);

export function resolveT3SqliteTables(db) {
  const present = new Set();
  try {
    const rows = db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all();
    for (const row of rows) {
      if (row?.name) present.add(String(row.name));
    }
  } catch {}

  const versions = new Map();
  const re = /^(orchestration_v(\d+)_projection_)(?:threads|runs|run_attempts|provider_threads|provider_turns|turn_items)$/;
  for (const name of present) {
    const m = re.exec(name);
    if (!m) continue;
    const prefix = m[1];
    const ver = Number(m[2]);
    const rec = versions.get(prefix) || { prefix, ver, count: 0 };
    rec.count++;
    versions.set(prefix, rec);
  }

  let chosenPrefix = 'orchestration_v2_projection_';
  let schemaVersion = 2;
  if (versions.size > 0) {
    const best = [...versions.values()].sort((a, b) => b.ver - a.ver || b.count - a.count)[0];
    chosenPrefix = best.prefix;
    schemaVersion = best.ver;
  }

  const tables = {
    threads: `${chosenPrefix}threads`,
    messages: `${chosenPrefix}messages`,
    runs: `${chosenPrefix}runs`,
    runAttempts: `${chosenPrefix}run_attempts`,
    providerThreads: `${chosenPrefix}provider_threads`,
    providerTurns: `${chosenPrefix}provider_turns`,
    turnItems: `${chosenPrefix}turn_items`,
  };
  const missing = T3_SQLITE_TABLE_SUFFIXES
    .map(suffix => `${chosenPrefix}${suffix}`)
    .filter(name => !present.has(name));
  return { prefix: chosenPrefix, schemaVersion, tables, present, missing };
}

/** Zero-dependency pure-Node ASAR package.json version reader. */
export function readAsarPackageVersion(asarPath) {
  if (!asarPath || typeof asarPath !== 'string') return '';
  let fd = null;
  try {
    fd = openSync(asarPath, 'r');
    const prefix = Buffer.alloc(16);
    if (readSync(fd, prefix, 0, 16, 0) < 16) return '';

    const headerObjSize = prefix.readUInt32LE(4);
    const headerLen = prefix.readUInt32LE(12);
    if (headerLen <= 0 || headerLen > 16 * 1024 * 1024 || headerObjSize < headerLen + 8) return '';

    const headerBuf = Buffer.alloc(headerLen);
    if (readSync(fd, headerBuf, 0, headerLen, 16) < headerLen) return '';
    const header = JSON.parse(headerBuf.toString('utf8'));

    const entry = header?.files?.['package.json'];
    const size = Number(entry?.size);
    const offset = Number(entry?.offset);
    if (!Number.isFinite(size) || size <= 0 || size >= 1_000_000 || !Number.isFinite(offset) || offset < 0) {
      return '';
    }

    const dataBaseOffset = 8 + headerObjSize;
    const pkgBuf = Buffer.alloc(size);
    if (readSync(fd, pkgBuf, 0, size, dataBaseOffset + offset) < size) return '';
    const pkg = JSON.parse(pkgBuf.toString('utf8'));
    return String(pkg?.version || '').trim();
  } catch {
    return '';
  } finally {
    if (fd !== null) {
      try { closeSync(fd); } catch {}
    }
  }
}
