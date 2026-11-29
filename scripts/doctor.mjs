import { runDoctor } from '../src/doctor.mjs';
import { checkUpstream } from './check-upstream.mjs';
import { runLiveSmoke } from './smoke-live.mjs';

const wantJson = process.argv.includes('--json');
const wantLiveSmoke = process.argv.includes('--live-smoke');
const wantCheckUpstream = process.argv.includes('--check-upstream');
const report = await runDoctor();
const liveSmoke = wantLiveSmoke ? await runLiveSmoke() : null;
const upstream = wantCheckUpstream ? await checkUpstream() : null;
const allOk = Boolean(report.ok && (!liveSmoke || liveSmoke.ok));

if (wantJson) {
  const out = { ...report, ok: allOk };
  if (liveSmoke) out.liveSmoke = liveSmoke;
  if (upstream) out.upstream = upstream;
  console.log(JSON.stringify(out, null, 2));
  process.exit(allOk ? 0 : 1);
}

const badge = status => (status === 'ok' ? '[OK]  ' : status === 'warn' ? '[WARN]' : '[FAIL]');
const { install, shortcuts, cdp, sqlite, domFiber, bridgeQuota } = report.checks;

console.log(`${badge(report.nodeSupported ? 'ok' : 'fail')} Node.js: ${report.nodeVersion} (${report.platform})`);
console.log(
  `${badge(install.ok ? 'ok' : 'warn')} Install: version=${install.t3Version || 'unknown'} | exe=${install.executable || 'n/a'} | asar=${install.asarPath || 'n/a'} | agy=${install.agyCliBin}`
);

if (shortcuts.supported) {
  const scState = shortcuts.missing.length === 0 && shortcuts.total > 0 && shortcuts.taskExists ? 'ok' : 'warn';
  console.log(
    `${badge(scState)} Shortcuts & Autostart: ${shortcuts.enabled}/${shortcuts.total} patched | T3CodeCapsule=${shortcuts.taskExists ? shortcuts.taskState : 'not-registered'} | keepalive=${shortcuts.keepAliveInterval || 'none'}`
  );
  if (shortcuts.missing.length > 0) {
    console.log(`         Missing flag in: ${shortcuts.missing.join(', ')}`);
    console.log('         Fix: powershell -NoProfile -ExecutionPolicy Bypass -File scripts\\setup-windows.ps1');
  }
}

console.log(
  `${badge(cdp.status === 'ok' ? 'ok' : 'warn')} CDP: ${cdp.status} (port=${cdp.port || 'none'}, pages=${cdp.pageCount}, file=${cdp.portFile})`
);
console.log(
  `${badge(sqlite.status === 'ok' ? 'ok' : 'fail')} SQLite: ${sqlite.status} (schema=v${sqlite.schemaVersion}, prefix=${sqlite.prefix || 'none'}, db=${sqlite.dbPath})`
);
if (sqlite.missing?.length) {
  console.log(`         Missing tables: ${sqlite.missing.join(', ')}`);
}

if (domFiber) {
  const domState = domFiber.ok !== false ? 'ok' : 'fail';
  console.log(
    `${badge(domState)} DOM & Fiber: attached=${Boolean(domFiber.attached)}, version=${domFiber.version ?? 'n/a'}, composers=${domFiber.composerCount ?? 0}, rightPanel=${domFiber.rightPanelMode || 'unknown'}, effortContract=${domFiber.effortContractOk === false ? 'fail' : 'ok'}`
  );
  if (domFiber.ok === false) {
    console.log(`         Details: ${JSON.stringify(domFiber)}`);
  }
} else {
  console.log(`${badge('warn')} DOM & Fiber: skipped (T3 Code CDP is not active right now)`);
}

if (bridgeQuota) {
  const bState = bridgeQuota.reachable && bridgeQuota.groupsCount > 0 ? 'ok' : 'warn';
  console.log(
    `${badge(bState)} Bridge & Quota: reachable=${bridgeQuota.reachable}, source=${bridgeQuota.quotaSource || 'none'}, stale=${Boolean(bridgeQuota.quotaStale)}, groups=${bridgeQuota.groupsCount ?? 0}, autoLaunchDesktop=${Boolean(bridgeQuota.autoLaunchAntigravityForQuota)}`
  );
}

if (liveSmoke) {
  const smokeState = liveSmoke.ok ? 'ok' : 'fail';
  console.log(
    `${badge(smokeState)} Live Smoke: ok=${Boolean(liveSmoke.ok)}, effort=${liveSmoke.effortRoundTrip || liveSmoke.reason || 'n/a'}`
  );
  if (!liveSmoke.ok) {
    console.log(`         Details: ${JSON.stringify(liveSmoke)}`);
  }
}

if (upstream) {
  const upState = upstream.ok && upstream.upToDate ? 'ok' : 'warn';
  const upDesc = !upstream.ok
    ? `error=${upstream.error}`
    : upstream.upToDate
      ? `up-to-date (${upstream.syncedTag || upstream.syncedSha?.slice(0, 7)})`
      : `behind by ${upstream.aheadBy} commit(s) (synced=${upstream.syncedTag || upstream.syncedSha?.slice(0, 7)}, latest=${upstream.latestTag || upstream.latestSha?.slice(0, 7)})`;
  console.log(`${badge(upState)} Upstream (${upstream.repo || 'Lumidarin/agy-capsule'}): ${upDesc}`);
}

process.exit(allOk ? 0 : 1);
