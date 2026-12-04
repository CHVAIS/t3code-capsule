// Right-side agy-capsule sidebar stylesheet, HTML template, and runtime controller.
// Runs safely inside a ShadowRoot while inheriting T3 Code's :root CSS tokens.
import { createMotionThemes } from './motion_themes.mjs';
import { buildUsageUiCode } from './usage_history.mjs';
import { BUBBLE_COLOR_PRESETS } from './bubble_colors.mjs';
import { DEFAULT_CONFIG } from './paths.mjs';

const FX_ICON_SVG = {
  prism: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M1.2 8H4.6"/><path d="M7.6 4.4L10.6 8L7.6 11.6L4.6 8Z"/><path d="M11.6 4.8H14.8M11.9 8H14.8M11.6 11.2H14.8"/></svg>',
  gravity: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" aria-hidden="true"><circle cx="8" cy="8" r="2.05" fill="currentColor" stroke="none"/><path d="M3.4 4.8A5.6 5.6 0 0 1 11.2 3.4"/><circle cx="11.6" cy="3.8" r="1.1" fill="currentColor" stroke="none"/><path d="M12.6 11.2A5.6 5.6 0 0 1 4.8 12.6"/><circle cx="4.4" cy="12.2" r="1.1" fill="currentColor" stroke="none"/></svg>',
  semicircle: '<svg width="13" height="13" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><circle cx="8" cy="12.2" r="1.8" fill="currentColor" stroke="none"/><circle cx="2.2" cy="8.7" r="1.12"/><circle cx="4.5" cy="5.8" r="1.12"/><circle cx="8" cy="4.7" r="1.12"/><circle cx="11.5" cy="5.8" r="1.12"/><circle cx="13.8" cy="8.7" r="1.12"/></svg>',
};

export const CAPSULE_LOGO_SVG = `<svg viewBox="0 0 128 128" width="16" height="16" fill="none" aria-hidden="true">
  <rect x="14" y="14" width="100" height="100" rx="22" fill="#1E1B2E" stroke="#8B5CF6" stroke-width="6"/>
  <rect x="28" y="32" width="20" height="20" rx="4" fill="#EC4899"/>
  <rect x="54" y="32" width="20" height="20" rx="4" fill="#8B5CF6"/>
  <rect x="80" y="32" width="20" height="20" rx="4" fill="#8B5CF6"/>
  <rect x="28" y="58" width="20" height="20" rx="4" fill="#3B82F6"/>
  <rect x="54" y="58" width="20" height="20" rx="4" fill="#10B981"/>
  <rect x="80" y="58" width="20" height="20" rx="4" fill="#334155" stroke="#64748B" stroke-width="2"/>
  <rect x="28" y="86" width="72" height="10" rx="5" fill="#334155"/>
  <rect x="28" y="86" width="52" height="10" rx="5" fill="#F59E0B"/>
</svg>`;

const PV_SVG = {
  db: '<svg class="pv-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>',
  clock: '<svg class="pv-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>',
  cal: '<svg class="pv-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>',
  check: '<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="flex-shrink:0"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>',
  ring: '<svg width="13" height="13" viewBox="0 0 18 18" style="transform:rotate(-90deg);flex-shrink:0"><circle cx="9" cy="9" r="6.5" fill="none" stroke="rgba(142,142,147,0.28)" stroke-width="2.4"/><circle cx="9" cy="9" r="6.5" fill="none" stroke="#4ea84e" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="40.84" stroke-dashoffset="6.1"/></svg>',
};

const PV_CARD_PREVIEW = {
  highlightActiveModel: `<div class="pv-active-model">
    <div class="pv-qm-row pv-qm-active"><span class="pv-qm-name">Gemini<span class="pv-qm-dot"></span></span><span class="pv-qm-bar"><span style="width:85%"></span></span><span class="pv-qm-pct">85%</span></div>
    <div class="pv-qm-row pv-qm-other"><span class="pv-qm-name">Claude</span><span class="pv-qm-bar"><span style="width:60%"></span></span><span class="pv-qm-pct">60%</span></div>
  </div>`,
  hideUnavailableQuota: `<div class="pv-hide-quota">
    <span class="pv-pill pv-hq-pill"><span class="pv-hq-miss">${PV_SVG.clock}<span>--%</span></span><span class="pv-hq-keep">${PV_SVG.cal}<span>85%</span></span></span>
    <span class="pv-pill pv-hq-pill"><span class="pv-hq-zero">${PV_SVG.clock}<span>0%</span></span><span class="pv-hq-keep">${PV_SVG.cal}<span>85%</span></span></span>
  </div>`,
  showCacheInFooter: `<span class="pv-pill">${PV_SVG.db}<span>42%</span><span class="pv-cache-hit-value">· <span data-i18n="cache">cache</span> 78%</span></span>`,
  showCacheWarnings: `<div class="pv-cache-warn">
    <span class="pv-pill pv-ca-1">${PV_SVG.db}<span data-cache-pv="fresh">&lt;3m</span></span>
    <span class="pv-pill pv-ca-2">${PV_SVG.db}<span data-cache-pv="warn">3m+</span></span>
    <span class="pv-pill pv-ca-3">${PV_SVG.db}<span data-cache-pv="cold">4m+</span></span>
  </div>`,
  showContextWarnings: `<div class="pv-ctx-warn">
    <span class="pv-pill pv-cw-1">${PV_SVG.db}<span class="pv-cw-val">40%</span></span>
    <span class="pv-pill pv-cw-2">${PV_SVG.db}<span class="pv-cw-val">75%</span></span>
    <span class="pv-pill pv-cw-3">${PV_SVG.db}<span class="pv-cw-val">90%</span></span>
  </div>`,
  autoCompactEnabled: `<div class="pv-ctx-warn">
    <span class="pv-pill pv-ac-pill">${PV_SVG.db}<span data-auto-compact-pv>&ge; 85% &rarr; /compact</span></span>
  </div>`,
  showRequestMetrics: `<div class="pv-req-line">
    <div class="pv-pill pv-req-pill"><span>TTFT 1.0s–3.0s</span><span><b>100.0 tok/s</b></span></div>
  </div>`,
  showUsageActivity: `<div class="pv-usage-heat">${[0, 1, 0, 2, 3, 1, 0, 4, 2, 1, 3, 0, 1, 2, 4, 3, 1, 2].map(l => `<i class="usage-cell" data-level="${l}"></i>`).join('')}</div>`,
  showModelUsage: `<div class="pv-usage-bars">${[[5, 3], [8, 2], [4, 6], [9, 5], [6, 2], [10, 7], [7, 4], [3, 2]].map(([a, b]) => `<span><i style="height:${b}px;background:#e86a24"></i><i style="height:${a}px;background:#388bfd"></i></span>`).join('')}</div>`,
};

const LAYOUT_OPTIONS = [
  ['columns', 'layoutColumns', '<span class="seg-ico seg-ico-cols" aria-hidden="true"><i></i><i></i><i></i></span>'],
  ['rows', 'layoutRows', '<span class="seg-ico seg-ico-rows" aria-hidden="true"><i></i><i></i><i></i></span>'],
];
const MARKER_OPTIONS = [
  ['square', 'markerSquare', '<span class="seg-ico seg-ico-marker" aria-hidden="true"></span>'],
  ['dot', 'markerDot', '<span class="seg-ico seg-ico-marker seg-ico-dot" aria-hidden="true"></span>'],
];
const CONTEXT_PREVIEW_ITEMS = [
  ['turn0', '#d4940a', '14.6K', '3%'],
  ['read', '#388bfd', '120K', '23%'],
  ['think', '#00b386', '30.8K', '6%'],
  ['write', '#e86a24', '16.1K', '3%'],
];

const renderCheckCard = ({ id, helpId = id, key, tip = '', checked = false, preview = PV_CARD_PREVIEW[key] || '' }) => `
  <div class="setting-card${tip ? ' metric-setting' : ''}" data-setting-card="${key}" data-checked="${checked}">
    <div class="setting-head">
      <label class="setting-check">
        <input id="${id}" name="${key}" type="checkbox"${checked ? ' checked' : ''}${tip ? ` aria-describedby="help-${helpId}"` : ''} />
        <span data-i18n="${key}"></span>
      </label>${tip ? `<span class="setting-help-dot" aria-hidden="true">?</span>` : ''}
    </div>
    ${preview ? `<div class="setting-preview" aria-hidden="true">${preview}</div>` : ''}
    ${tip ? `<div class="metric-help" id="help-${helpId}" role="tooltip" data-i18n="${tip}"></div>` : ''}
  </div>`;

const renderPickCard = (key, items, { helpId = key, tip = '' } = {}) => `
  <div class="setting-card${tip ? ' metric-setting' : ''}" data-setting-card="${key}">
    <div class="setting-head"><span class="setting-label" data-i18n="${key}"></span>${tip ? `<span class="setting-help-dot" aria-hidden="true">?</span>` : ''}
      <div class="pv-pick-inline">
        ${items.map(([val, labelKey, iconHtml]) => `<button type="button" class="pv-swatch pv-swatch-icon" data-pick-setting="${key}" data-pick-value="${val}" data-pick-label="${labelKey}"${tip ? ` aria-describedby="help-${helpId}"` : ''}>${iconHtml}</button>`).join('')}
      </div>
    </div>
    ${tip ? `<div class="metric-help" id="help-${helpId}" role="tooltip" data-i18n="${tip}"></div>` : ''}
  </div>`;

const renderSeg = (key, options) => `<div class="setting-seg" role="group">${options.map(([value, labelKey, icon]) => `<button type="button" class="setting-seg-opt" data-pick-setting="${key}" data-pick-value="${value}" data-pick-label="${labelKey}">${icon}</button>`).join('')}</div>`;

export const SIDEBAR_CSS = `
  :host {
    display: block;
    height: 100%;
    min-height: 0;
    color: var(--foreground, #18181b);
    background: var(--background, #ffffff);
    font-family: var(--agy-font-family, "Noto Sans SC", "Source Han Sans CN", -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif);
  }
  * { box-sizing: border-box; }
  .sidebar-root {
    height: 100%;
    overflow-y: auto;
    overflow-x: hidden;
    scrollbar-width: thin;
    background: var(--background, #ffffff);
    color: var(--foreground, #18181b);
    font-family: var(--agy-font-family, "Noto Sans SC", "Source Han Sans CN", -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif);
    font-size: 13.5px;
    line-height: 1.32;
    user-select: none;
    -webkit-font-smoothing: antialiased;
    --agy-theme-accent: #3b82f6;
    --agy-row-gap: 4px;
    --agy-section-gap: 6px;
    --agy-pad-y: 8px;
    --agy-pad-x: 10px;
  }
  .sidebar-content { padding: 10px 14px 16px; }
  .sidebar-nav {
    position: sticky; top: 0; z-index: 20;
    margin: -10px -14px 10px; padding: 8px 14px;
    background: var(--background, #ffffff);
    border-bottom: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 65%, transparent);
  }
  .sidebar-tabs {
    position: relative; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-items: center;
    max-width: 1120px; margin: 0 auto; padding: 2.5px; border-radius: 7px;
    background: color-mix(in srgb, var(--foreground, #18181b) 6%, var(--background, #ffffff));
    border: 1px solid color-mix(in srgb, var(--foreground, #18181b) 10%, transparent);
  }
  .sidebar-tabs button {
    position: relative; z-index: 1; min-width: 0; min-height: 26px; padding: 3px 8px; border: 0; border-radius: 5px;
    background: transparent; color: var(--muted-foreground, #71717a);
    font: inherit; font-size: 12.5px; font-weight: 500; cursor: pointer; transition: color .15s ease;
  }
  .sidebar-tabs button[aria-selected="true"] { color: var(--foreground, #18181b); font-weight: 600; }
  .sidebar-tabs button:hover { color: var(--foreground, #18181b); }
  .sidebar-tabs button:focus-visible { outline: 2px solid #388bfd; outline-offset: 1px; }
  .sidebar-toggle-track { position: absolute; inset: 2.5px; border-radius: 5px; pointer-events: none; }
  .sidebar-toggle-thumb {
    display: block; width: calc(100% / 3); height: 100%; border-radius: 5px;
    background: var(--card, color-mix(in srgb, var(--foreground, #18181b) 12%, var(--background, #ffffff)));
    box-shadow: 0 1px 2.5px rgba(0,0,0,.16), inset 0 0 0 1px color-mix(in srgb, var(--foreground, #18181b) 12%, transparent);
    transform: translateX(0); transition: transform .18s cubic-bezier(.22,1,.36,1);
  }
  .sidebar-tabs[data-view="settings"] .sidebar-toggle-thumb { transform: translateX(100%); }
  .sidebar-tabs[data-view="fx"] .sidebar-toggle-thumb { transform: translateX(200%); }
  .sidebar-view[hidden] { display: none !important; }

  .panel { width: 100%; max-width: 1120px; margin: 0 auto; min-width: 0; padding: 2px 0; container-type: inline-size; container-name: stats; }
  .stats-layout { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; min-width: 0; }
  .stats-context { min-width: 0; }
  .stats-quota { display: grid; grid-template-columns: minmax(0, 1fr); gap: calc(var(--agy-section-gap) + 4px); align-items: start; min-width: 0; }
  .divider { height: 1px; background: var(--border, rgba(142,142,147,.24)); margin: 9px 0; }
  .divider:has(+ #quota-root:empty) { display: none; }

  .cache-bar {
    display: flex; justify-content: space-between; align-items: center; gap: 8px;
    font-size: 13.5px; line-height: 1.35;
    padding-bottom: var(--agy-section-gap); margin-bottom: var(--agy-section-gap);
    border-bottom: 1px solid var(--border, rgba(142,142,147,.24));
  }
  .cache-left {
    display: inline-flex; align-items: center; gap: 5px; font-weight: 500;
    color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); white-space: nowrap;
  }
  .cache-left > .dot { width: 10px; height: 10px; flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; }
  .sidebar-root[data-cache-indicator="ring"] .cache-left > .dot { width: 14px; height: 14px; }
  .cache-left > .dot:empty { display: none !important; }
  .cache-meter { flex: 1; min-width: 32px; height: 4px; border-radius: 999px; background: rgba(142,142,147,.24); overflow: hidden; }
  .cache-meter[hidden] { display: none; }
  .cache-meter > span { display: block; height: 100%; width: 0%; border-radius: inherit; transition: width .35s linear, background-color .25s ease; }
  .cache-pct { font-variant-numeric: tabular-nums; font-size: 13.5px; white-space: nowrap; }
  .cache-k { text-align: right; color: var(--muted-foreground, #71717a); white-space: nowrap; font-variant-numeric: tabular-nums; font-size: 13.5px; }
  .cache-k:empty { display: none; }

  .summary-row { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 12px; row-gap: 4px; margin-bottom: 6px; }
  .used-pct { font-size: 13.5px; color: var(--muted-foreground, #71717a); }
  .used-pct > #used-pct { font-weight: 500; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  .sidebar-root[data-context-tone="warning"] #used-pct { color: #d4940a; font-weight: 600; }
  .sidebar-root[data-context-tone="error"] #used-pct { color: #e06c75; font-weight: 600; }
  .sidebar-root[data-context-tone="compacted"] #used-pct { color: #4ea84e; font-weight: 600; }
  .sidebar-root[data-context-tone="compacting"] #used-pct { color: #d4940a; font-weight: 600; }
  .sidebar-root[data-context-tone="compacted"] .used-pct > [data-i18n="used"],
  .sidebar-root[data-context-tone="compacting"] .used-pct > [data-i18n="used"] { display: none; }
  .sidebar-root[data-context-tone="compacted"] .progress-track { background: rgba(78, 168, 78, 0.22); }
  .used-fraction { margin-left: auto; white-space: nowrap; font-size: 13.5px; color: var(--muted-foreground, #71717a); font-variant-numeric: tabular-nums; }
  .progress-track { position: relative; width: 100%; height: 4px; background: rgba(142,142,147,.24); border-radius: 999px; display: flex; gap: 1.5px; overflow: hidden; margin-bottom: 8px; }
  .seg { height: 100%; border-radius: 999px; transition: width .25s ease; }

  .list, .turn-bar-list { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); align-items: start; gap: 6px; row-gap: var(--agy-row-gap); }
  .turn-bar-list { grid-template-columns: minmax(calc((100% - 18px) / 4), max-content) minmax(0, 1fr) calc((100% - 18px) / 4) calc((100% - 18px) / 4); }
  .item-row, .turn-bar-item { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; column-gap: 5px; row-gap: 2px; min-width: 0; }
  .item-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .item-label, .turn-bar-label, .turn-bar-short { color: var(--muted-foreground, #71717a); font-size: 13.5px; line-height: 1.25; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .item-row > .dot, .turn-bar-line { grid-row: 1 / span 2; align-self: stretch; width: 2.5px; margin: 2px 0; border-radius: 99px; flex-shrink: 0; }
  .item-row > .dot { grid-row: 1; }
  .turn-bar-line { background: color-mix(in srgb, var(--muted-foreground, #71717a) 55%, transparent); }
  .item-k, .item-pct, .turn-bar-val { grid-column: 2; color: var(--muted-foreground, #71717a); white-space: nowrap; font-variant-numeric: tabular-nums; font-size: 13.5px; line-height: 1.25; }
  .sidebar-root:not([data-context-layout="rows"]) .item-pct { display: none; }
  .sidebar-root[data-column-percent="true"]:not([data-context-layout="rows"]) .item-pct { display: block; }
  .sidebar-root[data-column-label="false"]:not([data-context-layout="rows"]) .item-label,
  .sidebar-root[data-column-value="false"]:not([data-context-layout="rows"]) .item-k { display: none; }
  .sidebar-root[data-context-layout="rows"] .list { grid-template-columns: auto minmax(0, 1fr) auto auto; column-gap: 8px; align-items: center; }
  .sidebar-root[data-context-layout="rows"] .item-row,
  .sidebar-root[data-turn-layout="rows"] .turn-bar-item { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; align-items: center; }
  .sidebar-root[data-context-layout="rows"] .item-body { grid-column: 2 / -1; display: grid; grid-template-columns: subgrid; align-items: center; }
  .sidebar-root[data-context-layout="rows"] .item-label { grid-column: 1; grid-row: 1; }
  .sidebar-root[data-context-layout="rows"] .item-pct { grid-column: 2; grid-row: 1; justify-self: end; margin-right: 4px; }
  .sidebar-root[data-context-layout="rows"] .item-k { grid-column: 3; grid-row: 1; justify-self: end; }
  .sidebar-root[data-context-layout="rows"] .item-row > .dot,
  .sidebar-root[data-turn-layout="rows"] .turn-bar-line { grid-column: 1; grid-row: 1; align-self: center; width: 10px; height: 10px; margin: 0; border-radius: 3px; }
  .sidebar-root[data-context-marker="dot"][data-context-layout="rows"] .item-row > .dot,
  .sidebar-root[data-turn-marker="dot"][data-turn-layout="rows"] .turn-bar-line { border-radius: 50%; }
  .sidebar-root[data-turn-layout="rows"] .turn-bar-list { grid-template-columns: auto minmax(0, 1fr) auto; column-gap: 8px; row-gap: var(--agy-row-gap); align-items: center; }
  .sidebar-root[data-turn-layout="rows"] .turn-bar-label { grid-column: 2; grid-row: 1; display: block; }
  .sidebar-root[data-turn-layout="rows"] .turn-bar-short { display: none; }
  .sidebar-root[data-turn-layout="rows"] .turn-bar-val { grid-column: 3; grid-row: 1; justify-self: end; }
  .turn-bar-item[data-turn-row="requests"] { container-type: inline-size; }
  .turn-bar-short { display: none; }
  @container (max-width: 39px) {
    .turn-bar-item[data-turn-row="requests"] .turn-bar-label { display: none; }
    .turn-bar-item[data-turn-row="requests"] .turn-bar-short { display: block; }
  }
  .sidebar-root[data-show-context-breakdown="false"] .panel .list { display: none; }
  .item-label { order: var(--agy-order-label, 0); }
  .item-k { order: var(--agy-order-value, 1); }
  .item-pct { order: var(--agy-order-percent, 2); }

  .generation-block { margin-top: var(--agy-section-gap); padding-top: var(--agy-section-gap); border-top: 1px solid var(--border, rgba(142,142,147,.24)); color: var(--muted-foreground, #71717a); font-variant-numeric: tabular-nums; }
  .generation-block[hidden] { display: none !important; }
  .generation-grid { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 5px 10px; align-items: baseline; }
  .generation-row { display: inline-flex; align-items: baseline; gap: 4px; min-width: 0; font-size: 13px; color: var(--muted-foreground, #71717a); }
  [data-generation-row="speed"] { justify-self: end; }
  .generation-row > :last-child { font-weight: 500; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  [data-generation-row="timing"] > :last-child { font-weight: 400; color: var(--muted-foreground, #71717a); }

  .quota-acct-row { font-size: 11.5px; color: var(--muted-foreground, #71717a); margin-bottom: 2px; display: flex; align-items: center; gap: 6px; }
  .quota-acct-row:empty { display: none; }
  .quota-group { margin: 0; min-width: 0; }
  .quota-group-title {
    display: flex; align-items: center; gap: 5px;
    font-size: 13.5px; font-weight: 500;
    color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent);
    margin-bottom: var(--agy-row-gap);
  }
  .quota-active-dot { width: 5px; height: 5px; border-radius: 50%; background: #4ea84e; flex-shrink: 0; }
  .quota-group.is-dimmed { opacity: .52; }
  .quota-bucket { margin-bottom: var(--agy-row-gap); }
  .quota-bucket:last-child { margin-bottom: 0; }
  .quota-line1 {
    display: grid; grid-template-columns: 54px minmax(58px, 1fr) minmax(46px, auto);
    align-items: center; column-gap: 8px; font-size: 13.5px; font-variant-numeric: tabular-nums;
  }
  .sidebar-root[data-language^="zh"] .quota-line1 { grid-template-columns: 42px minmax(58px, 1fr) minmax(46px, auto); }
  .sidebar-root[data-quota-indicator="bar"] .quota-line1 { grid-template-columns: 54px minmax(0, 1fr) minmax(46px, auto); }
  .sidebar-root[data-language^="zh"][data-quota-indicator="bar"] .quota-line1 { grid-template-columns: 42px minmax(0, 1fr) minmax(46px, auto); }
  .quota-group:not(:has(.quota-mid:not(:empty))) .quota-line1 { grid-template-columns: 54px minmax(0, 1fr); }
  .sidebar-root[data-language^="zh"] .quota-group:not(:has(.quota-mid:not(:empty))) .quota-line1 { grid-template-columns: 42px minmax(0, 1fr); }
  .quota-group:not(:has(.quota-mid:not(:empty))) .quota-mid { display: none; }
  .quota-label { color: var(--muted-foreground, #71717a); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
  .quota-mid { text-align: right; color: var(--muted-foreground, #71717a); white-space: nowrap; }
  .quota-right { display: flex; justify-content: flex-end; align-items: center; gap: 6px; color: var(--muted-foreground, #71717a); white-space: nowrap; }
  .sidebar-root[data-quota-indicator="bar"] .quota-right { min-width: 0; justify-content: flex-start; }
  .sidebar-root[data-quota-indicator="bar"] .quota-right > span:first-child { min-width: 34px; text-align: right; }
  .quota-meter { display: inline-block; flex: 1; min-width: 20px; height: 4px; background: rgba(142,142,147,.24); border-radius: 99px; overflow: hidden; }
  .quota-meter > span { display: block; height: 100%; border-radius: inherit; }
  .quota-note { font-size: 12px; color: var(--muted-foreground, #71717a); line-height: 1.4; }
  .quota-cooldown { margin-top: 8px; padding-top: 7px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 65%, transparent); }
  .quota-cooldown-title { font-size: 11.5px; color: var(--muted-foreground, #71717a); margin-bottom: 4px; }

  .stats-usage {
    grid-column: 1 / -1; display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(260px, 100%), 1fr));
    align-items: start; gap: calc(var(--agy-section-gap) + 6px); min-width: 0;
    margin-top: var(--agy-section-gap); padding-top: calc(var(--agy-section-gap) + 2px);
    border-top: 1px solid var(--border, rgba(142,142,147,.24));
  }
  .stats-usage[hidden], .usage-block[hidden] { display: none !important; }
  .usage-block { display: flex; flex-direction: column; gap: var(--agy-section-gap); min-width: 0; container-type: inline-size; container-name: usage; font-variant-numeric: tabular-nums; }
  .usage-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .usage-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  .usage-seg { display: inline-flex; flex-shrink: 0; gap: 2px; padding: 2px; border-radius: 6px; background: color-mix(in srgb, var(--foreground, #18181b) 6%, transparent); border: 1px solid color-mix(in srgb, var(--foreground, #18181b) 12%, transparent); }
  .usage-seg button { padding: 1px 7px; border: 0; border-radius: 4px; background: transparent; color: var(--muted-foreground, #71717a); font: inherit; font-size: 11.5px; cursor: pointer; }
  .usage-seg button:hover, .usage-seg button[aria-pressed="true"] { color: var(--foreground, #18181b); }
  .usage-seg button[aria-pressed="true"] { background: var(--card, color-mix(in srgb, var(--foreground, #18181b) 14%, var(--background, #ffffff))); box-shadow: 0 1px 2px rgba(0,0,0,.08); }
  .usage-note, .usage-foot, .usage-total > span { font-size: 11.5px; color: var(--muted-foreground, #71717a); }
  .usage-totals { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 6px; }
  .usage-total { display: flex; flex-direction: column; min-width: 0; }
  .usage-total > span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .usage-total > b { overflow: hidden; text-overflow: ellipsis; font-weight: 500; white-space: nowrap; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  .usage-heat { --usage-cell: 10px; display: flex; justify-content: flex-end; gap: 2px; width: fit-content; max-width: 100%; padding-top: 14px; overflow: hidden; }
  .usage-heat-col { position: relative; flex: none; display: flex; flex-direction: column; gap: 2px; }
  .usage-heat-month { position: absolute; left: 0; top: -14px; font-size: 10px; line-height: 12px; white-space: nowrap; color: var(--muted-foreground, #71717a); }
  .usage-heat-col:nth-last-child(-n+2) .usage-heat-month { left: auto; right: 0; }
  .usage-cell { display: block; flex: none; width: var(--usage-cell, 10px); height: var(--usage-cell, 10px); border-radius: 2px; background: color-mix(in srgb, var(--foreground, #18181b) 9%, transparent); }
  .usage-heat[data-scale="week"] .usage-cell { height: calc(7 * var(--usage-cell) + 12px); }
  .usage-cell[data-level="1"] { background: color-mix(in srgb, #388bfd 32%, transparent); }
  .usage-cell[data-level="2"] { background: color-mix(in srgb, #388bfd 54%, transparent); }
  .usage-cell[data-level="3"] { background: color-mix(in srgb, #388bfd 76%, transparent); }
  .usage-cell[data-level="4"] { background: #388bfd; }
  .usage-cell[data-future] { visibility: hidden; }
  @container usage (width < 634px) { .usage-heat-col:nth-last-child(n+40) { display: none; } }
  @container usage (width < 466px) { .usage-heat-col:nth-last-child(n+27) { display: none; } }
  @container usage (width < 310px) { .usage-heat-col:nth-last-child(n+22) { display: none; } }
  @container usage (width < 250px) { .usage-heat-col:nth-last-child(n+18) { display: none; } }
  @container usage (width < 202px) { .usage-heat-col:nth-last-child(n+14) { display: none; } }
  .usage-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .usage-foot > :first-child { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .usage-legend { display: inline-flex; flex-shrink: 0; align-items: center; gap: 3px; }
  .usage-nav { display: flex; align-items: center; gap: 4px; min-height: 20px; font-size: 11.5px; color: var(--muted-foreground, #71717a); }
  .usage-nav button[data-usage-shift] { flex: none; width: 18px; height: 18px; padding: 0; border: 0; border-radius: 4px; background: transparent; color: inherit; font: inherit; font-size: 14px; line-height: 1; cursor: pointer; }
  .usage-nav button[data-usage-shift]:hover:enabled { color: var(--foreground, #18181b); background: color-mix(in srgb, var(--foreground, #18181b) 8%, transparent); }
  .usage-nav button[data-usage-shift]:disabled { opacity: .35; cursor: default; }
  .usage-nav button[data-usage-shift]:focus-visible { outline: 2px solid #388bfd; outline-offset: 1px; }
  .usage-range { flex: 0 1 auto; min-width: 0; display: inline-flex; align-items: center; height: 20px; padding: 0 5px; font-size: 11.5px; line-height: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  button.usage-range { gap: 3px; border: 0; border-radius: 4px; background: transparent; color: inherit; font: inherit; cursor: pointer; transition: background .1s ease, color .1s ease; }
  button.usage-range:hover, button.usage-range[aria-expanded="true"] { color: var(--foreground, #18181b); background: color-mix(in srgb, var(--foreground, #18181b) 8%, transparent); }
  button.usage-range:focus-visible { outline: 2px solid #388bfd; outline-offset: 1px; }
  .usage-range-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .usage-range-caret { flex: none; font-size: 9px; opacity: .7; transition: transform .14s ease; }
  .usage-range[aria-expanded="true"] .usage-range-caret { transform: rotate(180deg); }
  .usage-calendar { position: fixed; top: 0; left: 0; z-index: 65; box-sizing: border-box; width: 224px; max-width: calc(100vw - 16px); padding: 8px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--border, rgba(142, 142, 147, 0.32)) 90%, transparent); background: color-mix(in srgb, var(--card, var(--background, #ffffff)) 97%, var(--background, #ffffff)); color: var(--foreground, #18181b); box-shadow: 0 8px 24px rgba(0, 0, 0, .28), 0 1px 3px rgba(0, 0, 0, .18); font-size: 11.5px; font-variant-numeric: tabular-nums; backdrop-filter: blur(8px); }
  .usage-calendar[hidden] { display: none; }
  .usage-cal-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 6px; }
  .usage-cal-title { font-weight: 600; font-size: 12px; color: var(--foreground, #18181b); }
  .usage-cal-nav { flex: none; width: 22px; height: 22px; padding: 0; border: 0; border-radius: 4px; background: transparent; color: var(--muted-foreground, #71717a); font: inherit; font-size: 14px; line-height: 1; cursor: pointer; }
  .usage-cal-nav:hover:enabled { color: var(--foreground, #18181b); background: color-mix(in srgb, var(--foreground, #18181b) 8%, transparent); }
  .usage-cal-nav:disabled { opacity: .3; cursor: default; }
  .usage-cal-weekdays { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; margin-bottom: 3px; text-align: center; font-size: 10px; color: var(--muted-foreground, #71717a); }
  .usage-cal-days { display: grid; grid-template-columns: repeat(7, 1fr); gap: 2px; }
  .usage-cal-months { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; }
  .usage-cal-cell { position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 26px; padding: 0; border: 0; border-radius: 5px; background: transparent; color: var(--foreground, #18181b); font: inherit; font-size: 11px; line-height: 1; cursor: pointer; }
  .usage-cal-month { height: 30px; font-size: 11.5px; }
  .usage-cal-cell:hover:enabled { background: color-mix(in srgb, var(--foreground, #18181b) 10%, transparent); }
  .usage-cal-cell[data-outside] { color: var(--muted-foreground, #71717a); opacity: .55; }
  .usage-cal-cell[data-in-range] { background: color-mix(in srgb, #388bfd 16%, transparent); }
  .usage-cal-cell[data-today] { box-shadow: inset 0 0 0 1px color-mix(in srgb, #388bfd 65%, transparent); }
  .usage-cal-cell[data-selected] { background: #388bfd; color: #fff; font-weight: 600; opacity: 1; }
  .usage-cal-cell:disabled { opacity: .28; cursor: default; }
  .usage-cal-cell:focus-visible, .usage-cal-nav:focus-visible, .usage-cal-today:focus-visible { outline: 2px solid #388bfd; outline-offset: 1px; }
  .usage-cal-dot { width: 4px; height: 4px; border-radius: 50%; background: #388bfd; margin-top: 2px; flex: none; }
  .usage-cal-cell[data-selected] .usage-cal-dot { background: #fff; }
  .usage-cal-foot { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: 6px; padding-top: 6px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142, 142, 147, 0.24)) 70%, transparent); font-size: 10.5px; color: var(--muted-foreground, #71717a); }
  .usage-cal-legend { display: inline-flex; align-items: center; gap: 4px; }
  .usage-cal-legend .usage-cal-dot { margin-top: 0; }
  .usage-cal-today { padding: 2px 6px; border: 0; border-radius: 4px; background: color-mix(in srgb, var(--foreground, #18181b) 8%, transparent); color: var(--foreground, #18181b); font: inherit; font-size: 10.5px; cursor: pointer; }
  .usage-cal-today:hover:enabled { background: color-mix(in srgb, var(--foreground, #18181b) 14%, transparent); }
  .usage-cal-today:disabled { opacity: .35; cursor: default; }
  .usage-nav-total { flex: 0 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; margin-left: auto; white-space: nowrap; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  .usage-bars { display: flex; gap: 3px; height: 72px; margin-bottom: 14px; border-bottom: 1px solid var(--border, rgba(142,142,147,.24)); }
  .usage-bar { position: relative; flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; }
  .usage-bar-stack { display: flex; flex-direction: column-reverse; width: 100%; max-width: 16px; min-height: 2px; border-radius: 2px 2px 0 0; overflow: hidden; }
  .usage-bar-x { position: absolute; top: 100%; left: 50%; transform: translateX(-50%); font-size: 9.5px; line-height: 14px; white-space: nowrap; color: var(--muted-foreground, #71717a); }
  .usage-models { display: flex; flex-direction: column; gap: var(--agy-row-gap); }
  .usage-model { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto auto; align-items: center; column-gap: 8px; }
  .usage-dot { width: 10px; height: 10px; border-radius: 3px; }
  .usage-model-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .usage-model-share { min-width: 30px; text-align: right; color: var(--muted-foreground, #71717a); }
  .usage-model-tokens { min-width: 40px; text-align: right; white-space: nowrap; font-weight: 500; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  .usage-title[data-usage-tip] { cursor: help; }
  .usage-total[data-usage-tip], .usage-model[data-usage-tip], .usage-nav-total[data-usage-tip] { border-radius: 4px; transition: background .1s ease; }
  .usage-total[data-usage-tip]:hover, .usage-total[data-usage-tip][data-tip-active],
  .usage-model[data-usage-tip]:hover, .usage-model[data-usage-tip][data-tip-active],
  .usage-nav-total[data-usage-tip]:hover, .usage-nav-total[data-usage-tip][data-tip-active] { background: color-mix(in srgb, var(--foreground, #18181b) 6%, transparent); }
  .usage-cell[data-usage-tip] { transition: box-shadow .1s ease; }
  .usage-cell[data-usage-tip]:hover, .usage-cell[data-usage-tip][data-tip-active] { position: relative; z-index: 1; box-shadow: 0 0 0 1.5px color-mix(in srgb, var(--foreground, #18181b) 72%, transparent); }
  .usage-bar[data-usage-tip] { border-radius: 3px 3px 0 0; transition: background .1s ease; }
  .usage-bar[data-usage-tip]:hover, .usage-bar[data-usage-tip][data-tip-active] { background: color-mix(in srgb, var(--foreground, #18181b) 7%, transparent); }
  .usage-bar[data-usage-tip]:hover .usage-bar-stack, .usage-bar[data-usage-tip][data-tip-active] .usage-bar-stack { filter: brightness(1.12); }
  .usage-tooltip { position: fixed; top: 0; left: 0; z-index: 60; pointer-events: none; box-sizing: border-box; width: max-content; max-width: min(296px, calc(100vw - 16px)); padding: 8px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--border, rgba(142, 142, 147, 0.32)) 90%, transparent); background: color-mix(in srgb, var(--card, var(--background, #ffffff)) 96%, var(--background, #ffffff)); color: var(--foreground, #18181b); box-shadow: 0 6px 20px rgba(0, 0, 0, .28), 0 1px 3px rgba(0, 0, 0, .18); font-size: 11.5px; line-height: 1.45; font-variant-numeric: tabular-nums; backdrop-filter: blur(8px); }
  .usage-tooltip[hidden] { display: none; }
  .usage-tip-head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  .usage-tip-title { font-weight: 600; color: var(--foreground, #18181b); white-space: nowrap; }
  .usage-tip-meta { font-size: 11px; color: var(--muted-foreground, #71717a); white-space: nowrap; }
  .usage-tip-total { margin-top: 2px; font-size: 12.5px; font-weight: 600; color: var(--foreground, #18181b); }
  .usage-tip-rows { display: flex; flex-direction: column; gap: 2px; margin-top: 6px; padding-top: 6px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142, 142, 147, 0.24)) 70%, transparent); }
  .usage-tip-rows:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
  .usage-tip-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .usage-tip-k { display: inline-flex; align-items: center; gap: 6px; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--muted-foreground, #71717a); }
  .usage-tip-dot { width: 7px; height: 7px; border-radius: 2px; flex: none; }
  .usage-tip-v { flex: none; font-weight: 500; color: color-mix(in srgb, var(--foreground, #18181b) 92%, transparent); white-space: nowrap; }
  .usage-tip-foot { margin-top: 6px; padding-top: 5px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142, 142, 147, 0.24)) 70%, transparent); font-size: 10.5px; color: var(--muted-foreground, #71717a); overflow-wrap: anywhere; }
  .usage-tip-prose { color: color-mix(in srgb, var(--foreground, #18181b) 90%, transparent); overflow-wrap: anywhere; }

  @container stats (width < 420px) {
    .usage-block:not([hidden]) ~ .usage-block:not([hidden]) { padding-top: calc(var(--agy-section-gap) + 2px); border-top: 1px solid var(--border, rgba(142,142,147,.24)); }
  }
  @container stats (min-width: 420px) {
    .stats-layout { gap: calc(var(--agy-section-gap) + 6px); }
    .stats-context, .panel .quota-group, .usage-block {
      padding: calc(var(--agy-pad-y) + 2px) calc(var(--agy-pad-x) + 2px);
      border-radius: 8px;
      border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 72%, transparent);
      background: color-mix(in srgb, var(--foreground, #18181b) 2.5%, transparent);
    }
    .divider { display: none; }
    .stats-usage { margin-top: 0; padding-top: 0; border-top: 0; }
    .stats-quota { grid-template-columns: repeat(auto-fit, minmax(195px, 1fr)); }
  }
  @container stats (min-width: 560px) {
    .stats-layout { grid-template-columns: clamp(250px, 36%, 350px) minmax(0, 1fr); align-items: start; }
    .stats-quota { grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); }
  }

  .sidebar-root[data-label-case="lowercase"] .panel .cache-left,
  .sidebar-root[data-label-case="lowercase"] .panel .used-pct,
  .sidebar-root[data-label-case="lowercase"] .panel .item-label,
  .sidebar-root[data-label-case="lowercase"] .panel .turn-bar-label,
  .sidebar-root[data-label-case="lowercase"] .panel .turn-bar-short,
  .sidebar-root[data-label-case="lowercase"] .panel .usage-title,
  .sidebar-root[data-label-case="lowercase"] .panel .usage-seg button,
  .sidebar-root[data-label-case="lowercase"] .panel .usage-total > span,
  .sidebar-root[data-label-case="lowercase"] .panel .usage-legend,
  .sidebar-root[data-label-case="lowercase"] .panel .quota-label { text-transform: lowercase; }

  /* Settings tab */
  .settings { display: flex; flex-direction: column; gap: 0; width: 100%; }
  .settings-scope { display: flex; align-items: center; gap: 7px; margin-top: 12px; padding: 8px 0 4px; font-size: 12.5px; font-weight: 600; color: var(--foreground, #18181b); letter-spacing: .01em; }
  .settings-scope::before { content: ''; width: 3px; height: 13px; border-radius: 2px; background: var(--agy-theme-accent, #3b82f6); flex: none; }
  .setting-card { position: relative; display: flex; flex-direction: column; gap: 6px; padding: 7px 0; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 55%, transparent); }
  .settings > .setting-card:first-child, .settings-scope + .setting-card { border-top: 0; }
  .setting-pair-head { justify-content: flex-start !important; gap: 14px; flex-wrap: nowrap; }
  .setting-pair-item { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }
  .setting-pair-item .setting-check { flex: 0 1 auto; }
  .setting-sub-check { display: inline-flex; align-items: center; gap: 5px; font-size: 12px; color: var(--muted-foreground, #71717a); cursor: pointer; }
  .setting-sub-check input[type="checkbox"] { appearance: none; -webkit-appearance: none; position: relative; margin: 0; flex-shrink: 0; width: 22px; height: 12px; border-radius: 99px; background: color-mix(in srgb, var(--foreground, #18181b) 13%, transparent); border: 1px solid color-mix(in srgb, var(--foreground, #18181b) 16%, transparent); cursor: pointer; }
  .setting-sub-check input[type="checkbox"]::after { content: ""; position: absolute; top: 1px; left: 1px; width: 8px; height: 8px; border-radius: 50%; background: var(--muted-foreground, #71717a); transition: transform .18s cubic-bezier(.22,1,.36,1); }
  .setting-sub-check input[type="checkbox"]:checked { background: color-mix(in srgb, var(--agy-theme-accent, #3b82f6) 24%, transparent); border-color: color-mix(in srgb, var(--agy-theme-accent, #3b82f6) 65%, transparent); }
  .setting-sub-check input[type="checkbox"]:checked::after { transform: translateX(10px); background: var(--agy-theme-accent, #3b82f6); }
  .setting-sub-check input[type="checkbox"]:checked + span { color: var(--foreground, #18181b); }
  .setting-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-height: 22px; }
  .setting-head > label, .setting-label { font-size: 13px; color: var(--foreground, #18181b); min-width: 0; }
  .setting-check { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; cursor: pointer; }
  .setting-check input[type="checkbox"] {
    appearance: none; -webkit-appearance: none; position: relative; margin: 0; flex-shrink: 0;
    width: 28px; height: 15px; border-radius: 99px;
    background: color-mix(in srgb, var(--foreground, #18181b) 13%, transparent);
    border: 1px solid color-mix(in srgb, var(--foreground, #18181b) 16%, transparent);
    cursor: pointer; transition: background .18s ease, border-color .18s ease;
  }
  .setting-check input[type="checkbox"]::after {
    content: ""; position: absolute; top: 1.5px; left: 1.5px; width: 10px; height: 10px; border-radius: 50%;
    background: var(--muted-foreground, #71717a); transition: transform .18s cubic-bezier(.22,1,.36,1), background .18s ease;
  }
  .setting-check input[type="checkbox"]:checked { background: color-mix(in srgb, var(--agy-theme-accent, #3b82f6) 24%, transparent); border-color: color-mix(in srgb, var(--agy-theme-accent, #3b82f6) 65%, transparent); }
  .setting-check input[type="checkbox"]:checked::after { transform: translateX(13px); background: var(--agy-theme-accent, #3b82f6); }
  .setting-help-dot {
    flex-shrink: 0; width: 15px; height: 15px; border-radius: 50%;
    border: 1px solid var(--border, rgba(142,142,147,.4));
    color: var(--muted-foreground, #71717a); font-size: 10.5px; line-height: 13px; text-align: center; cursor: help;
  }
  .metric-help {
    position: absolute; bottom: calc(100% + 5px); left: 0; z-index: 15; width: 100%; max-width: 340px;
    padding: 8px 10px; border: 1px solid var(--border, rgba(142,142,147,.35)); border-radius: 6px;
    background: var(--card, #ffffff); color: var(--foreground, #18181b); font-size: 12px; line-height: 1.45;
    box-shadow: 0 3px 12px #0003; visibility: hidden; pointer-events: none;
  }
  .metric-setting .setting-head:hover ~ .metric-help { visibility: visible; }
  .setting-preview { padding: 2px 0 1px; font-size: 11.5px; color: var(--muted-foreground, #71717a); overflow: hidden; }
  .pv-svg { width: 11px; height: 11px; flex-shrink: 0; }
  .pv-pill { display: inline-flex; align-items: center; gap: 4px; padding: 2px 6px; border-radius: 5px; background: var(--secondary, rgba(128,128,128,.14)); color: var(--muted-foreground, #71717a); white-space: nowrap; }
  .pv-pick-inline { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; flex-wrap: wrap; }
  .pv-swatch {
    display: inline-flex; align-items: center; justify-content: center; gap: 5px; min-height: 26px; padding: 3px 8px;
    border-radius: 5px; border: 1px solid var(--border, rgba(142,142,147,.28));
    background: var(--card, transparent); color: var(--muted-foreground, #71717a); font: inherit; font-size: 11px; cursor: pointer;
  }
  .pv-swatch:hover { background: var(--secondary, rgba(128,128,128,.12)); color: var(--foreground, #18181b); }
  .pv-swatch[data-active="true"] { border-color: var(--agy-theme-accent, #3b82f6); color: var(--foreground, #18181b); background: color-mix(in srgb, var(--agy-theme-accent, #3b82f6) 14%, var(--card, transparent)); font-weight: 500; }
  .pv-ico-layout { display: inline-flex; align-items: flex-end; gap: 2.5px; height: 12px; }
  .pv-ico-layout i { display: block; width: 5px; border: 1.2px solid currentColor; border-radius: 1.5px; }
  .pv-il-tall { height: 12px; } .pv-il-short { height: 7.5px; }
  .pv-ico-density { display: inline-flex; flex-direction: column; justify-content: center; width: 12px; height: 12px; }
  .pv-ico-density i { display: block; height: 1.5px; width: 100%; background: currentColor; border-radius: 1px; }
  .pv-ico-density i:nth-child(2) { width: 75%; }
  .pv-id-compact { gap: 1.5px; } .pv-id-standard { gap: 2.8px; } .pv-id-spacious { gap: 4px; }
  .pv-ico-bar { width: 16px; height: 4px; border-radius: 99px; background: rgba(142,142,147,.3); overflow: hidden; }
  .pv-ico-bar i { display: block; width: 78%; height: 100%; background: #4ea84e; border-radius: inherit; }

  .setting-opts { display: inline-flex; align-items: center; gap: 8px; }
  .setting-option-card:not([data-layout="columns"]) [data-for-layout="columns"],
  .setting-option-card:not([data-layout="rows"]) [data-for-layout="rows"] { display: none; }
  .setting-option-card[data-checked="false"] .setting-opts { opacity: .45; pointer-events: none; }
  .setting-seg { display: inline-flex; padding: 2px; gap: 2px; border-radius: 6px; background: color-mix(in srgb, var(--foreground, #18181b) 6%, transparent); border: 1px solid color-mix(in srgb, var(--foreground, #18181b) 12%, transparent); }
  .setting-seg-opt { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 17px; border: 1px solid transparent; border-radius: 4px; background: transparent; color: var(--muted-foreground, #71717a); cursor: pointer; }
  .setting-seg-opt[data-active="true"] { background: var(--card, transparent); border-color: color-mix(in srgb, var(--foreground, #18181b) 16%, transparent); color: #4ea84e; }
  .seg-ico { display: inline-flex; width: 11px; height: 9px; }
  .seg-ico > i { background: currentColor; border-radius: 1px; }
  .seg-ico-cols { justify-content: space-between; } .seg-ico-cols > i { width: 1.5px; height: 100%; }
  .seg-ico-rows { flex-direction: column; justify-content: space-between; } .seg-ico-rows > i { width: 100%; height: 1.5px; }
  .seg-ico-marker { width: 7px; height: 7px; border-radius: 1.5px; background: currentColor; }
  .seg-ico-dot { border-radius: 50%; }

  .pv-detail-pop { overflow: hidden; max-height: 120px; opacity: 1; margin: 2px 0 6px; transition: max-height .2s ease, opacity .18s ease; }
  .pv-detail-pop[data-open="false"] { max-height: 0; opacity: 0; margin: 0; pointer-events: none; }
  .pv-detail-card { padding: 7px 9px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.28)) 70%, transparent); background: color-mix(in srgb, var(--foreground, #18181b) 3%, transparent); font-size: 11.5px; color: var(--muted-foreground, #71717a); }
  .pv-fields { display: flex; flex-direction: column; }
  .pv-field-row { display: grid; grid-template-columns: 8px repeat(4, minmax(0, 1fr)) 22px; align-items: center; column-gap: 6px; padding: 1px 0; border-radius: 4px; }
  .pv-field-row[draggable="true"] { cursor: grab; }
  .pv-field-row[data-drop="before"] { box-shadow: inset 0 2px 0 #4ea84e; }
  .pv-field-row[data-drop="after"] { box-shadow: inset 0 -2px 0 #4ea84e; }
  .pv-field-grip { width: 6px; height: 10px; opacity: .55; background-image: radial-gradient(currentColor 1px, transparent 1.2px); background-size: 3px 3.4px; }
  .pv-field-row[data-on="false"] .pv-field-grip { visibility: hidden; }
  .pv-field-cell { min-width: 0; padding-left: 5px; border-left: 2px solid var(--pv-c); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pv-field-row[data-on="false"] .pv-field-cell { border-left-color: transparent; text-decoration: line-through; opacity: .5; }
  .pv-field-toggle { position: relative; justify-self: end; width: 22px; height: 12px; padding: 0; border-radius: 99px; background: rgba(78,168,78,.24); border: 1px solid rgba(78,168,78,.65); cursor: pointer; }
  .pv-field-toggle::after { content: ""; position: absolute; top: 1px; left: 11px; width: 8px; height: 8px; border-radius: 50%; background: #4ea84e; }
  .pv-field-toggle[aria-checked="false"] { background: color-mix(in srgb, var(--foreground, #18181b) 13%, transparent); border-color: color-mix(in srgb, var(--foreground, #18181b) 16%, transparent); }
  .pv-field-toggle[aria-checked="false"]::after { left: 1px; background: var(--muted-foreground, #71717a); }

  .pv-active-model { display: flex; flex-direction: column; gap: 4px; }
  .pv-qm-row { display: grid; grid-template-columns: 58px 1fr auto; align-items: center; gap: 6px; }
  .pv-qm-name { display: inline-flex; align-items: center; gap: 4px; color: var(--foreground, #18181b); font-weight: 500; }
  .pv-qm-dot { width: 4.5px; height: 4.5px; border-radius: 50%; background: #4ea84e; opacity: 0; }
  .pv-qm-bar { height: 4px; border-radius: 99px; background: rgba(142,142,147,.24); overflow: hidden; }
  .pv-qm-bar > span { display: block; height: 100%; background: #4ea84e; border-radius: inherit; }
  [data-setting-card="highlightActiveModel"][data-checked="true"] .pv-qm-other { opacity: .38; }
  [data-setting-card="highlightActiveModel"][data-checked="true"] .pv-qm-dot { opacity: 1; }
  .pv-hide-quota { display: flex; align-items: center; gap: 6px; }
  .pv-hq-miss, .pv-hq-zero, .pv-hq-keep { display: inline-flex; align-items: center; gap: 3px; }
  .pv-hq-miss { margin-right: 6px; transition: max-width .2s ease, opacity .18s ease; }
  .pv-hq-zero { margin-right: 6px; color: #ef4444; font-weight: 600; }
  [data-setting-card="hideUnavailableQuota"][data-checked="true"] .pv-hq-miss { display: none; }
  [data-setting-card="showCacheInFooter"][data-checked="false"] .pv-cache-hit-value { display: none; }
  .setting-thresholds { display: inline-flex; align-items: center; gap: 5px; flex-shrink: 0; }
  [data-checked="false"] .setting-thresholds { opacity: .45; pointer-events: none; }
  .setting-num { display: inline-flex; align-items: center; gap: 3px; height: 21px; padding: 0 5px; border-radius: 5px; background: color-mix(in srgb, var(--foreground, #18181b) 6%, transparent); border: 1px solid color-mix(in srgb, var(--foreground, #18181b) 12%, transparent); font-size: 11.5px; }
  .setting-num-dot { width: 5px; height: 5px; border-radius: 50%; }
  .setting-num-warn { background: #d4940a; } .setting-num-cold { background: #e06c75; }
  .setting-num input[type="number"] { width: 26px; padding: 0; border: 0; background: transparent; color: var(--foreground, #18181b); font: inherit; text-align: right; outline: none; }
.setting-num input#opt-auto-compact-k { width: 32px; }
  .pv-cache-warn, .pv-ctx-warn { display: flex; align-items: center; gap: 6px; }
  [data-setting-card="showCacheWarnings"][data-checked="true"] .pv-ca-2 .pv-svg { color: #d4940a; }
  [data-setting-card="showCacheWarnings"][data-checked="true"] .pv-ca-3 .pv-svg { color: #e06c75; }
  [data-setting-card="showContextWarnings"][data-checked="true"] .pv-cw-2 .pv-cw-val { color: #d4940a; font-weight: 600; }
  [data-setting-card="showContextWarnings"][data-checked="true"] .pv-cw-3 .pv-cw-val { color: #e06c75; font-weight: 600; }
  [data-setting-card="autoCompactEnabled"][data-checked="true"] .pv-ac-pill { color: #4ea84e; font-weight: 500; }
  .pv-req-pill { flex: 1; display: flex; justify-content: space-between; padding: 4px 8px; }
  .pv-usage-heat { display: flex; gap: 2px; }
  .pv-usage-bars { display: flex; align-items: flex-end; gap: 3px; height: 18px; }
  .pv-usage-bars > span { display: flex; flex-direction: column; width: 6px; border-radius: 1.5px 1.5px 0 0; overflow: hidden; }
  .pv-usage-bars i { display: block; }

  /* Models / FX tab */
  .fx-section { display: flex; flex-direction: column; gap: 8px; }
  .fx-card { padding: 9px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 72%, transparent); background: color-mix(in srgb, var(--foreground, #18181b) 2.5%, transparent); }
  .fx-card-hdr { font-size: 12px; font-weight: 600; color: var(--muted-foreground, #71717a); margin-bottom: 6px; display: flex; align-items: center; justify-content: space-between; }
  .fx-acct-tabs { display: flex; flex-wrap: wrap; gap: 4px; margin-bottom: 8px; }
  .fx-acct-btn { padding: 3px 8px; border-radius: 999px; border: 1px solid var(--border, rgba(142,142,147,.3)); background: transparent; color: var(--muted-foreground, #71717a); font: inherit; font-size: 11.5px; cursor: pointer; }
  .fx-acct-btn[data-active="true"] { border-color: #2b7fff; background: color-mix(in srgb, #2b7fff 14%, transparent); color: var(--foreground, #18181b); font-weight: 500; }
  .fx-model-grid { display: flex; flex-direction: column; gap: 4px; }
  .fx-model-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 4px 7px; border-radius: 6px; border: 1px solid transparent; cursor: pointer; background: transparent; font: inherit; text-align: left; color: var(--foreground, #18181b); }
  .fx-model-row:hover { background: color-mix(in srgb, var(--foreground, #18181b) 5%, transparent); }
  .fx-model-row[data-active="true"] { border-color: rgba(78,168,78,.65); background: rgba(78,168,78,.10); font-weight: 500; }
  .fx-model-main { display: inline-flex; align-items: center; gap: 6px; min-width: 0; font-size: 12.5px; }
  .fx-model-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
  .sidebar-root[data-show-model-dots="false"] .fx-model-dot,
  .sidebar-root[data-show-model-dots="false"] .fx-pv-row-dot { display: none; }
  .fx-effort-row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 7px; padding-top: 7px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 55%, transparent); }
  .fx-effort-pill { padding: 2px 8px; border-radius: 999px; border: 1px solid var(--border, rgba(142,142,147,.3)); background: transparent; color: var(--muted-foreground, #71717a); font: inherit; font-size: 11px; cursor: pointer; }
  .fx-effort-pill[data-active="true"] { border-color: #8b5cf6; background: color-mix(in srgb, #8b5cf6 16%, transparent); color: var(--foreground, #18181b); font-weight: 600; }
  .fx-orch-stage { position: relative; height: 28px; width: 100%; border-radius: 999px; overflow: hidden; border: 0; padding: 0; cursor: pointer; display: flex; align-items: center; justify-content: center; margin-bottom: 8px; background: color-mix(in srgb, var(--foreground, #18181b) 8%, transparent); }
  .fx-orch-label { position: relative; z-index: 2; font-size: 11.5px; font-weight: 600; color: #ffffff; text-shadow: 0 1px 4px rgba(0,0,0,.45); }
  .fx-pv-rows { display: flex; flex-direction: column; gap: 4px; }
  .fx-pv-row { display: grid; grid-template-columns: 72px 1fr; align-items: center; gap: 8px; }
  .fx-pv-row-name { display: inline-flex; align-items: center; gap: 5px; padding: 0; border: 0; background: transparent; font: inherit; font-size: 11.5px; color: var(--muted-foreground, #71717a); cursor: pointer; text-align: left; }
  .fx-pv-row[data-selected="true"] .fx-pv-row-name { color: var(--foreground, #18181b); font-weight: 600; }
  .fx-pv-row-dot { width: 5.5px; height: 5.5px; border-radius: 50%; flex-shrink: 0; }
  .fx-pv-track { position: relative; height: 18px; border-radius: 999px; overflow: hidden; background: color-mix(in srgb, var(--foreground, #18181b) 10%, transparent); cursor: pointer; touch-action: none; }
  .fx-pv-track[data-shape="claude"] { border-radius: 5px; }
  .fx-pv-fill { position: absolute; inset: 0 auto 0 0; border-radius: inherit; transition: width .16s ease; }
  .fx-pv-knob { position: absolute; top: 1px; width: 16px; height: 16px; border-radius: 50%; background: #ffffff; box-shadow: 0 1px 3px rgba(0,0,0,.35); transform: translateX(-50%); transition: left .16s ease; }
  .fx-pv-track[data-shape="claude"] .fx-pv-knob { width: 14px; border-radius: 4px; }
  .fx-pv-tick { position: absolute; top: 50%; width: 3px; height: 3px; border-radius: 50%; background: rgba(255,255,255,.55); transform: translate(-50%,-50%); pointer-events: none; }
  .fx-sub-card { padding: 8px 9px; border-radius: 7px; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.22)) 65%, transparent); background: color-mix(in srgb, var(--foreground, #18181b) 1.5%, transparent); display: flex; flex-direction: column; gap: 6px; }
  .fx-sub-card[hidden] { display: none; }
  .fx-sub-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; flex-wrap: wrap; }
  .fx-sub-label { font-size: 11.5px; color: var(--muted-foreground, #71717a); }
  .fx-swatch-group { display: flex; flex-wrap: wrap; gap: 4px; }
  .fx-swatch { display: inline-flex; align-items: center; gap: 4px; padding: 3px 8px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.28)) 70%, transparent); background: transparent; color: var(--muted-foreground, #71717a); font: inherit; font-size: 11.5px; cursor: pointer; }
  .fx-swatch[data-active="true"] { border-color: #8b5cf6; background: color-mix(in srgb, #8b5cf6 18%, transparent); color: var(--foreground, #18181b); font-weight: 600; }
  .fx-check-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 12px; color: var(--foreground, #18181b); cursor: pointer; }
  .fx-checklist { display: flex; flex-direction: column; gap: 3px; max-height: 155px; overflow-y: auto; padding: 6px; border-radius: 6px; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.2)) 70%, transparent); margin-top: 2px; }
  .fx-checklist[hidden] { display: none; }
  .fx-chk-item { display: flex; align-items: center; gap: 6px; font-size: 11.5px; padding: 2px 4px; border-radius: 4px; cursor: pointer; }
  .fx-chk-item:hover { background: color-mix(in srgb, var(--foreground, #18181b) 5%, transparent); }
  .stats-alert-card { padding: 8px 10px; border-radius: 8px; margin-bottom: 8px; border: 1px solid color-mix(in srgb, #e06c75 45%, transparent); background: color-mix(in srgb, #e06c75 10%, transparent); font-size: 12px; }
  .stats-alert-card[data-mode="queue"] { border-color: color-mix(in srgb, #d4940a 45%, transparent); background: color-mix(in srgb, #d4940a 10%, transparent); }
  .stats-alert-card[hidden] { display: none; }
  .stats-alert-hdr { font-weight: 600; color: var(--foreground, #18181b); margin-bottom: 2px; }
  .stats-alert-diag { font-size: 11px; opacity: .78; margin-top: 4px; white-space: pre-wrap; word-break: break-word; }
  .health-banner { padding: 8px 10px; border-radius: 8px; margin-bottom: 8px; border: 1px solid color-mix(in srgb, #e0a030 50%, transparent); background: color-mix(in srgb, #e0a030 10%, transparent); font-size: 12px; }
  .health-banner[hidden] { display: none; }
  .health-banner-hdr { font-weight: 600; color: var(--foreground, #18181b); margin-bottom: 3px; }
  [data-desktop-pet-wrap][hidden] { display: none; }
  .pv-font-ctrl { display: inline-flex; align-items: center; gap: 5px; margin-left: auto; min-width: 0; max-width: 64%; }
  .pv-font-trigger { display: inline-flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; max-width: 100%; height: 26px; padding: 0 8px; border-radius: 5px; border: 1px solid var(--border, rgba(142,142,147,.28)); background: var(--card, transparent); color: var(--foreground, #18181b); font: inherit; font-size: 12px; cursor: pointer; }
  .pv-font-trigger[aria-expanded="true"] { border-color: var(--agy-theme-accent, #3b82f6); }
  .pv-font-trigger-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .pv-font-chevron { font-size: 10px; color: var(--muted-foreground, #71717a); flex: none; transition: transform .15s ease; }
  .pv-font-trigger[aria-expanded="true"] .pv-font-chevron { transform: rotate(180deg); }
  .pv-font-pop { margin-top: 6px; padding: 8px; border-radius: 7px; border: 1px solid var(--border, rgba(142,142,147,.28)); background: color-mix(in srgb, var(--foreground, #18181b) 3%, transparent); display: flex; flex-direction: column; gap: 8px; }
  .pv-font-pop[hidden] { display: none; }
  .pv-font-pop-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .pv-font-group { display: flex; flex-direction: column; gap: 4px; }
  .pv-font-sub-label { font-size: 11px; color: var(--muted-foreground, #71717a); }
  .pv-font-input { width: 100%; padding: 4px 7px; font: inherit; font-size: 12px; color: var(--foreground, #18181b); background: var(--card, transparent); border: 1px solid var(--border, rgba(142,142,147,.32)); border-radius: 5px; user-select: text; }
  .pv-font-presets { display: flex; flex-wrap: wrap; gap: 4px; }
  .pv-font-preset { min-height: 22px; padding: 2px 7px; font-size: 11px; }
  .pv-font-apply { width: 24px; min-width: 24px; min-height: 24px; padding: 0; color: #4ea84e; }
  .pv-bubble-strip { display: inline-flex; align-items: stretch; flex: none; height: 18px; border-radius: 5px; overflow: hidden; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.38)) 85%, transparent); }
  .pv-bubble-seg { width: 17px; height: 100%; padding: 0; border: 0; cursor: pointer; position: relative; }
  .pv-bubble-seg[data-active="true"] { box-shadow: inset 0 0 0 2px color-mix(in srgb, var(--pv-seg-hex, #000) 48%, #000); }
  .pv-bubble-preview { display: flex; flex-direction: column; gap: 6px; padding: 8px 10px; border-radius: 8px; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.25)) 75%, transparent); background: color-mix(in srgb, var(--foreground, #18181b) 2.5%, transparent); }
  .pv-bubble-msg { align-self: flex-end; max-width: 88%; padding: 5px 10px; border-radius: 12px; font-size: 11.5px; line-height: 1.4; background: color-mix(in srgb, var(--foreground, #18181b) 7%, transparent); border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.28)) 80%, transparent); transition: background-color .18s ease, border-color .18s ease; }
  .pv-bubble-preview[data-colored="true"] .pv-bubble-msg { background: color-mix(in srgb, var(--pv-bubble-accent) 14%, transparent); border-color: color-mix(in srgb, var(--pv-bubble-accent) 36%, transparent); }
  .pv-bubble-reply { font-size: 11.5px; line-height: 1.45; color: var(--muted-foreground, #71717a); padding-left: 2px; border-left: 2px solid transparent; transition: border-color .18s ease, padding-left .18s ease; }
  .pv-bubble-preview[data-colored="true"] .pv-bubble-reply { padding-left: 8px; border-left-color: color-mix(in srgb, var(--pv-bubble-accent) 58%, transparent); }
  .pv-launch-card { display: flex; flex-direction: column; gap: 9px; }
  .pv-launch-card[hidden] { display: none; }
  .pv-launch-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .pv-launch-row[hidden] { display: none; }
  .pv-launch-subrow { padding-left: 12px; margin-left: 4px; border-left: 2px solid var(--border, rgba(142,142,147,.28)); }
  .pv-launch-col { display: flex; flex-direction: column; gap: 5px; }
  .pv-launch-actions { display: inline-flex; gap: 6px; }
  .pv-launch-btn { position: relative; display: inline-flex; align-items: center; padding: 3px 9px; font: inherit; font-size: 12px; color: var(--foreground, #18181b); background: var(--card, transparent); border: 1px solid var(--border, rgba(142,142,147,.32)); border-radius: 5px; cursor: pointer; }
  .pv-launch-btn[hidden] { display: none; }
  .pv-launch-btn.primary { background: var(--agy-theme-accent, #3b82f6); border-color: var(--agy-theme-accent, #3b82f6); color: #fff; }
  .pv-launch-btn input { position: absolute; inset: 0; opacity: 0; cursor: pointer; width: 100%; }
  .pv-crop-backdrop { position: fixed; inset: 0; z-index: 90; display: flex; align-items: center; justify-content: center; padding: 14px; background: rgba(0, 0, 0, 0.56); backdrop-filter: blur(4px); }
  .pv-crop-backdrop[hidden] { display: none; }
  .pv-crop-modal { width: min(360px, 100%); max-height: calc(100vh - 28px); display: flex; flex-direction: column; gap: 10px; padding: 12px; border-radius: 10px; background: var(--card, var(--background, #ffffff)); border: 1px solid var(--border, rgba(142,142,147,.32)); box-shadow: 0 18px 42px rgba(0, 0, 0, 0.45); color: var(--foreground, #18181b); }
  .pv-crop-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }
  .pv-crop-title { font-size: 13px; font-weight: 600; }
  .pv-crop-hint { font-size: 11px; color: var(--muted-foreground, #71717a); }
  .pv-crop-frame { position: relative; width: 100%; max-height: 240px; margin: 0 auto; border-radius: 8px; overflow: hidden; border: 1px solid var(--border, rgba(142,142,147,.32)); background: rgba(120, 120, 140, 0.12); cursor: grab; touch-action: none; user-select: none; }
  .pv-crop-frame.dragging { cursor: grabbing; }
  .pv-crop-pic { position: absolute; inset: 0; background-repeat: no-repeat; background-size: cover; pointer-events: none; will-change: transform; }
  .pv-crop-grid { position: absolute; inset: 0; pointer-events: none; opacity: 0.32; background-image: linear-gradient(to right, rgba(255,255,255,0.45) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.45) 1px, transparent 1px); background-size: 33.333% 33.333%; }
  .pv-crop-safe { position: absolute; pointer-events: none; border: 1px dashed rgba(255, 255, 255, 0.65); background: rgba(18, 20, 28, 0.24); border-radius: 6px; }
  .pv-crop-safe[hidden] { display: none; }
  .pv-crop-ctrl { display: flex; align-items: center; gap: 8px; font-size: 12px; }
  .pv-crop-ctrl input[type="range"] { flex: 1; min-width: 0; }
  .pv-crop-pct { min-width: 38px; text-align: right; font-variant-numeric: tabular-nums; color: var(--muted-foreground, #71717a); }
  .pv-crop-actions { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .pv-crop-right { display: inline-flex; gap: 6px; }
  .pv-wp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(60px, 1fr)); gap: 6px; }
  .pv-wp-grid[hidden] { display: none; }
  .pv-wp-tile { position: relative; aspect-ratio: 16 / 10; border-radius: 6px; border: 1px solid var(--border, rgba(142,142,147,.32)); background: var(--card, transparent); overflow: hidden; cursor: pointer; padding: 0; color: var(--foreground, #18181b); display: flex; align-items: center; justify-content: center; font: inherit; font-size: 11px; }
  .pv-wp-tile.active { border-color: var(--agy-theme-accent, #3b82f6); box-shadow: 0 0 0 1.5px var(--agy-theme-accent, #3b82f6); }
  .pv-wp-tile.is-none { border-style: dashed; color: var(--muted-foreground, #71717a); }
  .pv-wp-tile.is-html { background: linear-gradient(135deg, #27223a 0%, #1b2a42 100%); color: #eef2ff; flex-direction: column; gap: 2px; padding: 4px; }
  .pv-wp-badge { font-size: 9px; font-weight: 700; letter-spacing: 0.06em; padding: 1px 4px; border-radius: 3px; background: rgba(255, 255, 255, 0.18); }
  .pv-wp-name { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 9.5px; opacity: 0.85; }
  .pv-wp-thumb { width: 100%; height: 100%; object-fit: cover; display: block; }
  .pv-wp-del { position: absolute; top: 2px; right: 2px; width: 16px; height: 16px; border: 0; border-radius: 50%; background: rgba(15, 16, 22, 0.72); color: #fff; font-size: 11px; line-height: 1; display: flex; align-items: center; justify-content: center; cursor: pointer; opacity: 0; transition: opacity 0.14s ease; padding: 0; }
  .pv-wp-tile:hover .pv-wp-del, .pv-wp-tile:focus-within .pv-wp-del, .pv-wp-del:focus-visible { opacity: 1; }
  .pv-wp-del:hover { background: #ef4444; }
  .pv-launch-row select, .pv-launch-text { font: inherit; font-size: 12px; color: var(--foreground, #18181b); background: var(--card, transparent); border: 1px solid var(--border, rgba(142,142,147,.32)); border-radius: 5px; padding: 3px 7px; }
  .pv-launch-text { width: 100%; min-height: 46px; line-height: 1.45; padding: 6px 8px; resize: vertical; user-select: text; }
  .pv-launch-note { font-size: 11.5px; line-height: 1.45; color: var(--muted-foreground, #71717a); }
  .pv-launch-note[hidden] { display: none; }
  .pv-launch-note[data-error="true"] { color: #ef4444; }
  .pv-launch-row > .pv-launch-note { flex: 1; min-width: 0; text-align: right; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pv-launch-mods { display: flex; flex-wrap: wrap; gap: 6px 16px; }
  .pv-launch-sliders { display: grid; grid-template-columns: max-content max-content minmax(0, 1fr) max-content; align-items: center; gap: 8px 6px; }
  .pv-launch-srow { display: contents; }
  .pv-launch-srow[hidden] { display: none; }
  .pv-launch-srow > .setting-label { white-space: nowrap; padding-right: 4px; }
  .pv-launch-srow input { width: 100%; min-width: 0; margin: 0; accent-color: var(--agy-theme-accent, #3b82f6); }
  .pv-launch-end { font-size: 11px; color: var(--muted-foreground, #71717a); white-space: nowrap; }
  .pv-launch-lo { text-align: right; }
  .pv-launch-mods .setting-check { flex: 0 0 auto; }
  .generation-avg-row { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-top: var(--agy-row-gap); font-size: 13px; color: var(--muted-foreground, #71717a); }
  .generation-avg-row[hidden] { display: none; }
  .generation-avg-row > span:last-child { color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); font-weight: 500; font-variant-numeric: tabular-nums; }
  .conv-usage-block { margin-top: 8px; padding-top: 7px; border-top: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.22)) 65%, transparent); font-size: 13px; font-variant-numeric: tabular-nums; }
  .conv-usage-block[hidden] { display: none; }
  .conv-usage-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; margin-bottom: 4px; }
  .conv-usage-label { color: var(--muted-foreground, #71717a); }
  .conv-usage-total { font-weight: 500; color: color-mix(in srgb, var(--foreground, #18181b) 88%, transparent); }
  .conv-usage-bar { display: flex; gap: 1px; height: 4px; border-radius: 99px; overflow: hidden; background: rgba(142,142,147,.18); }
  .cu-seg { height: 100%; }
  .cu-read { background: #388bfd; }
  .cu-uncached { background: #d4940a; }
  .cu-out { background: #e86a24; }
`;

export const SIDEBAR_HTML = `
  <div class="sidebar-root" id="t3-capsule-sidebar-root" translate="no">
    <main class="sidebar-content">
      <div class="sidebar-nav">
        <div class="sidebar-tabs" role="tablist" aria-label="Sidebar 页面" data-view="stats">
          <span class="sidebar-toggle-track" aria-hidden="true"><span class="sidebar-toggle-thumb"></span></span>
          <button type="button" id="sidebar-tab-stats" role="tab" aria-selected="true" aria-controls="sidebar-stats">统计</button>
          <button type="button" id="sidebar-tab-settings" role="tab" aria-selected="false" aria-controls="sidebar-settings">设置</button>
          <button type="button" id="sidebar-tab-fx" role="tab" aria-selected="false" aria-controls="sidebar-fx">模型</button>
        </div>
      </div>

      <div class="panel sidebar-view" id="sidebar-stats" role="tabpanel" aria-labelledby="sidebar-tab-stats">
        <div class="health-banner" id="health-banner" hidden>
          <div class="health-banner-hdr" id="health-banner-hdr"></div>
          <div id="health-banner-body"></div>
        </div>
        <div class="stats-alert-card" id="stats-alert-card" hidden>
          <div class="stats-alert-hdr" id="stats-alert-hdr"></div>
          <div id="stats-alert-detail"></div>
          <div class="stats-alert-diag" id="stats-alert-diag"></div>
        </div>
        <div class="stats-layout">
          <section class="stats-context">
            <div class="cache-bar" id="row-cached">
              <div class="cache-left"><span data-i18n="cache">cache</span><span class="cache-pct" id="val-cache-hit">0%</span><span class="dot" id="dot-cached"></span></div>
              <span class="cache-meter" id="cache-meter" hidden><span id="cache-meter-fill"></span></span>
              <div class="cache-k" id="val-cache-hit-k"></div>
            </div>

            <div class="summary-row">
              <div class="used-pct" data-context-tip="overview"><span id="used-pct">0%</span> <span data-i18n="used">used</span></div>
              <div class="used-fraction" id="used-fraction" data-context-tip="overview">0 / --</div>
            </div>

            <div class="progress-track" id="progress-track" data-context-tip="overview">
              <div class="seg" id="seg-turn0" style="width:0%;background:#d4940a"></div>
              <div class="seg" id="seg-read" style="width:0%;background:#388bfd"></div>
              <div class="seg" id="seg-think" style="width:0%;background:#00b386"></div>
              <div class="seg" id="seg-out" style="width:0%;background:#e86a24"></div>
            </div>

            <div class="list">
              <div class="item-row" id="row-turn0" data-context-tip="turn0">
                <span class="dot" style="background:#d4940a"></span>
                <div class="item-body"><span class="item-label" data-i18n="turn0">turn0</span><span class="item-k" id="val-turn0-k">0</span><span class="item-pct" id="val-turn0-pct">0%</span></div>
              </div>
              <div class="item-row" id="row-read" data-context-tip="read">
                <span class="dot" style="background:#388bfd"></span>
                <div class="item-body"><span class="item-label" data-i18n="read">read</span><span class="item-k" id="val-read-k">0</span><span class="item-pct" id="val-read-pct">0%</span></div>
              </div>
              <div class="item-row" id="row-think" data-context-tip="think">
                <span class="dot" style="background:#00b386"></span>
                <div class="item-body"><span class="item-label" data-i18n="think">think</span><span class="item-k" id="val-think-k">0</span><span class="item-pct" id="val-think-pct">0%</span></div>
              </div>
              <div class="item-row" id="row-out" data-context-tip="write">
                <span class="dot" style="background:#e86a24"></span>
                <div class="item-body"><span class="item-label" data-i18n="write">write</span><span class="item-k" id="val-out-k">0</span><span class="item-pct" id="val-out-pct">0%</span></div>
              </div>
            </div>

            <div class="generation-block" data-generation-block hidden>
              <div class="generation-grid">
                <div class="generation-row" data-generation-row="timing"><span>TTFT</span><span data-generation="timing">—</span></div>
                <div class="generation-row" data-generation-row="speed"><span data-generation="speed">—</span></div>
              </div>
              <div class="generation-avg-row" data-generation-row="avg" hidden><span data-i18n="avgSpeedLabel">Avg</span><span data-generation="avg">—</span></div>
            </div>
            <div class="conv-usage-block" data-conv-usage-block hidden>
              <div class="conv-usage-head">
                <span class="conv-usage-label"><span data-i18n="convUsageLabel">This chat</span> <span class="conv-usage-reqs" data-conv-usage="reqs"></span></span>
                <span class="conv-usage-total" data-conv-usage="total">—</span>
              </div>
              <div class="conv-usage-bar" aria-hidden="true">
                <span class="cu-seg cu-read" data-conv-seg="cacheRead"></span>
                <span class="cu-seg cu-uncached" data-conv-seg="uncached"></span>
                <span class="cu-seg cu-out" data-conv-seg="output"></span>
              </div>
            </div>
            <div class="generation-block" data-turn-metrics-block hidden>
              <div class="turn-bar-list">
                <div class="turn-bar-item" data-turn-row="elapsed"><span class="turn-bar-line"></span><span class="turn-bar-label" data-i18n="turnLabel">turn</span><span class="turn-bar-val" data-turn-metric="elapsed">—</span></div>
                <div class="turn-bar-item" data-turn-row="requests"><span class="turn-bar-line"></span><span class="turn-bar-label" data-i18n="turnReqsLabel">reqs</span><span class="turn-bar-short" data-i18n="turnReqsShort">re</span><span class="turn-bar-val" data-turn-metric="requests">—</span></div>
                <div class="turn-bar-item" data-turn-row="thinking"><span class="turn-bar-line"></span><span class="turn-bar-label" data-i18n="think">think</span><span class="turn-bar-val" data-turn-metric="thinking">—</span></div>
                <div class="turn-bar-item" data-turn-row="write"><span class="turn-bar-line"></span><span class="turn-bar-label" data-i18n="write">write</span><span class="turn-bar-val" data-turn-metric="write">—</span></div>
              </div>
            </div>
          </section>
          <div class="divider"></div>
          <div id="quota-root" class="stats-quota"></div>
          <section class="stats-usage" id="usage-root" hidden>
            <div class="usage-block" id="usage-activity" hidden></div>
            <div class="usage-block" id="usage-models" hidden></div>
          </section>
        </div>
        <div class="usage-tooltip" id="usage-tooltip" role="tooltip" hidden></div>
        <div class="usage-calendar" id="usage-calendar" role="dialog" aria-modal="false" hidden></div>
      </div>

      <section class="settings sidebar-view" id="sidebar-settings" role="tabpanel" aria-labelledby="sidebar-tab-settings" hidden>
        ${renderPickCard('settingsLanguage', [['en', 'langEn', 'EN'], ['zh-CN', 'langZhCn', '简'], ['zh-TW', 'langZhTw', '繁']])}
        ${renderPickCard('language', [['en', 'langEn', 'EN'], ['zh-CN', 'langZhCn', '简'], ['zh-TW', 'langZhTw', '繁']], { helpId: 'language-scope', tip: 'languageScopeNote' })}

        <div class="settings-scope" data-i18n="appearanceSection"></div>
        <div class="setting-card" data-setting-card="themeColor">
          <div class="setting-head">
            <span class="setting-label" data-i18n="themeColor"></span>
            <div class="pv-bubble-strip" role="radiogroup">
              ${BUBBLE_COLOR_PRESETS.map(p => `<button type="button" class="pv-bubble-seg" data-pick-setting="themeColor" data-pick-value="${p.id}" style="background:${p.hex};--pv-seg-hex:${p.hex}" data-active="${DEFAULT_CONFIG.themeColor === p.id}" title="${p.label}" aria-label="${p.label}"></button>`).join('')}
            </div>
          </div>
        </div>
        <div class="setting-card" data-setting-card="fontFamily">
          <div class="setting-head">
            <span class="setting-label" data-i18n="fontFamily"></span>
            <div class="pv-font-ctrl">
              <button type="button" id="setting-font-family" class="pv-font-trigger" aria-haspopup="dialog" aria-expanded="false" aria-controls="pv-font-pop">
                <span id="setting-font-label" class="pv-font-trigger-text" data-i18n="fontSourceHan"></span>
                <span class="pv-font-chevron" aria-hidden="true">▾</span>
              </button>
            </div>
          </div>
          <div class="pv-font-pop" id="pv-font-pop" hidden>
            <div class="pv-font-group">
              <div class="pv-font-pop-head">
                <label class="pv-font-sub-label" for="setting-custom-latin-font" data-i18n="customLatinFont"></label>
                <button type="button" id="setting-custom-font-apply" class="pv-swatch pv-font-apply" aria-label="Apply">${PV_SVG.check}</button>
              </div>
              <input id="setting-custom-latin-font" data-input-setting="customLatinFont" class="pv-font-input" type="text" maxlength="120" spellcheck="false" autocomplete="off" />
              <div class="pv-font-presets">
                ${['Google Sans', 'Inter', 'Segoe UI', 'Roboto', 'JetBrains Mono'].map(font => `<button type="button" class="pv-swatch pv-font-preset" data-custom-font-role="latin" data-custom-font-preset="${font}" style="font-family:&quot;${font}&quot;, sans-serif">${font}</button>`).join('')}
              </div>
            </div>
            <div class="pv-font-group">
              <label class="pv-font-sub-label" for="setting-custom-cjk-font" data-i18n="customCjkFont"></label>
              <input id="setting-custom-cjk-font" data-input-setting="customCjkFont" class="pv-font-input" type="text" maxlength="120" spellcheck="false" autocomplete="off" />
              <div class="pv-font-presets">
                ${['Noto Sans SC', 'Source Han Sans CN', 'PingFang SC', 'Microsoft YaHei'].map(font => `<button type="button" class="pv-swatch pv-font-preset" data-custom-font-role="cjk" data-custom-font-preset="${font}" style="font-family:&quot;${font}&quot;, sans-serif">${font}</button>`).join('')}
              </div>
            </div>
            <div class="pv-font-group">
              <span class="pv-font-sub-label" data-i18n="fontPresets"></span>
              <div class="pv-font-presets">
                <button type="button" class="pv-swatch pv-font-preset" data-font-family-preset="sourceHan" data-i18n="fontSourceHan"></button>
                <button type="button" class="pv-swatch pv-font-preset" data-font-family-preset="googleSans">Google Sans</button>
                <button type="button" class="pv-swatch pv-font-preset" data-font-family-preset="system" data-i18n="fontSystem"></button>
              </div>
            </div>
          </div>
        </div>
        ${renderPickCard('panelLayout', [['natural', 'naturalLayout', '<span class="pv-ico-layout"><i class="pv-il-tall"></i><i class="pv-il-short"></i></span>'], ['matched', 'matchedLayout', '<span class="pv-ico-layout"><i class="pv-il-tall"></i><i class="pv-il-tall"></i></span>']])}
        ${renderPickCard('density', [['compact', 'compact', '<span class="pv-ico-density pv-id-compact"><i></i><i></i><i></i></span>'], ['standard', 'standard', '<span class="pv-ico-density pv-id-standard"><i></i><i></i><i></i></span>'], ['spacious', 'spacious', '<span class="pv-ico-density pv-id-spacious"><i></i><i></i><i></i></span>']])}
        ${renderPickCard('labelCase', [['lowercase', 'lowercase', 'aa'], ['titlecase', 'titlecase', 'Aa']])}
        ${renderPickCard('panelShadow', [['none', 'shadowNone', '<span data-i18n="shadowNone"></span>'], ['subtle', 'shadowSubtle', '<span data-i18n="shadowSubtle"></span>'], ['rich', 'shadowRich', '<span data-i18n="shadowRich"></span>']])}
        ${renderPickCard('panelAnimation', [['none', 'animNone', '<span data-i18n="animNone"></span>'], ['slow', 'animSlow', '<span data-i18n="animSlow"></span>'], ['fast', 'animFast', '<span data-i18n="animFast"></span>']])}

        <div class="settings-scope" data-i18n="sessionCapsuleSection"></div>
        ${renderPickCard('cacheIndicator', [['icon', 'cacheIndicatorIcon', PV_SVG.check], ['ring', 'ring', PV_SVG.ring], ['bar', 'bar', '<span class="pv-ico-bar"><i></i></span>']])}
        <div class="setting-card" data-setting-card="showCacheInFooter" data-checked="true">
          <div class="setting-head setting-pair-head">
            <div class="setting-pair-item">
              <label class="setting-check"><input id="opt-cache-footer" name="showCacheInFooter" type="checkbox" checked /><span data-i18n="showCacheInFooter"></span></label>
            </div>
            <div class="setting-pair-item" data-setting-card="cacheHitDecimal" data-checked="false">
              <label class="setting-sub-check"><input id="opt-cache-decimal" name="cacheHitDecimal" type="checkbox" /><span data-i18n="cacheHitDecimal"></span></label>
            </div>
          </div>
          <div class="setting-preview" aria-hidden="true">${PV_CARD_PREVIEW.showCacheInFooter}</div>
        </div>
        <div class="setting-card setting-option-card" data-setting-card="showContextBreakdown" data-layout-key="contextLayout" data-layout="columns" data-checked="true">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-ctx-breakdown" name="showContextBreakdown" type="checkbox" checked /><span data-i18n="showContextBreakdown"></span></label>
            <div class="setting-opts">
              ${renderSeg('contextLayout', LAYOUT_OPTIONS)}
              <span data-for-layout="rows">${renderSeg('contextMarker', MARKER_OPTIONS)}</span>
            </div>
          </div>
          <div class="pv-detail-pop" data-preview-group="context" data-layout="columns" data-open="true">
            <div class="pv-detail-card" data-for-layout="columns"><div class="pv-fields" data-field-editor></div></div>
            <div class="pv-detail-card" data-for-layout="rows">
              <div class="pv-live-rows">${CONTEXT_PREVIEW_ITEMS.map(([k, c, v, p]) => `<span style="color:${c};margin-right:8px">${k} ${v} (${p})</span>`).join('')}</div>
            </div>
          </div>
        </div>
        ${renderCheckCard({ id: 'opt-compaction-count', key: 'showCompactionCount', checked: false })}
        ${renderCheckCard({ id: 'opt-speed', key: 'showSpeed', checked: true })}
        ${renderCheckCard({ id: 'opt-speed-fx', key: 'speedEffects', checked: true })}
        <div class="setting-card metric-setting" data-setting-card="showRequestMetrics" data-checked="true">
          <div class="setting-head setting-pair-head">
            <div class="setting-pair-item">
              <label class="setting-check"><input id="opt-req-metrics" name="showRequestMetrics" type="checkbox" checked /><span data-i18n="showRequestMetrics"></span></label>
            </div>
            <div class="setting-pair-item" data-setting-card="showAvgTps" data-checked="false">
              <label class="setting-sub-check"><input id="opt-avg-tps" name="showAvgTps" type="checkbox" /><span data-i18n="showAvgTps"></span></label>
            </div>
            <span class="setting-help-dot" aria-hidden="true">?</span>
          </div>
          <div class="setting-preview" aria-hidden="true">${PV_CARD_PREVIEW.showRequestMetrics}</div>
          <div class="metric-help" id="help-request-metrics" role="tooltip" data-i18n="requestSectionTip"></div>
        </div>
        <div class="setting-card setting-option-card" data-setting-card="showTurnMetrics" data-layout-key="turnLayout" data-layout="columns" data-checked="false">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-turn-metrics" name="showTurnMetrics" type="checkbox" /><span data-i18n="showTurnMetrics"></span></label>
            <div class="setting-opts">
              ${renderSeg('turnLayout', LAYOUT_OPTIONS)}
              <span data-for-layout="rows">${renderSeg('turnMarker', MARKER_OPTIONS)}</span>
            </div>
          </div>
        </div>
        ${renderCheckCard({ id: 'opt-conv-usage', key: 'showConversationUsage', checked: false })}
        <div class="setting-card setting-threshold-card metric-setting" data-setting-card="autoCompactEnabled" data-checked="true">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-auto-compact" name="autoCompactEnabled" type="checkbox" checked aria-describedby="help-auto-compact" /><span data-i18n="autoCompactEnabled"></span></label>
            <span class="setting-help-dot" aria-hidden="true">?</span>
            <div class="setting-thresholds">
              <label class="setting-num"><span class="setting-num-dot setting-num-warn"></span><input id="opt-auto-compact-pct" name="autoCompactThresholdPct" type="number" min="50" max="95" value="85" /><span class="setting-num-unit">%</span></label>
              <label class="setting-num"><span class="setting-num-dot setting-num-cold"></span><input id="opt-auto-compact-k" name="autoCompactThresholdK" type="number" min="0" max="2000" value="200" /><span class="setting-num-unit">k</span></label>
            </div>
          </div>
          <div class="setting-preview" aria-hidden="true">${PV_CARD_PREVIEW.autoCompactEnabled}</div>
          <div class="metric-help" id="help-auto-compact" role="tooltip" data-i18n="autoCompactTip"></div>
        </div>

        <div class="settings-scope" data-i18n="quotaCapsuleSection"></div>
        ${renderPickCard('quotaIndicator', [['ring', 'ring', PV_SVG.ring], ['bar', 'bar', '<span class="pv-ico-bar"><i></i></span>']])}
        ${renderPickCard('resetFormat', [['compact', 'compactTime', '4h 55m'], ['localized', 'localizedTime', '<span data-stats-i18n="localizedTimeSample">4 hr 55 min</span>']])}
        ${renderCheckCard({ id: 'opt-hide-quota', key: 'hideUnavailableQuota', checked: true })}
        ${renderCheckCard({ id: 'opt-highlight-model', key: 'highlightActiveModel', checked: false })}
        ${renderCheckCard({ id: 'opt-weekly-compact', key: 'showWeeklyInCompact', checked: false, tip: 'showWeeklyInCompactTip' })}

        <div class="settings-scope" data-i18n="alertCapsuleSection"></div>
        <div class="setting-card setting-threshold-card" data-setting-card="showCacheWarnings" data-checked="true">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-cache-warn" name="showCacheWarnings" type="checkbox" checked /><span data-i18n="showCacheWarnings"></span></label>
            <div class="setting-thresholds">
              <label class="setting-num"><span class="setting-num-dot setting-num-warn"></span><input id="opt-warn-min" name="cacheWarnMin" type="number" min="1" max="998" value="3" /><span class="setting-num-unit">m</span></label>
              <label class="setting-num"><span class="setting-num-dot setting-num-cold"></span><input id="opt-cold-min" name="cacheColdMin" type="number" min="2" max="999" value="4" /><span class="setting-num-unit">m</span></label>
            </div>
          </div>
          <div class="setting-preview" aria-hidden="true">${PV_CARD_PREVIEW.showCacheWarnings}</div>
        </div>
        <div class="setting-card setting-threshold-card" data-setting-card="showContextWarnings" data-checked="true">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-ctx-warn" name="showContextWarnings" type="checkbox" checked /><span data-i18n="showContextWarnings"></span></label>
            <div class="setting-thresholds">
              <label class="setting-num"><span class="setting-num-dot setting-num-warn"></span><input id="opt-ctx-warn-pct" name="contextWarnPct" type="number" min="1" max="98" value="75" /><span class="setting-num-unit">%</span></label>
              <label class="setting-num"><span class="setting-num-dot setting-num-cold"></span><input id="opt-ctx-crit-pct" name="contextCriticalPct" type="number" min="2" max="99" value="90" /><span class="setting-num-unit">%</span></label>
            </div>
          </div>
          <div class="setting-preview" aria-hidden="true">${PV_CARD_PREVIEW.showContextWarnings}</div>
        </div>
        ${renderCheckCard({ id: 'opt-req-errors', key: 'showRequestErrors', checked: true })}
        <div class="setting-card setting-threshold-card" data-setting-card="showQueueWarnings" data-checked="true">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-queue-warn" name="showQueueWarnings" type="checkbox" checked /><span data-i18n="showQueueWarnings"></span></label>
            <div class="setting-thresholds">
              <label class="setting-num"><span class="setting-num-dot setting-num-warn"></span><input id="opt-queue-sec" name="queueWarnSec" type="number" min="1" max="999" value="30" /><span class="setting-num-unit">s</span></label>
            </div>
          </div>
        </div>

        <div class="settings-scope" data-i18n="usageSection"></div>
        ${renderPickCard('usageScope', [['t3', 'scopeT3', 'T3 Code'], ['all', 'scopeAll', 'T3 + Antigravity']])}
        ${renderCheckCard({ id: 'opt-usage-act', key: 'showUsageActivity', checked: true })}
        ${renderCheckCard({ id: 'opt-usage-models', key: 'showModelUsage', checked: true })}
        ${renderCheckCard({ id: 'opt-usage-tooltip-delay', helpId: 'usage-tooltip-delay', key: 'usageTooltipDelay', tip: 'usageTooltipDelayTip', checked: false })}

        <div class="settings-scope" data-i18n="chatWindowSection"></div>
        ${renderCheckCard({ id: 'opt-right-sidebar', key: 'showRightSidebar', checked: true })}
        ${renderCheckCard({ id: 'opt-side-chat', key: 'showSideChatCapsules', checked: true })}
        ${renderCheckCard({ id: 'opt-timeline', key: 'showTimeline', checked: true, tip: 'showTimelineTip' })}
        <div class="setting-card metric-setting" data-setting-card="customBubbleColorEnabled" data-checked="false">
          <div class="setting-head">
            <label class="setting-check"><input id="opt-bubble-color" name="customBubbleColorEnabled" type="checkbox" /><span data-i18n="customBubbleColor"></span></label>
            <span class="setting-help-dot" aria-hidden="true">?</span>
          </div>
          <div class="metric-help" id="help-bubble-color" role="tooltip" data-i18n="customBubbleColorHint"></div>
          <div class="pv-bubble-preview" id="pv-bubble-preview" data-colored="false" aria-hidden="true">
            <div class="pv-bubble-msg" data-i18n="bubblePreviewUser"></div>
            <div class="pv-bubble-reply" data-i18n="bubblePreviewAgent"></div>
          </div>
        </div>

        <div class="settings-scope" data-i18n="launchSection"></div>
        ${renderCheckCard({ id: 'opt-launch-panel', key: 'launchPanel', checked: false, tip: 'launchPanelTip' })}
        <div class="setting-card pv-launch-card" id="setting-launch-options" hidden>
          <div class="pv-launch-row" data-setting-card="launchWallpaper">
            <span class="setting-label" data-i18n="launchWallpaper"></span>
            <span class="pv-launch-note" id="setting-launch-wallpaper-note" role="status" hidden></span>
            <span class="pv-launch-actions">
              <label class="pv-launch-btn"><input id="setting-launch-wallpaper-file" type="file" accept="image/*,.html,.htm,text/html" /><span data-i18n="launchWallpaperPick"></span></label>
              <button type="button" class="pv-launch-btn" id="setting-launch-wallpaper-crop" hidden><span data-i18n="launchWallpaperCrop"></span></button>
            </span>
          </div>
          <div class="pv-wp-grid" id="launch-wallpaper-grid" hidden></div>
          <label class="pv-launch-row" data-setting-card="launchLayout"><span class="setting-label" data-i18n="launchLayout"></span>
            <select name="launchLayout"><option value="top-left" data-i18n="launchLayoutTopLeft"></option><option value="bottom-left" data-i18n="launchLayoutBottomLeft"></option><option value="top-right" data-i18n="launchLayoutTopRight"></option><option value="bottom-right" data-i18n="launchLayoutBottomRight"></option></select>
          </label>
          <label class="pv-launch-row" data-setting-card="launchArrangement"><span class="setting-label" data-i18n="launchArrangement"></span>
            <select name="launchArrangement"><option value="vertical" data-i18n="launchArrVertical"></option><option value="horizontal-compact" data-i18n="launchArrCompact"></option><option value="horizontal-fill" data-i18n="launchArrFill"></option></select>
          </label>
          <label class="pv-launch-row" data-setting-card="launchStyle"><span class="setting-label" data-i18n="launchStyle"></span>
            <select name="launchStyle"><option value="glass" data-i18n="launchStyleGlass"></option><option value="dock" data-i18n="launchStyleDock"></option><option value="split" data-i18n="launchStyleSplit"></option></select>
          </label>
          <label class="pv-launch-row pv-launch-subrow" data-setting-card="launchImageEdge"><span class="setting-label" data-i18n="launchImageEdge"></span>
            <select name="launchImageEdge"><option value="crisp" data-i18n="launchEdgeCrisp"></option><option value="frame" data-i18n="launchEdgeFrame"></option></select>
          </label>
          <label class="pv-launch-row" data-setting-card="launchHeaderStyle"><span class="setting-label" data-i18n="launchHeaderStyle"></span>
            <select name="launchHeaderStyle"><option value="poster" data-i18n="launchHeaderPoster"></option><option value="poster-bottom" data-i18n="launchHeaderPosterBottom"></option><option value="pill" data-i18n="launchHeaderPill"></option></select>
          </label>
          <div class="pv-launch-sliders">
            <label class="pv-launch-srow" data-setting-card="launchPanelWidth"><span class="setting-label" data-i18n="launchPanelWidth"></span>
              <span class="pv-launch-end pv-launch-lo" data-i18n="launchWidthNarrow"></span><input name="launchPanelWidth" type="range" min="560" max="1440" step="20" /><span class="pv-launch-end" data-i18n="launchWidthWide"></span>
            </label>
            <label class="pv-launch-srow" data-setting-card="launchPanelHeight"><span class="setting-label" data-i18n="launchPanelHeight"></span>
              <span class="pv-launch-end pv-launch-lo" data-i18n="launchHeightAuto"></span><input name="launchPanelHeight" type="range" min="0" max="960" step="20" /><span class="pv-launch-end" data-i18n="launchHeightTall"></span>
            </label>
            <label class="pv-launch-srow" data-setting-card="launchInfoWidth"><span class="setting-label" data-i18n="launchInfoWidth"></span>
              <span class="pv-launch-end pv-launch-lo" data-i18n="launchWidthNarrow"></span><input name="launchInfoWidth" type="range" min="18" max="76" step="1" /><span class="pv-launch-end" data-i18n="launchWidthWide"></span>
            </label>
          </div>
          <div class="pv-crop-backdrop" id="launch-crop-modal" role="dialog" aria-modal="true" hidden>
            <div class="pv-crop-modal">
              <div class="pv-crop-head">
                <span class="pv-crop-title" data-i18n="launchCropTitle"></span>
                <span class="pv-crop-hint" data-i18n="launchCropHint"></span>
              </div>
              <div class="pv-crop-frame" id="launch-crop-frame">
                <div class="pv-crop-pic" id="launch-crop-pic"></div>
                <div class="pv-crop-grid" aria-hidden="true"></div>
                <div class="pv-crop-safe" id="launch-crop-safe" hidden aria-hidden="true"></div>
              </div>
              <label class="pv-crop-ctrl">
                <span data-i18n="launchCropZoom"></span>
                <input id="launch-crop-zoom" type="range" min="100" max="300" step="1" value="100" />
                <span class="pv-crop-pct" id="launch-crop-pct">100%</span>
              </label>
              <div class="pv-crop-actions">
                <button type="button" class="pv-launch-btn" id="launch-crop-reset"><span data-i18n="launchCropReset"></span></button>
                <span class="pv-crop-right">
                  <button type="button" class="pv-launch-btn" id="launch-crop-cancel"><span data-i18n="launchCropCancel"></span></button>
                  <button type="button" class="pv-launch-btn primary" id="launch-crop-save"><span data-i18n="launchCropSave"></span></button>
                </span>
              </div>
            </div>
          </div>
          <div class="pv-launch-col" data-setting-card="launchGreeting">
            <textarea class="pv-launch-text" name="launchGreeting" rows="2" maxlength="200" spellcheck="false" autocomplete="off"></textarea>
          </div>
          <div class="pv-launch-mods">
            <label class="setting-check"><input name="launchShowQuota" type="checkbox" checked /><span data-i18n="launchShowQuota"></span></label>
            <label class="setting-check"><input name="launchShowUsage" type="checkbox" checked /><span data-i18n="launchShowUsage"></span></label>
            <label class="setting-check"><input name="launchShowHeatmap" type="checkbox" checked /><span data-i18n="launchShowHeatmap"></span></label>
            <label class="setting-check"><input name="launchShowModels" type="checkbox" checked /><span data-i18n="launchShowModels"></span></label>
          </div>
          <label class="pv-launch-row pv-launch-subrow" data-setting-card="launchModelsStyle"><span class="setting-label" data-i18n="launchModelsStyle"></span>
            <select name="launchModelsStyle"><option value="vertical" data-i18n="launchModelsVertical"></option><option value="horizontal" data-i18n="launchModelsHorizontal"></option></select>
          </label>
        </div>

        <div class="settings-scope" data-i18n="inputPetSection"></div>
        <div data-desktop-pet-wrap>
          ${renderCheckCard({ id: 'opt-desktop-pet', key: 'showDesktopPet', checked: false, tip: 'desktopPetTip' })}
        </div>
        ${renderCheckCard({ id: 'opt-input-pet', key: 'inputPet', checked: false, tip: 'inputPetTip' })}
        <div class="setting-card pv-launch-card" id="setting-pet-options" hidden>
          <label class="pv-launch-row" data-setting-card="inputPetKind"><span class="setting-label" data-i18n="inputPetKind"></span>
            <select name="inputPetKind"><option value="sprite" data-i18n="inputPetKindSprite"></option><option value="custom" data-i18n="inputPetKindCustom"></option></select>
          </label>
          <div class="pv-launch-sliders">
            <label class="pv-launch-srow" data-setting-card="inputPetSize"><span class="setting-label" data-i18n="inputPetSize"></span>
              <span class="pv-launch-end pv-launch-lo" data-i18n="launchImageSmall"></span><input name="inputPetSize" type="range" min="40" max="112" step="4" /><span class="pv-launch-end" data-i18n="launchImageLarge"></span>
            </label>
          </div>
          <div class="pv-launch-card" id="setting-pet-custom" hidden>
            <div class="pv-launch-row" data-pet-state="idle"><span class="setting-label" data-i18n="petState_idle"></span><span class="pv-launch-note" role="status" hidden></span><span class="pv-launch-actions"><label class="pv-launch-btn"><input type="file" accept="image/*" data-pet-file="idle" /><span data-i18n="launchWallpaperPick"></span></label><button type="button" class="pv-launch-btn" data-pet-remove="idle" hidden><span data-i18n="launchWallpaperRemove"></span></button></span></div>
            <div class="pv-launch-row" data-pet-state="running"><span class="setting-label" data-i18n="petState_running"></span><span class="pv-launch-note" role="status" hidden></span><span class="pv-launch-actions"><label class="pv-launch-btn"><input type="file" accept="image/*" data-pet-file="running" /><span data-i18n="launchWallpaperPick"></span></label><button type="button" class="pv-launch-btn" data-pet-remove="running" hidden><span data-i18n="launchWallpaperRemove"></span></button></span></div>
            <div class="pv-launch-row" data-pet-state="done"><span class="setting-label" data-i18n="petState_done"></span><span class="pv-launch-note" role="status" hidden></span><span class="pv-launch-actions"><label class="pv-launch-btn"><input type="file" accept="image/*" data-pet-file="done" /><span data-i18n="launchWallpaperPick"></span></label><button type="button" class="pv-launch-btn" data-pet-remove="done" hidden><span data-i18n="launchWallpaperRemove"></span></button></span></div>
            <div class="pv-launch-row" data-pet-state="failed"><span class="setting-label" data-i18n="petState_failed"></span><span class="pv-launch-note" role="status" hidden></span><span class="pv-launch-actions"><label class="pv-launch-btn"><input type="file" accept="image/*" data-pet-file="failed" /><span data-i18n="launchWallpaperPick"></span></label><button type="button" class="pv-launch-btn" data-pet-remove="failed" hidden><span data-i18n="launchWallpaperRemove"></span></button></span></div>
            <div class="pv-launch-row" data-pet-state="sleeping"><span class="setting-label" data-i18n="petState_sleeping"></span><span class="pv-launch-note" role="status" hidden></span><span class="pv-launch-actions"><label class="pv-launch-btn"><input type="file" accept="image/*" data-pet-file="sleeping" /><span data-i18n="launchWallpaperPick"></span></label><button type="button" class="pv-launch-btn" data-pet-remove="sleeping" hidden><span data-i18n="launchWallpaperRemove"></span></button></span></div>
            <div class="pv-launch-note" data-i18n="inputPetCustomHint"></div>
          </div>
        </div>
      </section>

      <section class="fx-section sidebar-view" id="sidebar-fx" role="tabpanel" aria-labelledby="sidebar-tab-fx" hidden>
        <div class="fx-card">
          <div class="fx-card-hdr"><span data-i18n="fxModelSwitcher"></span><span id="fx-active-acct" style="font-weight:400"></span></div>
          <div class="fx-acct-tabs" id="fx-acct-tabs"></div>
          <div class="fx-model-grid" id="fx-model-grid"></div>
          <div class="fx-effort-row" id="fx-effort-row" hidden></div>
        </div>
        <div class="fx-sub-card">
          <label class="fx-check-row" title="Restore native T3 Code model capsule"><span data-i18n="nativeModelCapsule"></span><input id="opt-native-model-capsule" name="modelEffortPicker" type="checkbox" /></label>
          <label class="fx-check-row"><span data-i18n="hoverModelMenu"></span><input id="opt-hover-model-menu" name="hoverModelMenu" type="checkbox" /></label>
          <label class="fx-check-row"><span data-i18n="hideModelTags"></span><input id="opt-hide-model-tags" name="hideModelTags" type="checkbox" /></label>
          <label class="fx-check-row"><span data-i18n="hideDefaultEffort"></span><input id="opt-hide-default-effort" name="hideDefaultEffort" type="checkbox" /></label>
          <label class="fx-check-row"><span data-i18n="showModelDots"></span><input id="opt-model-dots" name="showModelDots" type="checkbox" checked /></label>
          <label class="fx-check-row"><span data-i18n="showEffortBar"></span><input id="opt-show-effort-bar" name="showEffortBar" type="checkbox" checked /></label>
          <label class="fx-check-row"><span data-i18n="customizeModelList"></span><input id="opt-customize-models" name="customizeModelList" type="checkbox" /></label>
          <div class="fx-checklist" id="fx-model-checklist" hidden></div>
        </div>
        <div class="fx-card">
          <div class="fx-card-hdr"><span data-i18n="fxPreviewSection"></span></div>
          <button type="button" class="fx-orch-stage" id="fx-orch-stage" aria-pressed="true"><canvas id="fx-orch-canvas" style="position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;"></canvas><span class="fx-orch-label" id="fx-orch-label">Orchestrator</span></button>
          <div class="fx-pv-rows" id="fx-pv-rows"></div>
        </div>
        ${renderPickCard('effortTheme', [['auto', 'themeAuto', 'Auto'], ['gemini', 'themeGemini', 'Gemini'], ['claude', 'themeClaude', 'Claude'], ['codex', 'themeCodex', 'Codex']])}
        <div class="fx-sub-card">
          <div class="fx-sub-row">
            <span class="fx-sub-label" data-i18n="geminiTheme"></span>
            <div class="fx-swatch-group">
              <button type="button" class="fx-swatch" data-pick-setting="geminiTheme" data-pick-value="physical"><span data-i18n="geminiPhysical"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="geminiTheme" data-pick-value="ribbon"><span data-i18n="geminiRibbon"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="geminiTheme" data-pick-value="nebula"><span data-i18n="geminiNebula"></span></button>
            </div>
          </div>
          <div class="fx-sub-row">
            <span class="fx-sub-label" data-i18n="claudeTheme"></span>
            <div class="fx-swatch-group">
              <button type="button" class="fx-swatch" data-pick-setting="claudeTheme" data-pick-value="matrix"><span data-i18n="claudeMatrix"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="claudeTheme" data-pick-value="bars"><span data-i18n="claudeBars"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="claudeTheme" data-pick-value="spark"><span data-i18n="claudeSpark"></span></button>
            </div>
          </div>
          <div class="fx-sub-row">
            <span class="fx-sub-label" data-i18n="codexTheme"></span>
            <div class="fx-swatch-group">
              <button type="button" class="fx-swatch" data-pick-setting="codexTheme" data-pick-value="nebula"><span data-i18n="codexNebula"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="codexTheme" data-pick-value="beam"><span data-i18n="codexBeam"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="codexTheme" data-pick-value="orb"><span data-i18n="codexOrb"></span></button>
            </div>
          </div>
        </div>
        ${renderPickCard('effortMotion', [['fast', 'motionFast', 'Fast'], ['full', 'motionFull', 'Slow']])}
        ${renderPickCard('effortTicks', [['highlight', 'ticksHighlight', 'Bright'], ['dim', 'ticksDim', 'Dim'], ['hidden', 'ticksHidden', 'Hidden']])}
        ${renderPickCard('orchestratorMode', [['follow', 'orchModeFollow', 'Follow'], ['dock', 'orchModeDock', 'Dock'], ['custom3d', 'orchModeCustom3d', '3D']])}
        <div class="fx-sub-card" id="fx-orch-3d-card" hidden>
          <div class="fx-sub-row">
            <span class="fx-sub-label" data-i18n="geminiTheme"></span>
            <div class="fx-swatch-group">
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="chamber"><span data-i18n="orch3dChamber"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="helix"><span data-i18n="orch3dHelix"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="orbital"><span data-i18n="orch3dOrbital"></span></button>
            </div>
          </div>
          <div class="fx-sub-row">
            <span class="fx-sub-label" data-i18n="claudeTheme"></span>
            <div class="fx-swatch-group">
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="c-matrix"><span data-i18n="orch3dMatrix"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="c-louver"><span data-i18n="orch3dLouver"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="c-spark"><span data-i18n="orch3dSpark"></span></button>
            </div>
          </div>
          <div class="fx-sub-row">
            <span class="fx-sub-label" data-i18n="codexTheme"></span>
            <div class="fx-swatch-group">
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="nebula"><span data-i18n="codexNebula"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="beam"><span data-i18n="codexBeam"></span></button>
              <button type="button" class="fx-swatch" data-pick-setting="orchestrator3dStyle" data-pick-value="orb"><span data-i18n="codexOrb"></span></button>
            </div>
          </div>
        </div>
        ${renderPickCard('orchestratorIcon', [
          ['prism', 'orchIconPrism', FX_ICON_SVG.prism],
          ['gravity', 'orchIconGravity', FX_ICON_SVG.gravity],
          ['semicircle', 'orchIconSemicircle', FX_ICON_SVG.semicircle],
          ['none', 'orchIconNone', '—'],
        ])}
      </section>
    </main>
  </div>
`;

export function buildUsagePresentationCode() {
  return buildUsageUiCode();
}

export function buildSidebarRuntimeCode() {
  const cssJson = JSON.stringify(SIDEBAR_CSS);
  const htmlJson = JSON.stringify(SIDEBAR_HTML);
  const iconsJson = JSON.stringify(FX_ICON_SVG);

  return `(() => {
    const motionThemesApi = (${createMotionThemes.toString()})();
    const FX_ICONS = ${iconsJson};
    const SIDEBAR_DICT = {
      en: {
        sidebarStats: 'Stats', sidebarSettings: 'Settings', sidebarFx: 'Models', sidebarNavigation: 'Sidebar pages',
        settingsLanguage: 'Settings language', language: 'Display language', languageScopeNote: 'Only changes agy-capsule panels; T3 Code UI stays untouched.',
        langEn: 'English', langZhCn: 'Simplified Chinese', langZhTw: 'Traditional Chinese',
        appearanceSection: 'Appearance', sessionCapsuleSection: 'Session capsule', quotaCapsuleSection: 'Quota capsule',
        alertCapsuleSection: 'Alert capsule', chatWindowSection: 'Chat window', launchSection: 'Launch panel',
        inputPetSection: 'Pet [Experimental]', featuresSection: 'Features', usageSection: 'Usage history',
        themeColor: 'Theme color', fontFamily: 'Font', fontPresets: 'Presets',
        fontSourceHan: 'Noto Sans SC / Source Han', fontGoogleSans: 'Google Sans', fontSystem: 'System', fontCustom: 'Custom',
        customLatinFont: 'Latin / Numbers', customCjkFont: 'Chinese (CJK)',
        customLatinFontPlaceholder: 'Optional, e.g. Inter, Google Sans', customCjkFontPlaceholder: 'Default: Noto Sans SC / Source Han',
        panelShadow: 'Panel shadow', shadowNone: 'None', shadowSubtle: 'Light', shadowRich: 'Deep',
        panelAnimation: 'Panel fade-in', animNone: 'None', animSlow: 'Slow', animFast: 'Fast',
        hoverModelMenu: 'Open model menu on hover',
        cacheHitDecimal: '1 decimal', showCompactionCount: 'Compaction count',
        showAvgTps: 'Session avg', showConversationUsage: 'Session usage',
        contextWarnPct: 'Warning (%)', contextCriticalPct: 'Overload (%)',
        showTimeline: 'Right-edge timeline', showTimelineTip: 'Minimal navigation ticks along the right edge of conversations: hover for prompt summary and time, click to jump.',
        customBubbleColor: 'Bubble color follows theme',
        customBubbleColorHint: 'Applies the global theme color to user bubbles and reply accents; hover a message dot to override individually.',
        bubblePreviewUser: 'How do I fix this build error?', bubblePreviewAgent: 'Checking the stack trace and related files…',
        launchPanel: 'Show launch panel on empty conversations', launchPanelTip: 'A card above the input box on new/empty threads: greeting, quota, usage and activity.',
        launchWallpaper: 'Wallpaper gallery', launchWallpaperPick: 'Add image / HTML…', launchWallpaperCrop: 'Adjust crop', launchWallpaperNone: 'None', launchWallpaperRemove: 'Remove', launchWallpaperLimit: 'Gallery is full (max 30)',
        launchWallpaperUnreadable: 'Cannot read this file', launchWallpaperFailed: 'Could not save',
        launchLayout: 'Info position', launchLayoutTopLeft: 'Top-left', launchLayoutBottomLeft: 'Bottom-left', launchLayoutTopRight: 'Top-right', launchLayoutBottomRight: 'Bottom-right',
        launchArrangement: 'Arrangement', launchArrVertical: 'Vertical', launchArrCompact: 'Horizontal compact', launchArrFill: 'Horizontal fill',
        launchStyle: 'Style', launchStyleGlass: 'Floating glass', launchStyleDock: 'Frosted dock', launchStyleSplit: 'Clean split',
        launchHeaderStyle: 'Greeting style', launchHeaderPoster: 'Top-left poster', launchHeaderPosterBottom: 'Bottom-left poster', launchHeaderPosterTopRight: 'Top-right poster', launchHeaderPosterBottomRight: 'Bottom-right poster', launchHeaderPill: 'Bottom-left pill', launchHeaderPillBottomRight: 'Bottom-right pill', launchHeaderPillTopLeft: 'Top-left pill', launchHeaderPillTopRight: 'Top-right pill', launchHeaderInfoTop: 'Info header',
        launchImageEdge: 'Image edge', launchEdgeCrisp: 'Crisp hairline', launchEdgeFrame: 'Inset frame',
        launchPanelWidth: 'Card width', launchWidthNarrow: 'Narrow', launchWidthWide: 'Wide',
        launchPanelHeight: 'Card height', launchHeightAuto: 'Short', launchHeightTall: 'Tall',
        launchInfoWidth: 'Info width', launchImageSmall: 'Small', launchImageLarge: 'Large',
        launchCropTitle: 'Adjust wallpaper framing', launchCropHint: 'Drag to pan, scroll or slide to zoom', launchCropZoom: 'Zoom', launchCropReset: 'Reset', launchCropCancel: 'Cancel', launchCropSave: 'Apply',
        launchGreeting: 'Greeting', launchGreetingHint: 'Greeting: leave empty for automatic greeting. Separate with | to rotate daily. Supports {period}, {weekday}, {date}.',
        launchShowQuota: 'Quota', launchShowUsage: 'Usage', launchShowHeatmap: 'Activity', launchShowModels: 'Model share',
        launchModelsStyle: 'Model share bar', launchModelsVertical: 'Vertical links', launchModelsHorizontal: 'Compact bar',
        showDesktopPet: 'Windows desktop pet', desktopPetTip: 'Draggable Gemini Argon desktop pet on Windows to watch session state or launch a new chat.',
        inputPet: 'Top-right of input box', inputPetTip: 'Pixel cat standing on the top-right corner of the composer: idle, working, done, error, and asleep after 10 minutes.',
        inputPetKind: 'Look', inputPetKindSprite: 'Pixel cat', inputPetKindCustom: 'My pictures', inputPetSize: 'Size',
        inputPetCustomHint: 'One picture per state; Idle is used as fallback. GIF, APNG and animated WebP play directly.',
        petState_idle: 'Idle', petState_running: 'Working', petState_done: 'Done', petState_failed: 'Error', petState_sleeping: 'Asleep',
        panelLayout: 'Panel height', naturalLayout: 'Natural', matchedLayout: 'Matched',
        density: 'Panel spacing', compact: 'Compact', standard: 'Standard', spacious: 'Spacious',
        labelCase: 'Label casing', lowercase: 'Lowercase', titlecase: 'Title case',
        quotaIndicator: 'Quota indicator', cacheIndicator: 'Cache indicator', cacheIndicatorIcon: 'Icon', ring: 'Ring', bar: 'Bar',
        resetFormat: 'Reset countdown', compactTime: 'Compact', localizedTime: 'Localized', localizedTimeSample: '4 hr 55 min',
        showRightSidebar: 'Auto-dock right sidebar', showSideChatCapsules: 'Side chat (/btw) capsules',
        showWeeklyInCompact: 'Keep weekly quota in narrow bar',
        showWeeklyInCompactTip: 'Also shows weekly quota inside narrow (<430px) /btw side-chat composers.',
        showCacheInFooter: 'Show cache % in footer',
        showContextBreakdown: 'Context breakdown', contextLayout: 'Context layout', layoutColumns: 'Columns', layoutRows: 'Rows', markerSquare: 'Square', markerDot: 'Dot',
        fieldName: 'Name', fieldValue: 'Value', fieldPercent: '%', fieldDragTip: 'Drag to reorder columns; toggle to show/hide.',
        highlightActiveModel: 'Highlight active model', hideUnavailableQuota: 'Hide absent quota windows',
        showRequestMetrics: 'Last request metrics', requestSectionTip: 'Shows TTFT-duration and tok/s of latest request.',
        showTurnMetrics: 'Turn metrics', turnLabel: 'Turn', turnReqsLabel: 'Reqs', turnReqsShort: 'Re',
        showCacheWarnings: 'Cache expiry alert', showContextWarnings: 'Context overload alert',
        showRequestErrors: 'Request failure alert', showQueueWarnings: 'First-token wait alert',
        autoCompactEnabled: 'Auto-compact context',
        autoCompactTip: 'Automatically dispatches /compact once a turn finishes and context reaches EITHER the % of the model window OR the absolute k-token budget (0k = off), whichever comes first (preserves unsent draft text).',
        showSpeed: 'Generation speed', speedEffects: 'Speed dot effects',
        usageScope: 'Usage scope', scopeT3: 'T3 Code only', scopeAll: 'All local Antigravity',
        showUsageActivity: 'Token activity heatmap', showModelUsage: 'Usage by model chart',
        usageTooltipDelay: 'Hover tooltip delay', usageTooltipDelayTip: 'Wait 1 second before showing usage chart hover tooltips. Off by default (shows immediately).',
        fxModelSwitcher: 'T3 Provider & Model', fxPreviewSection: 'Elemental Preview',
        nativeModelCapsule: 'Revert to native model capsule',
        hideModelTags: 'Hide model tags', hideDefaultEffort: 'Hide default effort',
        customizeModelList: 'Customize model list', showEffortBar: 'Show effort bar',
        showModelDots: 'Elemental dots', effortTheme: 'Style', themeAuto: 'Auto', themeGemini: 'Gemini', themeClaude: 'Claude', themeCodex: 'Codex',
        geminiTheme: 'Gemini style', geminiPhysical: 'Physical', geminiRibbon: 'Ribbon', geminiNebula: 'Nebula',
        claudeTheme: 'Claude style', claudeMatrix: 'Matrix', claudeBars: 'Bars', claudeSpark: 'Spark',
        codexTheme: 'Codex style', codexNebula: 'Nebula', codexBeam: 'Beam', codexOrb: 'Orb',
        effortMotion: 'Motion', motionFast: 'Fast', motionFull: 'Slow', effortTicks: 'Tier marks', ticksHighlight: 'Bright', ticksDim: 'Dim', ticksHidden: 'Hidden',
        orchestratorMode: 'Orchestrator style', orchModeFollow: 'Follow', orchModeDock: 'Dock', orchModeCustom3d: '3D',
        orch3dChamber: 'Chamber', orch3dHelix: 'Helix', orch3dOrbital: 'Orbital',
        orch3dMatrix: 'Matrix', orch3dLouver: 'Louver', orch3dSpark: 'Spark',
        orchestratorIcon: 'Orchestrator icon', orchIconPrism: 'Prism', orchIconGravity: 'Orbit', orchIconSemicircle: 'Seat', orchIconNone: 'None',
        healthTitle: 'Diagnostics', healthS3: 'Conversation folder not found (S3). Stats may be incomplete.', healthS4: 'Failed to read conversation DB repeatedly (S4).', healthF3: 'T3 Code update broke UI/effort contract (F3). Click "Native" in model capsule or run doctor.', healthF4: 'Capsule failed to attach to T3 Code DOM (F4). Run doctor to inspect new selectors.',
        resetDay: '{n} d', resetHour: '{n} hr', resetMinute: '{n} min', resetMinuteOnly: '{n} min', resetJoin: ' ',
      },
      'zh-CN': {
        sidebarStats: '统计', sidebarSettings: '设置', sidebarFx: '模型', sidebarNavigation: 'Sidebar 页面',
        settingsLanguage: '设置语言', language: '统计面板语言', languageScopeNote: '仅影响 agy-capsule 自己的界面，不会改变 T3 Code 原生界面。',
        langEn: 'English', langZhCn: '简体中文', langZhTw: '繁體中文',
        appearanceSection: '外观', sessionCapsuleSection: '会话胶囊', quotaCapsuleSection: '额度胶囊',
        alertCapsuleSection: '提醒胶囊', chatWindowSection: '对话窗', launchSection: '启动面板',
        inputPetSection: '桌宠【实验性】', featuresSection: '功能', usageSection: '用量统计',
        themeColor: '主题色', fontFamily: '字体', fontPresets: '预设',
        fontSourceHan: '思源黑体 / Noto', fontGoogleSans: 'Google Sans', fontSystem: '系统默认', fontCustom: '自定义',
        customLatinFont: '英文 / 数字', customCjkFont: '中文',
        customLatinFontPlaceholder: '留空跟随默认，如 Inter, Google Sans', customCjkFontPlaceholder: '留空默认 Noto Sans SC / 思源黑体',
        panelShadow: '面板阴影', shadowNone: '无', shadowSubtle: '轻', shadowRich: '深',
        panelAnimation: '面板渐显动画', animNone: '无', animSlow: '慢', animFast: '快',
        hoverModelMenu: '悬停展开模型菜单',
        cacheHitDecimal: '保留一位小数', showCompactionCount: '显示压缩轮数',
        showAvgTps: '全对话均值', showConversationUsage: '全对话累计',
        contextWarnPct: '提醒 (%)', contextCriticalPct: '过载 (%)',
        showTimeline: '右侧对话时间轴', showTimelineTip: '在对话右侧边缘显示极简刻度线：悬停查看首行摘要与时间，点击快捷跳转。',
        customBubbleColor: '气泡颜色跟随主题色',
        customBubbleColorHint: '开启后对话气泡与 AI 回复竖线自动使用全局主题色；点击消息操作栏圆点可单独标注。',
        bubblePreviewUser: '帮我看看这个报错怎么修？', bubblePreviewAgent: '正在排查堆栈信息与相关代码…',
        launchPanel: '新对话页显示启动面板', launchPanelTip: '在新对话页或空白会话上方显示卡片：问候、额度、用量与活跃度。',
        launchWallpaper: '壁纸图库', launchWallpaperPick: '添加图片 / HTML…', launchWallpaperCrop: '调整构图', launchWallpaperNone: '无', launchWallpaperRemove: '移除', launchWallpaperLimit: '图库已满（最多 30 项）',
        launchWallpaperUnreadable: '无法读取这个文件', launchWallpaperFailed: '保存失败',
        launchLayout: '信息位置', launchLayoutTopLeft: '左上', launchLayoutBottomLeft: '左下', launchLayoutTopRight: '右上', launchLayoutBottomRight: '右下',
        launchArrangement: '排列方式', launchArrVertical: '竖排', launchArrCompact: '横排紧凑', launchArrFill: '横排填充',
        launchStyle: '图文风格', launchStyleGlass: '悬浮毛玻璃', launchStyleDock: '半透融合', launchStyleSplit: '图文分割',
        launchHeaderStyle: '问候样式', launchHeaderPoster: '左上无框海报', launchHeaderPosterBottom: '左下无框海报', launchHeaderPosterTopRight: '右上无框海报', launchHeaderPosterBottomRight: '右下无框海报', launchHeaderPill: '左下短胶囊', launchHeaderPillBottomRight: '右下短胶囊', launchHeaderPillTopLeft: '左上短胶囊', launchHeaderPillTopRight: '右上短胶囊', launchHeaderInfoTop: '信息区顶栏',
        launchImageEdge: '边缘样式', launchEdgeCrisp: '锐利微线', launchEdgeFrame: '装裱画框',
        launchPanelWidth: '卡片宽度', launchWidthNarrow: '窄', launchWidthWide: '宽',
        launchPanelHeight: '卡片高度', launchHeightAuto: '低', launchHeightTall: '高',
        launchInfoWidth: '信息栏宽度', launchImageSmall: '小', launchImageLarge: '大',
        launchCropTitle: '调整壁纸构图', launchCropHint: '拖拽平移，滚轮或滑块缩放', launchCropZoom: '缩放', launchCropReset: '重置', launchCropCancel: '取消', launchCropSave: '确定',
        launchGreeting: '问候语', launchGreetingHint: '问候语：留空则按时间自动问候。用 | 分隔多条每日轮换；支持 {时段} {星期} {日期}。',
        launchShowQuota: '额度', launchShowUsage: '用量', launchShowHeatmap: '活跃度', launchShowModels: '模型占比',
        launchModelsStyle: '占比样式', launchModelsVertical: '竖条连线', launchModelsHorizontal: '横条紧凑',
        showDesktopPet: 'Windows 桌面桌宠', desktopPetTip: '在桌面显示可拖动的桌宠，用于查看会话状态或快速发起新对话。',
        inputPet: '输入框右上角', inputPetTip: '像素小猫站在输入框右上角，跟随对话切换状态（空闲/工作/完成/出错/10分钟休眠），点击可互动跳跃。',
        inputPetKind: '形象', inputPetKindSprite: '像素猫', inputPetKindCustom: '我的图片', inputPetSize: '大小',
        inputPetCustomHint: '每个状态一张图，未设状态回退使用「空闲」图；支持 GIF / APNG / 动图 WebP。',
        petState_idle: '空闲', petState_running: '工作中', petState_done: '完成', petState_failed: '出错', petState_sleeping: '睡着',
        panelLayout: '面板高度', naturalLayout: '自然高度', matchedLayout: '对齐高度',
        density: '面板间距', compact: '紧凑', standard: '标准', spacious: '舒展',
        labelCase: '面板大小写', lowercase: '全小写', titlecase: '首字母大写',
        quotaIndicator: '额度图形', cacheIndicator: '缓存图形', cacheIndicatorIcon: '图标', ring: '圆环', bar: '进度条',
        resetFormat: '重置倒计时', compactTime: '简写', localizedTime: '本地化', localizedTimeSample: '4小时55分',
        showRightSidebar: '自动停靠右侧面板', showSideChatCapsules: '侧边聊天 (/btw) 胶囊',
        showWeeklyInCompact: '窄边栏保留周额度',
        showWeeklyInCompactTip: '在右侧 /btw 等窄输入框（<430px）中也同时显示每周额度。',
        showCacheInFooter: '底栏显示缓存命中率',
        showContextBreakdown: '上下文明细', contextLayout: '上下文样式', layoutColumns: '竖线', layoutRows: '横条', markerSquare: '方块', markerDot: '圆点',
        fieldName: '名称', fieldValue: '数值', fieldPercent: '百分比', fieldDragTip: '拖动调整顺序，开关控制显示或隐藏。',
        highlightActiveModel: '突出当前模型', hideUnavailableQuota: '隐藏不存在的配额窗口',
        showRequestMetrics: '最近请求指标', requestSectionTip: '展示最近一次请求的 TTFT–总耗时与生成速度。',
        showTurnMetrics: '本轮统计', turnLabel: '本轮', turnReqsLabel: '请求', turnReqsShort: '请',
        showCacheWarnings: '缓存过期提醒', showContextWarnings: '上下文过载提醒',
        showRequestErrors: '请求失败提醒', showQueueWarnings: '首字等待提醒',
        autoCompactEnabled: '上下文超限自动压缩',
        autoCompactTip: '本轮回复结束后，上下文达到「窗口占比 %」或「绝对 token 上限 k」任一阈值（先到先触发，0k 为关闭），自动无损执行 /compact（保留输入框草稿，绝不中途打断）。',
        showSpeed: '生成速度', speedEffects: '速度状态动效',
        usageScope: '统计范围', scopeT3: '仅 T3 Code', scopeAll: 'T3 + 本机 Antigravity',
        showUsageActivity: 'Token 活动热力图', showModelUsage: '按模型统计柱状图',
        usageTooltipDelay: '悬浮提示延迟', usageTooltipDelayTip: '开启后鼠标悬停在用量图表上需等待 1 秒才弹出提示卡片；默认关闭（立即显示）。',
        fxModelSwitcher: 'T3 账号与模型切换', fxPreviewSection: '元素动效预览',
        nativeModelCapsule: '退回原生模型胶囊',
        hideModelTags: '隐藏模型标签', hideDefaultEffort: '隐藏默认强度',
        customizeModelList: '定制模型列表', showEffortBar: '显示思考强度滑块',
        showModelDots: '模型元素圆点', effortTheme: '样式', themeAuto: '跟随模型', themeGemini: 'Gemini', themeClaude: 'Claude', themeCodex: 'Codex',
        geminiTheme: 'Gemini 风格', geminiPhysical: '拟物', geminiRibbon: '流光', geminiNebula: '星云',
        claudeTheme: 'Claude 风格', claudeMatrix: '点阵', claudeBars: '百叶窗', claudeSpark: '闪烁',
        codexTheme: 'Codex 风格', codexNebula: '星云', codexBeam: '边界光', codexOrb: '光球',
        effortMotion: '动画速度', motionFast: '快速', motionFull: '慢速', effortTicks: '刻度点', ticksHighlight: '亮白', ticksDim: '暗淡', ticksHidden: '隐藏',
        orchestratorMode: 'Orchestrator 样式', orchModeFollow: '跟随主题', orchModeDock: '底栏 Dock', orchModeCustom3d: '3D 定制',
        orch3dChamber: '星仓', orch3dHelix: '双螺旋', orch3dOrbital: '轨道',
        orch3dMatrix: '矩阵', orch3dLouver: '光栅', orch3dSpark: '星火',
        orchestratorIcon: 'Orchestrator 图标', orchIconPrism: '棱镜', orchIconGravity: '引力', orchIconSemicircle: '座椅', orchIconNone: '无',
        healthTitle: '运行诊断提醒', healthS3: '找不到对话数据目录（S3），统计可能为空。', healthS4: '连续多次读取对话库失败（S4），统计可能延迟。', healthF3: 'T3 Code 升级导致 UI 或思考强度适配失效（F3），可在模型胶囊点击「退回原生」或运行 doctor 诊断。', healthF4: '胶囊未能挂载到 T3 Code 页面（F4），请运行 doctor 检查新版本选择器。',
        resetDay: '{n}天', resetHour: '{n}小时', resetMinute: '{n}分', resetMinuteOnly: '{n}分钟', resetJoin: '',
      },
      'zh-TW': {
        sidebarStats: '統計', sidebarSettings: '設定', sidebarFx: '模型', sidebarNavigation: 'Sidebar 頁面',
        settingsLanguage: '設定語言', language: '統計面板語言', languageScopeNote: '僅影響 agy-capsule 自身介面，不影響 T3 Code 原生介面。',
        langEn: 'English', langZhCn: '简体中文', langZhTw: '繁體中文',
        appearanceSection: '外觀', sessionCapsuleSection: '工作階段膠囊', quotaCapsuleSection: '額度膠囊',
        alertCapsuleSection: '提醒膠囊', chatWindowSection: '對話視窗', launchSection: '啟動面板',
        inputPetSection: '桌寵【實驗性】', featuresSection: '功能', usageSection: '用量統計',
        themeColor: '主題色', fontFamily: '字體', fontPresets: '預設',
        fontSourceHan: '思源黑體 / Noto', fontGoogleSans: 'Google Sans', fontSystem: '系統預設', fontCustom: '自訂',
        customLatinFont: '英文 / 數字', customCjkFont: '中文',
        customLatinFontPlaceholder: '留空跟隨預設，如 Inter, Google Sans', customCjkFontPlaceholder: '留空預設 Noto Sans SC / 思源黑體',
        panelShadow: '面板陰影', shadowNone: '無', shadowSubtle: '輕', shadowRich: '深',
        panelAnimation: '面板漸顯動畫', animNone: '無', animSlow: '慢', animFast: '快',
        hoverModelMenu: '懸停展開模型選單',
        cacheHitDecimal: '保留一位小數', showCompactionCount: '顯示壓縮輪數',
        showAvgTps: '全對話均值', showConversationUsage: '全對話累計',
        contextWarnPct: '提醒 (%)', contextCriticalPct: '過載 (%)',
        showTimeline: '右側對話時間軸', showTimelineTip: '在對話右側邊緣顯示極簡刻度線：懸停檢視首行摘要與時間，點擊快捷跳轉。',
        customBubbleColor: '氣泡顏色跟隨主題色',
        customBubbleColorHint: '開啟後對話氣泡與 AI 回覆豎線自動使用全域主題色；點擊訊息操作列圓點可單獨標註。',
        bubblePreviewUser: '幫我看看這個報錯怎麼修？', bubblePreviewAgent: '正在排查堆疊資訊與相關程式碼…',
        launchPanel: '新對話頁顯示啟動面板', launchPanelTip: '在新對話頁或空白對話上方顯示卡片：問候、額度、用量與活躍度。',
        launchWallpaper: '桌布圖庫', launchWallpaperPick: '新增圖片 / HTML…', launchWallpaperCrop: '調整構圖', launchWallpaperNone: '無', launchWallpaperRemove: '移除', launchWallpaperLimit: '圖庫已滿（最多 30 項）',
        launchWallpaperUnreadable: '無法讀取這個檔案', launchWallpaperFailed: '儲存失敗',
        launchLayout: '資訊位置', launchLayoutTopLeft: '左上', launchLayoutBottomLeft: '左下', launchLayoutTopRight: '右上', launchLayoutBottomRight: '右下',
        launchArrangement: '排列方式', launchArrVertical: '豎排', launchArrCompact: '橫排緊湊', launchArrFill: '橫排填滿',
        launchStyle: '圖文風格', launchStyleGlass: '懸浮毛玻璃', launchStyleDock: '半透融合', launchStyleSplit: '圖文分割',
        launchHeaderStyle: '問候樣式', launchHeaderPoster: '左上無框海報', launchHeaderPosterBottom: '左下無框海報', launchHeaderPosterTopRight: '右上無框海報', launchHeaderPosterBottomRight: '右下無框海報', launchHeaderPill: '左下短膠囊', launchHeaderPillBottomRight: '右下短膠囊', launchHeaderPillTopLeft: '左上短膠囊', launchHeaderPillTopRight: '右上短膠囊', launchHeaderInfoTop: '資訊區頂欄',
        launchImageEdge: '邊緣樣式', launchEdgeCrisp: '銳利微線', launchEdgeFrame: '裝裱畫框',
        launchPanelWidth: '卡片寬度', launchWidthNarrow: '窄', launchWidthWide: '寬',
        launchPanelHeight: '卡片高度', launchHeightAuto: '低', launchHeightTall: '高',
        launchInfoWidth: '資訊欄寬度', launchImageSmall: '小', launchImageLarge: '大',
        launchCropTitle: '調整桌布構圖', launchCropHint: '拖曳平移，滾輪或滑桿縮放', launchCropZoom: '縮放', launchCropReset: '重設', launchCropCancel: '取消', launchCropSave: '確定',
        launchGreeting: '問候語', launchGreetingHint: '問候語：留空則依時間自動問候。用 | 分隔多條每日輪換；支援 {時段} {星期} {日期}。',
        launchShowQuota: '額度', launchShowUsage: '用量', launchShowHeatmap: '活躍度', launchShowModels: '模型佔比',
        launchModelsStyle: '佔比樣式', launchModelsVertical: '豎條連線', launchModelsHorizontal: '橫條緊湊',
        showDesktopPet: 'Windows 桌面桌寵', desktopPetTip: '在桌面顯示可拖曳的桌寵，用於檢視工作階段狀態或快速發起新對話。',
        inputPet: '輸入框右上角', inputPetTip: '像素小貓站在輸入框右上角，跟隨對話切換狀態（閒置/工作中/完成/出錯/10分鐘休眠），點擊可互動跳躍。',
        inputPetKind: '形象', inputPetKindSprite: '像素貓', inputPetKindCustom: '我的圖片', inputPetSize: '大小',
        inputPetCustomHint: '每個狀態一張圖，未設狀態回退使用「閒置」圖；支援 GIF / APNG / 動圖 WebP。',
        petState_idle: '閒置', petState_running: '工作中', petState_done: '完成', petState_failed: '出錯', petState_sleeping: '睡著',
        panelLayout: '面板高度', naturalLayout: '自然高度', matchedLayout: '對齊高度',
        density: '面板間距', compact: '緊湊', standard: '標準', spacious: '舒展',
        labelCase: '面板大小寫', lowercase: '全小寫', titlecase: '首字母大寫',
        quotaIndicator: '額度圖形', cacheIndicator: '快取圖形', cacheIndicatorIcon: '圖示', ring: '圓環', bar: '進度條',
        resetFormat: '重設倒數', compactTime: '簡寫', localizedTime: '在地化', localizedTimeSample: '4小時55分',
        showRightSidebar: '自動停靠右側面板', showSideChatCapsules: '側邊聊天 (/btw) 膠囊',
        showWeeklyInCompact: '窄邊欄保留每週額度',
        showWeeklyInCompactTip: '在右側 /btw 等窄輸入框（<430px）中也同時顯示每週額度。',
        showCacheInFooter: '底欄顯示快取命中率',
        showContextBreakdown: '上下文明細', contextLayout: '上下文樣式', layoutColumns: '豎線', layoutRows: '橫條', markerSquare: '方塊', markerDot: '圓點',
        fieldName: '名稱', fieldValue: '數值', fieldPercent: '百分比', fieldDragTip: '拖動調整順序，開關控制顯示或隱藏。',
        highlightActiveModel: '突出目前模型', hideUnavailableQuota: '隱藏不存在的配額視窗',
        showRequestMetrics: '最近請求指標', requestSectionTip: '展示最近一次請求的 TTFT–總耗時與生成速度。',
        showTurnMetrics: '本輪統計', turnLabel: '本輪', turnReqsLabel: '請求', turnReqsShort: '請',
        showCacheWarnings: '快取過期提醒', showContextWarnings: '上下文過載提醒',
        showRequestErrors: '請求失敗提醒', showQueueWarnings: '首字等待提醒',
        autoCompactEnabled: '上下文超限自動壓縮',
        autoCompactTip: '本輪回覆結束後，上下文達到「視窗佔比 %」或「絕對 token 上限 k」任一門檻（先到先觸發，0k 為關閉），自動無損執行 /compact（保留輸入框草稿，絕不中途打斷）。',
        showSpeed: '生成速度', speedEffects: '速度狀態動效',
        usageScope: '統計範圍', scopeT3: '僅 T3 Code', scopeAll: 'T3 + 本機 Antigravity',
        showUsageActivity: 'Token 活動熱力圖', showModelUsage: '按模型統計長條圖',
        usageTooltipDelay: '懸停提示延遲', usageTooltipDelayTip: '開啟後滑鼠懸停在用量圖表上需等待 1 秒才彈出提示卡片；預設關閉（立即顯示）。',
        fxModelSwitcher: 'T3 帳號與模型切換', fxPreviewSection: '元素動效預覽',
        nativeModelCapsule: '退回原生模型膠囊',
        hideModelTags: '隱藏模型標籤', hideDefaultEffort: '隱藏預設強度',
        customizeModelList: '自訂模型清單', showEffortBar: '顯示思考強度滑塊',
        showModelDots: '模型元素圓點', effortTheme: '樣式', themeAuto: '跟隨模型', themeGemini: 'Gemini', themeClaude: 'Claude', themeCodex: 'Codex',
        geminiTheme: 'Gemini 風格', geminiPhysical: '擬物', geminiRibbon: '流光', geminiNebula: '星雲',
        claudeTheme: 'Claude 風格', claudeMatrix: '點陣', claudeBars: '百葉窗', claudeSpark: '閃爍',
        codexTheme: 'Codex 風格', codexNebula: '星雲', codexBeam: '邊界光', codexOrb: '光球',
        effortMotion: '動畫速度', motionFast: '快速', motionFull: '慢速', effortTicks: '刻度點', ticksHighlight: '亮白', ticksDim: '暗淡', ticksHidden: '隱藏',
        orchestratorMode: 'Orchestrator 樣式', orchModeFollow: '跟隨主題', orchModeDock: '底欄 Dock', orchModeCustom3d: '3D 自訂',
        orch3dChamber: '星倉', orch3dHelix: '雙螺旋', orch3dOrbital: '軌道',
        orch3dMatrix: '矩陣', orch3dLouver: '光柵', orch3dSpark: '星火',
        orchestratorIcon: 'Orchestrator 圖示', orchIconPrism: '稜鏡', orchIconGravity: '引力', orchIconSemicircle: '座椅', orchIconNone: '無',
        healthTitle: '執行診斷提醒', healthS3: '找不到對話資料夾（S3），統計可能為空。', healthS4: '連續多次讀取對話庫失敗（S4），統計可能延遲。', healthF3: 'T3 Code 升級導致 UI 或思考強度適配失效（F3），可在模型膠囊點擊「退回原生」或執行 doctor 診斷。', healthF4: '膠囊未能掛載到 T3 Code 頁面（F4），請執行 doctor 檢查新版本選擇器。',
        resetDay: '{n}天', resetHour: '{n}小時', resetMinute: '{n}分', resetMinuteOnly: '{n}分鐘', resetJoin: '',
      },
    };

    const ELEMENT_ROWS = [
      { id: 'neon', label: 'Neon', color: '#e14d67', stops: ['#3d0d26', '#a82c52', '#e14d67'] },
      { id: 'argon', label: 'Argon', color: '#7c5ce6', stops: ['#19163c', '#533ba6', '#9d86f5'] },
      { id: 'hydrogen', label: 'Hydrogen', color: '#38a3c7', stops: ['#0d2e45', '#217c9e', '#5ec6e6'] },
      { id: 'carbon', label: 'Carbon', color: '#c78c3c', stops: ['#151518', '#383840', '#c78c3c'] },
      { id: 'flash', label: 'Flash', color: '#eab308', stops: ['#3a2d0a', '#a37b18', '#facc15'] },
      { id: 'claude', label: 'Claude', color: '#e07b53', stops: ['#3a1d10', '#bc5a2e', '#e07b53'], claude: true },
      { id: 'codex', label: 'Codex', color: '#8b5cf6', stops: ['#2563eb', '#6d28d9', '#8b5cf6'] },
    ];

    function dotColorForModel(name) {
      const s = String(name || '').toLowerCase();
      if (/neon/.test(s)) return '#e14d67';
      if (/argon/.test(s)) return '#7c5ce6';
      if (/hydrogen/.test(s)) return '#38a3c7';
      if (/carbon/.test(s)) return '#c78c3c';
      if (/claude|opus|sonnet|haiku/.test(s)) return '#e07b53';
      if (/codex|gpt|o1|o3|o4/.test(s)) return '#8b5cf6';
      return '#eab308';
    }

    function fmtDurSec(value) {
      if (!Number.isFinite(value) || value < 0) return '—';
      const s = Math.floor(value);
      if (s < 60) return s + 's';
      const m = Math.floor(s / 60);
      if (m < 10) return s % 60 ? m + 'm' + (s % 60) + 's' : m + 'm';
      if (m < 60) return m + 'm';
      const h = Math.floor(m / 60);
      return h < 10 && (m % 60) ? h + 'h' + (m % 60) + 'm' : h + 'h';
    }

    function fmtResetCustom(isoStr, prefs, statsDict, now) {
      const ui = globalThis.__t3CapsuleUI;
      if (prefs.resetFormat !== 'localized') return ui.fmtReset(isoStr, statsDict, now);
      if (!isoStr) return '';
      const diffMs = new Date(isoStr).getTime() - now;
      if (!Number.isFinite(diffMs)) return '';
      const sDict = SIDEBAR_DICT[prefs.language] || SIDEBAR_DICT.en;
      if (diffMs <= 0) return statsDict.soon;
      const totalMin = Math.floor(diffMs / 60000);
      const d = Math.floor(totalMin / 1440);
      const h = Math.floor((totalMin % 1440) / 60);
      const m = totalMin % 60;
      const u = (k, n) => sDict[k].replace('{n}', n);
      if (d > 0) return u('resetDay', d) + sDict.resetJoin + u('resetHour', h);
      if (h > 0) return u('resetHour', h) + sDict.resetJoin + u('resetMinute', m);
      return u('resetMinuteOnly', Math.max(1, m));
    }

    function cacheStatusIcon(status, indicator, progress, color) {
      if (indicator === 'bar') return '';
      if (indicator === 'ring') {
        const clamped = Math.max(0, Math.min(1, Number(progress || 0)));
        const c = 2 * Math.PI * 6.5;
        return '<svg width="13" height="13" viewBox="0 0 18 18" style="transform:rotate(-90deg);flex-shrink:0">'
          + '<circle cx="9" cy="9" r="6.5" fill="none" stroke="rgba(142,142,147,0.28)" stroke-width="2.4"/>'
          + (clamped > 0 ? '<circle cx="9" cy="9" r="6.5" fill="none" stroke="' + color + '" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + (c * (1 - clamped)).toFixed(2) + '"/>' : '')
          + '</svg>';
      }
      if (status === 'idle') return '';
      if (status === 'cold') return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#e06c75" stroke-width="2" stroke-linecap="round"><line x1="2.2" y1="2.2" x2="9.8" y2="9.8"/><line x1="9.8" y1="2.2" x2="2.2" y2="9.8"/></svg>';
      if (status === 'warning') return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#d4940a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="4.8"/><polyline points="6 3.5 6 6 7.8 7.2"/></svg>';
      return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>';
    }

    function renderFieldEditorHtml(prefs, labels) {
      const items = [['turn0', '#d4940a', '14.6K', '3%'], ['read', '#388bfd', '120K', '23%'], ['think', '#00b386', '30.8K', '6%'], ['write', '#e86a24', '16.1K', '3%']];
      const keys = { label: 'columnLabel', value: 'columnValue', percent: 'columnPercent' };
      const names = { label: 'fieldName', value: 'fieldValue', percent: 'fieldPercent' };
      const order = String(prefs.columnOrder || 'label,value,percent').split(',');
      const on = f => prefs[keys[f]] !== false && (f !== 'percent' || prefs[keys[f]] === true);
      const sorted = [...order.filter(on), ...order.filter(f => !on(f))];
      return sorted.map(f => '<div class="pv-field-row" data-field="' + f + '" data-on="' + on(f) + '"' + (on(f) ? ' draggable="true"' : '') + ' title="' + (labels.fieldDragTip || '') + '">'
        + '<span class="pv-field-grip" aria-hidden="true"></span>'
        + items.map(([k, col, val, pct]) => '<span class="pv-field-cell" style="--pv-c:' + col + '">' + (f === 'label' ? k : f === 'value' ? val : pct) + '</span>').join('')
        + '<button type="button" class="pv-field-toggle" role="switch" aria-checked="' + on(f) + '" aria-label="' + (labels[names[f]] || f) + '" data-toggle-setting="' + keys[f] + '"></button></div>').join('');
    }

    function mount(shadowRoot, callbacks = {}) {
      const styleEl = document.createElement('style');
      styleEl.textContent = ${cssJson};
      const wrap = document.createElement('div');
      wrap.innerHTML = ${htmlJson};
      const rootEl = wrap.firstElementChild;
      shadowRoot.replaceChildren(styleEl, rootEl);

      const q = sel => rootEl.querySelector(sel);
      const qa = sel => rootEl.querySelectorAll(sel);

      let view = 'stats';
      let usageScale = 'day';
      let usagePeriod = 'day';
      let usageAnchor = null;
      let usageCalendarOpen = false;
      let usageCalendarCursor = null;
      const usageKeys = { activity: '', models: '' };
      let usageTipTarget = null;
      let usageTipTimer = null;
      let usageTipPending = null;
      let launchGalleryItems = [];
      let launchGalleryLoaded = false;
      let fxSelectedId = 'neon';
      let fxOrchOn = true;
      let fxPct = 0.67;
      let fxAcctId = '';
      let state = { data: null, prefs: {}, catalog: null, bridgePort: 47831 };
      let usageData = null;
      let sidebarVisible = true;

      try {
        const savedScale = localStorage.getItem('t3Capsule.usageScale');
        const savedPeriod = localStorage.getItem('t3Capsule.usagePeriod');
        if (savedScale === 'day' || savedScale === 'week') usageScale = savedScale;
        if (savedPeriod === 'day' || savedPeriod === 'week' || savedPeriod === 'month') usagePeriod = savedPeriod;
      } catch {}

      function applyRootAttrs(prefs) {
        const ui = globalThis.__t3CapsuleUI;
        const d = rootEl.dataset;
        d.panelLayout = prefs.panelLayout || 'natural';
        d.density = prefs.density || 'compact';
        d.labelCase = prefs.labelCase || 'lowercase';
        d.quotaIndicator = prefs.quotaIndicator === 'bar' ? 'bar' : 'ring';
        d.cacheIndicator = ['ring', 'bar'].includes(prefs.cacheIndicator) ? prefs.cacheIndicator : 'icon';
        d.resetFormat = prefs.resetFormat === 'localized' ? 'localized' : 'compact';
        d.contextLayout = prefs.contextLayout === 'rows' ? 'rows' : 'columns';
        d.turnLayout = prefs.turnLayout === 'rows' ? 'rows' : 'columns';
        d.contextMarker = prefs.contextMarker === 'dot' ? 'dot' : 'square';
        d.turnMarker = prefs.turnMarker === 'dot' ? 'dot' : 'square';
        d.showContextBreakdown = String(prefs.showContextBreakdown !== false);
        d.columnLabel = String(prefs.columnLabel !== false);
        d.columnValue = String(prefs.columnValue !== false);
        d.columnPercent = String(prefs.columnPercent === true);
        d.highlightActiveModel = String(prefs.highlightActiveModel === true);
        d.showModelDots = String(prefs.showModelDots !== false);
        d.language = prefs.language || 'en';

        const themeHex = ui?.THEME_ACCENTS?.[prefs.themeColor || 'blue'] || '#3b82f6';
        rootEl.style.setProperty('--agy-theme-accent', themeHex);
        if (ui?.resolveFontStack) {
          rootEl.style.setProperty('--agy-font-family', ui.resolveFontStack(prefs));
        }

        const order = String(prefs.columnOrder || 'label,value,percent').split(',');
        for (const f of ['label', 'value', 'percent']) {
          rootEl.style.setProperty('--agy-order-' + f, String(Math.max(0, order.indexOf(f))));
        }
        const scale = { compact: [4, 6, 8, 10], standard: [6, 8, 10, 12], spacious: [8, 11, 12, 14] }[d.density] || [4, 6, 8, 10];
        ['--agy-row-gap', '--agy-section-gap', '--agy-pad-y', '--agy-pad-x'].forEach((k, i) => {
          rootEl.style.setProperty(k, scale[i] + 'px');
        });
      }

      function applyLocalization(prefs) {
        const ui = globalThis.__t3CapsuleUI;
        const statsUiDict = ui.DICT[prefs.language] || ui.DICT.en;
        const statsSideDict = SIDEBAR_DICT[prefs.language] || SIDEBAR_DICT.en;
        const setDict = SIDEBAR_DICT[prefs.settingsLanguage] || SIDEBAR_DICT['zh-CN'];

        q('#sidebar-tab-stats').textContent = setDict.sidebarStats;
        q('#sidebar-tab-settings').textContent = setDict.sidebarSettings;
        q('#sidebar-tab-fx').textContent = setDict.sidebarFx;

        for (const node of qa('[data-i18n]')) {
          const k = node.dataset.i18n;
          const inStats = Boolean(node.closest('#sidebar-stats'));
          const val = inStats ? (statsUiDict[k] ?? statsSideDict[k]) : (setDict[k] ?? statsUiDict[k]);
          if (val && node.textContent !== val) node.textContent = val;
        }
        for (const node of qa('[data-stats-i18n]')) {
          const val = statsSideDict[node.dataset.statsI18n];
          if (val && node.textContent !== val) node.textContent = val;
        }
      }

      function renderStats() {
        const ui = globalThis.__t3CapsuleUI;
        const data = state.data;
        const prefs = state.prefs || {};
        const v = ui.computeView({ ...(data || {}), prefs });
        const sDict = SIDEBAR_DICT[prefs.language] || SIDEBAR_DICT.en;
        rootEl.dataset.contextTone = v.contextTone || '';

        const hb = q('#health-banner');
        const hc = data?.health?.code || '';
        if (hb) {
          hb.hidden = !hc;
          if (hc) {
            q('#health-banner-hdr').textContent = (sDict.healthTitle || 'Diagnostics') + ' (' + hc + ')';
            q('#health-banner-body').textContent = sDict['health' + hc] || hc;
          }
        }
        const ac = q('#stats-alert-card');
        if (ac) {
          const av = v.alert || { visible: false, mode: 'none' };
          ac.hidden = !av.visible;
          ac.dataset.mode = av.mode;
          if (av.visible) {
            q('#stats-alert-hdr').textContent = av.heading || av.label || '';
            q('#stats-alert-detail').textContent = av.detail || '';
            q('#stats-alert-diag').textContent = av.diagnostic || '';
          }
        }

        // Cache row
        const cachePctEl = q('#val-cache-hit');
        const cacheIconEl = q('#dot-cached');
        const cacheMeterEl = q('#cache-meter');
        const cacheMeterFill = q('#cache-meter-fill');
        const cacheKEl = q('#val-cache-hit-k');
        if (cachePctEl) {
          cachePctEl.textContent = v.cacheHitText + (v.cacheMissSuffix || '');
          cachePctEl.style.color = v.cacheStatus === 'cold' ? '#e06c75' : v.cacheStatus === 'warning' ? '#d4940a' : '';
          cachePctEl.style.textDecoration = v.cacheStatus === 'cold' ? 'line-through' : 'none';
          cachePctEl.style.opacity = v.cacheStatus === 'cold' ? '0.65' : '1';
        }
        const coldSec = Math.max(2, Number(prefs.cacheColdMin || 4)) * 60;
        const cacheProg = v.hasCacheData ? Math.min(1, v.idleSec / coldSec) : 0;
        const cacheColor = v.cacheStatus === 'cold' ? '#e06c75' : v.cacheStatus === 'warning' ? '#d4940a' : '#4ea84e';
        const cInd = ['ring', 'bar'].includes(prefs.cacheIndicator) ? prefs.cacheIndicator : 'icon';
        if (cacheIconEl) cacheIconEl.innerHTML = cacheStatusIcon(v.cacheStatus, cInd, cacheProg, cacheColor);
        if (cacheMeterEl && cacheMeterFill) {
          cacheMeterEl.hidden = cInd !== 'bar';
          if (!cacheMeterEl.hidden) {
            cacheMeterFill.style.width = (cacheProg * 100).toFixed(1) + '%';
            cacheMeterFill.style.backgroundColor = cacheColor;
          }
        }
        if (cacheKEl) cacheKEl.textContent = v.cacheCountdown || '';

        // Context breakdown
        q('#used-pct').textContent = v.summaryPctText;
        q('#used-fraction').textContent = (v.compactionPrefix || '') + v.summaryFracText;
        q('#seg-turn0').style.width = v.segTurn0W;
        q('#seg-read').style.width = v.segReadW;
        q('#seg-think').style.width = v.segThinkW;
        q('#seg-out').style.width = v.segOutW;
        q('#val-turn0-k').textContent = v.turn0K;
        q('#val-read-k').textContent = v.readK;
        q('#val-think-k').textContent = v.thinkK;
        q('#val-out-k').textContent = v.writeK;
        q('#val-turn0-pct').textContent = v.turn0Pct;
        q('#val-read-pct').textContent = v.readPct;
        q('#val-think-pct').textContent = v.thinkPct;
        q('#val-out-pct').textContent = v.writePct;

        // Request metrics & session avg TPS
        const genBlock = q('[data-generation-block]');
        if (genBlock) {
          genBlock.hidden = prefs.showRequestMetrics === false || !v.hasRequestMetrics;
          q('[data-generation="timing"]').textContent = v.timingVal;
          q('[data-generation="speed"]').textContent = v.speedVal;
          const avgRow = genBlock.querySelector('[data-generation-row="avg"]');
          const avgNode = genBlock.querySelector('[data-generation="avg"]');
          if (avgRow && avgNode) {
            avgRow.hidden = !v.hasAvgTps;
            if (v.hasAvgTps) {
              avgRow.title = v.t.avgSpeedTip || '';
              avgNode.textContent = v.avgSpeedText;
            }
          }
        }

        // Conversation cumulative token usage
        const cuBlock = q('[data-conv-usage-block]');
        if (cuBlock) {
          cuBlock.hidden = !v.hasConversationUsage;
          if (v.hasConversationUsage && v.convUsage) {
            const reqNode = cuBlock.querySelector('[data-conv-usage="reqs"]');
            const totNode = cuBlock.querySelector('[data-conv-usage="total"]');
            if (reqNode) reqNode.textContent = v.convUsage.requestsText;
            if (totNode) totNode.textContent = v.convUsage.total;
            const rSeg = cuBlock.querySelector('[data-conv-seg="cacheRead"]');
            const uSeg = cuBlock.querySelector('[data-conv-seg="uncached"]');
            const oSeg = cuBlock.querySelector('[data-conv-seg="output"]');
            if (rSeg) rSeg.style.width = v.convUsage.cacheReadW;
            if (uSeg) uSeg.style.width = v.convUsage.uncachedW;
            if (oSeg) oSeg.style.width = v.convUsage.outputW;
            cuBlock.title = [
              v.t.usageCacheRead + ': ' + v.convUsage.cacheRead,
              v.t.usageUncached + ': ' + v.convUsage.uncached,
              v.t.usageOutput + ': ' + v.convUsage.output,
            ].join('\\n');
          }
        }

        // Turn metrics
        const turnBlock = q('[data-turn-metrics-block]');
        const tm = data?.turnMetrics;
        if (turnBlock) {
          turnBlock.hidden = prefs.showTurnMetrics !== true || !tm || !(tm.knownRequestCount > 0 || tm.startedAtMs > 0);
          if (!turnBlock.hidden) {
            let elapsedSec = tm.duration;
            if ((tm.state === 'running' || tm.state === 'queued') && tm.startedAtMs > 0) {
              elapsedSec = Math.max(0, (Date.now() - tm.startedAtMs) / 1000);
            }
            q('[data-turn-metric="elapsed"]').textContent = fmtDurSec(elapsedSec);
            q('[data-turn-metric="requests"]').textContent = tm.requestCount == null ? '—' : String(tm.requestCount);
            q('[data-turn-metric="thinking"]').textContent = ui.fmtTokens(tm.thinking);
            q('[data-turn-metric="write"]').textContent = ui.fmtTokens(tm.write);
          }
        }

        // Quota groups
        const quotaRoot = q('#quota-root');
        if (quotaRoot) {
          const order = { '5h': 0, weekly: 1 };
          const now = Date.now();
          let qHtml = '';
          if (v.accountLabel) {
            qHtml += '<div class="quota-acct-row">' + ui.escapeHtml(v.t.account + ': ' + v.accountLabel) + '</div>';
          }
          if (!v.groups.length) {
            if (v.quotaPaused && v.quotaStale) {
              qHtml += '<div class="quota-note" data-quota-retry="1" style="cursor:pointer;text-decoration:underline">' + ui.escapeHtml(v.quotaStale) + '</div>';
            }
            let msg = v.t.noQuota;
            if (v.quotaReason === 'account-mismatch') msg = v.t.noQuotaMismatch;
            else if (v.quotaReason === 'cli-unauthenticated') {
              msg = v.t.noQuotaCliAuth;
              if (v.quotaExpiredAt > 0) {
                msg += ' (' + v.t.noQuotaLastSeen + ' ' + new Date(v.quotaExpiredAt).toLocaleTimeString([], { hour12: false }) + ')';
              }
            } else if (v.quotaReason === 'cdp-missing-port') {
              msg = v.t.noQuotaCdpOff;
              if (v.quotaExpiredAt > 0) {
                msg += ' (' + v.t.noQuotaLastSeen + ' ' + new Date(v.quotaExpiredAt).toLocaleTimeString([], { hour12: false }) + ')';
              }
            } else if (v.quotaReason === 'cdp-offline' || v.quotaReason === 'cdp-stale-expired') {
              msg = v.t.noQuotaOffline;
              if (v.quotaExpiredAt > 0) {
                msg += ' (' + v.t.noQuotaLastSeen + ' ' + new Date(v.quotaExpiredAt).toLocaleTimeString([], { hour12: false }) + ')';
              }
            }
            qHtml += '<div class="quota-note">' + ui.escapeHtml(msg) + '</div>';
          } else {
            for (const g of v.groups) {
              const title = ui.formatGroupTitle(g.displayName);
              const isActive = v.activeTitle && title === v.activeTitle;
              const dimCls = prefs.highlightActiveModel === true && v.activeTitle && !isActive ? ' is-dimmed' : '';
              qHtml += '<div class="quota-group' + dimCls + '"><div class="quota-group-title">' + ui.escapeHtml(title)
                + (isActive && prefs.highlightActiveModel === true ? '<span class="quota-active-dot" aria-hidden="true"></span>' : '') + '</div>';
              const sorted = [...(g.buckets || [])].sort((a, b) => (order[a.window] ?? 2) - (order[b.window] ?? 2));
              for (const b of sorted) {
                const label = b.window === '5h' ? v.t.fiveHours : b.window === 'weekly' ? v.t.weekly : (b.displayName || b.window);
                const pct = Math.round((b.remainingFraction || 0) * 100);
                const color = ui.quotaColor(b.remainingFraction);
                const ind = prefs.quotaIndicator === 'bar'
                  ? '<span class="quota-meter"><span style="width:' + pct + '%;background:' + color + '"></span></span>'
                  : ui.makeRingSvg(b.remainingFraction, 18);
                const reset = fmtResetCustom(b.resetTime, prefs, v.t, now);
                qHtml += '<div class="quota-bucket"><div class="quota-line1">'
                  + '<span class="quota-label">' + ui.escapeHtml(label) + '</span>'
                  + '<span class="quota-right"><span>' + pct + '%</span>' + ind + '</span>'
                  + '<span class="quota-mid">' + ui.escapeHtml(reset) + '</span>'
                  + '</div></div>';
              }
              qHtml += '</div>';
            }
            if (v.quotaStale) {
              qHtml += v.quotaPaused
                ? '<div class="quota-note" data-quota-retry="1" style="cursor:pointer;text-decoration:underline">' + ui.escapeHtml(v.quotaStale) + '</div>'
                : '<div class="quota-note">' + ui.escapeHtml(v.quotaStale) + '</div>';
            }
          }
          if (v.cooldownAccounts.length > 0) {
            qHtml += '<div class="quota-cooldown"><div class="quota-cooldown-title">' + ui.escapeHtml(v.t.cooldownTitle) + '</div>';
            for (const acc of v.cooldownAccounts) {
              qHtml += '<div class="quota-group"><div class="quota-group-title">' + ui.escapeHtml(acc.displayName || acc.instanceId) + '</div>';
              for (const b of acc.buckets || []) {
                const lbl = (b.pool ? b.pool + ' · ' : '') + (b.window === '5h' ? v.t.fiveHours : v.t.weekly);
                const ind = prefs.quotaIndicator === 'bar'
                  ? '<span class="quota-meter"><span style="width:0%;background:#ef4444"></span></span>'
                  : ui.makeRingSvg(0, 18);
                qHtml += '<div class="quota-bucket"><div class="quota-line1"><span class="quota-label">' + ui.escapeHtml(lbl) + '</span>'
                  + '<span class="quota-right"><span style="color:#e06c75">0%</span>' + ind + '</span>'
                  + '<span class="quota-mid">' + ui.escapeHtml(fmtResetCustom(b.resetTime, prefs, v.t, now)) + '</span></div></div>';
              }
              qHtml += '</div>';
            }
            qHtml += '</div>';
          }
          if (quotaRoot.innerHTML !== qHtml) quotaRoot.innerHTML = qHtml;
        }
        renderUsage();
      }

      function clearUsageTipTimer() {
        if (usageTipTimer !== null) {
          clearTimeout(usageTipTimer);
          usageTipTimer = null;
        }
        usageTipPending = null;
      }
      function hideUsageTip() {
        clearUsageTipTimer();
        if (usageTipTarget) {
          usageTipTarget.removeAttribute('data-tip-active');
          usageTipTarget = null;
        }
        const tip = q('#usage-tooltip');
        if (tip) tip.hidden = true;
      }
      function positionUsageTip(target, tip) {
        const anchor = target.getBoundingClientRect();
        const box = tip.getBoundingClientRect();
        const pad = 8, gap = 8;
        const vw = window.innerWidth || 320;
        const vh = window.innerHeight || 500;
        let top = anchor.top - box.height - gap;
        if (top < pad && anchor.bottom + gap + box.height <= vh - pad) top = anchor.bottom + gap;
        top = Math.max(pad, Math.min(vh - box.height - pad, top));
        let left = anchor.left + anchor.width / 2 - box.width / 2;
        left = Math.max(pad, Math.min(vw - box.width - pad, left));
        tip.style.left = Math.round(left) + 'px';
        tip.style.top = Math.round(top) + 'px';
      }
      function showUsageTip(target) {
        const usageUI = globalThis.__t3CapsuleUsageUI;
        const tip = q('#usage-tooltip');
        if (!tip || !usageUI?.tooltipHtml) return;
        const raw = target.getAttribute('data-usage-tip');
        if (!raw) { hideUsageTip(); return; }
        if (usageTipTarget !== target) {
          if (usageTipTarget) usageTipTarget.removeAttribute('data-tip-active');
          usageTipTarget = target;
          target.setAttribute('data-tip-active', '');
          tip.innerHTML = usageUI.tooltipHtml(raw);
        }
        tip.hidden = false;
        positionUsageTip(target, tip);
      }
      function scheduleUsageTip(target) {
        if (state.prefs?.usageTooltipDelay !== true) {
          clearUsageTipTimer();
          showUsageTip(target);
          return;
        }
        const tip = q('#usage-tooltip');
        if (target === usageTipTarget && tip && !tip.hidden) {
          positionUsageTip(target, tip);
          return;
        }
        if (target === usageTipPending) return;
        hideUsageTip();
        usageTipPending = target;
        usageTipTimer = setTimeout(() => {
          usageTipTimer = null;
          if (usageTipPending === target) {
            usageTipPending = null;
            showUsageTip(target);
          }
        }, 1000);
      }
      function positionUsageCalendar() {
        const cal = q('#usage-calendar');
        const anchor = q('[data-usage-calendar-toggle]');
        if (!cal || cal.hidden || !anchor) return;
        const rect = anchor.getBoundingClientRect();
        const box = cal.getBoundingClientRect();
        const pad = 8, gap = 6;
        const vw = window.innerWidth || 320;
        const vh = window.innerHeight || 500;
        let top = rect.bottom + gap;
        if (top + box.height > vh - pad && rect.top - gap - box.height >= pad) top = rect.top - box.height - gap;
        top = Math.max(pad, Math.min(vh - box.height - pad, top));
        let left = rect.left;
        left = Math.max(pad, Math.min(vw - box.width - pad, left));
        cal.style.left = Math.round(left) + 'px';
        cal.style.top = Math.round(top) + 'px';
      }
      function renderUsageCalendar() {
        const usageUI = globalThis.__t3CapsuleUsageUI;
        const cal = q('#usage-calendar');
        const prefs = state.prefs || {};
        const showMod = prefs.showModelUsage !== false;
        if (!cal || !usageUI?.calendarHtml) return;
        if (!usageCalendarOpen || !usageData || !showMod || usagePeriod === 'month') {
          cal.hidden = true;
          return;
        }
        const today = usageUI.localDay(Date.now());
        cal.innerHTML = usageUI.calendarHtml(usageData, {
          today,
          period: usagePeriod,
          anchor: usageAnchor,
          cursor: usageCalendarCursor,
          language: prefs.language || 'en',
        });
        cal.hidden = false;
        positionUsageCalendar();
      }
      function closeUsageCalendar({ redraw = true } = {}) {
        if (!usageCalendarOpen) return;
        usageCalendarOpen = false;
        usageCalendarCursor = null;
        const cal = q('#usage-calendar');
        if (cal) cal.hidden = true;
        if (redraw) renderUsage();
      }
      function openUsageCalendar() {
        const usageUI = globalThis.__t3CapsuleUsageUI;
        const prefs = state.prefs || {};
        if (!usageData || prefs.showModelUsage === false || usagePeriod === 'month' || !usageUI) return;
        hideUsageTip();
        const today = usageUI.localDay(Date.now());
        const effective = usageAnchor || today;
        usageCalendarOpen = true;
        usageCalendarCursor = usagePeriod === 'week' ? effective.slice(0, 4) : effective.slice(0, 7);
        renderUsage();
        renderUsageCalendar();
      }

      function renderUsage() {
        const usageUI = globalThis.__t3CapsuleUsageUI;
        const prefs = state.prefs || {};
        const root = q('#usage-root');
        const actEl = q('#usage-activity');
        const modEl = q('#usage-models');
        if (!usageUI || !root) return;
        const showAct = prefs.showUsageActivity !== false;
        const showMod = prefs.showModelUsage !== false;
        const hidden = !showAct && !showMod;
        if (root.hidden !== hidden) {
          root.hidden = hidden;
          if (hidden) { hideUsageTip(); closeUsageCalendar({ redraw: false }); }
        }
        actEl.hidden = !showAct;
        modEl.hidden = !showMod;
        if (!showMod) closeUsageCalendar({ redraw: false });
        if (hidden) return;
        const lang = prefs.language || 'en';
        const today = usageUI.localDay(Date.now());
        if (showAct) {
          const actView = { today, scale: usageScale, language: lang };
          const key = JSON.stringify([usageData, actView]);
          if (key !== usageKeys.activity) {
            usageKeys.activity = key;
            hideUsageTip();
            actEl.innerHTML = usageUI.activityHtml(usageData, actView);
          }
        }
        if (showMod) {
          const modView = { today, period: usagePeriod, anchor: usageAnchor, calendarOpen: usageCalendarOpen, language: lang, showUnread: !showAct };
          const key = JSON.stringify([usageData, modView]);
          if (key !== usageKeys.models) {
            usageKeys.models = key;
            hideUsageTip();
            modEl.innerHTML = usageUI.modelsHtml(usageData, modView);
          }
        }
        if (usageCalendarOpen) renderUsageCalendar();
      }

      function renderSettings() {
        const ui = globalThis.__t3CapsuleUI;
        const prefs = state.prefs || {};
        const setDict = SIDEBAR_DICT[prefs.settingsLanguage] || SIDEBAR_DICT['zh-CN'];
        for (const cb of qa('.settings input[type="checkbox"][name], .fx-section input[type="checkbox"][name]')) {
          const on = cb.name === 'modelEffortPicker'
            ? prefs.modelEffortPicker === false
            : prefs[cb.name] === true;
          cb.checked = on;
          const card = cb.closest('[data-setting-card]');
          if (card) card.dataset.checked = String(on);
        }
        for (const num of qa('.settings input[type="number"][name]')) {
          if (shadowRoot.activeElement !== num) num.value = String(prefs[num.name] ?? '');
        }
        for (const rng of qa('.settings input[type="range"][name]')) {
          if (shadowRoot.activeElement !== rng && prefs[rng.name] !== undefined) rng.value = String(prefs[rng.name]);
        }
        for (const sel of qa('.settings select[name]')) {
          if (shadowRoot.activeElement !== sel && prefs[sel.name] !== undefined) sel.value = String(prefs[sel.name]);
        }
        const dpWrap = q('[data-desktop-pet-wrap]');
        if (dpWrap) dpWrap.hidden = state.data?.desktopPetSupported === false;

        const themeHex = ui?.THEME_ACCENTS?.[prefs.themeColor || 'blue'] || '#3b82f6';
        const bubblePreview = q('#pv-bubble-preview');
        if (bubblePreview) {
          const on = prefs.customBubbleColorEnabled === true;
          bubblePreview.dataset.colored = String(on);
          if (on) bubblePreview.style.setProperty('--pv-bubble-accent', themeHex);
          else bubblePreview.style.removeProperty('--pv-bubble-accent');
        }

        const fontLbl = q('#setting-font-label');
        if (fontLbl) {
          const fKey = prefs.fontFamily || 'sourceHan';
          const customLabel = [prefs.customLatinFont, prefs.customCjkFont].filter(Boolean).join(' / ');
          fontLbl.textContent = fKey === 'custom' && customLabel
            ? customLabel
            : (setDict[{ sourceHan: 'fontSourceHan', googleSans: 'fontGoogleSans', system: 'fontSystem', custom: 'fontCustom' }[fKey] || 'fontSourceHan'] || 'Noto Sans SC / Source Han');
        }
        for (const inp of qa('[data-input-setting]')) {
          const key = inp.dataset.inputSetting;
          if (key === 'customLatinFont') inp.placeholder = setDict.customLatinFontPlaceholder || '';
          if (key === 'customCjkFont') inp.placeholder = setDict.customCjkFontPlaceholder || '';
          if (shadowRoot.activeElement !== inp) inp.value = String(prefs[key] ?? '');
        }

        const launchOptions = q('#setting-launch-options');
        if (launchOptions) launchOptions.hidden = prefs.launchPanel !== true;
        const launchInfoRow = q('[data-setting-card="launchInfoWidth"]');
        if (launchInfoRow) launchInfoRow.hidden = prefs.launchArrangement === 'horizontal-fill' || (prefs.launchArrangement === 'horizontal-compact' && prefs.launchStyle !== 'split');
        const launchEdgeRow = q('[data-setting-card="launchImageEdge"]');
        if (launchEdgeRow) launchEdgeRow.hidden = prefs.launchStyle !== 'split';
        const launchModelsStyleRow = q('[data-setting-card="launchModelsStyle"]');
        if (launchModelsStyleRow) launchModelsStyleRow.hidden = prefs.launchShowModels === false;
        const headerSelect = q('.settings select[name="launchHeaderStyle"]');
        if (headerSelect) {
          const isLeft = prefs.launchLayout === 'top-left' || prefs.launchLayout === 'bottom-left';
          const isTop = prefs.launchLayout === 'top-left' || prefs.launchLayout === 'top-right';
          const isSplitStyle = prefs.launchStyle === 'split';
          const isVertical = prefs.launchArrangement === 'vertical';
          const setOpt = (val, key) => {
            const opt = headerSelect.querySelector('option[value="' + val + '"]');
            if (opt && setDict[key]) opt.textContent = setDict[key];
          };
          setOpt('poster', isLeft && (isVertical || isSplitStyle) ? 'launchHeaderPosterTopRight' : 'launchHeaderPoster');
          setOpt('poster-bottom', isLeft && (isVertical || isSplitStyle) ? 'launchHeaderPosterBottomRight' : 'launchHeaderPosterBottom');
          const pillKey = isSplitStyle
            ? 'launchHeaderInfoTop'
            : (isLeft ? (isTop ? 'launchHeaderPillTopLeft' : 'launchHeaderPill') : (isTop ? 'launchHeaderPillTopRight' : 'launchHeaderPillBottomRight'));
          setOpt('pill', pillKey);
        }
        const launchCropBtn = q('#setting-launch-wallpaper-crop');
        const itemsList = Array.isArray(launchGalleryItems) ? launchGalleryItems : [];
        const activeGalleryItem = itemsList.find(item => item.id === prefs.launchWallpaper || (prefs.launchWallpaper === 'custom' && item === itemsList[0]));
        if (launchCropBtn) launchCropBtn.hidden = !prefs.launchWallpaper || prefs.launchWallpaper === 'none' || activeGalleryItem?.kind === 'html';
        renderLaunchGallery?.();
        if (prefs.launchPanel === true && !launchGalleryLoaded && state.bridgePort > 0) void loadLaunchGallery?.();
        const launchGreet = q('.settings textarea[name="launchGreeting"]');
        if (launchGreet) {
          launchGreet.placeholder = setDict.launchGreetingHint || '';
          launchGreet.setAttribute('aria-label', setDict.launchGreeting || 'Greeting');
          if (shadowRoot.activeElement !== launchGreet) launchGreet.value = String(prefs.launchGreeting || '');
        }

        const petOptions = q('#setting-pet-options');
        if (petOptions) petOptions.hidden = prefs.inputPet !== true;
        const petCustom = q('#setting-pet-custom');
        if (petCustom) petCustom.hidden = prefs.inputPetKind !== 'custom';
        for (const btn of qa('[data-pet-remove]')) {
          btn.hidden = !(prefs.inputPetImages || []).includes(btn.dataset.petRemove);
        }

        const card3d = q('#fx-orch-3d-card');
        if (card3d) card3d.hidden = prefs.orchestratorMode !== 'custom3d';
        for (const sw of qa('[data-pick-setting]')) {
          const on = String(prefs[sw.dataset.pickSetting]) === String(sw.dataset.pickValue);
          sw.dataset.active = String(on);
          sw.setAttribute('aria-pressed', String(on));
        }
        for (const card of qa('.setting-option-card')) {
          card.dataset.layout = prefs[card.dataset.layoutKey] === 'rows' ? 'rows' : 'columns';
        }
        const ctxPop = q('[data-preview-group="context"]');
        if (ctxPop) {
          ctxPop.dataset.open = String(prefs.showContextBreakdown !== false);
          ctxPop.dataset.layout = prefs.contextLayout === 'rows' ? 'rows' : 'columns';
        }
        const fe = q('[data-field-editor]');
        if (fe) fe.innerHTML = renderFieldEditorHtml(prefs, setDict);
        const acPv = q('[data-auto-compact-pv]');
        if (acPv) acPv.textContent = '≥ ' + (prefs.autoCompactThresholdPct ?? 85) + '%' + (Number(prefs.autoCompactThresholdK) > 0 ? ' | ' + prefs.autoCompactThresholdK + 'k' : '') + ' → /compact';
      }

      const fxPreview = (() => {
        const mt = motionThemesApi;
        const stageBtn = q('#fx-orch-stage');
        const orchCanvas = q('#fx-orch-canvas');
        const orchLabel = q('#fx-orch-label');
        const rowsHost = q('#fx-pv-rows');
        if (!stageBtn || !orchCanvas || !rowsHost) return { setActive() {}, syncPrefs() {} };

        const ROWS = ELEMENT_ROWS.map(r => ({
          id: r.id,
          label: r.label,
          baseName: r.id === 'claude' ? 'Claude Opus 5.5' : r.id === 'codex' ? 'GPT-5.4 Codex' : r.id === 'flash' ? 'Gemini 3.8 Flash' : ('Gemini 4 ' + r.label),
        }));
        const TICK_STOPS = [0, 1 / 3, 2 / 3, 1];
        const energyForPct = p => 0.14 + 0.86 * mt.clamp01(p);
        let active = false;
        let rafId = 0;
        let lastNow = 0;
        let targetPct = TICK_STOPS[2];
        let smoothPct = targetPct;
        let smoothEnergy = energyForPct(targetPct);
        let dragging = false;
        let selectedId = 'neon';
        let orchOn = true;
        let orchAnimP = 1;
        let orchStart = 0;
        let orchPhase = 0;
        let fxClock = 0;
        const flows = {};
        const rowNodes = {};

        const isReduced = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
        const fitCanvas = (cvs, w, h) => {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const pw = Math.max(1, Math.round(w * dpr));
          const ph = Math.max(1, Math.round(h * dpr));
          if (cvs.width !== pw || cvs.height !== ph) { cvs.width = pw; cvs.height = ph; }
          const ctx = cvs.getContext('2d');
          if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          return ctx;
        };

        for (const r of ROWS) {
          flows[r.id] = 0;
          const row = document.createElement('div');
          row.className = 'fx-pv-row';
          row.dataset.selected = String(r.id === selectedId);
          const nameBtn = document.createElement('button');
          nameBtn.type = 'button';
          nameBtn.className = 'fx-pv-row-name';
          const dot = document.createElement('span');
          dot.className = 'fx-pv-row-dot';
          dot.style.background = mt.dotColorFor(r.baseName);
          const lbl = document.createElement('span');
          lbl.textContent = r.label;
          nameBtn.append(dot, lbl);
          nameBtn.addEventListener('click', () => {
            selectedId = r.id;
            syncDomMeta();
            paintOnce(performance.now());
          });

          const track = document.createElement('div');
          track.className = 'fx-pv-track';
          const canvas = document.createElement('canvas');
          canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none;';
          const ticks = TICK_STOPS.map(pos => {
            const tk = document.createElement('span');
            tk.className = 'fx-pv-tick';
            tk.style.left = 'calc(8px + (100% - 16px) * ' + pos.toFixed(4) + ')';
            return tk;
          });
          const knob = document.createElement('span');
          knob.className = 'fx-pv-knob';
          track.append(canvas, ...ticks, knob);
          track.addEventListener('pointerdown', ev => {
            if (ev.button !== 0) return;
            const rect = track.getBoundingClientRect();
            const raw = mt.clamp01((ev.clientX - (rect.left + 8)) / Math.max(1, rect.width - 16));
            selectedId = r.id;
            targetPct = Math.round(raw * 3) / 3;
            dragging = false;
            syncDomMeta();
            paintOnce(performance.now());
          });

          row.append(nameBtn, track);
          rowsHost.append(row);
          rowNodes[r.id] = { row, track, canvas, ticks, knob, baseName: r.baseName };
        }

        const syncDomMeta = () => {
          const prefs = state.prefs || {};
          const themePref = prefs.effortTheme || 'auto';
          const sel = ROWS.find(r => r.id === selectedId) || ROWS[0];
          const eng = mt.resolveOrchestratorEngine(prefs, sel.baseName);
          const pal = mt.resolvePalette(sel.baseName);
          const coreRgb = pal.core.join(',');
          const iconSvg = FX_ICONS[prefs.orchestratorIcon || 'prism'] || '';
          stageBtn.dataset.shape = eng.style === 'dock' ? 'dock' : eng.shape;
          stageBtn.setAttribute('aria-pressed', String(orchOn));
          stageBtn.style.boxShadow = orchOn
            ? '0 2px 12px -2px rgba(' + coreRgb + ',0.45), inset 0 0 0 1px rgba(255,255,255,0.16)'
            : 'inset 0 0 0 1px rgba(' + coreRgb + ',0.24)';
          if (orchLabel) orchLabel.innerHTML = iconSvg + '<span>Orchestrator</span>';
          for (const r of ROWS) {
            const n = rowNodes[r.id];
            const fam = mt.resolveThemeFamily(n.baseName, themePref);
            n.row.dataset.selected = String(r.id === selectedId);
            n.track.dataset.shape = fam === 'claude' ? 'claude' : 'pill';
            n.ticks.forEach((tk, i) => {
              tk.hidden = prefs.effortTicks === 'hidden';
              const reached = smoothPct + 0.02 >= TICK_STOPS[i];
              tk.style.opacity = (prefs.effortTicks || 'highlight') === 'highlight' && reached ? '1' : '0.45';
            });
          }
        };

        const paintOnce = now => {
          if (!active && !isReduced()) return;
          const prefs = state.prefs || {};
          const themePref = prefs.effortTheme || 'auto';
          const gTheme = prefs.geminiTheme || 'physical';
          const cTheme = prefs.claudeTheme || 'matrix';
          const isFull = prefs.effortMotion === 'full';
          const loopMul = isFull ? 0.74 : 1.25;
          const dt = lastNow ? Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000)) : 0.016;
          lastNow = now;
          const lerpRate = isFull ? 4.2 : 15;
          smoothPct += (targetPct - smoothPct) * (1 - Math.exp(-lerpRate * dt));
          if (Math.abs(targetPct - smoothPct) < 0.0015) smoothPct = targetPct;
          smoothEnergy += (energyForPct(targetPct) - smoothEnergy) * (1 - Math.exp(-lerpRate * dt));
          if (orchStart > 0) {
            const u = mt.clamp01((now - orchStart) / (isFull ? 520 : 220));
            const e = mt.easeInOutCubic(u);
            orchAnimP = orchOn ? e : (1 - e);
            if (u >= 1) { orchAnimP = orchOn ? 1 : 0; orchStart = 0; }
          }
          orchPhase += dt * 1.2 * loopMul;
          fxClock += dt * loopMul;

          const sel = ROWS.find(r => r.id === selectedId) || ROWS[0];
          const eng = mt.resolveOrchestratorEngine(prefs, sel.baseName);
          const selPal = mt.resolvePalette(sel.baseName);
          const ow = Math.max(120, Math.round(stageBtn.getBoundingClientRect().width || 240));
          const oh = 28;
          const oCtx = fitCanvas(orchCanvas, ow, oh);
          if (oCtx) {
            const reach = mt.easeOutCubic(mt.clamp01(orchAnimP * 1.18));
            const bgReveal = mt.clamp01(orchAnimP * 1.45);
            if (eng.kind === 'classic') {
              mt.paintOrchestratorClassic(oCtx, { style: eng.style, primaryPal: selPal, w: ow, h: oh, reach, bgReveal, oPhase: orchPhase, clock: fxClock, energy: smoothEnergy, isLight: false, motion: prefs.effortMotion });
            } else {
              mt.paintOrchestrator3D(oCtx, { engineKey: eng.style, primaryPal: selPal, elementId: selPal.id, w: ow, h: oh, reach, bgReveal, impact: 0, impactU: 0, oPhase: orchPhase, clock: fxClock, energy: smoothEnergy, isLight: false, motion: prefs.effortMotion });
            }
          }

          for (const r of ROWS) {
            const n = rowNodes[r.id];
            const fam = mt.resolveThemeFamily(n.baseName, themePref);
            const pal = mt.resolvePalette(n.baseName, themePref);
            flows[r.id] = (flows[r.id] || 0) + dt * mt.speedForElement(pal, smoothEnergy) * loopMul;
            const tw = Math.max(96, Math.round(n.track.getBoundingClientRect().width || 180));
            const th = 18;
            const knobW = fam === 'claude' ? 14 : 16;
            const knobX = knobW * 0.5 + 1 + (tw - knobW - 2) * smoothPct;
            const fillW = Math.max(10, Math.min(tw, knobX + knobW * 0.35));
            n.knob.style.left = knobX.toFixed(1) + 'px';
            const rCtx = fitCanvas(n.canvas, tw, th);
            if (rCtx) {
              rCtx.clearRect(0, 0, tw, th);
              rCtx.save();
              mt.roundRectPath(rCtx, 0, 0, fillW, th, fam === 'claude' ? 5 : th * 0.5);
              rCtx.clip();
              if (fam === 'gemini') mt.paintGeminiSlider(rCtx, pal, gTheme, tw, th, flows[r.id], fxClock, smoothEnergy, { glass: true, glassStrength: 0.56 });
              else if (fam === 'claude') mt.paintClaudeSlider(rCtx, pal, cTheme, tw, th, flows[r.id] * 0.72, fxClock, smoothEnergy, { fillBase: true, glass: true, glassStrength: 0.52 });
              else mt.paintCodexSlider(rCtx, tw, th, flows[r.id], fxClock, smoothEnergy);
              rCtx.restore();
            }
          }
        };

        const loop = now => {
          if (!active || isReduced()) { rafId = 0; return; }
          paintOnce(now);
          rafId = requestAnimationFrame(loop);
        };

        stageBtn.addEventListener('click', () => {
          orchOn = !orchOn;
          orchStart = performance.now();
          syncDomMeta();
          paintOnce(performance.now());
        });

        return {
          setActive(next) {
            active = Boolean(next);
            if (active && !rafId && !isReduced()) {
              lastNow = performance.now();
              syncDomMeta();
              rafId = requestAnimationFrame(loop);
            } else if (!active && rafId) {
              cancelAnimationFrame(rafId);
              rafId = 0;
            }
          },
          syncPrefs() {
            syncDomMeta();
            if (active) paintOnce(performance.now());
          },
        };
      })();

      const syncFxActive = () => fxPreview.setActive(view === 'fx' && sidebarVisible && !document.hidden);
      document.addEventListener?.('visibilitychange', syncFxActive);

      function renderFx() {
        const prefs = state.prefs || {};
        const catalog = state.catalog;
        const acctTabs = q('#fx-acct-tabs');
        const modelGrid = q('#fx-model-grid');
        const effortRow = q('#fx-effort-row');
        const activeAcctLbl = q('#fx-active-acct');
        const checklist = q('#fx-model-checklist');

        const instances = catalog?.instances || [];
        if (instances.length) {
          if (!fxAcctId || !instances.some(i => i.instanceId === fxAcctId)) {
            fxAcctId = catalog.activeInstanceId || instances[0].instanceId;
          }
          const activeInst = instances.find(i => i.instanceId === fxAcctId) || instances[0];
          if (activeAcctLbl) activeAcctLbl.textContent = activeInst.displayName || activeInst.instanceId;
          acctTabs.innerHTML = instances.map(inst => {
            const on = inst.instanceId === activeInst.instanceId;
            const dot = inst.driver === 'antigravity' ? '● ' : '';
            return '<button type="button" class="fx-acct-btn" data-inst="' + inst.instanceId.replace(/"/g, '&quot;') + '" data-active="' + on + '">'
              + dot + (inst.displayName || inst.instanceId) + '</button>';
          }).join('');

          const activeModelSlug = (catalog.activeInstanceId === activeInst.instanceId) ? (catalog.activeModel || '') : '';
          const models = activeInst.models || [];
          const hiddenSet = new Set(Array.isArray(prefs.hiddenModels) ? prefs.hiddenModels.map(s => String(s).toLowerCase()) : []);
          const visibleModels = prefs.customizeModelList
            ? models.filter(m => m.slug === activeModelSlug || (!hiddenSet.has(String(m.slug).toLowerCase()) && !hiddenSet.has(String(m.name).toLowerCase())))
            : models;
          const displayModels = visibleModels.length ? visibleModels : models;
          modelGrid.innerHTML = displayModels.length
            ? displayModels.map(m => {
                const on = m.slug === activeModelSlug;
                const dotCol = dotColorForModel(m.name || m.slug);
                return '<button type="button" class="fx-model-row" data-model="' + m.slug.replace(/"/g, '&quot;') + '" data-active="' + on + '">'
                  + '<span class="fx-model-main"><span class="fx-model-dot" style="background:' + dotCol + '"></span><span>' + (m.name || m.slug) + '</span></span>'
                  + '<span style="font-size:11px;color:var(--muted-foreground,#71717a)">' + (on ? '✓' : '') + '</span></button>';
              }).join('')
            : '<div class="usage-note">Open an existing composer in T3 Code to list models for this provider.</div>';

          if (checklist) {
            checklist.hidden = prefs.customizeModelList !== true || models.length === 0;
            if (!checklist.hidden) {
              checklist.innerHTML = models.map(m => {
                const isShown = !hiddenSet.has(String(m.slug).toLowerCase()) && !hiddenSet.has(String(m.name).toLowerCase());
                return '<label class="fx-chk-item"><input type="checkbox" data-hidden-model="' + m.slug.replace(/"/g, '&quot;') + '"' + (isShown ? ' checked' : '') + ' /><span>' + (m.name || m.slug) + '</span></label>';
              }).join('');
            }
          }

          const curModelObj = models.find(m => m.slug === activeModelSlug) || models.find(m => m.effortOptions?.length);
          const opts = curModelObj?.effortOptions || [];
          const optId = curModelObj?.effortOptionId || 'thought_level';
          const optMatch = Array.isArray(catalog.activeOptions)
            ? catalog.activeOptions.find(o => o?.id === optId)?.value
            : catalog.activeOptions?.[optId];
          const curEffort = optMatch || curModelObj?.currentValue || 'high';
          effortRow.hidden = !opts.length;
          effortRow.dataset.optId = optId;
          effortRow.innerHTML = opts.map(o => {
            const on = o.id === curEffort;
            return '<button type="button" class="fx-effort-pill" data-effort="' + o.id.replace(/"/g, '&quot;') + '" data-active="' + on + '">' + o.label + '</button>';
          }).join('');
        } else {
          acctTabs.innerHTML = '';
          modelGrid.innerHTML = '<div class="usage-note">Focus a composer in T3 Code to inspect providers and switch models.</div>';
          if (checklist) checklist.hidden = true;
          effortRow.hidden = true;
        }
        fxPreview.syncPrefs();
      }

      function renderAll() {
        const prefs = state.prefs || {};
        applyRootAttrs(prefs);
        applyLocalization(prefs);
        if (view === 'stats') renderStats();
        renderSettings();
        if (view === 'fx') renderFx();
        syncFxActive();
      }

      function setView(nextView) {
        if (!['stats', 'settings', 'fx'].includes(nextView)) nextView = 'stats';
        view = nextView;
        q('.sidebar-tabs').dataset.view = view;
        for (const [k, btnSel, paneSel] of [
          ['stats', '#sidebar-tab-stats', '#sidebar-stats'],
          ['settings', '#sidebar-tab-settings', '#sidebar-settings'],
          ['fx', '#sidebar-tab-fx', '#sidebar-fx'],
        ]) {
          const active = k === view;
          q(btnSel).setAttribute('aria-selected', String(active));
          q(paneSel).hidden = !active;
        }
        renderAll();
        if (view !== 'stats') {
          hideUsageTip();
          closeUsageCalendar({ redraw: false });
        }
        callbacks.onViewChange?.(view);
      }

      function commitSetting(patch) {
        if (!patch || typeof patch !== 'object') return;
        state.prefs = { ...(state.prefs || {}), ...patch };
        renderAll();
        callbacks.onSaveSettings?.(patch);
        if (state.bridgePort > 0) {
          fetch('http://127.0.0.1:' + state.bridgePort + '/api/settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(patch),
          }).catch(() => {});
        }
      }

      // Wire events
      q('.sidebar-tabs').addEventListener('click', e => {
        const btn = e.target.closest('button[role="tab"]');
        if (!btn) return;
        if (btn.id === 'sidebar-tab-stats') setView('stats');
        else if (btn.id === 'sidebar-tab-settings') setView('settings');
        else if (btn.id === 'sidebar-tab-fx') setView('fx');
      });

      async function shrinkImage(file, maxSide = 1600) {
        const bitmap = await createImageBitmap(file);
        try {
          const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(bitmap.width * scale));
          canvas.height = Math.max(1, Math.round(bitmap.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
          for (const quality of [0.9, 0.8, 0.7]) {
            const dataUrl = canvas.toDataURL('image/webp', quality);
            if (dataUrl.startsWith('data:image/webp') && dataUrl.length < 7_500_000) return dataUrl;
          }
          return canvas.toDataURL('image/png');
        } finally {
          bitmap.close?.();
        }
      }
      const readFileAsDataUrl = file => new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      async function postMediaApi(path, body) {
        if (!(state.bridgePort > 0)) throw new Error('no-bridge');
        const res = await fetch('http://127.0.0.1:' + state.bridgePort + path, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        });
        const data = await res.json();
        if (!res.ok || data.error) throw new Error(data.error || 'failed');
        if (Array.isArray(data.items)) {
          launchGalleryItems = data.items;
          launchGalleryLoaded = true;
        }
        state.prefs = { ...(state.prefs || {}), ...(data.config || data) };
        renderAll();
        return data;
      }

      const applyCustomFontInputs = () => {
        const latin = String(q('#setting-custom-latin-font')?.value || '').trim();
        const cjk = String(q('#setting-custom-cjk-font')?.value || '').trim();
        commitSetting({
          fontFamily: latin || cjk ? 'custom' : 'sourceHan',
          customLatinFont: latin,
          customCjkFont: cjk,
        });
      };

      const fontBtn = q('#setting-font-family');
      const fontPop = q('#pv-font-pop');
      fontBtn?.addEventListener('click', e => {
        e.stopPropagation();
        if (!fontPop) return;
        const nextOpen = fontPop.hidden;
        fontPop.hidden = !nextOpen;
        fontBtn.setAttribute('aria-expanded', String(nextOpen));
      });
      q('#setting-custom-font-apply')?.addEventListener('click', applyCustomFontInputs);
      rootEl.addEventListener('keydown', e => {
        if (e.key === 'Enter' && e.target?.matches?.('[data-input-setting]')) {
          e.preventDefault();
          applyCustomFontInputs();
        }
      });

      const launchFile = q('#setting-launch-wallpaper-file');
      const launchNote = q('#setting-launch-wallpaper-note');
      const launchGrid = q('#launch-wallpaper-grid');
      const escWp = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
      const setLaunchNote = (msg, isErr) => {
        if (!launchNote) return;
        launchNote.dataset.error = isErr ? 'true' : 'false';
        launchNote.textContent = msg || '';
        launchNote.hidden = !msg;
      };
      function renderLaunchGallery() {
        const gridEl = q('#launch-wallpaper-grid');
        const itemsList = Array.isArray(launchGalleryItems) ? launchGalleryItems : [];
        if (!gridEl) return;
        if (!itemsList.length) {
          gridEl.hidden = true;
          gridEl.innerHTML = '';
          return;
        }
        gridEl.hidden = false;
        const prefs = state.prefs || {};
        const setDict = SIDEBAR_DICT[prefs.settingsLanguage] || SIDEBAR_DICT['zh-CN'];
        const activeId = prefs.launchWallpaper === 'custom' ? (itemsList[0]?.id || 'none') : (prefs.launchWallpaper || 'none');
        const noneLabel = escWp(setDict.launchWallpaperNone || 'None');
        const removeLabel = escWp(setDict.launchWallpaperRemove || 'Remove');
        let html = '<button type="button" class="pv-wp-tile is-none' + (activeId === 'none' ? ' active' : '') + '" data-wp-select="none">' + noneLabel + '</button>';
        for (const item of itemsList) {
          const isActive = item.id === activeId;
          const safeId = escWp(item.id);
          const safeName = escWp(item.name || item.id);
          const body = item.kind === 'html'
            ? '<span class="pv-wp-badge">H5</span><span class="pv-wp-name">' + safeName + '</span>'
            : (item.thumb ? '<img class="pv-wp-thumb" src="' + item.thumb + '" alt="' + safeName + '" />' : '<span class="pv-wp-name">' + safeName + '</span>');
          html += '<div class="pv-wp-tile' + (item.kind === 'html' ? ' is-html' : '') + (isActive ? ' active' : '') + '" role="button" tabindex="0" title="' + safeName + '" data-wp-select="' + safeId + '">'
            + body
            + '<button type="button" class="pv-wp-del" data-wp-remove="' + safeId + '" aria-label="' + removeLabel + '" title="' + removeLabel + '">×</button>'
            + '</div>';
        }
        gridEl.innerHTML = html;
        const launchCropBtn = q('#setting-launch-wallpaper-crop');
        const activeItem = itemsList.find(item => item.id === activeId);
        if (launchCropBtn) launchCropBtn.hidden = activeId === 'none' || !activeItem || activeItem.kind === 'html';
      }
      async function loadLaunchGallery() {
        if (!(state.bridgePort > 0)) return;
        launchGalleryLoaded = true;
        try {
          const res = await fetch('http://127.0.0.1:' + state.bridgePort + '/api/launch-wallpaper', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'list' }),
          });
          const data = await res?.json();
          if (Array.isArray(data?.items)) {
            launchGalleryItems = data.items;
            renderLaunchGallery();
          }
        } catch { launchGalleryLoaded = false; }
      }
      if (state.prefs?.launchPanel === true && !launchGalleryLoaded && state.bridgePort > 0) void loadLaunchGallery();
      async function postLaunchWallpaper(body, openCropAfter = false) {
        const sDict = SIDEBAR_DICT[state.prefs?.settingsLanguage] || SIDEBAR_DICT['zh-CN'];
        try {
          const data = await postMediaApi('/api/launch-wallpaper', body);
          setLaunchNote('', false);
          if (openCropAfter && body?.dataUrl && data?.item?.kind === 'image') openCropModal(body.dataUrl, data.item.id);
        } catch (err) {
          const code = err?.message || '';
          const errKey = code === 'limit' ? 'launchWallpaperLimit' : (code === 'size' || code === 'type' ? 'launchWallpaperUnreadable' : 'launchWallpaperFailed');
          setLaunchNote(sDict[errKey] || 'Failed', true);
        }
      }
      launchGrid?.addEventListener('click', event => {
        const del = event.target?.closest?.('[data-wp-remove]');
        if (del) {
          event.stopPropagation();
          void postLaunchWallpaper({ action: 'remove', id: del.dataset.wpRemove });
          return;
        }
        const tile = event.target?.closest?.('[data-wp-select]');
        if (tile) void postLaunchWallpaper({ action: 'select', id: tile.dataset.wpSelect });
      });
      launchGrid?.addEventListener('keydown', event => {
        if (event.key !== 'Enter' && event.key !== ' ') return;
        const tile = event.target?.closest?.('[data-wp-select]');
        if (!tile || event.target?.closest?.('[data-wp-remove]')) return;
        event.preventDefault();
        void postLaunchWallpaper({ action: 'select', id: tile.dataset.wpSelect });
      });
      launchFile?.addEventListener('change', () => {
        const file = launchFile.files?.[0];
        launchFile.value = '';
        if (!file) return;
        const sDict = SIDEBAR_DICT[state.prefs?.settingsLanguage] || SIDEBAR_DICT['zh-CN'];
        setLaunchNote('', false);
        const isHtmlFile = /\\.html?$/i.test(file.name || '') || file.type === 'text/html';
        if (isHtmlFile) {
          void file.text().then(html => postLaunchWallpaper({ action: 'add', html, name: file.name }), () => setLaunchNote(sDict.launchWallpaperUnreadable || 'Failed', true));
          return;
        }
        void Promise.all([shrinkImage(file, 1600), shrinkImage(file, 200)])
          .then(([dataUrl, thumb]) => postLaunchWallpaper({ action: 'add', dataUrl, thumb, name: file.name }, true), () => setLaunchNote(sDict.launchWallpaperUnreadable || 'Failed', true));
      });
      // Interactive pan & zoom framing modal for image wallpapers.
      const cropModal = q('#launch-crop-modal');
      const cropFrame = q('#launch-crop-frame');
      const cropPic = q('#launch-crop-pic');
      const cropSafe = q('#launch-crop-safe');
      const cropZoom = q('#launch-crop-zoom');
      const cropPct = q('#launch-crop-pct');
      const cropState = { id: '', fx: 50, fy: 20, zoom: 100, natW: 16, natH: 9, dragging: false, startX: 0, startY: 0, startFx: 50, startFy: 20 };
      function updateCropPreview() {
        if (!cropPic) return;
        const z = cropState.zoom / 100;
        cropPic.style.backgroundPosition = cropState.fx.toFixed(2) + '% ' + cropState.fy.toFixed(2) + '%';
        cropPic.style.transform = 'scale(' + z.toFixed(3) + ')';
        cropPic.style.transformOrigin = cropState.fx.toFixed(2) + '% ' + cropState.fy.toFixed(2) + '%';
        if (cropZoom) cropZoom.value = String(Math.round(cropState.zoom));
        if (cropPct) cropPct.textContent = Math.round(cropState.zoom) + '%';
      }
      function openCropModal(dataUrl, id = '') {
        if (!cropModal || !cropFrame || !cropPic || !dataUrl) return;
        const prefs = state.prefs || {};
        const cardW = Number(prefs.launchPanelWidth) || 780;
        const cardH = Number(prefs.launchPanelHeight) || 380;
        const infoShare = (Number(prefs.launchInfoWidth) || 60) / 100;
        const imgShare = 1 - infoShare;
        const isOverlay = prefs.launchStyle !== 'split';
        const layout = prefs.launchLayout || 'bottom-right';
        const arr = prefs.launchArrangement || 'horizontal-fill';
        const isLeft = layout === 'top-left' || layout === 'bottom-left';
        const isTop = layout === 'top-left' || layout === 'top-right';
        let aspect = cardW / cardH;
        if (!isOverlay) {
          aspect = arr === 'horizontal-fill' ? (cardW / Math.max(150, cardH * 0.45)) : ((cardW * imgShare) / cardH);
        }
        cropFrame.style.aspectRatio = aspect.toFixed(3);
        cropFrame.style.width = aspect < 1 ? Math.round(Math.min(330, 240 * aspect)) + 'px' : '100%';
        if (cropSafe) {
          if (isOverlay) {
            cropSafe.hidden = false;
            if (arr === 'horizontal-fill') {
              cropSafe.style.cssText = isTop ? 'left:8px;right:8px;top:8px;height:38%;bottom:auto;width:auto' : 'left:8px;right:8px;bottom:8px;height:38%;top:auto;width:auto';
            } else if (arr === 'horizontal-compact') {
              cropSafe.style.cssText = (isLeft ? 'left:8px;right:auto;' : 'right:8px;left:auto;') + (isTop ? 'top:8px;bottom:auto;' : 'bottom:8px;top:auto;') + 'width:62%;height:36%';
            } else {
              cropSafe.style.cssText = (isLeft ? 'left:8px;right:auto;' : 'right:8px;left:auto;') + (isTop ? 'top:8px;bottom:auto;' : 'bottom:8px;top:auto;') + 'width:' + Math.round(infoShare * 92) + '%;height:56%';
            }
          } else {
            cropSafe.hidden = true;
          }
        }
        cropState.id = id || prefs.launchWallpaper || '';
        cropState.fx = Number.isFinite(prefs.launchFocusX) ? prefs.launchFocusX : 50;
        cropState.fy = Number.isFinite(prefs.launchFocusY) ? prefs.launchFocusY : 20;
        cropState.zoom = Number.isFinite(prefs.launchImageZoom) ? prefs.launchImageZoom : 100;
        cropPic.style.backgroundImage = 'url(' + dataUrl + ')';
        const probe = new Image();
        probe.onload = () => { cropState.natW = probe.naturalWidth || 16; cropState.natH = probe.naturalHeight || 9; };
        probe.src = dataUrl;
        updateCropPreview();
        cropModal.hidden = false;
      }
      function closeCropModal() { if (cropModal) cropModal.hidden = true; cropState.dragging = false; cropFrame?.classList?.remove('dragging'); }
      q('#setting-launch-wallpaper-crop')?.addEventListener('click', async () => {
        if (!(state.bridgePort > 0)) return;
        try {
          const res = await fetch('http://127.0.0.1:' + state.bridgePort + '/api/launch-wallpaper', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action: 'read' }),
          });
          const data = await res?.json();
          if (data?.dataUrl && data?.kind === 'image') openCropModal(data.dataUrl, data.id);
        } catch {}
      });
      cropFrame?.addEventListener('pointerdown', event => {
        cropState.dragging = true;
        cropState.startX = event.clientX;
        cropState.startY = event.clientY;
        cropState.startFx = cropState.fx;
        cropState.startFy = cropState.fy;
        cropFrame.classList?.add('dragging');
        cropFrame.setPointerCapture?.(event.pointerId);
      });
      cropFrame?.addEventListener('pointermove', event => {
        if (!cropState.dragging) return;
        const rect = cropFrame.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const natRatio = cropState.natW / cropState.natH;
        const boxRatio = rect.width / rect.height;
        const covW = natRatio > boxRatio ? rect.height * natRatio : rect.width;
        const covH = natRatio > boxRatio ? rect.height : rect.width / natRatio;
        const z = cropState.zoom / 100;
        const overX = Math.max(0, covW * z - rect.width);
        const overY = Math.max(0, covH * z - rect.height);
        const dx = event.clientX - cropState.startX;
        const dy = event.clientY - cropState.startY;
        if (overX > 1) cropState.fx = Math.max(0, Math.min(100, cropState.startFx - (dx / overX) * 100));
        if (overY > 1) cropState.fy = Math.max(0, Math.min(100, cropState.startFy - (dy / overY) * 100));
        updateCropPreview();
      });
      const endCropDrag = () => { cropState.dragging = false; cropFrame?.classList?.remove('dragging'); };
      cropFrame?.addEventListener('pointerup', endCropDrag);
      cropFrame?.addEventListener('pointercancel', endCropDrag);
      cropFrame?.addEventListener('wheel', event => {
        event.preventDefault();
        cropState.zoom = Math.max(100, Math.min(300, cropState.zoom - Math.sign(event.deltaY) * 10));
        updateCropPreview();
      }, { passive: false });
      cropZoom?.addEventListener('input', () => {
        cropState.zoom = Math.max(100, Math.min(300, Number(cropZoom.value) || 100));
        updateCropPreview();
      });
      q('#launch-crop-reset')?.addEventListener('click', () => {
        cropState.fx = 50; cropState.fy = 20; cropState.zoom = 100;
        updateCropPreview();
      });
      q('#launch-crop-cancel')?.addEventListener('click', closeCropModal);
      cropModal?.addEventListener('click', event => { if (event.target === cropModal) closeCropModal(); });
      q('#launch-crop-save')?.addEventListener('click', () => {
        closeCropModal();
        void postLaunchWallpaper({
          action: 'crop',
          id: cropState.id,
          focusX: Math.round(cropState.fx),
          focusY: Math.round(cropState.fy),
          zoom: Math.round(cropState.zoom),
        });
      });

      for (const inp of qa('[data-pet-file]')) {
        inp.addEventListener('change', () => {
          const file = inp.files?.[0];
          inp.value = '';
          if (!file) return;
          const st = inp.dataset.petFile;
          const keep = ['image/gif', 'image/png', 'image/webp'].includes(file.type) && file.size <= 1.5 * 1024 * 1024;
          const note = q('[data-pet-state="' + st + '"] .pv-launch-note');
          if (note) { delete note.dataset.error; note.hidden = true; }
          void (keep ? readFileAsDataUrl(file) : shrinkImage(file, 256))
            .then(dataUrl => postMediaApi('/api/pet-image', { state: st, dataUrl }))
            .catch(() => {
              if (note) {
                const sDict = SIDEBAR_DICT[state.prefs?.settingsLanguage] || SIDEBAR_DICT['zh-CN'];
                note.dataset.error = 'true';
                note.textContent = sDict.launchWallpaperFailed || 'Failed';
                note.hidden = false;
              }
            });
        });
      }
      for (const btn of qa('[data-pet-remove]')) {
        btn.addEventListener('click', () => {
          void postMediaApi('/api/pet-image', { state: btn.dataset.petRemove, remove: true }).catch(() => {});
        });
      }

      const usageCalendarEl = q('#usage-calendar');
      usageCalendarEl?.addEventListener('click', event => {
        event.stopPropagation?.();
        const usageUI = globalThis.__t3CapsuleUsageUI;
        const control = event.target?.closest?.('[data-usage-cal-nav], [data-usage-cal-pick], [data-usage-cal-today]');
        if (!control || control.disabled || !usageUI) return;
        const today = usageUI.localDay(Date.now());
        const earliest = (usageData?.days || []).find(d => d?.date && d.date <= today)?.date || '2000-01-01';
        if (control.dataset.usageCalNav) {
          const delta = Number(control.dataset.usageCalNav) || 0;
          if (usagePeriod === 'week') {
            const maxYear = Number(today.slice(0, 4));
            const minYear = Math.min(maxYear, Number(earliest.slice(0, 4)));
            const cur = Number(String(usageCalendarCursor || (usageAnchor || today).slice(0, 4)).slice(0, 4));
            usageCalendarCursor = String(Math.max(minYear, Math.min(maxYear, cur + delta)));
          } else {
            const maxYm = today.slice(0, 7);
            const minYm = earliest.slice(0, 7) < maxYm ? earliest.slice(0, 7) : maxYm;
            const cur = usageCalendarCursor || (usageAnchor || today).slice(0, 7);
            const next = usageUI.addMonths(cur, delta);
            usageCalendarCursor = next > maxYm ? maxYm : next < minYm ? minYm : next;
          }
          renderUsageCalendar();
          return;
        }
        if (control.dataset.usageCalPick) {
          const picked = control.dataset.usageCalPick;
          usageAnchor = picked >= today ? null : picked;
          closeUsageCalendar({ redraw: false });
          renderUsage();
          q('[data-usage-calendar-toggle]')?.focus();
          return;
        }
        if ('usageCalToday' in control.dataset) {
          usageAnchor = null;
          closeUsageCalendar({ redraw: false });
          renderUsage();
          q('[data-usage-calendar-toggle]')?.focus();
        }
      });
      const usageRootEl = q('#usage-root');
      usageRootEl?.addEventListener('pointerover', event => {
        const target = event.target?.closest?.('[data-usage-tip]');
        if (target) scheduleUsageTip(target);
        else hideUsageTip();
      });
      usageRootEl?.addEventListener('pointerleave', hideUsageTip);
      usageRootEl?.addEventListener('focusin', event => {
        const target = event.target?.closest?.('[data-usage-tip]');
        if (target) {
          clearUsageTipTimer();
          showUsageTip(target);
        }
      });
      usageRootEl?.addEventListener('focusout', hideUsageTip);
      const onGlobalScroll = event => {
        hideUsageTip();
        if (usageCalendarOpen && !event?.target?.closest?.('#usage-calendar')) closeUsageCalendar();
      };
      const onGlobalResize = () => {
        hideUsageTip();
        if (usageCalendarOpen) positionUsageCalendar();
      };
      const onDocClick = event => {
        if (!usageCalendarOpen) return;
        const path = event?.composedPath?.();
        if (path && usageCalendarEl && path.includes(usageCalendarEl)) return;
        if (event?.target?.closest?.('#usage-calendar, [data-usage-calendar-toggle]')) return;
        closeUsageCalendar();
      };
      const onDocKeyDown = event => {
        if (event?.key !== 'Escape') return;
        if (cropModal && !cropModal.hidden) { closeCropModal(); return; }
        if (usageCalendarOpen) {
          closeUsageCalendar();
          q('[data-usage-calendar-toggle]')?.focus();
        }
      };
      rootEl.addEventListener('scroll', onGlobalScroll, { passive: true, capture: true });
      window.addEventListener('scroll', onGlobalScroll, { passive: true, capture: true });
      window.addEventListener('resize', onGlobalResize);
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onDocKeyDown);

      rootEl.addEventListener('click', e => {
        const retryBtn = e.target.closest('[data-quota-retry]');
        if (retryBtn) {
          e.stopPropagation();
          callbacks.onManualQuotaRefresh?.();
          return;
        }
        const fontPresetBtn = e.target.closest('[data-font-family-preset]');
        if (fontPresetBtn) {
          commitSetting({ fontFamily: fontPresetBtn.dataset.fontFamilyPreset });
          if (fontPop) { fontPop.hidden = true; fontBtn?.setAttribute('aria-expanded', 'false'); }
          return;
        }
        const customRoleBtn = e.target.closest('[data-custom-font-role]');
        if (customRoleBtn) {
          const role = customRoleBtn.dataset.customFontRole;
          const val = customRoleBtn.dataset.customFontPreset || '';
          const inp = q(role === 'cjk' ? '#setting-custom-cjk-font' : '#setting-custom-latin-font');
          if (inp) inp.value = val;
          applyCustomFontInputs();
          return;
        }
        const calToggleBtn = e.target.closest('[data-usage-calendar-toggle]');
        if (calToggleBtn) {
          e.stopPropagation?.();
          if (usageCalendarOpen) closeUsageCalendar();
          else openUsageCalendar();
          return;
        }
        const scaleBtn = e.target.closest('[data-usage-scale]');
        if (scaleBtn) {
          usageScale = scaleBtn.dataset.usageScale === 'week' ? 'week' : 'day';
          try { localStorage.setItem('t3Capsule.usageScale', usageScale); } catch {}
          renderUsage();
          return;
        }
        const periodBtn = e.target.closest('[data-usage-period]');
        if (periodBtn) {
          usagePeriod = periodBtn.dataset.usagePeriod;
          usageAnchor = null;
          closeUsageCalendar({ redraw: false });
          try { localStorage.setItem('t3Capsule.usagePeriod', usagePeriod); } catch {}
          renderUsage();
          return;
        }
        const shiftBtn = e.target.closest('[data-usage-shift]');
        if (shiftBtn && !shiftBtn.disabled) {
          const usageUI = globalThis.__t3CapsuleUsageUI;
          if (usageUI) {
            const today = usageUI.localDay(Date.now());
            const next = usageUI.stepAnchor(usageAnchor || today, usagePeriod, Number(shiftBtn.dataset.usageShift || 0), today);
            usageAnchor = next >= today ? null : next;
            closeUsageCalendar({ redraw: false });
            renderUsage();
          }
          return;
        }
        const pick = e.target.closest('[data-pick-setting]');
        if (pick) {
          commitSetting({ [pick.dataset.pickSetting]: pick.dataset.pickValue });
          return;
        }
        const colToggle = e.target.closest('[data-toggle-setting]');
        if (colToggle) {
          const prefs = state.prefs || {};
          const key = colToggle.dataset.toggleSetting;
          const field = colToggle.closest('[data-field]')?.dataset.field;
          const nextVal = !(prefs[key] !== false && (key !== 'columnPercent' || prefs[key] === true));
          const patch = { [key]: nextVal };
          if (field) {
            const order = String(prefs.columnOrder || 'label,value,percent').split(',').filter(f => f !== field);
            const visCount = order.filter(f => {
              const k = { label: 'columnLabel', value: 'columnValue', percent: 'columnPercent' }[f];
              return prefs[k] !== false && (k !== 'columnPercent' || prefs[k] === true);
            }).length;
            order.splice(nextVal ? visCount : order.length, 0, field);
            patch.columnOrder = order.join(',');
          }
          commitSetting(patch);
          return;
        }
        const acctBtn = e.target.closest('[data-inst]');
        if (acctBtn) {
          fxAcctId = acctBtn.dataset.inst;
          const inst = state.catalog?.instances?.find(i => i.instanceId === fxAcctId);
          const defModel = inst?.models?.find(m => m.isDefault) || inst?.models?.[0];
          if (defModel) callbacks.onSelectModel?.(fxAcctId, defModel.slug, null);
          renderFx();
          return;
        }
        const modBtn = e.target.closest('[data-model]');
        if (modBtn) {
          const instId = fxAcctId || state.catalog?.activeInstanceId;
          if (instId) callbacks.onSelectModel?.(instId, modBtn.dataset.model, null);
          return;
        }
        const effBtn = e.target.closest('[data-effort]');
        if (effBtn) {
          const instId = fxAcctId || state.catalog?.activeInstanceId;
          const slug = state.catalog?.activeModel;
          const optId = q('#fx-effort-row')?.dataset.optId || 'thought_level';
          if (instId && slug) callbacks.onSelectModel?.(instId, slug, [{ id: optId, value: effBtn.dataset.effort }]);
          return;
        }
      });

      rootEl.addEventListener('change', e => {
        const hiddenCb = e.target.closest('input[data-hidden-model]');
        if (hiddenCb) {
          const slug = hiddenCb.dataset.hiddenModel;
          const cur = new Set(Array.isArray(state.prefs?.hiddenModels) ? state.prefs.hiddenModels : []);
          if (hiddenCb.checked) cur.delete(slug);
          else cur.add(slug);
          commitSetting({ hiddenModels: [...cur] });
          return;
        }
        const input = e.target.closest('.settings input, .settings select, .settings textarea, .fx-section input');
        if (!input || !input.name) return;
        if (input.type === 'checkbox') {
          const patch = input.name === 'modelEffortPicker'
            ? { modelEffortPicker: !input.checked }
            : { [input.name]: input.checked };
          if (input.name === 'showSpeed' && !input.checked) patch.speedEffects = false;
          commitSetting(patch);
        } else if (input.type === 'number' || input.type === 'range') {
          const n = Math.round(Number(input.value));
          const min = Number(input.min || 0);
          const max = Number(input.max || 2000);
          if (Number.isFinite(n)) commitSetting({ [input.name]: Math.max(min, Math.min(max, n)) });
        } else if (input.tagName === 'SELECT') {
          const patch = { [input.name]: input.value };
          if (input.name === 'launchArrangement' || input.name === 'launchStyle') {
            const prefs = state.prefs || {};
            const wasVertOverlay = prefs.launchArrangement === 'vertical' && prefs.launchStyle !== 'split';
            const nextArr = input.name === 'launchArrangement' ? input.value : prefs.launchArrangement;
            const nextStyle = input.name === 'launchStyle' ? input.value : prefs.launchStyle;
            const isVertOverlay = nextArr === 'vertical' && nextStyle !== 'split';
            if (isVertOverlay && !wasVertOverlay) patch.launchInfoWidth = 24;
          }
          commitSetting(patch);
        } else if (input.tagName === 'TEXTAREA') {
          commitSetting({ [input.name]: String(input.value || '').trim().slice(0, 200) });
        }
      });

      let dragField = '';
      rootEl.addEventListener('dragstart', e => {
        const row = e.target.closest('.pv-field-row[draggable="true"]');
        if (!row) return;
        dragField = row.dataset.field;
        e.dataTransfer.effectAllowed = 'move';
      });
      rootEl.addEventListener('dragover', e => {
        const row = e.target.closest('.pv-field-row[data-on="true"]');
        if (!row || !dragField || row.dataset.field === dragField) return;
        e.preventDefault();
      });
      rootEl.addEventListener('drop', e => {
        const row = e.target.closest('.pv-field-row[data-on="true"]');
        if (!row || !dragField || row.dataset.field === dragField) return;
        e.preventDefault();
        const rect = row.getBoundingClientRect();
        const after = e.clientY >= rect.top + rect.height / 2;
        const order = String(state.prefs?.columnOrder || 'label,value,percent').split(',').filter(f => f !== dragField);
        order.splice(order.indexOf(row.dataset.field) + (after ? 1 : 0), 0, dragField);
        dragField = '';
        commitSetting({ columnOrder: order.join(',') });
      });

      return {
        setView,
        getView: () => view,
        setVisible(next) {
          sidebarVisible = Boolean(next);
          syncFxActive();
        },
        update(nextState = {}) {
          if (nextState.data !== undefined) state.data = nextState.data;
          if (nextState.prefs) state.prefs = nextState.prefs;
          if (nextState.catalog !== undefined) state.catalog = nextState.catalog;
          if (nextState.bridgePort !== undefined) state.bridgePort = nextState.bridgePort;
          renderAll();
        },
        updateUsage(nextUsage) {
          usageData = nextUsage;
          if (view === 'stats') renderUsage();
        },
        dispose() {
          clearUsageTipTimer();
          rootEl.removeEventListener('scroll', onGlobalScroll, { capture: true });
          window.removeEventListener('scroll', onGlobalScroll, { capture: true });
          window.removeEventListener('resize', onGlobalResize);
          document.removeEventListener('click', onDocClick);
          document.removeEventListener('keydown', onDocKeyDown);
          document.removeEventListener?.('visibilitychange', syncFxActive);
          fxPreview.setActive(false);
          styleEl.remove();
          rootEl.remove();
        },
      };
    }

    globalThis.__t3CapsuleSidebar = { mount };
  })();`;
}
