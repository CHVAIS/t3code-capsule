import { buildNativeModelBubbleCss } from './t3_adapter.mjs';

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
  .dk-mp-degraded {
    font-size: 11px; line-height: 1.35; padding: 5px 8px; border-radius: 6px; margin-top: 2px;
    border: 1px solid color-mix(in srgb, #f59e0b 48%, transparent);
    background: color-mix(in srgb, #f59e0b 12%, transparent);
    color: var(--foreground, #ebebeb);
  }
  .dk-mp-degraded[hidden] { display: none; }
`;

export const NATIVE_MODEL_BUBBLE_CSS = buildNativeModelBubbleCss();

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

  function instIdOf(inst) {
    return String(inst?.instanceId || inst?.id || '');
  }

  function elementFamilyOf(text = '') {
    const m = String(text || '').match(/(?:^|[\s\-_(])(neon|carbon|argon|hydrogen)(?:$|[\s\-_)])/i);
    return m ? m[1].toLowerCase() : '';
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
    const degradedEl = document.createElement('div');
    degradedEl.className = 'dk-mp-degraded';
    degradedEl.hidden = true;

    let currentState = null;
    let activeInstanceId = '';
    let lastNonOrchSlugByInst = new Map();
    let lastPopupSig = '';
    let lastAccountsSig = '';
    let lastListSig = '';
    let effortBar = null;
    let orchControl = null;

    const currentOptionsMap = (modelSelection) => {
      const map = new Map();
      const rawOpts = modelSelection?.options;
      if (Array.isArray(rawOpts)) {
        for (const opt of rawOpts) {
          if (opt?.id && opt.value !== undefined && opt.value !== null) map.set(opt.id, opt.value);
        }
      } else if (rawOpts && typeof rawOpts === 'object') {
        for (const [k, v] of Object.entries(rawOpts)) {
          if (k && v !== undefined && v !== null) map.set(k, v);
        }
      }
      return map;
    };

    const serializeOptions = (map) => [...map.entries()].map(([id, value]) => ({ id, value }));

    const activeInstance = () => {
      const instances = currentState?.catalog?.instances || [];
      if (!instances.length) return null;
      return instances.find(i => instIdOf(i) === activeInstanceId) ||
        instances.find(i => instIdOf(i) === currentState?.modelSelection?.instanceId) ||
        instances[0];
    };

    const findSelectedModelObj = (inst) => {
      if (!inst?.models?.length) return null;
      const slug = currentState?.modelSelection?.model;
      return inst.models.find(m => m.slug === slug) ||
        inst.models.find(m => m.isDefault) ||
        inst.models[0];
    };

    const updatePillDisplay = () => {
      if (!currentState) return;
      const prefs = currentState.prefs || {};
      const selInstId = currentState.modelSelection?.instanceId || '';
      const instances = currentState.catalog?.instances || [];
      const pillInst = instances.find(i => instIdOf(i) === selInstId) || activeInstance();
      const curModel = findSelectedModelObj(pillInst);
      const desc = findReasoningDescriptor(curModel);
      const optMap = currentOptionsMap(currentState.modelSelection);
      const rawEffort = optMap.get(desc?.id) || desc?.currentValue || desc?.options?.find(o => o.isDefault)?.id || '';
      const hideEff = prefs.hideDefaultEffort && isDefaultOption(desc, rawEffort);
      const effortStr = !hideEff && rawEffort ? formatEffortLabel(rawEffort) : '';

      const dotEl = pill.querySelector('[data-mp="dot"]');
      const nameEl = pill.querySelector('[data-mp="name"]');
      const effEl = pill.querySelector('[data-mp="effort"]');
      const acctEl = pill.querySelector('[data-mp="acct"]');
      const displayName = curModel?.name || currentState?.modelText || 'Model';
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
        const showAcct = !prefs.hideModelTags && instances.length > 1 && pillInst?.displayName;
        acctEl.hidden = !showAcct;
        if (showAcct) acctEl.textContent = pillInst.displayName;
      }
    };

    const commitModel = (instanceId, slug, optPatch = null) => {
      if (!instanceId || !slug) return;
      if (optPatch && typeof optPatch === 'object') {
        const curSel = currentState?.modelSelection;
        const sameInst = !curSel?.instanceId || curSel.instanceId === instanceId;
        const optMap = sameInst ? currentOptionsMap(curSel) : new Map();
        for (const [k, v] of Object.entries(optPatch)) {
          if (v === undefined || v === null) optMap.delete(k);
          else optMap.set(k, v);
        }
        const nextOpts = serializeOptions(optMap);
        if (currentState) {
          currentState = {
            ...currentState,
            modelSelection: { ...(currentState.modelSelection || {}), instanceId, model: slug, options: nextOpts },
            modelText: slug,
          };
        }
        handlers.onSelectModel(instanceId, slug, nextOpts);
        updatePillDisplay();
        if (panel.matches(':popover-open')) renderPopup(false);
        return;
      }
      handlers.onSelectModel(instanceId, slug, null);
    };

    const getVisibleModels = (inst, prefs) => {
      const all = Array.isArray(inst?.models) ? inst.models : [];
      if (!prefs?.customizeModelList || !Array.isArray(prefs?.hiddenModels) || !prefs.hiddenModels.length) {
        return all;
      }
      const hiddenSet = new Set(prefs.hiddenModels.map(s => String(s).toLowerCase()));
      const activeSlug = currentState?.modelSelection?.model || '';
      const filtered = all.filter(m =>
        (!hiddenSet.has(String(m.slug).toLowerCase()) &&
        !hiddenSet.has(String(m.name).toLowerCase())) ||
        m.slug === activeSlug
      );
      return filtered.length ? filtered : all;
    };

    const syncEffortForTarget = (target) => {
      if (!currentState) return;
      const prefs = currentState.prefs || {};
      const lang = prefs.settingsLanguage || prefs.language || 'en';
      const isZhTw = lang === 'zh-TW';
      const isZh = lang.startsWith('zh');
      const inst = activeInstance();
      const instId = instIdOf(inst);
      const curSelModel = currentState.modelSelection?.model || '';
      const optMap = currentOptionsMap(currentState.modelSelection);

      const desc = findReasoningDescriptor(target);
      const showBar = prefs.showEffortBar !== false && Boolean(desc);
      effortBar.element.hidden = !showBar;
      const rawCandidate = target?.slug === curSelModel ? optMap.get(desc?.id) : null;
      const rawCurVal = (rawCandidate && desc?.options?.some(o => o.id === rawCandidate) ? rawCandidate : null) ||
        desc?.currentValue ||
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
          tb.onclick = () => commitModel(instId, target.slug, { [desc.id]: opt.id });
          tiersEl.appendChild(tb);
        }
      } else {
        tiersEl.hidden = true;
      }
    };

    const applyOrchToggle = () => {
      const inst = activeInstance();
      const instId = instIdOf(inst);
      if (!inst || !instId) return;
      const orchModels = inst.models.filter(m => isOrchestratorSlug(m.slug));
      if (!orchModels.length) return;
      const nonOrch = inst.models.filter(m => !isOrchestratorSlug(m.slug));
      const curModel = findSelectedModelObj(inst);
      const isOrch = isOrchestratorSlug(curModel?.slug);
      const fam = elementFamilyOf((curModel?.slug || '') + ' ' + (curModel?.name || ''));
      let targetObj = null;
      if (isOrch) {
        const savedSlug = lastNonOrchSlugByInst.get(instId);
        targetObj = (savedSlug && nonOrch.find(m => m.slug === savedSlug)) ||
          (fam && nonOrch.find(m => elementFamilyOf(m.slug + ' ' + m.name) === fam)) ||
          nonOrch.find(m => m.isDefault) ||
          nonOrch[0];
      } else {
        if (curModel?.slug) lastNonOrchSlugByInst.set(instId, curModel.slug);
        targetObj = (fam && orchModels.find(m => elementFamilyOf(m.slug + ' ' + m.name) === fam)) ||
          orchModels.find(m => /neon/i.test(m.slug)) ||
          orchModels[0];
      }
      if (!targetObj?.slug) return;
      currentState = {
        ...currentState,
        modelSelection: {
          ...(currentState.modelSelection || {}),
          instanceId: instId,
          model: targetObj.slug,
          displayName: inst.displayName || instId,
        },
        modelText: targetObj.name || targetObj.slug,
      };
      commitModel(instId, targetObj.slug);
      updatePillDisplay();
      renderPopup(true);
    };

    orchControl = mountOrchestratorSwitch(
      applyOrchToggle,
      (x, y, target, tab = 'orch') => effortBar?.openSettings?.(x, y, target, tab)
    );
    effortBar = mountEffortBar(effortLabel => {
      const inst = activeInstance();
      const instId = instIdOf(inst);
      const targetModel = findSelectedModelObj(inst);
      const desc = findReasoningDescriptor(targetModel);
      if (!inst || !instId || !targetModel || !desc) return;
      const opt = desc.options.find(o => o.label === effortLabel || o.id === effortLabel);
      if (!opt) return;
      commitModel(instId, targetModel.slug, { [desc.id]: opt.id });
    });

    panel.append(head, accountsRow, listEl, orchControl.element, degradedEl, effortBar.element, tiersEl, flagsEl);
    wrap.append(pill, panel);
    pill.popoverTargetElement = panel;

    // Delegated interactions survive structural updates cleanly without losing clicks
    accountsRow.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const btn = ev.target.closest('.dk-mp-acct-btn');
      const targetId = btn?.dataset?.instId || '';
      if (!targetId) return;
      const instances = currentState?.catalog?.instances || [];
      const item = instances.find(i => instIdOf(i) === targetId);
      if (!item) return;
      activeInstanceId = targetId;
      const target = item.models.find(m => m.slug === currentState?.modelSelection?.model) ||
        item.models.find(m => m.isDefault) || item.models[0];
      if (target) {
        currentState = {
          ...currentState,
          modelSelection: {
            ...(currentState.modelSelection || {}),
            instanceId: targetId,
            model: target.slug,
            displayName: item.displayName || targetId,
          },
          modelText: target.name || target.slug,
        };
        commitModel(targetId, target.slug);
        updatePillDisplay();
      }
      renderPopup(true);
    });

    listEl.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const row = ev.target.closest('.dk-model-row');
      const slug = row?.dataset?.modelSlug || '';
      if (!slug) return;
      const inst = activeInstance();
      const instId = instIdOf(inst);
      const modelObj = inst?.models?.find(m => m.slug === slug);
      if (!inst || !instId || !modelObj) return;
      currentState = {
        ...currentState,
        modelSelection: {
          ...(currentState.modelSelection || {}),
          instanceId: instId,
          model: modelObj.slug,
          displayName: inst.displayName || instId,
        },
        modelText: modelObj.name || modelObj.slug,
      };
      commitModel(instId, modelObj.slug);
      updatePillDisplay();
      renderPopup(true);
    });

    const renderPopup = (force = false) => {
      if (!currentState) return;
      const prefs = currentState.prefs || {};
      const lang = prefs.settingsLanguage || prefs.language || 'en';
      const isZhTw = lang === 'zh-TW';
      const isZh = lang.startsWith('zh');

      const instances = currentState.catalog?.instances || [];
      const inst = activeInstance();
      const instId = instIdOf(inst);
      if (instId) activeInstanceId = instId;

      const curSelModel = currentState.modelSelection?.model || '';
      const curSelInst = currentState.modelSelection?.instanceId || '';
      const visible = getVisibleModels(inst, prefs);
      const orchModels = visible.filter(m => isOrchestratorSlug(m.slug));
      const nonOrch = visible.filter(m => !isOrchestratorSlug(m.slug));
      const curModel = findSelectedModelObj(inst);
      const isOrchActive = Boolean(curModel && isOrchestratorSlug(curModel.slug));
      if (curModel && !isOrchActive && instId) lastNonOrchSlugByInst.set(instId, curModel.slug);

      const renderModels = prefs.orchestratorMode === 'custom3d' || prefs.orchestratorMode === 'dock'
        ? (nonOrch.length ? nonOrch : visible)
        : visible;

      const cooldownByInst = new Set((currentState.exhaustions || []).map(e => e.instanceId));
      const acctsSig = instances.map(item => {
        const iid = instIdOf(item);
        return iid + ':' + (item.displayName || '') + ':' + (cooldownByInst.has(iid) ? 'cd' : '') + ':' + (iid === instId ? '1' : '0');
      }).join('|');
      const modelsSig = renderModels.map(m => m.slug + ':' + (m.name || '') + ':' + (m.isLegacy ? 'L' : '') + ':' + (curSelInst === instId && curSelModel === m.slug ? '1' : '0')).join('|');
      const optsSig = JSON.stringify(currentState.modelSelection?.options || []);
      const flagsSig = JSON.stringify(curModel?.boolOptions || []);
      const sig = [
        lang, instId, curSelInst, curSelModel, optsSig, acctsSig, modelsSig,
        prefs.orchestratorMode || '', prefs.showModelDots !== false ? '1' : '0',
        prefs.hideModelTags ? '1' : '0', prefs.showEffortBar !== false ? '1' : '0', flagsSig,
        currentState.canWriteOptions === false ? '0' : '1',
      ].join('||');

      if (!force && sig === lastPopupSig) return;
      lastPopupSig = sig;

      const titleEl = head.querySelector('[data-mp="title"]');
      const nativeBtn = head.querySelector('[data-mp-act="native"]');
      if (titleEl) titleEl.textContent = isZhTw ? '選擇模型' : isZh ? '选择模型' : 'Models';
      if (nativeBtn) nativeBtn.textContent = isZhTw ? '退回原生' : isZh ? '退回原生' : 'Native';

      accountsRow.hidden = instances.length <= 1;
      if (acctsSig !== lastAccountsSig) {
        lastAccountsSig = acctsSig;
        const prevAcctScroll = accountsRow.scrollLeft;
        accountsRow.innerHTML = '';
        for (const item of instances) {
          const itemId = instIdOf(item);
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.dataset.instId = itemId;
          btn.className = 'dk-mp-acct-btn' + (itemId === instId ? ' is-active' : '');
          const lbl = escapeHtml(item.displayName || itemId);
          const cd = cooldownByInst.has(itemId) ? '<span class="dk-mp-acct-cd" title="Quota cooldown">⏳</span>' : '';
          btn.innerHTML = `<span>${lbl}</span>${cd}`;
          accountsRow.appendChild(btn);
        }
        accountsRow.scrollLeft = prevAcctScroll;
      }

      if (modelsSig !== lastListSig) {
        lastListSig = modelsSig;
        const prevListScroll = listEl.scrollTop;
        listEl.innerHTML = '';
        if (!renderModels.length) {
          listEl.innerHTML = `<div class="dk-model-empty">${isZh ? '无可用模型' : 'No models available'}</div>`;
        } else {
          for (const m of renderModels) {
            const isActive = curSelInst === instId && curSelModel === m.slug;
            const row = document.createElement('button');
            row.type = 'button';
            row.dataset.modelSlug = m.slug;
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
            listEl.appendChild(row);
          }
        }
        listEl.scrollTop = prevListScroll;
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

      const hasEffortDesc = Boolean(findReasoningDescriptor(curModel));
      const showDegraded = currentState.canWriteOptions === false && hasEffortDesc;
      degradedEl.hidden = !showDegraded;
      if (showDegraded) {
        degradedEl.textContent = isZhTw
          ? 'T3 Code 升級導致思考強度寫入適配失效，請點右上角「退回原生」'
          : isZh
            ? 'T3 Code 升级导致思考强度写入适配失效，请点右上角「退回原生」'
            : 'T3 Code update broke effort sync. Click "Native" above to restore native controls.';
      }

      syncEffortForTarget(curModel);

      // Boolean flags (e.g. Claude Fast Mode / Ultracode)
      const optMap = currentOptionsMap(currentState.modelSelection);
      const boolFlags = Array.isArray(curModel?.boolOptions) ? curModel.boolOptions : [];
      flagsEl.hidden = boolFlags.length === 0;
      flagsEl.innerHTML = '';
      for (const fl of boolFlags) {
        const on = Boolean(optMap.get(fl.id));
        const fb = document.createElement('button');
        fb.type = 'button';
        fb.className = 'dk-mp-flag' + (on ? ' is-on' : '');
        fb.textContent = fl.label || fl.id;
        fb.onclick = (ev) => {
          ev.stopPropagation();
          commitModel(instId, curModel.slug, { [fl.id]: !on });
        };
        flagsEl.appendChild(fb);
      }
    };

    head.querySelector('[data-mp-act="native"]')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      try { panel.hidePopover(); } catch {}
      handlers.onCommitPref?.({ modelEffortPicker: false });
    });

    let pinnedByClick = false;
    let hoverCloseTimer = null;
    const isHoverEnabled = () => Boolean(currentState?.prefs?.hoverModelMenu === true);
    const clearHoverCloseTimer = () => {
      if (hoverCloseTimer) {
        clearTimeout(hoverCloseTimer);
        hoverCloseTimer = null;
      }
    };

    pill.addEventListener('click', ev => {
      if (!isHoverEnabled()) return;
      clearHoverCloseTimer();
      if (panel.matches(':popover-open')) {
        if (!pinnedByClick) {
          ev.preventDefault();
          pinnedByClick = true;
        } else {
          pinnedByClick = false;
        }
      } else {
        pinnedByClick = true;
      }
    });

    pill.addEventListener('mouseenter', () => {
      clearHoverCloseTimer();
      if (!isHoverEnabled() || panel.matches(':popover-open')) return;
      pinnedByClick = false;
      try { panel.showPopover(); } catch {}
    });

    for (const hoverEl of [pill, panel]) {
      hoverEl.addEventListener('mouseenter', clearHoverCloseTimer);
      hoverEl.addEventListener('mouseleave', () => {
        if (!isHoverEnabled() || pinnedByClick) return;
        hoverCloseTimer = setTimeout(() => {
          hoverCloseTimer = null;
          if (!pinnedByClick && ![pill, panel].some(el => el.matches(':hover'))) {
            try { if (panel.matches(':popover-open')) panel.hidePopover(); } catch {}
          }
        }, 180);
      });
    }

    pill.addEventListener('contextmenu', ev => {
      ev.preventDefault();
      ev.stopPropagation();
      effortBar?.openSettings?.(ev.clientX, ev.clientY, pill, 'slider');
      if (effortBar?.element && !panel.matches(':popover-open')) {
        pinnedByClick = true;
        panel.showPopover();
        renderPopup(true);
      }
    });

    panel.addEventListener('beforetoggle', ev => {
      const open = ev.newState === 'open';
      if (!open) {
        pinnedByClick = false;
        clearHoverCloseTimer();
      }
      pill.setAttribute('aria-expanded', String(open));
      pill.dataset.open = String(open);
      if (open) {
        activeInstanceId = currentState?.modelSelection?.instanceId || '';
        lastPopupSig = '';
        renderPopup(true);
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
        if (!panel.matches(':popover-open')) {
          activeInstanceId = nextState?.modelSelection?.instanceId || '';
        }
        updatePillDisplay();
        if (panel.matches(':popover-open')) renderPopup(false);
      },
      dispose() {
        clearHoverCloseTimer();
        try { if (panel.matches(':popover-open')) panel.hidePopover(); } catch {}
        orchControl?.dispose?.();
        effortBar?.setOpen?.(false);
      },
    };
  }

  return { createPickerHost };
}
