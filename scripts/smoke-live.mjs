import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { UI_VERSION } from '../src/capsule_ui.mjs';
import { loadConfig, resolvePackageRoot, resolveT3DevToolsPortFile } from '../src/paths.mjs';

function readPort(config, env) {
  if (config?.t3CdpPort > 0) return String(config.t3CdpPort);
  const portFile = resolveT3DevToolsPortFile(process.platform, env);
  try {
    const raw = readFileSync(portFile, 'utf8').split(/\r?\n/)[0].trim();
    if (/^\d{1,5}$/.test(raw) && Number(raw) >= 1 && Number(raw) <= 65535) return raw;
  } catch {}
  return '';
}

async function openCdpEval(wsUrl) {
  const ws = new WebSocket(wsUrl);
  await new Promise((resolveOpen, rejectOpen) => {
    const timer = setTimeout(() => rejectOpen(new Error('cdp-ws-timeout')), 3000);
    ws.onopen = () => { clearTimeout(timer); resolveOpen(); };
    ws.onerror = () => { clearTimeout(timer); rejectOpen(new Error('cdp-ws-error')); };
  });

  let nextId = 1;
  const pending = new Map();
  ws.onmessage = ev => {
    try {
      const msg = JSON.parse(ev.data);
      const entry = pending.get(msg.id);
      if (!entry) return;
      pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.exceptionDetails) {
        entry.reject(new Error(msg.exceptionDetails.text || 'cdp-eval-exception'));
      } else {
        entry.resolve(msg?.result?.result?.value ?? null);
      }
    } catch {}
  };
  ws.onclose = () => {
    for (const [id, entry] of pending) {
      clearTimeout(entry.timer);
      entry.reject(new Error('cdp-ws-closed'));
      pending.delete(id);
    }
  };

  const evalValue = expression => new Promise((resolveEval, rejectEval) => {
    const id = nextId++;
    const timer = setTimeout(() => {
      pending.delete(id);
      rejectEval(new Error('cdp-eval-timeout'));
    }, 5000);
    pending.set(id, { resolve: resolveEval, reject: rejectEval, timer });
    ws.send(JSON.stringify({
      id,
      method: 'Runtime.evaluate',
      params: { expression, returnByValue: true, awaitPromise: true },
    }));
  });

  return {
    evalValue,
    close() {
      try { ws.close(); } catch {}
    },
  };
}

export async function runLiveSmoke({
  rootDir = resolvePackageRoot(),
  config = loadConfig(rootDir),
  env = process.env,
} = {}) {
  const port = readPort(config, env);
  if (!port) {
    return { ok: false, reason: 'cdp-port-missing' };
  }

  let page = null;
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(2500) });
    if (!res.ok) return { ok: false, reason: `cdp-http-${res.status}`, port };
    const targets = await res.json();
    page = (Array.isArray(targets) ? targets : []).find(t =>
      t?.type === 'page' &&
      typeof t.webSocketDebuggerUrl === 'string' &&
      typeof t.url === 'string' &&
      !t.url.startsWith('devtools://') &&
      !t.url.startsWith('chrome-extension://')
    ) || null;
  } catch (err) {
    return { ok: false, reason: err?.message || 'cdp-list-failed', port };
  }

  if (!page?.webSocketDebuggerUrl) {
    return { ok: false, reason: 'no-t3-page-target', port };
  }

  let cdp = null;
  let popoverOpened = false;
  let effortMeta = null;

  try {
    cdp = await openCdpEval(page.webSocketDebuggerUrl);

    const base = await cdp.evalValue(`(() => {
      const deck = globalThis.__t3CapsuleDeck;
      if (!deck) return { attached: false };
      return { attached: true, diagnose: deck.diagnose?.() || null, state: deck.readState?.() || null };
    })()`);

    if (!base?.attached) {
      return { ok: false, reason: 'capsule-not-attached', port };
    }
    const diag = base.diagnose;
    if (!diag || diag.ok !== true || diag.version !== UI_VERSION || diag.effortContractOk !== true || !(diag.composerCount >= 1)) {
      return {
        ok: false,
        reason: 'diagnose-contract-failed',
        port,
        expectedVersion: UI_VERSION,
        diagnose: diag,
      };
    }

    const inspectOpen = await cdp.evalValue(`(() => {
      const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
      const shadow = host?.shadowRoot;
      if (!shadow) return { ok: false, reason: 'missing-host-shadow' };
      const pill = shadow.querySelector('[data-el="modelPicker"]');
      const panel = shadow.querySelector('.dk-model-options');
      const mpWrap = shadow.querySelector('[data-el="mpWrap"]');
      if (!pill || !panel || !mpWrap || mpWrap.hidden) {
        return { ok: true, pickerMode: 'native-or-hidden', activeAccounts: null, activeModels: null };
      }
      if (!panel.matches(':popover-open') && typeof panel.showPopover === 'function') {
        panel.showPopover();
      }
      const acctBtns = panel.querySelectorAll('.dk-mp-acct-btn').length;
      const activeAccounts = panel.querySelectorAll('.dk-mp-acct-btn.is-active').length;
      const modelRows = panel.querySelectorAll('.dk-model-row').length;
      const activeModels = panel.querySelectorAll('.dk-model-row.is-active').length;
      const degradedEl = panel.querySelector('.dk-mp-degraded');
      const degradedVisible = Boolean(degradedEl && !degradedEl.hidden);

      const slider = panel.querySelector('.ces-root[role="slider"]');
      const sliderVisible = Boolean(slider && !slider.closest('[hidden]'));
      const valMax = sliderVisible ? Number(slider.getAttribute('aria-valuemax')) : 0;
      const valNow = sliderVisible ? Number(slider.getAttribute('aria-valuenow')) : -1;
      const valText = sliderVisible ? String(slider.getAttribute('aria-valuetext') || '') : '';

      const tierBtns = [...panel.querySelectorAll('.dk-mp-tier-btn')];
      const tiersVisible = Boolean(tierBtns.length >= 2 && !tierBtns[0].closest('[hidden]'));
      const origTierIdx = tiersVisible ? tierBtns.findIndex(b => b.classList.contains('is-active')) : -1;

      const state = globalThis.__t3CapsuleDeck?.readState?.() || null;
      return {
        ok: true,
        pickerMode: 'enhanced',
        opened: panel.matches(':popover-open'),
        acctBtns,
        activeAccounts,
        modelRows,
        activeModels,
        degradedVisible,
        sliderVisible,
        valMax,
        valNow,
        valText,
        tiersVisible,
        tierCount: tierBtns.length,
        origTierIdx,
        origSelection: state?.modelSelection || null,
      };
    })()`);

    popoverOpened = Boolean(inspectOpen?.opened);
    if (!inspectOpen?.ok) {
      return { ok: false, reason: inspectOpen?.reason || 'inspect-open-failed', port };
    }
    if (inspectOpen.pickerMode === 'native-or-hidden') {
      return {
        ok: true,
        port,
        version: diag.version,
        effortContractOk: diag.effortContractOk,
        pickerMode: inspectOpen.pickerMode,
        effortRoundTrip: 'skipped-native-picker-mode',
      };
    }
    if (inspectOpen.degradedVisible) {
      return { ok: false, reason: 'picker-degraded-banner-visible', port, inspectOpen };
    }
    if (inspectOpen.acctBtns > 0 && inspectOpen.activeAccounts !== 1) {
      return { ok: false, reason: `expected-1-active-account-got-${inspectOpen.activeAccounts}`, port, inspectOpen };
    }
    if (inspectOpen.modelRows > 0 && inspectOpen.activeModels !== 1) {
      return { ok: false, reason: `expected-1-active-model-got-${inspectOpen.activeModels}`, port, inspectOpen };
    }

    if (inspectOpen.sliderVisible && inspectOpen.valMax >= 1 && inspectOpen.valNow >= 0) {
      const stepKey = inspectOpen.valNow > 0 ? 'ArrowLeft' : 'ArrowRight';
      const restoreKey = inspectOpen.valNow > 0 ? 'ArrowRight' : 'ArrowLeft';
      effortMeta = {
        mode: 'slider',
        origValNow: inspectOpen.valNow,
        origValText: inspectOpen.valText,
        origOptions: inspectOpen.origSelection?.options || null,
        restoreKey,
      };

      await cdp.evalValue(`(() => {
        const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
        const slider = host?.shadowRoot?.querySelector('.dk-model-options .ces-root[role="slider"]');
        if (!slider) return false;
        slider.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(stepKey)}, bubbles: true, cancelable: true }));
        return true;
      })()`);
      await new Promise(r => setTimeout(r, 250));

      const afterStep = await cdp.evalValue(`(() => {
        const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
        const slider = host?.shadowRoot?.querySelector('.dk-model-options .ces-root[role="slider"]');
        const state = globalThis.__t3CapsuleDeck?.readState?.() || null;
        return {
          valNow: slider ? Number(slider.getAttribute('aria-valuenow')) : -1,
          valText: slider ? String(slider.getAttribute('aria-valuetext') || '') : '',
          options: state?.modelSelection?.options || null,
        };
      })()`);

      if (afterStep?.valNow === effortMeta.origValNow && afterStep?.valText === effortMeta.origValText) {
        return { ok: false, reason: 'effort-slider-did-not-change', port, effortMeta, afterStep };
      }
      return {
        ok: true,
        port,
        version: diag.version,
        effortContractOk: diag.effortContractOk,
        activeAccounts: inspectOpen.activeAccounts,
        activeModels: inspectOpen.activeModels,
        effortRoundTrip: `slider:${effortMeta.origValText}->${afterStep?.valText || ''}`,
      };
    }

    if (inspectOpen.tiersVisible && inspectOpen.tierCount >= 2 && inspectOpen.origTierIdx >= 0) {
      const targetIdx = inspectOpen.origTierIdx === 0 ? 1 : 0;
      effortMeta = {
        mode: 'tiers',
        origTierIdx: inspectOpen.origTierIdx,
        origOptions: inspectOpen.origSelection?.options || null,
      };
      const switched = await cdp.evalValue(`(() => {
        const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
        const btns = host?.shadowRoot?.querySelectorAll('.dk-model-options .dk-mp-tier-btn');
        if (!btns || !btns[${targetIdx}]) return null;
        const label = btns[${targetIdx}].textContent;
        btns[${targetIdx}].click();
        return label;
      })()`);
      await new Promise(r => setTimeout(r, 250));
      const afterStep = await cdp.evalValue(`globalThis.__t3CapsuleDeck?.readState?.()?.modelSelection?.options ?? null`);
      if (JSON.stringify(afterStep) === JSON.stringify(effortMeta.origOptions)) {
        return { ok: false, reason: 'effort-tiers-did-not-change', port, effortMeta, afterStep };
      }
      return {
        ok: true,
        port,
        version: diag.version,
        effortContractOk: diag.effortContractOk,
        activeAccounts: inspectOpen.activeAccounts,
        activeModels: inspectOpen.activeModels,
        effortRoundTrip: `tiers:${switched}`,
      };
    }

    return {
      ok: true,
      port,
      version: diag.version,
      effortContractOk: diag.effortContractOk,
      activeAccounts: inspectOpen.activeAccounts,
      activeModels: inspectOpen.activeModels,
      effortRoundTrip: 'skipped-no-effort-on-active-model',
    };
  } catch (err) {
    return { ok: false, reason: err?.message || String(err), port };
  } finally {
    if (cdp) {
      try {
        if (effortMeta?.mode === 'slider') {
          await cdp.evalValue(`(() => {
            const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
            const slider = host?.shadowRoot?.querySelector('.dk-model-options .ces-root[role="slider"]');
            if (slider && Number(slider.getAttribute('aria-valuenow')) !== ${effortMeta.origValNow}) {
              slider.dispatchEvent(new KeyboardEvent('keydown', { key: ${JSON.stringify(effortMeta.restoreKey)}, bubbles: true, cancelable: true }));
            }
          })()`).catch(() => {});
          await new Promise(r => setTimeout(r, 250));
        } else if (effortMeta?.mode === 'tiers' && effortMeta.origTierIdx >= 0) {
          await cdp.evalValue(`(() => {
            const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
            const btns = host?.shadowRoot?.querySelectorAll('.dk-model-options .dk-mp-tier-btn');
            btns?.[${effortMeta.origTierIdx}]?.click?.();
          })()`).catch(() => {});
          await new Promise(r => setTimeout(r, 250));
        }
        if (popoverOpened) {
          await cdp.evalValue(`(() => {
            const host = document.getElementById('t3-capsule-host') || document.querySelector('.t3-capsule-host');
            const panel = host?.shadowRoot?.querySelector('.dk-model-options');
            if (panel?.matches?.(':popover-open') && typeof panel.hidePopover === 'function') panel.hidePopover();
          })()`).catch(() => {});
        }
      } catch {}
      cdp.close();
    }
  }
}

const isEntry = (() => {
  try {
    return Boolean(process.argv[1]) && pathToFileURL(realpathSync(resolve(process.argv[1]))).href === import.meta.url;
  } catch {
    return false;
  }
})();

if (isEntry) {
  const wantJson = process.argv.includes('--json');
  const result = await runLiveSmoke();
  if (wantJson) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const badge = result.ok ? '[OK]  ' : '[FAIL]';
    console.log(`${badge} Live Smoke: ok=${Boolean(result.ok)} | effort=${result.effortRoundTrip || result.reason || 'n/a'} | version=${result.version ?? 'n/a'}`);
    if (!result.ok) console.log(`       Details: ${JSON.stringify(result)}`);
  }
  process.exit(result.ok ? 0 : 1);
}
