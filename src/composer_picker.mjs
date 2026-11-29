export const COMPOSER_PICKER_CSS = `
  .dk-mp-wrap { position: relative; display: inline-flex; align-items: center; flex: 0 1 auto; min-width: 0; }
  .dk-mp-wrap[hidden] { display: none !important; }
  .dk-pill.dk-mp-pill {
    gap: 5px; max-width: 210px;
    background: color-mix(in srgb, var(--secondary, rgba(142,142,147,.12)) 78%, transparent);
    border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.22)) 65%, transparent);
  }
  .dk-pill.dk-mp-pill:hover, .dk-mp-pill[data-open="true"] {
    background: var(--secondary, rgba(142,142,147,.2));
    color: var(--foreground, #ebebeb);
  }
  .dk-mp-dot { width: 6px; height: 6px; border-radius: 50%; flex: none; }
  .dk-mp-dot[hidden] { display: none; }
  .dk-mp-text { display: inline-flex; align-items: baseline; gap: 4px; min-width: 0; overflow: hidden; white-space: nowrap; }
  .dk-mp-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: 500; }
  .dk-mp-effort { opacity: .66; font-size: 11px; flex: none; }
  .dk-mp-effort[hidden] { display: none; }
  .dk-mp-acct {
    font-size: 10px; padding: 0 4px; border-radius: 4px; flex: none;
    background: color-mix(in srgb, var(--primary, #8b5cf6) 18%, transparent);
    color: var(--foreground, #ebebeb); opacity: .82;
  }
  .dk-mp-acct[hidden] { display: none; }
  .dk-mp-down { flex: none; opacity: .6; transition: transform .15s ease; }
  .dk-mp-pill[aria-expanded="true"] .dk-mp-down { transform: rotate(180deg); }

  .dk-model-options {
    position: fixed; inset: auto; margin: 0;
    width: 308px; max-width: calc(100vw - 16px); max-height: 460px;
    padding: 8px; border-radius: var(--radius, 12px);
    background: var(--popover, var(--card, #1c1c1e));
    color: var(--popover-foreground, var(--foreground, #ebebeb));
    border: 1px solid var(--border, rgba(142,142,147,.25));
    box-shadow: 0 12px 34px rgba(0,0,0,.38);
    backdrop-filter: blur(14px);
    display: flex; flex-direction: column; gap: 6px;
    font: 500 12px/1.35 var(--font-sans, system-ui, sans-serif);
    box-sizing: border-box; z-index: 2147483645;
  }
  .dk-model-options:not(:popover-open) { display: none; }
  .dk-mp-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; padding: 0 2px 2px; }
  .dk-mp-title { font-size: 11px; font-weight: 600; color: var(--muted-foreground, #8e8e93); text-transform: uppercase; letter-spacing: .04em; }
  .dk-mp-head-btns { display: inline-flex; align-items: center; gap: 4px; }
  .dk-mp-icon-btn {
    border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.24)) 70%, transparent);
    background: transparent; color: var(--muted-foreground, #8e8e93);
    border-radius: 6px; padding: 2px 6px; font-size: 10.5px; cursor: pointer;
  }
  .dk-mp-icon-btn:hover { background: var(--secondary, rgba(142,142,147,.15)); color: var(--foreground, #ebebeb); }
  .dk-mp-accounts { display: flex; flex-wrap: nowrap; overflow-x: auto; gap: 4px; padding-bottom: 2px; scrollbar-width: none; }
  .dk-mp-accounts::-webkit-scrollbar { display: none; }
  .dk-mp-accounts[hidden] { display: none; }
  .dk-mp-acct-btn {
    border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.22)) 70%, transparent);
    background: transparent; color: var(--muted-foreground, #8e8e93);
    border-radius: 6px; padding: 3px 7px; font-size: 11px; font-weight: 500;
    white-space: nowrap; cursor: pointer; display: inline-flex; align-items: center; gap: 4px;
  }
  .dk-mp-acct-btn:hover { background: var(--secondary, rgba(142,142,147,.14)); color: var(--foreground, #ebebeb); }
  .dk-mp-acct-btn.is-active {
    background: color-mix(in srgb, var(--primary, #8b5cf6) 20%, transparent);
    border-color: color-mix(in srgb, var(--primary, #8b5cf6) 55%, transparent);
    color: var(--foreground, #ebebeb);
  }
  .dk-mp-acct-cd { color: #ef4444; font-size: 10px; }

  .dk-model-list { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; max-height: 230px; padding-right: 2px; }
  .dk-model-row {
    width: 100%; border: 0; border-radius: 7px; padding: 5px 8px;
    background: transparent; color: inherit; cursor: pointer;
    display: flex; align-items: center; gap: 7px; text-align: left; font: inherit;
  }
  .dk-model-row:hover { background: color-mix(in srgb, var(--foreground, #fff) 7%, transparent); }
  .dk-model-row.is-active { background: color-mix(in srgb, var(--primary, #8b5cf6) 18%, transparent); }
  .dk-model-row-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; }
  .dk-model-row-tag {
    font-size: 10px; padding: 1px 5px; border-radius: 4px; flex: none;
    background: color-mix(in srgb, var(--foreground, #fff) 8%, transparent);
    color: var(--muted-foreground, #8e8e93);
  }
  .dk-model-row-tag[hidden] { display: none; }
  .dk-model-row-check { width: 13px; height: 13px; flex: none; color: var(--primary, #8b5cf6); opacity: 0; }
  .dk-model-row.is-active .dk-model-row-check { opacity: 1; }
  .dk-model-empty { padding: 10px 8px; text-align: center; font-size: 11px; color: var(--muted-foreground, #8e8e93); }
  .dk-mp-flags { display: flex; flex-wrap: wrap; gap: 4px; padding: 2px 0; }
  .dk-mp-flags[hidden] { display: none; }
  .dk-mp-flag {
    border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.25)) 75%, transparent);
    background: transparent; color: var(--muted-foreground, #8e8e93);
    border-radius: 999px; padding: 2px 8px; font-size: 11px; cursor: pointer;
  }
  .dk-mp-flag.is-on {
    background: color-mix(in srgb, var(--primary, #8b5cf6) 20%, transparent);
    border-color: color-mix(in srgb, var(--primary, #8b5cf6) 55%, transparent);
    color: var(--foreground, #ebebeb);
  }
  .dk-mp-tiers-inline { display: flex; flex-wrap: wrap; gap: 4px; padding: 4px 2px 2px; border-top: 1px solid var(--border, rgba(142,142,147,.16)); }
  .dk-mp-tiers-inline[hidden] { display: none; }
  .dk-mp-tier-btn {
    flex: 1 0 auto; border: 1px solid color-mix(in srgb, var(--border, rgba(142,142,147,.22)) 75%, transparent);
    background: transparent; color: var(--muted-foreground, #8e8e93);
    border-radius: 6px; padding: 4px 7px; font-size: 11px; cursor: pointer; text-align: center;
  }
  .dk-mp-tier-btn:hover { background: var(--secondary, rgba(142,142,147,.12)); color: var(--foreground, #ebebeb); }
  .dk-mp-tier-btn.is-active {
    background: color-mix(in srgb, var(--primary, #8b5cf6) 24%, transparent);
    border-color: color-mix(in srgb, var(--primary, #8b5cf6) 65%, transparent);
    color: var(--foreground, #ebebeb); font-weight: 600;
  }
  .dk-mp-orch-row { display: flex; gap: 4px; padding-top: 2px; }
  .dk-mp-orch-row[hidden] { display: none; }
`;

export const NATIVE_MODEL_BUBBLE_CSS = `
  [data-t3-composer-picker="enhanced"] button[data-t3-native-model-trigger="true"] {
    position: absolute !important; width: 0 !important; min-width: 0 !important; max-width: 0 !important;
    height: 0 !important; overflow: hidden !important; padding: 0 !important; margin: 0 !important;
    border: 0 !important; opacity: 0 !important; pointer-events: none !important;
  }
  [data-t3-hide-tags="true"] [data-chat-provider-model-picker-icon] span[aria-hidden="true"] {
    display: none !important;
  }
`;

/**
 * Browser-serializable T3 composer model picker factory.
 * Integrates seamlessly with T3 Code's multi-instance catalog & onProviderModelSelect,
 * while reusing mountEffortBar and mountOrchestratorSwitch from effort_bar.mjs.
 */
export function createT3ComposerPicker(deps) {
  const {
    effortEffects,
    motionThemes,
    mountEffortBar,
    mountOrchestratorSwitch,
    escapeHtml,
  } = deps;

  const SVG_CHECK = '<svg class="dk-model-row-check" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M382-240 154-468l57-57 171 171 367-367 57 57-424 424Z"/></svg>';
  const SVG_DOWN = '<svg class="dk-mp-down" width="12" height="12" viewBox="0 -960 960 960" fill="currentColor" aria-hidden="true"><path d="M480-357.85L253.85-584L296-626.15l184,184l184-184L706.15-584L480-357.85Z"/></svg>';

  function isOrchestratorSlug(slug = '') {
    return /orchestrator/i.test(String(slug));
  }

  function findReasoningDescriptor(model) {
    const desc = model?.effortDescriptor || null;
    if (desc && Array.isArray(desc.options) && desc.options.length > 0) return desc;
    if (Array.isArray(model?.effortOptions) && model.effortOptions.length > 0) {
      return { id: model.effortOptionId || 'thought_level', options: model.effortOptions };
    }
    return null;
  }

  function isDefaultOption(desc, val) {
    if (!desc?.options?.length || !val) return false;
    const explicit = desc.options.find(o => o.isDefault);
    if (explicit) return explicit.id === val;
    return val === 'medium' || desc.options[0]?.id === val;
  }

  function formatEffortLabel(id = '') {
    const k = String(id || '').toLowerCase();
    const map = { off: 'Off', low: 'Low', medium: 'Med', high: 'High', xhigh: 'Extra', extra: 'Extra', max: 'Max', auto: 'Auto', ultrathink: 'Ultra' };
    return map[k] || id;
  }

  function createPickerHost(wrap, handlers) {
    const effects = effortEffects();
    const mt = motionThemes();

    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'dk-pill dk-mp-pill';
    pill.dataset.el = 'modelPicker';
    pill.setAttribute('aria-haspopup', 'dialog');
    pill.setAttribute('aria-expanded', 'false');
    pill.innerHTML =
      '<span class="dk-mp-dot" data-mp="dot"></span>' +
      '<span class="dk-mp-text">' +
        '<span class="dk-mp-name" data-mp="name">Model</span>' +
        '<span class="dk-mp-effort" data-mp="effort" hidden></span>' +
        '<span class="dk-mp-acct" data-mp="acct" hidden></span>' +
      '</span>' +
      SVG_DOWN;

    const panel = document.createElement('div');
    panel.className = 'dk-model-options';
    panel.popover = 'auto';
    panel.setAttribute('role', 'dialog');

    const head = document.createElement('div');
    head.className = 'dk-mp-head';
    head.innerHTML =
      '<span class="dk-mp-title" data-mp="title">Models</span>' +
      '<span class="dk-mp-head-btns">' +
        '<button type="button" class="dk-mp-icon-btn" data-mp-act="native"></button>' +
      '</span>';

    const accountsRow = document.createElement('div');
    accountsRow.className = 'dk-mp-accounts';
    const listEl = document.createElement('div');
    listEl.className = 'dk-model-list';
    const flagsEl = document.createElement('div');
    flagsEl.className = 'dk-mp-flags';
    flagsEl.hidden = true;
    const tiersEl = document.createElement('div');
    tiersEl.className = 'dk-mp-tiers-inline';
    tiersEl.hidden = true;

    let currentState = null;
    let activeInstanceId = '';
    let hoveredModel = null;
    let lastNonOrchSlugByInst = new Map();
    let effortBar = null;
    let orchControl = null;

    const currentOptionsMap = (modelSelection) => {
      const map = new Map();
      for (const opt of modelSelection?.options || []) {
        if (opt?.id) map.set(opt.id, opt.value);
      }
      return map;
    };

    const serializeOptions = (map) => [...map.entries()].map(([id, value]) => ({ id, value }));

    const commitModel = (instanceId, slug, optPatch = null) => {
      const curSel = currentState?.modelSelection;
      const sameInst = !curSel?.instanceId || curSel.instanceId === instanceId;
      const optMap = sameInst ? currentOptionsMap(curSel) : new Map();
      if (optPatch && typeof optPatch === 'object') {
        for (const [k, v] of Object.entries(optPatch)) {
          if (v === undefined || v === null) optMap.delete(k);
          else optMap.set(k, v);
        }
      }
      const nextOpts = serializeOptions(optMap);
      handlers.onSelectModel(instanceId, slug, nextOpts.length ? nextOpts : null);
    };

    const getVisibleModels = (inst, prefs) => {
      const all = Array.isArray(inst?.models) ? inst.models : [];
      if (!prefs?.customizeModelList || !Array.isArray(prefs?.hiddenModels) || !prefs.hiddenModels.length) {
        return all;
      }
      const hiddenSet = new Set(prefs.hiddenModels.map(s => String(s).toLowerCase()));
      const activeSlug = currentState?.modelSelection?.model || '';
      const filtered = all.filter(m =>
        !hiddenSet.has(String(m.slug).toLowerCase()) &&
        !hiddenSet.has(String(m.name).toLowerCase()) ||
        m.slug === activeSlug
      );
      return filtered.length ? filtered : all;
    };

    const activeInstance = () => {
      const instances = currentState?.catalog?.instances || [];
      if (!instances.length) return null;
      return instances.find(i => i.id === activeInstanceId) ||
        instances.find(i => i.id === currentState?.modelSelection?.instanceId) ||
        instances[0];
    };

    const findSelectedModelObj = (inst) => {
      if (!inst?.models?.length) return null;
      const slug = currentState?.modelSelection?.model;
      return inst.models.find(m => m.slug === slug) || inst.models[0];
    };

    const applyOrchToggle = () => {
      const inst = activeInstance();
      if (!inst) return;
      const orchModels = inst.models.filter(m => isOrchestratorSlug(m.slug));
      if (!orchModels.length) return;
      const curModel = findSelectedModelObj(inst);
      const isOrch = isOrchestratorSlug(curModel?.slug);
      if (isOrch) {
        const backSlug = lastNonOrchSlugByInst.get(inst.id) ||
          inst.models.find(m => !isOrchestratorSlug(m.slug) && m.isDefault)?.slug ||
          inst.models.find(m => !isOrchestratorSlug(m.slug))?.slug;
        if (backSlug) commitModel(inst.id, backSlug);
      } else {
        if (curModel?.slug) lastNonOrchSlugByInst.set(inst.id, curModel.slug);
        const preferred = orchModels.find(m => /neon/i.test(m.slug)) || orchModels[0];
        commitModel(inst.id, preferred.slug);
      }
    };

    orchControl = mountOrchestratorSwitch(
      applyOrchToggle,
      (x, y, target, tab = 'orch') => effortBar?.openSettings?.(x, y, target, tab)
    );
    effortBar = mountEffortBar(effortLabel => {
      const inst = activeInstance();
      const targetModel = hoveredModel || findSelectedModelObj(inst);
      const desc = findReasoningDescriptor(targetModel);
      if (!inst || !targetModel || !desc) return;
      const opt = desc.options.find(o => o.label === effortLabel || o.id === effortLabel);
      if (!opt) return;
      commitModel(inst.id, targetModel.slug, { [desc.id]: opt.id });
    });

    panel.append(head, accountsRow, listEl, orchControl.element, effortBar.element, tiersEl, flagsEl);
    wrap.append(pill, panel);
    pill.popoverTargetElement = panel;

    const renderPopup = () => {
      if (!currentState) return;
      const prefs = currentState.prefs || {};
      const lang = prefs.settingsLanguage || prefs.language || 'en';
      const isZhTw = lang === 'zh-TW';
      const isZh = lang.startsWith('zh');
      const titleEl = head.querySelector('[data-mp="title"]');
      const nativeBtn = head.querySelector('[data-mp-act="native"]');
      if (titleEl) titleEl.textContent = isZhTw ? '選擇模型' : isZh ? '选择模型' : 'Models';
      if (nativeBtn) nativeBtn.textContent = isZhTw ? '退回原生' : isZh ? '退回原生' : 'Native';

      const instances = currentState.catalog?.instances || [];
      const inst = activeInstance();
      if (inst) activeInstanceId = inst.id;

      // Exhaustion map for cooldown warning badges
      const cooldownByInst = new Set((currentState.exhaustions || []).map(e => e.instanceId));
      accountsRow.hidden = instances.length <= 1;
      accountsRow.innerHTML = '';
      for (const item of instances) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'dk-mp-acct-btn' + (item.id === inst?.id ? ' is-active' : '');
        const lbl = escapeHtml(item.displayName || item.id);
        const cd = cooldownByInst.has(item.id) ? '<span class="dk-mp-acct-cd" title="Quota cooldown">⏳</span>' : '';
        btn.innerHTML = `<span>${lbl}</span>${cd}`;
        btn.onclick = () => {
          activeInstanceId = item.id;
          const target = item.models.find(m => m.slug === currentState?.modelSelection?.model) ||
            item.models.find(m => m.isDefault) || item.models[0];
          if (target) commitModel(item.id, target.slug);
          renderPopup();
        };
        accountsRow.appendChild(btn);
      }

      const curSelModel = currentState.modelSelection?.model || '';
      const curSelInst = currentState.modelSelection?.instanceId || '';
      const visible = getVisibleModels(inst, prefs);
      const orchModels = visible.filter(m => isOrchestratorSlug(m.slug));
      const nonOrch = visible.filter(m => !isOrchestratorSlug(m.slug));
      const curModel = findSelectedModelObj(inst);
      const isOrchActive = Boolean(curModel && isOrchestratorSlug(curModel.slug));
      if (curModel && !isOrchActive) lastNonOrchSlugByInst.set(inst.id, curModel.slug);

      // Remember current selection options
      const optMap = currentOptionsMap(currentState.modelSelection);

      listEl.innerHTML = '';
      const renderModels = prefs.orchestratorMode === 'custom3d' || prefs.orchestratorMode === 'dock'
        ? (nonOrch.length ? nonOrch : visible)
        : visible;
      if (!renderModels.length) {
        listEl.innerHTML = `<div class="dk-model-empty">${isZh ? '无可用模型' : 'No models available'}</div>`;
      } else {
        for (const m of renderModels) {
          const isActive = curSelInst === inst.id && curSelModel === m.slug;
          const row = document.createElement('button');
          row.type = 'button';
          row.className = 'dk-model-row' + (isActive ? ' is-active' : '');
          const dotColor = prefs.showModelDots !== false ? mt.dotColorFor(m.name || m.slug) : '';
          const dotHtml = dotColor ? `<span class="dk-mp-dot" style="background:${dotColor}"></span>` : '';
          const tagText = m.isLegacy ? 'Legacy' : isOrchestratorSlug(m.slug) ? 'Orch' : '';
          const tagHidden = prefs.hideModelTags || !tagText ? ' hidden' : '';
          row.innerHTML =
            dotHtml +
            `<span class="dk-model-row-name">${escapeHtml(m.name || m.slug)}</span>` +
            `<span class="dk-model-row-tag"${tagHidden}>${escapeHtml(tagText)}</span>` +
            SVG_CHECK;
          row.onmouseenter = () => { hoveredModel = m; syncEffort(m); };
          row.onclick = () => {
            hoveredModel = m;
            commitModel(inst.id, m.slug);
          };
          listEl.appendChild(row);
        }
      }

      // Orchestrator Switch parity when account offers Orchestrator variants
      const hasOrch = orchModels.length > 0;
      orchControl.setState({
        visible: hasOrch,
        disabled: false,
        ariaDisabled: false,
        checked: isOrchActive,
        modelName: (isOrchActive ? curModel?.name : orchModels[0]?.name) || 'Orchestrator',
      });

      const syncEffort = (target) => {
        const desc = findReasoningDescriptor(target);
        const showBar = prefs.showEffortBar !== false && Boolean(desc);
        effortBar.element.hidden = !showBar;
        const rawCurVal = (target?.slug === curSelModel ? optMap.get(desc?.id) : null) || desc?.currentValue ||
          desc?.options?.find(o => o.isDefault)?.id || desc?.options?.[0]?.id || '';
        const matchedOpt = desc?.options?.find(o => o.id === rawCurVal) || desc?.options?.[0];
        if (showBar && desc) {
          effortBar.refresh(
            {
              name: target.name || target.slug,
              items: desc.options.map(o => ({ label: o.label || o.id, tier: formatEffortLabel(o.id) })),
            },
            matchedOpt?.label || matchedOpt?.id || '',
            null,
            isZhTw ? '思考強度' : isZh ? '思考强度' : 'Reasoning effort',
            handlers.getEffortSettingsLabels?.(lang) || null
          );
          tiersEl.hidden = true;
        } else if (desc && prefs.showEffortBar === false) {
          tiersEl.hidden = false;
          tiersEl.innerHTML = '';
          for (const opt of desc.options) {
            const tb = document.createElement('button');
            tb.type = 'button';
            tb.className = 'dk-mp-tier-btn' + (opt.id === rawCurVal ? ' is-active' : '');
            tb.textContent = formatEffortLabel(opt.id);
            tb.onclick = () => commitModel(inst.id, target.slug, { [desc.id]: opt.id });
            tiersEl.appendChild(tb);
          }
        } else {
          tiersEl.hidden = true;
        }
      };

      syncEffort(hoveredModel && visible.some(x => x.slug === hoveredModel.slug) ? hoveredModel : curModel);

      // Boolean flags (e.g. Claude Fast Mode / Ultracode)
      const boolFlags = Array.isArray(curModel?.boolOptions) ? curModel.boolOptions : [];
      flagsEl.hidden = boolFlags.length === 0;
      flagsEl.innerHTML = '';
      for (const fl of boolFlags) {
        const on = Boolean(optMap.get(fl.id));
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'dk-mp-flag' + (on ? ' is-on' : '');
        fb.textContent = fl.label || fl.id;
        fb.onclick = () => commitModel(inst.id, curModel.slug, { [fl.id]: !on });
        flagsEl.appendChild(fb);
      }
    };

    head.querySelector('[data-mp-act="native"]')?.addEventListener('click', () => {
      try { panel.hidePopover(); } catch {}
      handlers.onCommitPref?.({ modelEffortPicker: false });
    });

    pill.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      const prefs = currentState?.prefs || {};
      const lang = prefs.settingsLanguage || prefs.language || 'en';
      effortBar?.openSettings?.(ev.clientX, ev.clientY, pill, 'slider');
      if (effortBar?.element && !panel.matches(':popover-open')) {
        panel.showPopover();
        renderPopup();
      }
      void lang;
    });

    panel.addEventListener('beforetoggle', ev => {
      const open = ev.newState === 'open';
      pill.setAttribute('aria-expanded', String(open));
      pill.dataset.open = String(open);
      if (open) {
        hoveredModel = null;
        renderPopup();
        const rect = pill.getBoundingClientRect();
        const estW = Math.min(308, innerWidth - 16);
        panel.style.left = Math.round(Math.max(8, Math.min(rect.left, innerWidth - estW - 8))) + 'px';
        panel.style.bottom = Math.round(Math.max(8, innerHeight - rect.top + 6)) + 'px';
        panel.style.maxHeight = Math.round(Math.max(80, rect.top - 16)) + 'px';
      }
      orchControl.setOpen(open);
      effortBar.setOpen(open);
    });

    return {
      update(nextState) {
        currentState = nextState;
        const prefs = nextState?.prefs || {};
        const inst = activeInstance();
        const curModel = findSelectedModelObj(inst);
        const desc = findReasoningDescriptor(curModel);
        const optMap = currentOptionsMap(nextState?.modelSelection);
        const rawEffort = optMap.get(desc?.id) || desc?.currentValue || desc?.options?.find(o => o.isDefault)?.id || '';
        const hideEff = prefs.hideDefaultEffort && isDefaultOption(desc, rawEffort);
        const effortStr = !hideEff && rawEffort ? formatEffortLabel(rawEffort) : '';

        const dotEl = pill.querySelector('[data-mp="dot"]');
        const nameEl = pill.querySelector('[data-mp="name"]');
        const effEl = pill.querySelector('[data-mp="effort"]');
        const acctEl = pill.querySelector('[data-mp="acct"]');
        const displayName = curModel?.name || nextState?.modelText || 'Model';
        if (dotEl) {
          const dc = prefs.showModelDots !== false ? mt.dotColorFor(displayName) : '';
          dotEl.hidden = !dc;
          if (dc) dotEl.style.background = dc;
        }
        if (nameEl) nameEl.textContent = displayName;
        if (effEl) {
          effEl.hidden = !effortStr;
          effEl.textContent = effortStr;
        }
        if (acctEl) {
          const showAcct = !prefs.hideModelTags && (nextState?.catalog?.instances?.length || 0) > 1 && inst?.displayName;
          acctEl.hidden = !showAcct;
          if (showAcct) acctEl.textContent = inst.displayName;
        }
        if (panel.matches(':popover-open')) renderPopup();
      },
      dispose() {
        try { if (panel.matches(':popover-open')) panel.hidePopover(); } catch {}
        orchControl?.dispose?.();
        effortBar?.setOpen?.(false);
      },
    };
  }

  return { createPickerHost };
}
