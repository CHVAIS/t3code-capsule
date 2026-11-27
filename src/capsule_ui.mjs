export const UI_VERSION = 2;

export function buildPresentationCode() {
  return `(() => {
    const DICT = {
      en: {
        cache: 'cache', used: 'used', turn0: 'turn0', read: 'read', think: 'think', write: 'write',
        fiveHours: '5 hours', weekly: 'weekly', soon: 'soon',
        noQuota: 'Quota unavailable — start Antigravity Desktop with --remote-debugging-port=0 or configure quotaUrl.',
        stale: 'Last updated', ttft: 'TTFT', speedUnit: 'tok/s',
      },
      'zh-CN': {
        cache: '缓存', used: '已用', turn0: '首轮', read: '读取', think: '思考', write: '写入',
        fiveHours: '5小时', weekly: '每周', soon: '即将重置',
        noQuota: '暂未读取到配额 — 请开启带调试端口的 Antigravity 或配置 quotaUrl',
        stale: '上次更新', ttft: 'TTFT', speedUnit: 'tok/s',
      },
    };

    function fmtTokens(value) {
      if (value === null || value === undefined || !Number.isFinite(Number(value))) return '--';
      const n = Math.max(0, Number(value));
      if (n === 0) return '0';
      if (n < 1000) return String(Math.round(n));
      const k = Math.round(n / 100) / 10;
      if (k < 100) return k.toFixed(1).replace(/\\.0$/, '') + 'K';
      const kInt = Math.round(n / 1000);
      if (kInt < 1000) return kInt + 'K';
      const m = Math.round(n / 100000) / 10;
      return m >= 100 ? Math.round(n / 1000000) + 'M' : m.toFixed(1).replace(/\\.0$/, '') + 'M';
    }

    function fmtReset(isoStr, t, now = Date.now()) {
      if (!isoStr) return '';
      const diffMs = new Date(isoStr).getTime() - now;
      if (!Number.isFinite(diffMs)) return '';
      if (diffMs <= 0) return t.soon;
      const totalMin = Math.floor(diffMs / 60000);
      const d = Math.floor(totalMin / 1440);
      const h = Math.floor((totalMin % 1440) / 60);
      const m = totalMin % 60;
      if (d > 0) return d + 'd ' + h + 'h';
      if (h > 0) return h + 'h ' + m + 'm';
      return Math.max(1, m) + 'm';
    }

    function quotaColor(frac) {
      const pctLeft = Math.round(Math.max(0, Math.min(1, Number(frac || 0))) * 100);
      return pctLeft <= 10 ? '#ef4444' : pctLeft <= 25 ? '#f59e0b' : '#4ea84e';
    }

    function makeRingSvg(frac, size = 16) {
      const clamped = Math.max(0, Math.min(1, Number(frac || 0)));
      const r = 6.5;
      const c = 2 * Math.PI * r;
      const offset = c * (1 - clamped);
      const color = quotaColor(clamped);
      return '<svg width="' + size + '" height="' + size + '" viewBox="0 0 18 18" style="transform: rotate(-90deg); flex-shrink: 0;">' +
        '<circle cx="9" cy="9" r="' + r + '" fill="none" stroke="rgba(142,142,147,0.28)" stroke-width="2.2"/>' +
        '<circle cx="9" cy="9" r="' + r + '" fill="none" stroke="' + color + '" stroke-width="2.2" stroke-linecap="round" stroke-dasharray="' + c.toFixed(2) + '" stroke-dashoffset="' + offset.toFixed(2) + '"/>' +
        '</svg>';
    }

    function escapeHtml(value) {
      return String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    }

    function formatGroupTitle(raw) {
      const s = String(raw || '').trim();
      if (/^gemini\\b/i.test(s)) return 'Gemini';
      if (/^claude\\b/i.test(s)) return 'Claude';
      if (/^codex\\b|^openai\\b/i.test(s)) return 'Codex';
      return s || 'Model';
    }

    function computeView(data) {
      const prefs = data.prefs || {};
      const t = DICT[prefs.language] || DICT.en;
      const ctx = Number(data.contextTokens) || 0;
      const maxCtx = Number(data.maxContextTokens) || 0;
      const cachedIn = Number(data.cachedIn) || 0;
      const turn0 = Number(data.turn0Tokens) || 0;
      const think = Number(data.totalThinkingTokens) || 0;
      const write = Number(data.totalOutputTokens) || 0;
      const read = Number.isFinite(Number(data.readTokens)) ? Math.max(0, Number(data.readTokens)) : Math.max(0, ctx - turn0 - think - write);

      const hasMax = maxCtx > 0;
      const usedPctNum = hasMax ? Math.min(100, Math.round((ctx / maxCtx) * 100)) : 0;
      const usedPct = hasMax ? usedPctNum + '%' : (ctx === 0 ? '0%' : '--%');
      const usedPctExact = hasMax ? Math.min(100, (ctx / maxCtx) * 100) : 0;
      const compSum = turn0 + read + think + write;
      const scale = compSum > 0 ? usedPctExact / compSum : 0;
      const usedFrac = fmtTokens(ctx) + ' / ' + (hasMax ? fmtTokens(maxCtx) : '--');

      const contextTone = prefs.showContextWarnings === false || !hasMax ? ''
        : usedPctNum >= 90 ? 'error' : usedPctNum >= 75 ? 'warning' : '';

      const cacheHitPct = ctx > 0 ? Math.round((cachedIn / ctx) * 100) : 0;
      const warnSec = Math.max(1, Number(prefs.cacheWarnMin || 3)) * 60;
      const coldSec = Math.max(warnSec + 60, Number(prefs.cacheColdMin || 4) * 60);
      const lastMs = Number(data.lastStepEpochMs) || 0;
      const idleSec = ctx > 0 && lastMs > 0 ? Math.max(0, Math.floor((Date.now() - lastMs) / 1000)) : 0;
      let cacheStatus = 'fresh';
      if (prefs.showCacheWarnings !== false && ctx > 0 && lastMs > 0) {
        if (idleSec >= coldSec) cacheStatus = 'cold';
        else if (idleSec >= warnSec) cacheStatus = 'warning';
      }

      const gen = data.generation || {};
      const hasTps = Number.isFinite(gen.tps) && gen.tps > 0;
      const speedVal = hasTps ? gen.tps.toFixed(1) + ' ' + t.speedUnit : '— ' + t.speedUnit;
      const speedTier = !hasTps ? 'idle' : gen.tps >= 25 ? 'green' : gen.tps >= 10 ? 'yellow' : 'red';
      const sec = n => (Number.isFinite(n) ? n.toFixed(1) + 's' : '—');
      const timingVal = gen.ttft != null && gen.duration != null ? sec(gen.ttft) + '–' + sec(gen.duration) : sec(gen.ttft);

      const q = data.quota || {};
      const groups = Array.isArray(q.groups) ? q.groups : [];
      const modelText = String(data.modelText || data.model || '').toLowerCase();
      const match = re => groups.find(g => re.test(formatGroupTitle(g.displayName).toLowerCase()) || re.test(String(g.description || '').toLowerCase()));
      let activeGroup = null;
      if (/claude|opus|sonnet|haiku/.test(modelText)) activeGroup = match(/claude/);
      else if (/gpt|codex/.test(modelText)) activeGroup = match(/codex|gpt/) || match(/claude/);
      else activeGroup = match(/gemini/);
      activeGroup = activeGroup || groups[0] || null;
      const activeTitle = activeGroup ? formatGroupTitle(activeGroup.displayName) : '';

      const b5h = activeGroup?.buckets?.find(b => b.window === '5h');
      const bWk = activeGroup?.buckets?.find(b => b.window === 'weekly');
      const pill5h = b5h ? Math.round(b5h.remainingFraction * 100) + '%' : '--%';
      const pillWk = bWk ? Math.round(bWk.remainingFraction * 100) + '%' : '--%';

      return {
        t, ctx, maxCtx, cachedIn, usedPct, usedFrac, contextTone,
        segTurn0W: (turn0 * scale).toFixed(2) + '%',
        segReadW: (read * scale).toFixed(2) + '%',
        segThinkW: (think * scale).toFixed(2) + '%',
        segOutW: (write * scale).toFixed(2) + '%',
        turn0K: fmtTokens(turn0), readK: fmtTokens(read), thinkK: fmtTokens(think), writeK: fmtTokens(write),
        cacheHitPct, cacheStatus, idleSec,
        hasSpeed: prefs.showSpeed !== false,
        speedEffects: prefs.speedEffects !== false,
        speedVal, speedTier,
        speedMotion: data.isRunning ? 'active' : (hasTps ? 'recent' : 'idle'),
        timingVal, hasRequestMetrics: gen.requestIndex != null,
        pill5h, pillWk, groups, activeTitle,
        quotaIndicator: prefs.quotaIndicator === 'bar' ? 'bar' : 'ring',
        quotaStale: q.stale ? t.stale + ' ' + new Date(q.at).toLocaleTimeString([], { hour12: false }) : '',
      };
    }

    globalThis.__t3CapsuleUI = { DICT, fmtTokens, fmtReset, quotaColor, makeRingSvg, escapeHtml, formatGroupTitle, computeView };
  })();`;
}

export const CAPSULE_CSS = `
  :host { display: inline-flex; align-items: center; flex-shrink: 0; }
  #t3-capsule-strip {
    display: inline-flex; align-items: center; flex-shrink: 0; gap: 2px;
    font-size: 12.5px; line-height: 1; user-select: none; position: relative;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", "Microsoft YaHei UI", "PingFang SC", system-ui, sans-serif;
    color: var(--muted-foreground, #71717a);
  }
  .dk-grp { position: relative; display: inline-flex; align-items: center; }
  .dk-pill {
    display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 7px;
    border: 0; border-radius: 9999px; background: transparent; cursor: pointer;
    color: var(--muted-foreground, #71717a); font: inherit; white-space: nowrap;
    transition: background 0.12s ease, color 0.12s ease;
  }
  .dk-grp:hover .dk-pill, .dk-grp[data-pinned="true"] .dk-pill {
    background: var(--secondary, rgba(128, 128, 128, 0.14));
    color: var(--foreground, #18181b);
  }
  .dk-svg { width: 13px; height: 13px; flex-shrink: 0; opacity: 0.85; }
  .dk-val { font-weight: 500; font-variant-numeric: tabular-nums; }
  [data-context-tone="warning"] [data-k="pillCtx"] { color: #d4940a; }
  [data-context-tone="error"] [data-k="pillCtx"] { color: #e06c75; }
  .dk-sep { opacity: 0.45; }
  .dk-speed { display: inline-flex; align-items: center; gap: 4px; font-variant-numeric: tabular-nums; }
  .dk-speed[hidden] { display: none; }
  .dk-speed-dot { width: 5px; height: 5px; border-radius: 50%; background: currentColor; display: inline-block; flex-shrink: 0; }
  .dk-speed[data-effects="false"] .dk-speed-dot { display: none; }
  .dk-speed[data-tier="green"] { color: #16a34a; }
  .dk-speed[data-tier="yellow"] { color: #d97706; }
  .dk-speed[data-tier="red"] { color: #dc2626; }
  .dk-speed[data-tier="idle"] { color: var(--muted-foreground, #71717a); }
  .dk-speed[data-motion="active"] .dk-speed-dot { animation: t3-breathe 1.2s ease-in-out infinite; }
  @keyframes t3-breathe { 0%,100% { opacity: 1; transform: scale(1); } 50% { opacity: 0.35; transform: scale(0.75); } }
  .dk-pill-quota { gap: 9px; }
  .dk-q-pair { display: inline-flex; align-items: center; gap: 4px; }
  .dk-pop {
    display: none; position: absolute; bottom: calc(100% + 8px); left: 0; margin: 0;
    background: var(--card, #ffffff); color: var(--muted-foreground, #71717a);
    border: 1px solid var(--border, rgba(128, 128, 128, 0.22));
    border-radius: 10px; padding: 9px 11px; z-index: 999999; font-size: 13px; line-height: 1.35;
    box-shadow: 0 8px 28px rgba(0, 0, 0, 0.16), 0 1px 3px rgba(0, 0, 0, 0.08);
    backdrop-filter: blur(20px); pointer-events: none;
  }
  .dk-pop[popover] { position: fixed; inset: auto; margin: 0; }
  .dk-pop[popover]:not(:popover-open) { display: none; }
  .dk-grp:hover .dk-pop, .dk-grp[data-pinned="true"] .dk-pop { display: block; }
  .dk-grp[data-pinned="true"] .dk-pop { pointer-events: auto; }
  .dk-ctx-pop { width: 236px; }
  .dk-cache-bar {
    display: flex; align-items: center; justify-content: space-between; gap: 8px;
    padding-bottom: 6px; margin-bottom: 7px;
    border-bottom: 1px solid var(--border, rgba(128, 128, 128, 0.2));
  }
  .dk-cache-left { display: inline-flex; align-items: center; gap: 5px; font-weight: 500; color: var(--foreground, #18181b); }
  .dk-cache-left[data-status="warning"] { color: #d4940a; }
  .dk-cache-left[data-status="cold"] { color: #e06c75; text-decoration: line-through; opacity: 0.75; }
  .dk-summary-row { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; margin-bottom: 6px; }
  .dk-used-pct > strong { font-weight: 500; color: var(--foreground, #18181b); }
  .dk-used-frac { font-variant-numeric: tabular-nums; }
  .dk-track {
    width: 100%; height: 4px; background: rgba(142, 142, 147, 0.24); border-radius: 999px;
    display: flex; gap: 1.5px; overflow: hidden; margin-bottom: 8px;
  }
  .dk-seg { height: 100%; border-radius: 999px; transition: width 0.25s ease; }
  .dk-list { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 4px; }
  .dk-item-row { display: grid; grid-template-columns: auto minmax(0, 1fr); column-gap: 5px; align-items: stretch; }
  .dk-bar { width: 2.5px; border-radius: 99px; margin: 2px 0; }
  .dk-item-body { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
  .dk-item-label { font-size: 12.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dk-item-k { font-variant-numeric: tabular-nums; font-size: 12.5px; color: var(--foreground, #18181b); opacity: 0.85; }
  .dk-gen-row {
    margin-top: 8px; padding-top: 7px; border-top: 1px solid var(--border, rgba(128, 128, 128, 0.2));
    display: flex; justify-content: space-between; align-items: baseline; gap: 8px; font-variant-numeric: tabular-nums;
  }
  .dk-gen-row[hidden] { display: none; }
  .dk-gen-speed { font-weight: 500; color: var(--foreground, #18181b); }
  .dk-quota-pop { min-width: 210px; width: max-content; max-width: 300px; }
  .dk-q-group + .dk-q-group { margin-top: 9px; }
  .dk-q-title {
    display: inline-flex; align-items: center; gap: 5px; font-weight: 500; margin-bottom: 4px;
    color: var(--foreground, #18181b);
  }
  .dk-q-dot { width: 5px; height: 5px; border-radius: 50%; background: #4ea84e; display: inline-block; }
  .dk-q-row {
    display: grid; grid-template-columns: minmax(48px, auto) 34px auto minmax(44px, auto);
    align-items: center; column-gap: 8px; margin-bottom: 3px; font-variant-numeric: tabular-nums;
  }
  .dk-q-row:last-child { margin-bottom: 0; }
  .dk-q-pct { text-align: right; color: var(--foreground, #18181b); }
  .dk-q-meter { width: 42px; height: 4px; border-radius: 99px; background: rgba(142,142,147,0.24); overflow: hidden; display: inline-block; }
  .dk-q-meter > span { display: block; height: 100%; border-radius: inherit; }
  .dk-q-note { margin-top: 6px; font-size: 11.5px; opacity: 0.78; max-width: 220px; white-space: normal; }
`;

export const STRIP_HTML = `
  <div class="dk-grp" data-el="grpCtx">
    <button type="button" class="dk-pill" aria-expanded="false">
      <svg class="dk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5v14c0 1.66 4.03 3 9 3s9-1.34 9-3V5"/><path d="M3 12c0 1.66 4.03 3 9 3s9-1.34 9-3"/></svg>
      <span class="dk-val" data-k="pillCtx">0%</span>
      <span class="dk-speed" data-el="pillSpeed">
        <span class="dk-sep">·</span>
        <span class="dk-speed-dot" aria-hidden="true"></span>
        <span class="dk-val" data-k="pillSpeed">— tok/s</span>
      </span>
    </button>
    <div class="dk-pop dk-ctx-pop">
      <div class="dk-cache-bar">
        <div class="dk-cache-left" data-el="cacheLeft">
          <span data-i18n="cache">cache</span>
          <span data-k="valCacheHit">0%</span>
          <span data-el="cacheIcon"></span>
        </div>
        <span data-k="cacheAge"></span>
      </div>
      <div class="dk-summary-row">
        <div class="dk-used-pct"><strong data-k="usedPct">0%</strong> <span data-i18n="used">used</span></div>
        <div class="dk-used-frac" data-k="usedFrac">0 / --</div>
      </div>
      <div class="dk-track">
        <div class="dk-seg" data-el="segTurn0" style="width:0%;background:#d4940a"></div>
        <div class="dk-seg" data-el="segRead" style="width:0%;background:#388bfd"></div>
        <div class="dk-seg" data-el="segThink" style="width:0%;background:#00b386"></div>
        <div class="dk-seg" data-el="segOut" style="width:0%;background:#e86a24"></div>
      </div>
      <div class="dk-list">
        <div class="dk-item-row"><span class="dk-bar" style="background:#d4940a"></span><div class="dk-item-body"><span class="dk-item-label" data-i18n="turn0">turn0</span><span class="dk-item-k" data-k="turn0K">0</span></div></div>
        <div class="dk-item-row"><span class="dk-bar" style="background:#388bfd"></span><div class="dk-item-body"><span class="dk-item-label" data-i18n="read">read</span><span class="dk-item-k" data-k="readK">0</span></div></div>
        <div class="dk-item-row"><span class="dk-bar" style="background:#00b386"></span><div class="dk-item-body"><span class="dk-item-label" data-i18n="think">think</span><span class="dk-item-k" data-k="thinkK">0</span></div></div>
        <div class="dk-item-row"><span class="dk-bar" style="background:#e86a24"></span><div class="dk-item-body"><span class="dk-item-label" data-i18n="write">write</span><span class="dk-item-k" data-k="writeK">0</span></div></div>
      </div>
      <div class="dk-gen-row" data-el="genRow" hidden>
        <span data-k="genTiming">TTFT —</span>
        <span class="dk-gen-speed" data-k="genSpeed">— tok/s</span>
      </div>
    </div>
  </div>
  <div class="dk-grp" data-el="grpQuota">
    <button type="button" class="dk-pill dk-pill-quota" aria-expanded="false">
      <span class="dk-q-pair">
        <svg class="dk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>
        <span class="dk-val" data-k="pill5h">--%</span>
      </span>
      <span class="dk-q-pair">
        <svg class="dk-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
        <span class="dk-val" data-k="pillWk">--%</span>
      </span>
    </button>
    <div class="dk-pop dk-quota-pop" data-el="quotaPop"></div>
  </div>
`;

export function buildRuntimeBundle(ownerTs = Date.now()) {
  const pres = buildPresentationCode();
  const cssJson = JSON.stringify(CAPSULE_CSS);
  const htmlJson = JSON.stringify(STRIP_HTML);

  const code = `(() => {
    const OWNER = ${Number(ownerTs)};
    const VERSION = ${UI_VERSION};
    if (globalThis.__t3CapsuleDeck?.owner > OWNER) return 'superseded';
    ${pres}

    const CSS = ${cssJson};
    const HTML = ${htmlJson};
    const UUID_GLOBAL = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

    function extractThreadId() {
      const matches = (location.pathname + ' ' + location.hash).match(UUID_GLOBAL);
      return matches && matches.length ? matches[matches.length - 1] : '';
    }

    function isVisible(el) {
      if (!el || !el.isConnected) return false;
      if (typeof el.checkVisibility === 'function' && !el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }

    function findFooter() {
      for (const footer of document.querySelectorAll('[data-chat-composer-footer="true"]')) {
        if (!isVisible(footer)) continue;
        const controls = footer.querySelector('[data-chat-composer-controls="footer"]');
        if (controls) return { footer, controls, mode: 'footer' };
      }
      for (const resting of document.querySelectorAll('[data-chat-composer-resting-controls="true"]')) {
        if (resting.inert || resting.getAttribute('aria-hidden') === 'true') continue;
        if (!isVisible(resting)) continue;
        return { footer: resting, controls: resting, mode: 'resting' };
      }
      return null;
    }

    function readModelText(controls) {
      if (!controls) return '';
      const btn = controls.querySelector('button[class*="model-trigger"], button');
      return (btn?.textContent || '').replace(/\\s+/g, ' ').trim();
    }

    function readNativeLimits(anchor) {
      try {
        const fk = anchor && Object.keys(anchor).find(k => k.startsWith('__reactFiber$'));
        for (let f = fk && anchor[fk], d = 0; f && d < 50; f = f.return, d++) {
          const u = f.memoizedProps?.usage;
          if (u && (Array.isArray(u.providers) || Array.isArray(u.sources))) {
            const out = [];
            for (const p of u.providers || []) {
              if (p?.usageLimits?.windows?.length) {
                out.push({ label: p.displayName || p.driver || 'Provider', windows: p.usageLimits.windows });
              }
            }
            for (const s of u.sources || []) {
              for (const qa of s?.quotaAccounts || []) {
                if (qa?.windows?.length) out.push({ label: qa.label || s.label || 'Source', windows: qa.windows });
              }
            }
            if (out.length) return out;
          }
        }
      } catch {}
      return null;
    }

    function cacheIconHtml(status) {
      if (status === 'cold') return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#e06c75" stroke-width="2" stroke-linecap="round"><line x1="2.2" y1="2.2" x2="9.8" y2="9.8"/><line x1="9.8" y1="2.2" x2="2.2" y2="9.8"/></svg>';
      if (status === 'warning') return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="#d4940a" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="6" r="4.8"/><polyline points="6 3.5 6 6 7.8 7.2"/></svg>';
      return '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>';
    }

    function renderQuotaHtml(v, ui) {
      if (!v.groups.length) return '<div class="dk-q-note">' + ui.escapeHtml(v.t.noQuota) + '</div>';
      let html = '';
      const order = { '5h': 0, weekly: 1 };
      for (const g of v.groups) {
        const title = ui.formatGroupTitle(g.displayName);
        const isActive = v.activeTitle && title === v.activeTitle;
        html += '<div class="dk-q-group"><div class="dk-q-title">' + ui.escapeHtml(title) +
          (isActive ? '<span class="dk-q-dot" aria-hidden="true"></span>' : '') + '</div>';
        const sorted = [...(g.buckets || [])].sort((a, b) => (order[a.window] ?? 2) - (order[b.window] ?? 2));
        for (const b of sorted) {
          const label = b.window === '5h' ? v.t.fiveHours : b.window === 'weekly' ? v.t.weekly : b.displayName;
          const pct = Math.round((b.remainingFraction || 0) * 100);
          const color = ui.quotaColor(b.remainingFraction);
          const ind = v.quotaIndicator === 'bar'
            ? '<span class="dk-q-meter"><span style="width:' + pct + '%;background:' + color + '"></span></span>'
            : ui.makeRingSvg(b.remainingFraction, 16);
          const reset = ui.fmtReset(b.resetTime, v.t);
          html += '<div class="dk-q-row"><span>' + ui.escapeHtml(label) + '</span><span class="dk-q-pct">' + pct + '%</span>' + ind + '<span>' + ui.escapeHtml(reset) + '</span></div>';
        }
        html += '</div>';
      }
      if (v.quotaStale) html += '<div class="dk-q-note">' + ui.escapeHtml(v.quotaStale) + '</div>';
      return html;
    }

    function mountAndRender(payload) {
      const target = findFooter();
      if (!target) { unmount(); return false; }
      const { controls, mode } = target;
      let host = document.getElementById('t3-capsule-host');
      if (!host) {
        host = document.createElement('div');
        host.id = 't3-capsule-host';
        host.setAttribute('translate', 'no');
        const shadow = host.attachShadow({ mode: 'open' });
        const style = document.createElement('style');
        style.textContent = CSS;
        const strip = document.createElement('div');
        strip.id = 't3-capsule-strip';
        strip.innerHTML = HTML;
        shadow.append(style, strip);
        wireInteractions(shadow, strip);
      }
      if (mode === 'resting') {
        if (host.parentElement !== controls || controls.lastElementChild !== host) {
          controls.appendChild(host);
        }
      } else if (host.parentElement !== controls.parentElement || host.previousElementSibling !== controls) {
        controls.insertAdjacentElement('afterend', host);
      }
      if (!payload) return true;

      const ui = globalThis.__t3CapsuleUI;
      const v = ui.computeView(payload);
      const strip = host.shadowRoot.getElementById('t3-capsule-strip');
      strip.dataset.contextTone = v.contextTone;

      const setText = (sel, text) => {
        const el = strip.querySelector(sel);
        if (el && el.textContent !== text) el.textContent = text;
      };
      setText('[data-k="pillCtx"]', v.usedPct);
      setText('[data-k="pillSpeed"]', v.speedVal);
      setText('[data-k="valCacheHit"]', v.cacheHitPct + '%');
      setText('[data-k="usedPct"]', v.usedPct);
      setText('[data-k="usedFrac"]', v.usedFrac);
      setText('[data-k="turn0K"]', v.turn0K);
      setText('[data-k="readK"]', v.readK);
      setText('[data-k="thinkK"]', v.thinkK);
      setText('[data-k="writeK"]', v.writeK);
      setText('[data-k="genTiming"]', v.t.ttft + ' ' + v.timingVal);
      setText('[data-k="genSpeed"]', v.speedVal);
      setText('[data-k="pill5h"]', v.pill5h);
      setText('[data-k="pillWk"]', v.pillWk);

      for (const node of strip.querySelectorAll('[data-i18n]')) {
        const val = v.t[node.dataset.i18n];
        if (val && node.textContent !== val) node.textContent = val;
      }

      const speedEl = strip.querySelector('[data-el="pillSpeed"]');
      if (speedEl) {
        speedEl.hidden = !v.hasSpeed;
        speedEl.dataset.tier = v.speedTier;
        speedEl.dataset.motion = v.speedMotion;
        speedEl.dataset.effects = v.speedEffects ? 'true' : 'false';
      }

      const cacheLeft = strip.querySelector('[data-el="cacheLeft"]');
      if (cacheLeft) cacheLeft.dataset.status = v.cacheStatus;
      const cacheIcon = strip.querySelector('[data-el="cacheIcon"]');
      const iconHtml = cacheIconHtml(v.cacheStatus);
      if (cacheIcon && cacheIcon.innerHTML !== iconHtml) cacheIcon.innerHTML = iconHtml;

      const setW = (sel, w) => { const el = strip.querySelector(sel); if (el) el.style.width = w; };
      setW('[data-el="segTurn0"]', v.segTurn0W);
      setW('[data-el="segRead"]', v.segReadW);
      setW('[data-el="segThink"]', v.segThinkW);
      setW('[data-el="segOut"]', v.segOutW);

      const genRow = strip.querySelector('[data-el="genRow"]');
      if (genRow) genRow.hidden = !v.hasRequestMetrics;

      const quotaPop = strip.querySelector('[data-el="quotaPop"]');
      const qHtml = renderQuotaHtml(v, ui);
      if (quotaPop && quotaPop.innerHTML !== qHtml) quotaPop.innerHTML = qHtml;

      strip._layoutPopovers?.();
      return true;
    }

    function wireInteractions(shadow, strip) {
      const groups = [...strip.querySelectorAll('.dk-grp')];
      const overlays = groups.map(g => g.querySelector('.dk-pop')).filter(Boolean);
      const useTopLayer = overlays.length > 0 && overlays.every(p => typeof p.showPopover === 'function');
      if (useTopLayer) for (const p of overlays) p.popover = 'manual';

      let pinned = null;
      const closePinned = () => {
        if (!pinned) return;
        pinned.removeAttribute('data-pinned');
        pinned.querySelector('.dk-pill')?.setAttribute('aria-expanded', 'false');
        const pop = pinned.querySelector('.dk-pop');
        if (useTopLayer && pop?.matches(':popover-open')) pop.hidePopover();
        pinned = null;
      };

      const layout = (strip._layoutPopovers = (grp = pinned || strip.querySelector('.dk-grp:hover')) => {
        const pop = grp?.querySelector('.dk-pop') || null;
        if (useTopLayer) {
          for (const ov of overlays) if (ov !== pop && ov.matches(':popover-open')) ov.hidePopover();
        }
        if (!pop) return;
        if (useTopLayer && !pop.matches(':popover-open')) pop.showPopover();
        const pillRect = grp.querySelector('.dk-pill').getBoundingClientRect();
        const popRect = pop.getBoundingClientRect();
        const left = Math.max(8, Math.min(window.innerWidth - popRect.width - 8, pillRect.left));
        if (useTopLayer) {
          pop.style.left = left + 'px';
          pop.style.top = Math.max(8, pillRect.top - popRect.height - 8) + 'px';
          pop.style.bottom = 'auto';
        } else {
          pop.style.left = (left - pillRect.left) + 'px';
        }
      });

      for (const grp of groups) {
        const btn = grp.querySelector('.dk-pill');
        grp.addEventListener('mouseenter', () => layout(grp));
        grp.addEventListener('mouseleave', () => layout());
        btn.addEventListener('click', e => {
          e.stopPropagation();
          const wasPinned = pinned === grp;
          closePinned();
          if (!wasPinned) {
            pinned = grp;
            grp.setAttribute('data-pinned', 'true');
            btn.setAttribute('aria-expanded', 'true');
            layout(grp);
          }
        });
      }

      const onDocClick = e => {
        if (pinned && !shadow.contains(e.composedPath()[0])) closePinned();
      };
      const onKeyDown = e => { if (e.key === 'Escape') closePinned(); };
      document.addEventListener('click', onDocClick);
      document.addEventListener('keydown', onKeyDown);
      strip._cleanup = () => {
        closePinned();
        document.removeEventListener('click', onDocClick);
        document.removeEventListener('keydown', onKeyDown);
      };
    }

    function unmount() {
      const host = document.getElementById('t3-capsule-host');
      host?.shadowRoot?.getElementById('t3-capsule-strip')?._cleanup?.();
      host?.remove();
    }

    globalThis.__t3CapsuleDeck?.dispose?.();
    let lastPayload = null;
    const obs = new MutationObserver(() => {
      if (!lastPayload) return;
      const t = findFooter();
      if (!t) return;
      const h = document.getElementById('t3-capsule-host');
      const mountedOk = h && (t.mode === 'resting'
        ? (h.parentElement === t.controls && t.controls.lastElementChild === h)
        : (h.parentElement === t.controls.parentElement && h.previousElementSibling === t.controls));
      if (!mountedOk) mountAndRender(lastPayload);
    });
    if (document.body) {
      obs.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class', 'inert', 'aria-hidden'],
      });
    }

    globalThis.__t3CapsuleDeck = {
      owner: OWNER,
      version: VERSION,
      readState() {
        const target = findFooter();
        return {
          owner: OWNER,
          version: VERSION,
          pathname: location.pathname,
          threadId: extractThreadId(),
          hasFooter: Boolean(target),
          modelText: readModelText(target?.controls),
          nativeLimits: readNativeLimits(target?.footer),
        };
      },
      apply(payload) {
        lastPayload = payload;
        return mountAndRender(payload);
      },
      dispose() {
        obs.disconnect();
        unmount();
        if (globalThis.__t3CapsuleDeck?.owner === OWNER) delete globalThis.__t3CapsuleDeck;
      },
    };
    return true;
  })();`;

  return { code, version: UI_VERSION };
}

/** Generates a self-contained HTML preview snippet (showing both Light/Dark & both popovers). */
export function renderPreviewHtml(sampleData) {
  const pres = buildPresentationCode();
  const payload = JSON.stringify(sampleData);
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; }
  body { margin: 0; font-family: var(--font-sans, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif); color: var(--foreground); }
  .wrap { display: flex; flex-direction: column; gap: 14px; width: 100%; }
  .pop-stage { display: flex; flex-wrap: wrap; gap: 12px; align-items: flex-end; justify-content: flex-end; }
  .composer-mock {
    border: 1px solid var(--border); background: var(--card); border-radius: var(--radius, 12px);
    padding: 16px; display: flex; flex-direction: column; gap: 10px;
  }
  .prompt-placeholder { color: var(--muted-foreground); font-size: 13px; }
  .footer-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .footer-right { display: flex; align-items: center; gap: 6px; margin-left: auto; flex-wrap: wrap; }
  .model-pill {
    display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 10px;
    border-radius: 9999px; background: var(--secondary); color: var(--foreground);
    font-size: 12.5px; font-weight: 500;
  }
  .send-btn {
    width: 28px; height: 28px; border-radius: 9999px; background: var(--primary); color: var(--primary-foreground);
    display: inline-flex; align-items: center; justify-content: center; font-size: 13px; font-weight: 600;
  }
  ${CAPSULE_CSS}
  .dk-pop.static-pop {
    display: block; position: relative; bottom: auto; left: auto; pointer-events: auto;
    border-radius: var(--radius, 10px); padding: 12px 14px;
  }
</style>
</head>
<body>
<div class="wrap">
  <div class="pop-stage" id="stage">
    <div id="popCtxHost"></div>
    <div id="popQuotaHost"></div>
  </div>
  <div class="composer-mock">
    <div class="prompt-placeholder">Ask anything, @ to mention, / for commands...</div>
    <div class="footer-bar">
      <div class="footer-right">
        <div class="model-pill" id="modelBadge"></div>
        <div id="t3-capsule-strip"></div>
        <div class="send-btn">↑</div>
      </div>
    </div>
  </div>
</div>
<script>
  ${pres}
  const data = ${payload};
  const ui = globalThis.__t3CapsuleUI;
  const v = ui.computeView(data);
  document.getElementById('modelBadge').textContent = (data.modelText || data.model || 'Orchestrator') + ' ▾';
  const strip = document.getElementById('t3-capsule-strip');
  strip.innerHTML = ${JSON.stringify(STRIP_HTML)};
  strip.dataset.contextTone = v.contextTone;
  const setText = (root, sel, text) => { const el = root.querySelector(sel); if (el) el.textContent = text; };
  setText(strip, '[data-k="pillCtx"]', v.usedPct);
  setText(strip, '[data-k="pillSpeed"]', v.speedVal);
  setText(strip, '[data-k="pill5h"]', v.pill5h);
  setText(strip, '[data-k="pillWk"]', v.pillWk);
  const sp = strip.querySelector('[data-el="pillSpeed"]');
  sp.dataset.tier = v.speedTier; sp.dataset.motion = 'recent'; sp.dataset.effects = 'true';

  // Clone popovers into static stage so both are visible simultaneously in preview
  const ctxPop = strip.querySelector('.dk-ctx-pop');
  ctxPop.classList.add('static-pop');
  setText(ctxPop, '[data-k="valCacheHit"]', v.cacheHitPct + '%');
  setText(ctxPop, '[data-k="usedPct"]', v.usedPct);
  setText(ctxPop, '[data-k="usedFrac"]', v.usedFrac);
  setText(ctxPop, '[data-k="turn0K"]', v.turn0K);
  setText(ctxPop, '[data-k="readK"]', v.readK);
  setText(ctxPop, '[data-k="thinkK"]', v.thinkK);
  setText(ctxPop, '[data-k="writeK"]', v.writeK);
  setText(ctxPop, '[data-k="genTiming"]', v.t.ttft + ' ' + v.timingVal);
  setText(ctxPop, '[data-k="genSpeed"]', v.speedVal);
  ctxPop.querySelector('[data-el="genRow"]').hidden = !v.hasRequestMetrics;
  ctxPop.querySelector('[data-el="cacheIcon"]').innerHTML = '<svg width="10" height="10" viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="2 6.5 4.8 9.2 10 3"/></svg>';
  ctxPop.querySelector('[data-el="segTurn0"]').style.width = v.segTurn0W;
  ctxPop.querySelector('[data-el="segRead"]').style.width = v.segReadW;
  ctxPop.querySelector('[data-el="segThink"]').style.width = v.segThinkW;
  ctxPop.querySelector('[data-el="segOut"]').style.width = v.segOutW;
  document.getElementById('popCtxHost').appendChild(ctxPop);

  const qPop = strip.querySelector('.dk-quota-pop');
  qPop.classList.add('static-pop');
  let qHtml = '';
  const qOrder = { '5h': 0, weekly: 1 };
  for (const g of v.groups) {
    const title = ui.formatGroupTitle(g.displayName);
    qHtml += '<div class="dk-q-group"><div class="dk-q-title">' + ui.escapeHtml(title) +
      (title === v.activeTitle ? '<span class="dk-q-dot"></span>' : '') + '</div>';
    const sorted = [...(g.buckets || [])].sort((a, b) => (qOrder[a.window] ?? 2) - (qOrder[b.window] ?? 2));
    for (const b of sorted) {
      const label = b.window === '5h' ? v.t.fiveHours : v.t.weekly;
      const pct = Math.round((b.remainingFraction || 0) * 100);
      qHtml += '<div class="dk-q-row"><span>' + label + '</span><span class="dk-q-pct">' + pct + '%</span>' + ui.makeRingSvg(b.remainingFraction, 16) + '<span>' + ui.fmtReset(b.resetTime, v.t) + '</span></div>';
    }
    qHtml += '</div>';
  }
  qPop.innerHTML = qHtml;
  document.getElementById('popQuotaHost').appendChild(qPop);
</script>
</body>
</html>`;
}
