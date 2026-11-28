import assert from 'node:assert/strict';
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { UI_VERSION, buildRuntimeBundle, renderPreviewHtml } from '../src/capsule_ui.mjs';
import { createAutoCompactController, filterUiSettingsPatch, sanitizePublicSettings, startHttpBridge, FLAGLESS_RESTART_WINDOW_MS, RESTART_COOLDOWN_MS, SHORTCUT_RECHECK_MS } from '../src/injector.mjs';
import {
  DEFAULT_CONFIG,
  antigravityProfileHash,
  emailHashOf,
  normalizeConfig,
  resolvePackageRoot,
  resolveT3AsarPath,
  resolveT3DevToolsPortFile,
  resolveT3StateDbPath,
  resolveUsageDirectories,
  saveConfig,
} from '../src/paths.mjs';
import {
  createQuotaProvider,
  fetchAgyCliQuotaDetailed,
  fetchAntigravityCdpQuota,
  matchQuotaPool,
  normalizeFromAgyCliStatusLine,
  normalizeFromHttp,
  toT3HttpQuotaResponse,
} from '../src/quota.mjs';
import { readAsarPackageVersion, resolveT3SqliteTables } from '../src/t3_adapter.mjs';
import { classifyModelPool, inspectThread, resolveThreadMapping } from '../src/telemetry.mjs';
import { createUsageHistory, summarizeUsage } from '../src/usage_history.mjs';

const SAMPLE_THREAD_ID = process.env.T3_CAPSULE_TEST_THREAD_ID || '';
const TMP_ROOT = join(resolvePackageRoot(), '.tmp-test');
rmSync(TMP_ROOT, { recursive: true, force: true });
mkdirSync(TMP_ROOT, { recursive: true });

try {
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

    // 2. Real Antigravity conversation DB telemetry + turnMetrics
    snap = inspectThread(SAMPLE_THREAD_ID);
    assert.equal(snap.source, 'antigravity-db');
    assert.ok(snap.contextTokens > 0, 'contextTokens should be > 0');
    assert.ok(snap.maxContextTokens > 0, 'maxContextTokens should be > 0');
    assert.ok(snap.turn0Tokens >= 0 && snap.readTokens >= 0 && snap.totalOutputTokens >= 0 && snap.totalThinkingTokens >= 0);
    assert.ok(snap.generation?.tps > 0, 'generation.tps should be > 0');
    assert.ok(snap.turnMetrics && typeof snap.turnMetrics.state === 'string', 'turnMetrics should be populated');
    console.log('[PASS] Live Antigravity DB telemetry:', {
      contextTokens: snap.contextTokens,
      maxContextTokens: snap.maxContextTokens,
      cachedIn: snap.cachedIn,
      tps: Number(snap.generation.tps.toFixed(1)),
      turnRequests: snap.turnMetrics.knownRequestCount,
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

  // Optional live agy CLI statusLine check
  const liveCliRes = await fetchAgyCliQuotaDetailed();
  console.log(
    liveCliRes?.groups?.length
      ? `[INFO] Live agy CLI statusLine quota detected (${liveCliRes.groups.length} pool(s), status=${liveCliRes.status})`
      : `[INFO] agy CLI statusLine quota not available (${liveCliRes?.status || 'unknown'})`
  );

  // 4. Per-account isolation, stale expiry, exhaustion overlay & agy CLI statusLine bridge
  assert.equal(classifyModelPool('gemini-4-carbon'), 'Gemini');
  assert.equal(classifyModelPool('claude-opus-4-6-thinking'), 'Claude');
  assert.equal(classifyModelPool('gpt-5-codex'), 'Codex');
  assert.equal(emailHashOf('Alice@Example.com '), emailHashOf('alice@example.com'));
  assert.equal(emailHashOf('not-an-email'), '');

  {
    const futureGemini5h = new Date(Date.now() + 4 * 3600_000).toISOString();
    const futureGeminiWk = new Date(Date.now() + 6 * 86_400_000).toISOString();
    const cliNormalized = normalizeFromAgyCliStatusLine({
      '3p-5h': { remaining_fraction: 1, reset_time: '1970-01-01T00:00:00Z', reset_in_seconds: 0 },
      '3p-weekly': { remaining_fraction: 0.9, reset_time: futureGeminiWk, reset_in_seconds: 100 },
      'gemini-5h': { remaining_fraction: 0.56, reset_time: futureGemini5h, reset_in_seconds: 14400 },
      'gemini-weekly': { remaining_fraction: 0.88, reset_time: futureGeminiWk, reset_in_seconds: 518400 },
      'disabled-5h': { remaining_fraction: 0.5, disabled: true },
    });
    assert.equal(cliNormalized.length, 2);
    assert.equal(cliNormalized[0].displayName, 'Gemini Models');
    assert.equal(cliNormalized[0].buckets[0].window, '5h');
    assert.equal(cliNormalized[0].buckets[0].resetTime, futureGemini5h);
    assert.equal(cliNormalized[1].displayName, 'Claude and GPT models');
    assert.equal(cliNormalized[1].buckets[0].resetTime, undefined, 'epoch-0 placeholder reset_time must map to undefined');
    assert.equal(cliNormalized[1].buckets[1].resetTime, futureGeminiWk);

    const quotaTmpDir = join(TMP_ROOT, 'quota');
    mkdirSync(quotaTmpDir, { recursive: true });
    const cacheFile = join(quotaTmpDir, 'quota-cache.json');
    const missingPortFile = join(quotaTmpDir, 'MissingDevToolsActivePort');
    const now = 1_800_000_000_000;
    const hashA = emailHashOf('account-a@example.com');
    const hashB = emailHashOf('account-b@example.com');

    writeFileSync(cacheFile, JSON.stringify({
      version: 2,
      entries: {
        [`cdp:${hashA}`]: {
          groups: mockGroups,
          at: now - 60_000,
          source: 'antigravity-cdp',
          emailHash: hashA,
        },
      },
    }), 'utf8');

    const qpFresh = createQuotaProvider(
      { ...DEFAULT_CONFIG, quotaStaleLimitSec: 180, enableAntigravityCdpBridge: true, enableAgyCliQuotaBridge: false },
      missingPortFile,
      cacheFile,
      () => now
    );

    const resA = await qpFresh.getQuota({
      activeAccount: { instanceId: 'antigravity_a', displayName: 'A', emailHash: hashA },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 2,
      exhaustions: [],
    });
    assert.equal(resA.groups.length, 2);
    assert.equal(resA.stale, true);

    const resB = await qpFresh.getQuota({
      activeAccount: { instanceId: 'antigravity_b', displayName: 'B', emailHash: hashB },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 2,
      exhaustions: [],
    });
    assert.equal(resB.groups.length, 0);
    assert.equal(resB.reason, 'account-mismatch');

    writeFileSync(cacheFile, JSON.stringify({
      version: 2,
      entries: {
        [`cdp:${hashA}`]: {
          groups: mockGroups,
          at: now - 300_000,
          source: 'antigravity-cdp',
          emailHash: hashA,
        },
      },
    }), 'utf8');
    const qpExpired = createQuotaProvider(
      { ...DEFAULT_CONFIG, quotaStaleLimitSec: 180, enableAntigravityCdpBridge: true, enableAgyCliQuotaBridge: false },
      missingPortFile,
      cacheFile,
      () => now
    );
    const resExpired = await qpExpired.getQuota({
      activeAccount: { instanceId: 'antigravity_a', displayName: 'A', emailHash: hashA },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 2,
      exhaustions: [],
    });
    assert.equal(resExpired.groups.length, 0);
    assert.equal(resExpired.reason, 'cdp-missing-port');
    assert.equal(resExpired.expiredAt, now - 300_000);

    const resetIsoA = new Date(now + 7200_000).toISOString();
    const resetIsoC = new Date(now + 3600_000).toISOString();
    const resEx = await qpExpired.getQuota({
      activeAccount: { instanceId: 'antigravity_a', displayName: 'A', emailHash: hashA },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 3,
      exhaustions: [
        { instanceId: 'antigravity_a', displayName: 'A', pool: 'Gemini', window: '5h', resetTime: resetIsoA, detectedAtMs: now - 10_000 },
        { instanceId: 'antigravity_c', displayName: 'C', pool: 'Gemini', window: '5h', resetTime: resetIsoC, detectedAtMs: now - 20_000 },
      ],
    });
    assert.equal(resEx.source, 't3-statev2-error');
    assert.equal(resEx.groups.length, 1);
    assert.equal(resEx.cooldownAccounts.length, 1);

    // Mocked CDP unreachable + CLI statusLine ok
    const cliCacheOk = join(quotaTmpDir, 'cli-ok-cache.json');
    const qpCliOk = createQuotaProvider(
      { ...DEFAULT_CONFIG, enableAntigravityCdpBridge: true, enableAgyCliQuotaBridge: true, agyCliQuotaIntervalSec: 60 },
      missingPortFile,
      cliCacheOk,
      () => now,
      {
        fetchCdp: async () => ({ status: 'unreachable', emailHash: '', groups: null }),
        fetchCli: async () => ({ status: 'ok', emailHash: hashA, groups: cliNormalized }),
      }
    );
    const resCliA = await qpCliOk.getQuota({
      activeAccount: { instanceId: 'antigravity_a', displayName: 'A', emailHash: hashA },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 2,
      exhaustions: [],
    });
    assert.equal(resCliA.source, 'agy-cli-statusline');
    assert.equal(resCliA.stale, false);
    assert.equal(resCliA.groups.length, 2);

    const resCliB = await qpCliOk.getQuota({
      activeAccount: { instanceId: 'antigravity_b', displayName: 'B', emailHash: hashB },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 2,
      exhaustions: [],
    });
    assert.equal(resCliB.groups.length, 0);
    assert.equal(resCliB.reason, 'account-mismatch');

    // Mocked CLI unauthenticated -> cli-unauthenticated reason
    const cliCacheUnauth = join(quotaTmpDir, 'cli-unauth-cache.json');
    const qpCliUnauth = createQuotaProvider(
      { ...DEFAULT_CONFIG, enableAntigravityCdpBridge: true, enableAgyCliQuotaBridge: true },
      missingPortFile,
      cliCacheUnauth,
      () => now,
      {
        fetchCdp: async () => ({ status: 'missing-port', emailHash: '', groups: null }),
        fetchCli: async () => ({ status: 'cli-unauthenticated', emailHash: '', groups: null }),
      }
    );
    const resUnauth = await qpCliUnauth.getQuota({
      activeAccount: { instanceId: 'antigravity_a', displayName: 'A', emailHash: hashA },
      activeDriver: 'antigravity',
      antigravityInstanceCount: 1,
      exhaustions: [],
    });
    assert.equal(resUnauth.groups.length, 0);
    assert.equal(resUnauth.reason, 'cli-unauthenticated');
  }
  console.log('[PASS] Per-account quota isolation, stale expiry, exhaustion overlay & agy CLI bridge verified');

  // 5. Settings normalization, persistence & usage history aggregation
  const cfgDir = join(TMP_ROOT, 'cfg');
  mkdirSync(cfgDir, { recursive: true });
  const savedCfg = saveConfig({
    settingsLanguage: 'zh-TW',
    cacheWarnMin: 5,
    cacheColdMin: 3,
    usageScope: 'all',
    autoCompactEnabled: false,
    autoCompactThresholdPct: 80,
  }, cfgDir);
  assert.equal(savedCfg.settingsLanguage, 'zh-TW');
  assert.equal(savedCfg.cacheWarnMin, 5);
  assert.ok(savedCfg.cacheColdMin > savedCfg.cacheWarnMin);
  assert.equal(savedCfg.autoCompactEnabled, false);
  assert.equal(savedCfg.autoCompactThresholdPct, 80);
  assert.equal(normalizeConfig({ density: 'spacious' }).density, 'spacious');
  assert.equal(normalizeConfig({ autoCompactThresholdPct: 10 }).autoCompactThresholdPct, 85);
  assert.equal(normalizeConfig({ autoCompactThresholdPct: 99 }).autoCompactThresholdPct, 85);
  assert.equal(normalizeConfig({ enableAgyCliQuotaBridge: false }).enableAgyCliQuotaBridge, false);
  assert.equal(normalizeConfig({ enableAgyCliQuotaBridge: true }).enableAgyCliQuotaBridge, true);
  assert.equal(normalizeConfig({ agyCliQuotaIntervalSec: 120 }).agyCliQuotaIntervalSec, 120);
  assert.equal(normalizeConfig({ agyCliQuotaIntervalSec: 5 }).agyCliQuotaIntervalSec, 60);
  assert.equal(normalizeConfig({ agyCliQuotaIntervalSec: 9999 }).agyCliQuotaIntervalSec, 60);

  const safePatch = filterUiSettingsPatch({
    language: 'zh-CN',
    autoCompactEnabled: true,
    autoCompactThresholdPct: 85,
    quotaToken: 'secret',
    httpBridgePort: 9999,
  });
  assert.deepEqual(safePatch, { language: 'zh-CN', autoCompactEnabled: true, autoCompactThresholdPct: 85 });
  assert.equal('quotaToken' in sanitizePublicSettings({ quotaToken: 'abc', language: 'en' }), false);

  // 5b. Auto-compact state machine verification
  {
    let fakeNow = 1_800_000_000_000;
    const ctrl = createAutoCompactController({
      now: () => fakeNow,
      settleMs: 1500,
      cooldownMs: 60_000,
      recentWindowMs: 180_000,
    });
    const base = {
      enabled: true,
      thresholdPct: 85,
      threadId: 'thread-auto-1',
      maxContextTokens: 100_000,
      canCompact: true,
      compactionRunning: false,
      compactedAwaitingNextTurn: false,
    };

    // Active streaming turn at 90% must not interrupt
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 90_000, isRunning: true, lastStepEpochMs: fakeNow }),
      { shouldTrigger: false, status: 'waiting-turn', usedPctNum: 90 }
    );

    // Cold historical thread (never observed live and old timestamp) must stay untouched
    assert.deepEqual(
      ctrl.evaluate({
        ...base,
        threadId: 'thread-hist-1',
        contextTokens: 90_000,
        isRunning: false,
        lastStepEpochMs: fakeNow - 600_000,
      }),
      { shouldTrigger: false, status: 'historical-idle', usedPctNum: 90 }
    );

    // Turn finishes idle at 86% -> settles first, then triggers after settleMs
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 86_000, isRunning: false, lastStepEpochMs: fakeNow }),
      { shouldTrigger: false, status: 'settling', usedPctNum: 86 }
    );
    fakeNow += 1600;
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 86_000, isRunning: false, lastStepEpochMs: fakeNow - 1600 }),
      { shouldTrigger: true, status: 'trigger', usedPctNum: 86 }
    );

    // Lock same compaction epoch even past cooldownMs when tokens haven't dropped yet
    ctrl.markTriggered('thread-auto-1', 86_000);
    fakeNow += 120_000;
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 86_000, isRunning: false, lastStepEpochMs: fakeNow }),
      { shouldTrigger: false, status: 'locked-same-epoch', usedPctNum: 86 }
    );

    // Fresh controller after daemon restart immediately post-/compact stays locked
    const restartedCtrl = createAutoCompactController({ now: () => fakeNow });
    assert.deepEqual(
      restartedCtrl.evaluate({
        ...base,
        contextTokens: 92_000,
        isRunning: false,
        compactedAwaitingNextTurn: true,
        lastStepEpochMs: fakeNow,
      }),
      { shouldTrigger: false, status: 'compacted', usedPctNum: 92 }
    );
    assert.deepEqual(
      restartedCtrl.evaluate({
        ...base,
        contextTokens: 92_000,
        isRunning: false,
        compactedAwaitingNextTurn: false,
        lastStepEpochMs: fakeNow,
      }),
      { shouldTrigger: false, status: 'locked-same-epoch', usedPctNum: 92 }
    );

    // Unlocks once post-compaction turn drops tokens below 85% of locked value, then triggers again at >= 85%
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 25_000, isRunning: false, lastStepEpochMs: fakeNow }),
      { shouldTrigger: false, status: 'below-threshold', usedPctNum: 25 }
    );
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 85_000, isRunning: false, lastStepEpochMs: fakeNow }),
      { shouldTrigger: false, status: 'settling', usedPctNum: 85 }
    );
    fakeNow += 1600;
    assert.deepEqual(
      ctrl.evaluate({ ...base, contextTokens: 85_000, isRunning: false, lastStepEpochMs: fakeNow - 1600 }),
      { shouldTrigger: true, status: 'trigger', usedPctNum: 85 }
    );

    // Disabled switch suppresses triggering
    assert.deepEqual(
      ctrl.evaluate({ ...base, enabled: false, contextTokens: 92_000, isRunning: false, lastStepEpochMs: fakeNow }),
      { shouldTrigger: false, status: 'disabled', usedPctNum: 92 }
    );
    console.log('[PASS] Auto-compact state machine verified');
  }

  const dupSum = summarizeUsage([
    { id: 'r1:abc', at: Date.UTC(2026, 10, 28, 4, 0, 0), model: 'Gemini 4 Neon', uncached: 10, cacheRead: 100, cacheWrite: 0, output: 5 },
    { id: 'r1:abc', at: Date.UTC(2026, 10, 28, 4, 0, 0), model: 'Gemini 4 Neon', uncached: 10, cacheRead: 120, cacheWrite: 0, output: 15 },
    { id: 'r1:xyz', at: Date.UTC(2026, 10, 28, 5, 0, 0), model: 'Claude Opus 4.6', uncached: 20, cacheRead: 80, cacheWrite: 0, output: 10 },
  ]);
  assert.equal(dupSum.days.length, 1);
  assert.equal(dupSum.days[0].requests, 2);
  assert.equal(dupSum.days[0].output, 25);

  const hist = createUsageHistory({
    getDirectories: () => resolveUsageDirectories(undefined, 't3'),
    readRequests: () => [],
    readExtraRequests: () => [{ id: 'extra:1', at: Date.UTC(2026, 10, 28, 6, 0, 0), model: 'Codex', uncached: 50, cacheRead: 0, cacheWrite: 0, output: 10 }],
  });
  assert.equal(normalizeConfig({ autoLaunchAntigravityForQuota: true }).autoLaunchAntigravityForQuota, true);
  const histRes = await hist.read({ scope: 't3' });
  assert.equal(histRes.ready, true);
  assert.ok(histRes.days.length >= 1);
  console.log('[PASS] Config validation/persistence & usage history engine verified');

  // 6. Runtime bundle syntax, adapter diagnostics & preview HTML check
  const bundle = buildRuntimeBundle(Date.now());
  assert.equal(UI_VERSION, 13);
  assert.equal(FLAGLESS_RESTART_WINDOW_MS, 60_000, 'flagless T3 may only be auto-restarted within 60s of launch');
  assert.ok(RESTART_COOLDOWN_MS >= 10 * 60_000, 'auto-restart must be rate-limited to avoid loops');
  assert.ok(SHORTCUT_RECHECK_MS > 0 && SHORTCUT_RECHECK_MS <= 10 * 60_000, 'shortcut flags must be re-checked periodically');
  {
    const injSrc = readFileSync(new URL('../src/injector.mjs', import.meta.url), 'utf8');
    const repairFn = injSrc.slice(injSrc.indexOf('function maybeAutoRepairWindowsShortcuts'), injSrc.indexOf('function maybeEnsureWindowsT3'));
    assert.ok(repairFn.includes('execFile(') && !repairFn.includes('execFileSync('), 'shortcut repair must run async and never block tick()');
  }
  assert.ok(bundle.code.includes('loopGuard') && bundle.code.includes('o.contains(s)'),
    'Runtime bundle must include the remount-loop circuit breaker and nested-shell filter');
  assert.doesNotThrow(() => new Function(bundle.code), 'Runtime bundle must parse with zero syntax errors');
  assert.ok(
    bundle.code.includes('data-side-chat-pane') &&
    bundle.code.includes('t3-capsule-tab') &&
    bundle.code.includes('t3-capsule-right-dock') &&
    bundle.code.includes('triggerCompact') &&
    bundle.code.includes('onCompactContext') &&
    bundle.code.includes('noQuotaOffline') &&
    bundle.code.includes('noQuotaCliAuth') &&
    bundle.code.includes('diagnose') &&
    bundle.code.includes('seenControls'),
    'Runtime bundle must include /btw multi-composer, native right tab, auto-dock sidebar, auto-compact trigger, offline/CLI-auth copy, diagnose(), and seenControls dedup'
  );

  // 6b. Update-resilience: dynamic port/DB discovery, SQLite schema versioning & ASAR reader
  {
    const resTmp = join(TMP_ROOT, 'resilience');
    const appDataDir = join(resTmp, 'appdata');
    const v2PortDir = join(appDataDir, 't3code-v2');
    const v3PortDir = join(appDataDir, 't3code-v3');
    mkdirSync(v2PortDir, { recursive: true });
    mkdirSync(v3PortDir, { recursive: true });
    const p2 = join(v2PortDir, 'DevToolsActivePort');
    const p3 = join(v3PortDir, 'DevToolsActivePort');
    writeFileSync(p2, '50001\n/devtools/browser/a\n', 'utf8');
    writeFileSync(p3, '50002\n/devtools/browser/b\n', 'utf8');
    utimesSync(p2, new Date(1_700_000_000_000), new Date(1_700_000_000_000));
    utimesSync(p3, new Date(1_800_000_000_000), new Date(1_800_000_000_000));
    assert.equal(resolveT3DevToolsPortFile('win32', { APPDATA: appDataDir }), p3);

    const udDir = join(resTmp, 'userdata');
    mkdirSync(udDir, { recursive: true });
    const dbV2 = join(udDir, 'statev2.sqlite');
    const dbV3 = join(udDir, 'statev3.sqlite');
    const sq2 = new DatabaseSync(dbV2);
    sq2.exec('CREATE TABLE orchestration_v2_projection_runs (run_id TEXT);');
    sq2.close();
    const sq3 = new DatabaseSync(dbV3);
    sq3.exec(`
      CREATE TABLE orchestration_v3_projection_threads (thread_id TEXT);
      CREATE TABLE orchestration_v3_projection_runs (run_id TEXT);
      CREATE TABLE orchestration_v3_projection_run_attempts (thread_id TEXT);
      CREATE TABLE orchestration_v3_projection_provider_threads (thread_id TEXT);
      CREATE TABLE orchestration_v3_projection_provider_turns (thread_id TEXT);
      CREATE TABLE orchestration_v3_projection_turn_items (thread_id TEXT);
    `);
    const resolvedSchema = resolveT3SqliteTables(sq3);
    assert.equal(resolvedSchema.schemaVersion, 3);
    assert.equal(resolvedSchema.tables.runs, 'orchestration_v3_projection_runs');
    assert.equal(resolvedSchema.missing.length, 0);
    sq3.close();
    utimesSync(dbV2, new Date(1_700_000_000_000), new Date(1_700_000_000_000));
    utimesSync(dbV3, new Date(1_800_000_000_000), new Date(1_800_000_000_000));
    assert.equal(resolveT3StateDbPath(udDir), dbV3);

    // Synthetic Electron ASAR archive matching standard 16-byte header prefix
    const pkgJson = Buffer.from(JSON.stringify({ name: 't3code-test', version: '9.9.9-test' }), 'utf8');
    const headerJson = Buffer.from(JSON.stringify({
      files: { 'package.json': { size: pkgJson.length, offset: '0' } },
    }), 'utf8');
    const alignedLen = Math.ceil(headerJson.length / 4) * 4;
    const headerBuf = Buffer.alloc(8 + alignedLen);
    headerBuf.writeUInt32LE(4 + alignedLen, 0);
    headerBuf.writeUInt32LE(headerJson.length, 4);
    headerJson.copy(headerBuf, 8);
    const sizePickle = Buffer.alloc(8);
    sizePickle.writeUInt32LE(4, 0);
    sizePickle.writeUInt32LE(headerBuf.length, 4);
    const asarFile = join(resTmp, 'synthetic.asar');
    writeFileSync(asarFile, Buffer.concat([sizePickle, headerBuf, pkgJson]));
    assert.equal(readAsarPackageVersion(asarFile), '9.9.9-test');

    const localAsar = resolveT3AsarPath();
    if (localAsar) {
      const ver = readAsarPackageVersion(localAsar);
      assert.ok(ver.length > 0, 'local app.asar version should be readable');
      console.log(`[INFO] Local T3 Code app.asar version: ${ver} (${localAsar})`);
    }
    console.log('[PASS] Update-resilience checks (t3code-v*, statev*, SQLite v*, ASAR version) verified');
  }
  const preview = renderPreviewHtml({
    ...snap,
    modelText: 'Orchestrator Gemini 4 Neon (High)',
    quota: { groups: liveGroups || mockGroups, at: Date.now(), stale: false },
    prefs: DEFAULT_CONFIG,
    usage: histRes,
  });
  assert.ok(preview.includes('t3-capsule-strip') && preview.includes('tok/s') && preview.includes('sidebarMount'));
  const ctxIdx = preview.indexOf('data-k="pillCtx"');
  const cacheIdx = preview.indexOf('data-el="pillCache"');
  const speedIdx = preview.indexOf('data-el="pillSpeed"');
  assert.ok(ctxIdx > 0 && cacheIdx > ctxIdx && speedIdx > cacheIdx, 'cache pill must render between context % and speed');
  console.log(`[PASS] Runtime bundle syntax valid (${bundle.code.length} bytes) & preview HTML generated`);

  // 7. Ephemeral loopback HTTP bridge self-test
  let bridgeSettings = { ...DEFAULT_CONFIG };
  const server = startHttpBridge({
    port: 0,
    getStatus: () => ({ cdp: 'test', pages: 0 }),
    getQuota: () => ({ groups: mockGroups }),
    getSettings: () => bridgeSettings,
    saveSettings: patch => (bridgeSettings = { ...bridgeSettings, ...patch }),
    getUsage: async () => histRes,
    getDoctor: async () => ({ ok: true, nodeSupported: true, checks: { sqlite: { status: 'ok' } } }),
  });
  await new Promise(resolve => server.once('listening', resolve));
  const { port } = server.address();
  try {
    const rOpt = await fetch(`http://127.0.0.1:${port}/api/settings`, { method: 'OPTIONS' });
    assert.equal(rOpt.status, 204);
    assert.equal(rOpt.headers.get('access-control-allow-origin'), '*');

    const r1 = await fetch(`http://127.0.0.1:${port}/health`);
    assert.equal(r1.status, 200);
    assert.equal((await r1.json()).ok, true);

    const r2 = await fetch(`http://127.0.0.1:${port}/t3-quota.json`);
    assert.equal(r2.status, 200);
    assert.equal((await r2.json()).accounts.length, 2);

    const rSet = await fetch(`http://127.0.0.1:${port}/api/settings`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ density: 'standard', quotaToken: 'blocked' }),
    });
    assert.equal(rSet.status, 200);
    const jSet = await rSet.json();
    assert.equal(jSet.density, 'standard');
    assert.equal('quotaToken' in jSet, false);

    const rUsage = await fetch(`http://127.0.0.1:${port}/api/usage`);
    assert.equal(rUsage.status, 200);
    assert.equal((await rUsage.json()).ready, true);

    const rDoc = await fetch(`http://127.0.0.1:${port}/api/doctor`);
    assert.equal(rDoc.status, 200);
    assert.equal((await rDoc.json()).ok, true);
    console.log(`[PASS] Loopback HTTP bridge verified on 127.0.0.1:${port}`);
  } finally {
    await new Promise(resolve => server.close(resolve));
  }
} finally {
  rmSync(TMP_ROOT, { recursive: true, force: true });
}
