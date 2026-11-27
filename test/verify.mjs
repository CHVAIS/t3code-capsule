import assert from 'node:assert/strict';
import { buildRuntimeBundle, renderPreviewHtml } from '../src/capsule_ui.mjs';
import { startHttpBridge } from '../src/injector.mjs';
import { DEFAULT_CONFIG, antigravityProfileHash } from '../src/paths.mjs';
import {
  fetchAntigravityCdpQuota,
  matchQuotaPool,
  normalizeFromHttp,
  toT3HttpQuotaResponse,
} from '../src/quota.mjs';
import { inspectThread, resolveThreadMapping } from '../src/telemetry.mjs';

const SAMPLE_THREAD_ID = process.env.T3_CAPSULE_TEST_THREAD_ID || '';

// 1. Profile hash & optional live statev2 mapping
assert.equal(
  antigravityProfileHash('antigravity'),
  'ac0a3dfd6dddb20962cecff6ee5fe65e19d3923be20e52c5ab52ff877f7e4c32'
);

const mapping = SAMPLE_THREAD_ID ? resolveThreadMapping(SAMPLE_THREAD_ID) : null;
let snap = inspectThread('');
if (mapping) {
  assert.ok(mapping.nativeThreadId.length > 0, 'nativeThreadId should be non-empty');
  assert.ok(mapping.providerInstanceId.length > 0, 'providerInstanceId should be non-empty');
  console.log('[PASS] Thread mapping:', {
    providerInstanceId: mapping.providerInstanceId,
    nativeThreadId: mapping.nativeThreadId,
    model: mapping.model,
  });

  // 2. Real Antigravity conversation DB telemetry
  snap = inspectThread(SAMPLE_THREAD_ID);
  assert.equal(snap.source, 'antigravity-db');
  assert.ok(snap.contextTokens > 0, 'contextTokens should be > 0');
  assert.ok(snap.maxContextTokens > 0, 'maxContextTokens should be > 0');
  assert.ok(snap.turn0Tokens >= 0 && snap.readTokens >= 0 && snap.totalOutputTokens >= 0 && snap.totalThinkingTokens >= 0);
  assert.ok(snap.generation?.tps > 0, 'generation.tps should be > 0');
  console.log('[PASS] Live Antigravity DB telemetry:', {
    contextTokens: snap.contextTokens,
    maxContextTokens: snap.maxContextTokens,
    cachedIn: snap.cachedIn,
    turn0Tokens: snap.turn0Tokens,
    readTokens: snap.readTokens,
    totalThinkingTokens: snap.totalThinkingTokens,
    totalOutputTokens: snap.totalOutputTokens,
    tps: Number(snap.generation.tps.toFixed(1)),
  });
} else {
  console.log('[INFO] Local sample thread not present on this machine; skipping host-specific DB test');
}

// 3. Quota normalization & pool matching
const mockGroups = [
  {
    displayName: 'Gemini Models',
    description: 'Models within this group: gemini-4-neon, gemini-4-hydrogen',
    buckets: [
      { window: '5h', displayName: '5 Hours', remainingFraction: 0.01, resetTime: new Date(Date.now() + 77 * 60_000).toISOString() },
      { window: 'weekly', displayName: 'Weekly', remainingFraction: 0.74, resetTime: new Date(Date.now() + (6 * 24 + 20) * 3600_000).toISOString() },
    ],
  },
  {
    displayName: 'Claude',
    description: 'Models within this group: claude-opus-5-5',
    buckets: [
      { window: '5h', displayName: '5 Hours', remainingFraction: 1, resetTime: '' },
      { window: 'weekly', displayName: 'Weekly', remainingFraction: 1, resetTime: '' },
    ],
  },
];
const geminiMatch = matchQuotaPool(mockGroups, 'Orchestrator Gemini 4 Neon');
assert.equal(geminiMatch.pct5h, 1);
assert.equal(geminiMatch.pctWeekly, 74);
const claudeMatch = matchQuotaPool(mockGroups, 'Claude Opus 5.5');
assert.equal(claudeMatch.pct5h, 100);
assert.equal(claudeMatch.pctWeekly, 100);

const t3Http = toT3HttpQuotaResponse(mockGroups);
assert.equal(t3Http.version, 1);
assert.equal(t3Http.accounts.length, 2);
assert.equal(t3Http.accounts[0].windows[0].usedPercent, 99);
const roundTrip = normalizeFromHttp(t3Http);
assert.equal(roundTrip.length, 2);
assert.equal(Math.round(roundTrip[0].buckets[0].remainingFraction * 100), 1);
console.log('[PASS] Quota pool matching & HttpQuotaResponse round-trip');

// Optional live Antigravity CDP check
const liveGroups = await fetchAntigravityCdpQuota();
console.log(
  liveGroups
    ? `[INFO] Live Antigravity CDP quota detected (${liveGroups.length} pool(s))`
    : '[INFO] Antigravity CDP quota not active right now (will connect automatically when Antigravity runs with --remote-debugging-port)'
);

// 4. Runtime bundle syntax & preview HTML check
const bundle = buildRuntimeBundle(Date.now());
assert.doesNotThrow(() => new Function(bundle.code), 'Runtime bundle must parse with zero syntax errors');
const preview = renderPreviewHtml({
  ...snap,
  modelText: 'Orchestrator Gemini 4 Neon (High)',
  quota: { groups: liveGroups || mockGroups, at: Date.now(), stale: false },
  prefs: DEFAULT_CONFIG,
});
assert.ok(preview.includes('t3-capsule-strip') && preview.includes('tok/s'));
console.log(`[PASS] Runtime bundle syntax valid (${bundle.code.length} bytes) & preview HTML generated`);

// 5. Ephemeral loopback HTTP bridge self-test
const server = startHttpBridge({
  port: 0,
  getStatus: () => ({ cdp: 'test', pages: 0 }),
  getQuota: () => ({ groups: mockGroups }),
});
await new Promise(resolve => server.once('listening', resolve));
const { port } = server.address();
try {
  const r1 = await fetch(`http://127.0.0.1:${port}/health`);
  assert.equal(r1.status, 200);
  const j1 = await r1.json();
  assert.equal(j1.ok, true);
  const r2 = await fetch(`http://127.0.0.1:${port}/t3-quota.json`);
  assert.equal(r2.status, 200);
  const j2 = await r2.json();
  assert.equal(j2.version, 1);
  assert.equal(j2.accounts.length, 2);
  console.log(`[PASS] Loopback HTTP bridge verified on 127.0.0.1:${port}`);
} finally {
  await new Promise(resolve => server.close(resolve));
}
