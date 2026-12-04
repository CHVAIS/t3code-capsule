import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { createBubbleColorStore } from '../src/bubble_colors.mjs';
import {
  THEME_ACCENTS,
  UI_VERSION,
  buildPresentationCode,
  buildRuntimeBundle,
  createNodePresentation,
  extractThreadIdFromRoute,
  isValidThreadId,
  renderPreviewHtml,
} from '../src/capsule_ui.mjs';
import { createT3ComposerPicker } from '../src/composer_picker.mjs';
import { desktopPetTurnState, isConversationId, isProjectId } from '../src/desktop_pet.mjs';
import { classifyRequestError, visibleLocalRequestError } from '../src/errors.mjs';
import { acquireSingleInstanceLock, createAutoCompactController, filterUiSettingsPatch, sanitizePublicSettings, startHttpBridge, FLAGLESS_RESTART_WINDOW_MS, RESTART_COOLDOWN_MS, SHORTCUT_RECHECK_MS } from '../src/injector.mjs';
import { buildPetView, createPetImageStore, INPUT_PET_CSS, petSignature } from '../src/input_pet.mjs';
import {
  HTML_WALLPAPER_MAX_BYTES,
  LAUNCH_PANEL_CSS,
  WALLPAPER_MAX_ITEMS,
  buildLaunchView,
  createWallpaperStore,
  launchGreeting,
  launchSignature,
  modelShares,
  quotaPace,
} from '../src/launch_panel.mjs';
import { summarizeConversationSpeed, summarizeGeneration, summarizeTurnQueue } from '../src/metrics.mjs';
import { createMotionThemes } from '../src/motion_themes.mjs';
import { classifyQuotaFailure, createQuotaScheduler } from '../src/quota_scheduler.mjs';
import { SIDEBAR_HTML } from '../src/sidebar_ui.mjs';
import { createSqliteSnapshotCache, sqlitePairStamp } from '../src/sqlite_cache.mjs';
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
import {
  T3_DOM_SELECTORS,
  T3_DRAFT_STORE_MATCHERS,
  T3_FIBER_PROPS,
  buildNativeModelBubbleCss,
  readAsarPackageVersion,
  resolveT3SqliteTables,
} from '../src/t3_adapter.mjs';
import { checkUpstream } from '../scripts/check-upstream.mjs';
import { classifyModelPool, inspectThread, readLatestT3TurnError, readThreadTimeline, resolveThreadMapping } from '../src/telemetry.mjs';
import { buildUsageUiCode, createNodeUsagePresentation, createUsageHistory, summarizeUsage } from '../src/usage_history.mjs';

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
  assert.equal(normalizeConfig({}).autoCompactThresholdK, 200);
  assert.equal(normalizeConfig({ autoCompactThresholdK: 0 }).autoCompactThresholdK, 0);
  assert.equal(normalizeConfig({ autoCompactThresholdK: 350 }).autoCompactThresholdK, 350);
  assert.equal(normalizeConfig({ autoCompactThresholdK: 5000 }).autoCompactThresholdK, 200);
  assert.deepEqual(filterUiSettingsPatch({ autoCompactThresholdK: 150 }), { autoCompactThresholdK: 150 });
  assert.equal(normalizeConfig({ enableAgyCliQuotaBridge: false }).enableAgyCliQuotaBridge, false);
  assert.equal(normalizeConfig({ enableAgyCliQuotaBridge: true }).enableAgyCliQuotaBridge, true);
  assert.equal(normalizeConfig({ agyCliQuotaIntervalSec: 120 }).agyCliQuotaIntervalSec, 120);
  assert.equal(normalizeConfig({ agyCliQuotaIntervalSec: 5 }).agyCliQuotaIntervalSec, 60);
  assert.equal(normalizeConfig({ agyCliQuotaIntervalSec: 9999 }).agyCliQuotaIntervalSec, 60);
  assert.equal(normalizeConfig({ showWeeklyInCompact: true }).showWeeklyInCompact, true);

  const safePatch = filterUiSettingsPatch({
    language: 'zh-CN',
    autoCompactEnabled: true,
    autoCompactThresholdPct: 85,
    showWeeklyInCompact: true,
    quotaToken: 'secret',
    httpBridgePort: 9999,
  });
  assert.deepEqual(safePatch, { language: 'zh-CN', autoCompactEnabled: true, autoCompactThresholdPct: 85, showWeeklyInCompact: true });
  assert.equal('quotaToken' in sanitizePublicSettings({ quotaToken: 'abc', language: 'en' }), false);

  // 5a. Absolute k-token auto-compact threshold (1M window: 85% alone would wait until 850k)
  {
    let t = 1_900_000_000_000;
    const kc = createAutoCompactController({ now: () => t, settleMs: 1500 });
    const kb = { enabled: true, thresholdPct: 85, thresholdK: 200, threadId: 'thread-k', maxContextTokens: 1_000_000, canCompact: true, isRunning: false };
    assert.equal(kc.evaluate({ ...kb, contextTokens: 150_000, lastStepEpochMs: t }).status, 'below-threshold');
    assert.equal(kc.evaluate({ ...kb, contextTokens: 210_000, lastStepEpochMs: t }).status, 'settling');
    t += 1600;
    assert.deepEqual(kc.evaluate({ ...kb, contextTokens: 210_000, lastStepEpochMs: t - 1600 }), { shouldTrigger: true, status: 'trigger', usedPctNum: 21 });
    kc.markTriggered('thread-k', 210_000);
    assert.equal(kc.evaluate({ ...kb, contextTokens: 210_000, lastStepEpochMs: t }).status, 'locked-same-epoch');
    // compaction drops tokens -> lock released, back below threshold
    assert.equal(kc.evaluate({ ...kb, contextTokens: 40_000, lastStepEpochMs: t }).status, 'below-threshold');
    // thresholdK = 0 disables the absolute budget; % rule still applies
    assert.equal(kc.evaluate({ ...kb, threadId: 'thread-k0', thresholdK: 0, contextTokens: 400_000, lastStepEpochMs: t }).status, 'below-threshold');
    // unknown window size: absolute budget still works
    assert.equal(kc.evaluate({ ...kb, threadId: 'thread-nomax', maxContextTokens: 0, contextTokens: 250_000, lastStepEpochMs: t }).status, 'settling');
  }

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

  // 5c. Single-instance lockfile behavior (fresh, live duplicate, dead PID, pre-boot timestamp, release guard)
  {
    const lockPath = join(TMP_ROOT, '.injector-test.lock');
    const now = 1_800_000_000_000;
    const lock1 = acquireSingleInstanceLock(lockPath, {
      pid: 11111,
      nowMs: () => now,
      uptimeSec: () => 3600,
      isPidAlive: p => p === 11111,
    });
    assert.equal(lock1.acquired, true);

    const dup = acquireSingleInstanceLock(lockPath, {
      pid: 22222,
      nowMs: () => now + 1000,
      uptimeSec: () => 3601,
      isPidAlive: p => p === 11111,
    });
    assert.equal(dup.acquired, false);
    assert.equal(dup.existingPid, 11111);

    // Another PID's release() must not remove lock1's lockfile
    dup.release();
    assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).pid, 11111);
    lock1.release();

    // Dead PID lockfile is reclaimed
    writeFileSync(lockPath, JSON.stringify({ pid: 33333, startedAtMs: now - 10_000 }), 'utf8');
    const reclaimedDead = acquireSingleInstanceLock(lockPath, {
      pid: 44444,
      nowMs: () => now,
      uptimeSec: () => 3600,
      isPidAlive: () => false,
    });
    assert.equal(reclaimedDead.acquired, true);
    assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).pid, 44444);
    reclaimedDead.release();

    // Pre-boot timestamp lockfile (even if PID was reused after reboot) is reclaimed
    writeFileSync(lockPath, JSON.stringify({ pid: 55555, startedAtMs: now - 7_200_000 }), 'utf8');
    const reclaimedBoot = acquireSingleInstanceLock(lockPath, {
      pid: 66666,
      nowMs: () => now,
      uptimeSec: () => 600,
      isPidAlive: p => p === 55555,
    });
    assert.equal(reclaimedBoot.acquired, true);
    assert.equal(JSON.parse(readFileSync(lockPath, 'utf8')).pid, 66666);
    reclaimedBoot.release();
  }
  console.log('[PASS] Config validation/persistence, single-instance lock & usage history engine verified');

  // 6. Runtime bundle syntax, adapter diagnostics & preview HTML check
  assert.equal(isValidThreadId('689262f8-1c7c-468f-b746-5595a172ba85'), true);
  assert.equal(isValidThreadId('mcp:launch:3e666ac5872b724f3663c6f7f837959201d6711fad3f62df197a0499d4baf6b9'), true);
  assert.equal(isValidThreadId('thread:subagent:eddcdab07d166eb7'), true);
  assert.equal(isValidThreadId('thread-auto-1'), true);
  for (const bad of ['new', 'draft', 'settings', 'home', 'a/b', '', '   ']) {
    assert.equal(isValidThreadId(bad), false, `expected invalid threadId: ${JSON.stringify(bad)}`);
  }

  assert.equal(
    extractThreadIdFromRoute('/', '#/6861f9b5-40ba-483c-b6d1-7919d12a912d/mcp%3Alaunch%3A3e666ac5872b724f3663c6f7f837959201d6711fad3f62df197a0499d4baf6b9'),
    'mcp:launch:3e666ac5872b724f3663c6f7f837959201d6711fad3f62df197a0499d4baf6b9'
  );
  assert.equal(
    extractThreadIdFromRoute('/', '#/6861f9b5-40ba-483c-b6d1-7919d12a912d/689262f8-1c7c-468f-b746-5595a172ba85'),
    '689262f8-1c7c-468f-b746-5595a172ba85'
  );
  assert.equal(
    extractThreadIdFromRoute('/', '#/6861f9b5-40ba-483c-b6d1-7919d12a912d/thread%3Asubagent%3Aeddcdab07d166eb7'),
    'thread:subagent:eddcdab07d166eb7'
  );
  assert.equal(extractThreadIdFromRoute('/', '#/6861f9b5-40ba-483c-b6d1-7919d12a912d/new'), '');
  assert.equal(extractThreadIdFromRoute('/', '#/settings'), '');

  // Synthetic SQLite multi-attempt fallback for non-UUID threads
  {
    const pbVarint = n => {
      let v = BigInt(n);
      const out = [];
      while (v >= 0x80n) {
        out.push(Number((v & 0x7fn) | 0x80n));
        v >>= 7n;
      }
      out.push(Number(v));
      return Buffer.from(out);
    };
    const pbFieldVarint = (fn, n) => Buffer.concat([pbVarint((fn << 3) | 0), pbVarint(n)]);
    const pbFieldBytes = (fn, buf) => Buffer.concat([pbVarint((fn << 3) | 2), pbVarint(buf.length), buf]);

    const synthUd = join(TMP_ROOT, 'multi-attempt-ud');
    mkdirSync(synthUd, { recursive: true });
    writeFileSync(join(synthUd, 'settings.json'), JSON.stringify({
      providerInstances: {
        antigravity_4_benign: { driver: 'antigravity', displayName: '4_benign', enabled: true },
        antigravity_5_lucu00: { driver: 'antigravity', displayName: '5_lucu00', enabled: true },
      },
    }), 'utf8');

    const mcpTid = 'mcp:launch:deadbeef00112233445566778899aabbccddeeff00112233445566778899aabbcc';
    const prevNative = '11111111-1111-4111-8111-111111111111';
    const currNative = '22222222-2222-4222-8222-222222222222';

    const stateDb = new DatabaseSync(join(synthUd, 'statev2.sqlite'));
    stateDb.exec(`
      CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, default_provider TEXT, provider_instance_id TEXT, active_provider_thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT, ordinal INTEGER, provider TEXT, provider_instance_id TEXT, provider_thread_id TEXT, status TEXT, payload_json TEXT);
      CREATE TABLE orchestration_v2_projection_run_attempts (thread_id TEXT, provider_instance_id TEXT, provider_thread_id TEXT, payload_json TEXT);
      CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT, provider_thread_id TEXT, provider_instance_id TEXT, driver TEXT, status TEXT, updated_at TEXT);
      CREATE TABLE orchestration_v2_projection_provider_turns (thread_id TEXT, payload_json TEXT, token_usage_json TEXT, used_tokens INTEGER, max_tokens INTEGER, updated_at TEXT);
      CREATE TABLE orchestration_v2_projection_turn_items (thread_id TEXT, run_id TEXT, ordinal INTEGER, type TEXT, status TEXT, updated_at TEXT, payload_json TEXT);
    `);
    stateDb.prepare('INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, ?)').run(
      mcpTid, 'antigravity_5_lucu00', 'antigravity_5_lucu00', `provider-thread:provider:antigravity:native-thread:${currNative}`
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      'run:1', mcpTid, 1, 'antigravity_4_benign', 'antigravity_4_benign', `provider-thread:provider:antigravity:native-thread:${prevNative}`, 'failed',
      JSON.stringify({ modelSelection: { model: 'claude-opus-5-5' } })
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      'run:2', mcpTid, 2, 'antigravity_5_lucu00', 'antigravity_5_lucu00', `provider-thread:provider:antigravity:native-thread:${currNative}`, 'running',
      JSON.stringify({ modelSelection: { model: 'claude-opus-5-5' } })
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_run_attempts VALUES (?, ?, ?, ?)').run(
      mcpTid, 'antigravity_4_benign', `provider-thread:provider:antigravity:native-thread:${prevNative}`,
      JSON.stringify({ nativeThreadId: prevNative, providerInstanceId: 'antigravity_4_benign' })
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_run_attempts VALUES (?, ?, ?, ?)').run(
      mcpTid, 'antigravity_5_lucu00', `provider-thread:provider:antigravity:native-thread:${currNative}`,
      JSON.stringify({ nativeThreadId: currNative, providerInstanceId: 'antigravity_5_lucu00' })
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?, ?, ?, ?, ?)').run(
      mcpTid, `provider-thread:provider:antigravity:native-thread:${currNative}`, 'antigravity_5_lucu00', 'antigravity', 'active', '2026-11-28T14:50:00.000Z'
    );
    stateDb.close();

    const prevDir = join(synthUd, 'providers', 'antigravity', antigravityProfileHash('antigravity_4_benign'), 'antigravity-acp', 'conversations');
    const currDir = join(synthUd, 'providers', 'antigravity', antigravityProfileHash('antigravity_5_lucu00'), 'antigravity-acp', 'conversations');
    mkdirSync(prevDir, { recursive: true });
    mkdirSync(currDir, { recursive: true });

    const usagePb = Buffer.concat([
      pbFieldVarint(2, 1000),
      pbFieldVarint(3, 250),
      pbFieldVarint(5, 19000),
      pbFieldVarint(9, 50),
      pbFieldVarint(10, 200),
    ]);
    const m10Pb = pbFieldVarint(4, 200000);
    const m9Pb = pbFieldBytes(10, m10Pb);
    const m1Pb = Buffer.concat([pbFieldBytes(4, usagePb), pbFieldBytes(9, m9Pb)]);
    const genBlob = pbFieldBytes(1, m1Pb);

    const prevDb = new DatabaseSync(join(prevDir, `${prevNative}.db`));
    prevDb.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);');
    prevDb.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(genBlob);
    prevDb.close();

    const currDb = new DatabaseSync(join(currDir, `${currNative}.db`));
    currDb.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);');
    currDb.close();

    const mRes = resolveThreadMapping(mcpTid, synthUd);
    assert.equal(mRes.nativeThreadId, currNative);
    assert.ok(mRes.candidateNativeThreads.length >= 2);

    const tRes = inspectThread(mcpTid, synthUd, { instanceId: 'antigravity_5_lucu00', model: 'claude-opus-5-5' });
    assert.equal(tRes.source, 'antigravity-db');
    assert.equal(tRes.providerInstanceId, 'antigravity_5_lucu00');
    assert.equal(tRes.activeAccount?.displayName, '5_lucu00');
    assert.equal(tRes.isRunning, true);
    assert.equal(tRes.contextTokens, 20000);
    assert.equal(tRes.cachedIn, 19000);
    assert.equal(tRes.maxContextTokens, 200000);
    console.log('[PASS] Non-UUID thread extraction & multi-attempt DB fallback verified');
  }

  // 5d. Post-compaction lifecycle & UI presentation verification
  {
    const pbVarint = value => {
      let v = BigInt(value);
      const out = [];
      while (v >= 0x80n) {
        out.push(Number((v & 0x7fn) | 0x80n));
        v >>= 7n;
      }
      out.push(Number(v));
      return Buffer.from(out);
    };
    const pbFieldVarint = (fn, n) => Buffer.concat([pbVarint((fn << 3) | 0), pbVarint(n)]);
    const pbFieldBytes = (fn, buf) => Buffer.concat([pbVarint((fn << 3) | 2), pbVarint(buf.length), buf]);
    const makeGenBlob = ({ uncachedIn, cachedIn, maxCtx, lastStepIndex, stepIndices }) => {
      const usagePb = Buffer.concat([
        pbFieldVarint(2, uncachedIn),
        pbFieldVarint(5, cachedIn),
      ]);
      const m10Pb = pbFieldVarint(4, maxCtx);
      const m9Pb = pbFieldBytes(10, m10Pb);
      const kvPb = Buffer.concat([
        pbFieldBytes(1, Buffer.from('last_step_index', 'utf8')),
        pbFieldBytes(2, Buffer.from(String(lastStepIndex), 'utf8')),
      ]);
      const m1Pb = Buffer.concat([
        pbFieldBytes(4, usagePb),
        pbFieldBytes(9, m9Pb),
        pbFieldBytes(20, kvPb),
      ]);
      return Buffer.concat([
        pbFieldBytes(1, m1Pb),
        ...stepIndices.map(s => pbFieldVarint(2, s)),
      ]);
    };

    const compactUd = join(TMP_ROOT, 'compact-lifecycle-ud');
    mkdirSync(compactUd, { recursive: true });
    writeFileSync(join(compactUd, 'settings.json'), JSON.stringify({
      providerInstances: {
        antigravity: { driver: 'antigravity', displayName: '1_test', enabled: true },
      },
    }), 'utf8');

    const tid = '33333333-3333-4333-8333-333333333333';
    const nativeId = '44444444-4444-4444-8444-444444444444';
    const stateDb = new DatabaseSync(join(compactUd, 'statev2.sqlite'));
    stateDb.exec(`
      CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, default_provider TEXT, provider_instance_id TEXT, active_provider_thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT, ordinal INTEGER, provider TEXT, provider_instance_id TEXT, provider_thread_id TEXT, status TEXT, payload_json TEXT);
      CREATE TABLE orchestration_v2_projection_run_attempts (thread_id TEXT, provider_instance_id TEXT, provider_thread_id TEXT, payload_json TEXT);
      CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT, provider_thread_id TEXT, provider_instance_id TEXT, driver TEXT, status TEXT, updated_at TEXT);
      CREATE TABLE orchestration_v2_projection_provider_turns (thread_id TEXT, payload_json TEXT, token_usage_json TEXT, used_tokens INTEGER, max_tokens INTEGER, updated_at TEXT);
      CREATE TABLE orchestration_v2_projection_turn_items (thread_id TEXT, run_id TEXT, ordinal INTEGER, type TEXT, status TEXT, updated_at TEXT, payload_json TEXT);
    `);
    stateDb.prepare('INSERT INTO orchestration_v2_projection_threads VALUES (?, ?, ?, ?)').run(
      tid, 'antigravity', 'antigravity', `provider-thread:provider:antigravity:native-thread:${nativeId}`
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_runs VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
      'run:1', tid, 1, 'antigravity', 'antigravity', `provider-thread:provider:antigravity:native-thread:${nativeId}`, 'completed',
      JSON.stringify({ modelSelection: { model: 'gemini-4-hydrogen' } })
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_run_attempts VALUES (?, ?, ?, ?)').run(
      tid, 'antigravity', `provider-thread:provider:antigravity:native-thread:${nativeId}`,
      JSON.stringify({ nativeThreadId: nativeId, providerInstanceId: 'antigravity' })
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_provider_threads VALUES (?, ?, ?, ?, ?, ?)').run(
      tid, `provider-thread:provider:antigravity:native-thread:${nativeId}`, 'antigravity', 'antigravity', 'active', '2026-11-29T08:43:35.000Z'
    );
    stateDb.prepare('INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      tid, 'run:2', 2000002, 'compaction', 'completed', '2026-11-29T08:43:35.806Z', '{}'
    );
    stateDb.close();

    const convDir = join(compactUd, 'providers', 'antigravity', antigravityProfileHash('antigravity'), 'antigravity-acp', 'conversations');
    mkdirSync(convDir, { recursive: true });
    const convDbPath = join(convDir, `${nativeId}.db`);

    let stampMs = Date.now();
    const convDb = new DatabaseSync(convDbPath);
    convDb.exec('CREATE TABLE gen_metadata (idx INTEGER PRIMARY KEY, data BLOB); CREATE TABLE steps (idx INTEGER PRIMARY KEY, step_type INTEGER, status INTEGER, metadata BLOB);');
    convDb.prepare('INSERT INTO steps VALUES (0, 14, 3, NULL), (1, 15, 3, NULL), (2, 23, 3, NULL)').run();
    convDb.prepare('INSERT INTO gen_metadata VALUES (0, ?)').run(makeGenBlob({
      uncachedIn: 20_000,
      cachedIn: 400_000,
      maxCtx: 512_000,
      lastStepIndex: 0,
      stepIndices: [1],
    }));
    convDb.close();
    stampMs += 2000;
    utimesSync(convDbPath, new Date(stampMs), new Date(stampMs));

    const s1 = inspectThread(tid, compactUd);
    assert.equal(s1.compactedAwaitingNextTurn, true);
    assert.equal(s1.hasPostCompactionTurn, false);
    assert.equal(s1.contextTokens, 420_000);

    // Stage 2: First post-checkpoint gen_metadata recorded before statev2 logs assistant_message
    const convDb2 = new DatabaseSync(convDbPath);
    convDb2.prepare('INSERT INTO steps VALUES (3, 14, 3, NULL), (4, 15, 3, NULL)').run();
    convDb2.prepare('INSERT INTO gen_metadata VALUES (1, ?)').run(makeGenBlob({
      uncachedIn: 47_000,
      cachedIn: 0,
      maxCtx: 512_000,
      lastStepIndex: 3,
      stepIndices: [4],
    }));
    convDb2.close();
    stampMs += 2000;
    utimesSync(convDbPath, new Date(stampMs), new Date(stampMs));

    const s2 = inspectThread(tid, compactUd);
    assert.equal(s2.compactedAwaitingNextTurn, false);
    assert.equal(s2.hasPostCompactionTurn, true);
    assert.equal(s2.contextTokens, 47_000);

    // Stage 3: Second checkpoint returns to compacted-awaiting-next-turn state
    const convDb3 = new DatabaseSync(convDbPath);
    convDb3.prepare('INSERT INTO steps VALUES (5, 14, 3, NULL), (6, 23, 3, NULL)').run();
    convDb3.close();
    stampMs += 2000;
    utimesSync(convDbPath, new Date(stampMs), new Date(stampMs));

    const s3 = inspectThread(tid, compactUd);
    assert.equal(s3.compactedAwaitingNextTurn, true);
    assert.equal(s3.hasPostCompactionTurn, false);

    // Presentation check for compacted pending vs normal turn
    const uiCtx = { globalThis: {} };
    runInNewContext(buildPresentationCode(), uiCtx);
    const ui = uiCtx.globalThis.__t3CapsuleUI;

    const zhCompacted = ui.computeView({
      contextTokens: 417_477,
      maxContextTokens: 512_000,
      cachedIn: 415_133,
      compactedAwaitingNextTurn: true,
      lastStepEpochMs: Date.now(),
      prefs: { language: 'zh-CN' },
    });
    assert.equal(zhCompacted.pillCtxText, '已压缩 ✓');
    assert.equal(zhCompacted.summaryPctText, '已压缩 ✓');
    assert.equal(zhCompacted.summaryFracText, '下轮更新 · 原 82%');
    assert.equal(zhCompacted.segTurn0W, '0%');
    assert.equal(zhCompacted.segReadW, '0%');
    assert.equal(zhCompacted.segThinkW, '0%');
    assert.equal(zhCompacted.segOutW, '0%');
    assert.equal(zhCompacted.turn0K, '—');
    assert.equal(zhCompacted.readK, '—');
    assert.equal(zhCompacted.thinkK, '—');
    assert.equal(zhCompacted.writeK, '—');
    assert.equal(zhCompacted.turn0Pct, '--%');
    assert.equal(zhCompacted.readPct, '--%');
    assert.equal(zhCompacted.thinkPct, '--%');
    assert.equal(zhCompacted.writePct, '--%');
    assert.equal(zhCompacted.hasCacheData, false);
    assert.equal(zhCompacted.pillCacheVal, '--%');
    assert.equal(zhCompacted.cacheHitText, '--%');
    assert.equal(zhCompacted.cacheStatus, 'idle');

    const enCompacted = ui.computeView({
      contextTokens: 417_477,
      maxContextTokens: 512_000,
      cachedIn: 415_133,
      compactedAwaitingNextTurn: true,
      prefs: { language: 'en' },
    });
    assert.equal(enCompacted.pillCtxText, 'compacted ✓');
    assert.equal(enCompacted.summaryFracText, 'next turn · was 82%');

    const postTurn = ui.computeView({
      contextTokens: 47_046,
      maxContextTokens: 512_000,
      cachedIn: 0,
      compactedAwaitingNextTurn: false,
      prefs: { language: 'zh-CN' },
    });
    assert.equal(postTurn.pillCtxText, '9%');
    assert.equal(postTurn.summaryPctText, '9%');
    assert.equal(postTurn.hasCacheData, true);
    assert.equal(postTurn.cacheHitText, '0%');
    console.log('[PASS] Post-compaction lifecycle & UI presentation verified');
  }

  const bundle = buildRuntimeBundle(Date.now());
  assert.equal(UI_VERSION, 23);
  assert.equal(bundle.version, 23);
  assert.ok(bundle.code.includes('summaryPctText') && bundle.code.includes('compactedNextTurn'), 'Runtime bundle must include post-compaction summary formatting');
  assert.ok(
    T3_DOM_SELECTORS.modelTriggerIcon?.length > 0 &&
    T3_FIBER_PROPS.draftModelOptionsChangePaths?.length > 0 &&
    T3_DRAFT_STORE_MATCHERS.setModelSelection?.length > 0 &&
    buildNativeModelBubbleCss().includes('[data-t3-hide-tags="true"]'),
    't3_adapter.mjs must centralize DOM, Fiber, and Store contract matchers'
  );
  assert.ok(
    bundle.code.includes('storeMatchers') &&
    bundle.code.includes('effortContractOk') &&
    bundle.code.includes('setVisible') &&
    bundle.code.includes('visibilitychange') &&
    bundle.code.includes('healthF3'),
    'Runtime bundle must include contract diagnostics, sidebar visibility pause, and healthF3/F4 strings'
  );
  assert.ok(bundle.code.includes('grpError') && bundle.code.includes('createT3ComposerPicker') && bundle.code.includes('mountOrchestratorSwitch') && bundle.code.includes('t3-capsule-native-layout') && bundle.code.includes("querySelectorAll('#t3-capsule-topbar-toggle')") && bundle.code.includes("querySelectorAll('#t3-capsule-right-dock')"),
    'Runtime bundle must include full agy-capsule v1.5.4 parity modules and topbar/dock deduplication');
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
    bundle.code.includes('seenControls') &&
    bundle.code.includes('missingMount') &&
    bundle.code.includes('byThread') &&
    bundle.code.includes('isValidThreadId') &&
    bundle.code.includes('routeThreadRef') &&
    bundle.code.includes('updateTopbarStatus') &&
    bundle.code.includes('showWeeklyInCompact') &&
    bundle.code.includes('keepWeekly') &&
    bundle.code.includes('hasTopbar') &&
    bundle.code.includes('missingTopbar'),
    'Runtime bundle must include /btw multi-composer, native right tab, auto-dock sidebar, auto-compact trigger, offline/CLI-auth copy, diagnose(), seenControls dedup, missingMount/missingTopbar self-heal, byThread lookup, topbar fallback pill, showWeeklyInCompact, and non-UUID thread extraction'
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
  // 8. agy-capsule v1.5.4 parity: errors, turnQueue, sqlite cache + S4 health, alertView, motion themes & config aliases
  {
    assert.equal(classifyRequestError('context canceled by user').kind, 'canceled');
    assert.equal(classifyRequestError('429 rate limit exceeded retry in 14.5s').kind, 'rate_limited');
    assert.equal(classifyRequestError('429 rate limit exceeded retry in 14.5s').retryAfterSec, 14.5);
    assert.equal(classifyRequestError('RESOURCE_EXHAUSTED: daily quota exhausted').kind, 'quota_exhausted');
    assert.equal(classifyRequestError('input token count 320000 exceeds maximum context length').kind, 'context_overflow');
    assert.equal(classifyRequestError('UNAUTHENTICATED: invalid api key').kind, 'auth_error');
    assert.equal(classifyRequestError('503 Service Unavailable').kind, 'service_unavailable');
    assert.equal(classifyRequestError('ECONNRESET socket hang up').kind, 'network_error');
    assert.equal(classifyRequestError('deadline_exceeded waiting for backend').kind, 'request_timeout');

    const errReq = { requestError: classifyRequestError('503 high demand'), stepIndices: [10], lastStepIndex: 9 };
    const stepsPending = [{ idx: 10, step_type: 15, status: 1, terminalAtMs: 1000, executionId: 'e1' }];
    assert.equal(visibleLocalRequestError(errReq, stepsPending).kind, 'service_unavailable');
    const stepsResumed = [
      ...stepsPending,
      { idx: 11, step_type: 15, status: 8, createdAtMs: 1200, executionId: 'e1' },
    ];
    assert.equal(visibleLocalRequestError(errReq, stepsResumed).kind, 'none');

    const qBase = summarizeTurnQueue(
      [{ lastStepIndex: 1, stepIndices: [2], generation: summarizeGeneration({ ttft: 34.2, streaming: 1.5, output: 100 }) }],
      [
        { idx: 1, step_type: 14, status: 2, inputStartedAtMs: 1000 },
        { idx: 2, step_type: 15, status: 3, createdAtMs: 1000, generatingAtMs: 35200, recordedCompletedAtMs: 36700 },
        { idx: 3, step_type: 15, status: 1, createdAtMs: 40000 },
      ],
      1
    );
    assert.equal(qBase.waits.length, 1);
    assert.equal(qBase.waitingSinceMs, 40000);
    assert.equal(qBase.hasPendingPlanner, true);

    const uiCtx2 = { globalThis: {} };
    runInNewContext(buildPresentationCode(), uiCtx2);
    const ui2 = uiCtx2.globalThis.__t3CapsuleUI;
    const vErr = ui2.computeView({
      contextTokens: 10000,
      maxContextTokens: 200000,
      requestError: classifyRequestError('rate limit 429 retry-after: 12s'),
      prefs: { language: 'zh-CN', showRequestErrors: true },
    });
    assert.equal(vErr.alert.visible, true);
    assert.equal(vErr.alert.mode, 'error');
    assert.equal(vErr.alert.label, '429 限流');

    const vQueue = ui2.computeView({
      contextTokens: 10000,
      maxContextTokens: 200000,
      isRunning: true,
      turnQueue: qBase,
      prefs: { language: 'zh-CN', showQueueWarnings: true, queueWarnSec: 30 },
    }, 40000 + 35000);
    assert.equal(vQueue.alert.visible, true);
    assert.equal(vQueue.alert.mode, 'queue');
    assert.equal(vQueue.alert.label, '等待×2 35s');

    const vOverflow = ui2.computeView({
      contextTokens: 0,
      maxContextTokens: 0,
      requestError: classifyRequestError('prompt exceeds maximum context length'),
      prefs: { showContextWarnings: true },
    });
    assert.equal(vOverflow.contextTone, 'error');

    // SQLite snapshot cache & S4 health after 10 failures
    const cacheTmp = join(TMP_ROOT, 'cache-test.db');
    writeFileSync(cacheTmp, 'placeholder', 'utf8');
    let failMode = false;
    let reads = 0;
    const cache = createSqliteSnapshotCache((_p, _m, { hasActiveWal }) => {
      reads++;
      if (failMode) throw new Error('SQLITE_BUSY');
      return { ok: true, reads, hasActiveWal };
    });
    assert.equal(cache.read(cacheTmp, true).reads, 1);
    assert.equal(cache.read(cacheTmp, true).reads, 1, 'cached hit when stamp unchanged');
    failMode = true;
    utimesSync(cacheTmp, new Date(Date.now() + 5000), new Date(Date.now() + 5000));
    for (let i = 0; i < 10; i++) {
      const reused = cache.read(cacheTmp, true);
      assert.equal(reused?.ok, true, 'busy DB keeps returning last good snapshot');
    }
    assert.deepEqual(cache.health(cacheTmp), { code: 'S4' });

    // T3 turn_items fallback requestError extraction
    const errUd = join(TMP_ROOT, 't3-err-ud');
    mkdirSync(errUd, { recursive: true });
    const errDb = new DatabaseSync(join(errUd, 'statev2.sqlite'));
    errDb.exec(`
      CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT PRIMARY KEY, default_provider TEXT, provider_instance_id TEXT, active_provider_thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_runs (run_id TEXT PRIMARY KEY, thread_id TEXT, ordinal INTEGER, provider TEXT, provider_instance_id TEXT, provider_thread_id TEXT, status TEXT, payload_json TEXT);
      CREATE TABLE orchestration_v2_projection_run_attempts (thread_id TEXT, provider_instance_id TEXT, provider_thread_id TEXT, payload_json TEXT);
      CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT, provider_thread_id TEXT, provider_instance_id TEXT, driver TEXT, status TEXT, updated_at TEXT);
      CREATE TABLE orchestration_v2_projection_provider_turns (thread_id TEXT, payload_json TEXT, token_usage_json TEXT, used_tokens INTEGER, max_tokens INTEGER, updated_at TEXT);
      CREATE TABLE orchestration_v2_projection_turn_items (thread_id TEXT, run_id TEXT, ordinal INTEGER, type TEXT, status TEXT, updated_at TEXT, payload_json TEXT);
    `);
    errDb.prepare('INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'tid-err-1', 'run:1', 1, 'error', 'completed', '2026-11-29T00:00:00Z',
      JSON.stringify({ failure: { code: '503', message: 'Service Unavailable: high demand' } })
    );
    assert.equal(readLatestT3TurnError('tid-err-1', errUd).kind, 'service_unavailable');
    errDb.prepare('INSERT INTO orchestration_v2_projection_turn_items VALUES (?, ?, ?, ?, ?, ?, ?)').run(
      'tid-err-1', 'run:2', 2, 'assistant-message', 'completed', '2026-11-29T00:01:00Z', '{}'
    );
    assert.equal(readLatestT3TurnError('tid-err-1', errUd).kind, 'none');
    errDb.close();

    // Motion themes & config aliases
    const mt = createMotionThemes();
    assert.equal(mt.resolveOrchestratorEngine({ orchestratorMode: 'custom3d', orchestrator3dStyle: 'orbital' }, 'Gemini 4 Neon').style, 'orbital');
    assert.equal(mt.resolveOrchestratorEngine({ orchestratorMode: 'dock' }, 'Gemini 4 Neon').style, 'dock');
    const aliasedCfg = normalizeConfig({
      showCacheHitInFooter: false,
      speedAnimation: false,
      queueWarnSec: 45,
      hiddenModels: ['gemini-3-flash', 'gemini-3-flash', ''],
      orchestrator3dStyle: 'c-spark',
      orchestratorIcon: 'gravity',
    });
    assert.equal(aliasedCfg.showCacheInFooter, false);
    assert.equal(aliasedCfg.speedEffects, false);
    assert.equal(aliasedCfg.queueWarnSec, 45);
    assert.deepEqual(aliasedCfg.hiddenModels, ['gemini-3-flash']);
    assert.equal(aliasedCfg.orchestrator3dStyle, 'c-spark');
    assert.equal(aliasedCfg.orchestratorIcon, 'gravity');
    console.log('[PASS] agy-capsule v1.5.4 parity suite (errors, turnQueue, snapshot cache, motion themes, aliases) verified');

    // Composer picker regression suite: instanceId matching, DOM stability, Orchestrator switch & effort commit
    const prevDoc = globalThis.document;
    const prevW = globalThis.innerWidth;
    const prevH = globalThis.innerHeight;
    try {
      const toCamel = s => s.replace(/-([a-z])/g, (_m, c) => c.toUpperCase());
      const toKebab = s => s.replace(/[A-Z]/g, m => '-' + m.toLowerCase());
      const matchesSel = (el, sel) => {
        if (!el || el.nodeType !== 1) return false;
        if (sel === ':popover-open') return Boolean(el._popoverOpen);
        return sel.split(',').some(part => {
          let s = part.trim();
          const attrRe = /\[([^\]=]+)(?:="([^"]*)")?\]/g;
          let m;
          while ((m = attrRe.exec(s)) !== null) {
            if (!el.hasAttribute(m[1])) return false;
            if (m[2] !== undefined && el.getAttribute(m[1]) !== m[2]) return false;
          }
          s = s.replace(attrRe, '').trim();
          const clsList = s.match(/\.[a-zA-Z0-9_-]+/g) || [];
          for (const c of clsList) {
            if (!el.classList.contains(c.slice(1))) return false;
          }
          s = s.replace(/\.[a-zA-Z0-9_-]+/g, '').trim();
          if (s && el.tagName.toLowerCase() !== s.toLowerCase()) return false;
          return true;
        });
      };
      const createMockEl = tag => {
        const el = {
          nodeType: 1,
          tagName: String(tag).toUpperCase(),
          children: [],
          parentElement: null,
          _attrs: new Map(),
          _listeners: new Map(),
          _popoverOpen: false,
          _text: '',
          style: { setProperty() {} },
          get className() { return el._attrs.get('class') || ''; },
          set className(v) { el.setAttribute('class', v); },
          classList: {
            add(...cs) { const s = new Set(el.className.split(/\s+/).filter(Boolean)); cs.forEach(c => s.add(c)); el.className = [...s].join(' '); },
            remove(...cs) { const s = new Set(el.className.split(/\s+/).filter(Boolean)); cs.forEach(c => s.delete(c)); el.className = [...s].join(' '); },
            toggle(c, f) { if (f === undefined) f = !el.classList.contains(c); if (f) el.classList.add(c); else el.classList.remove(c); return f; },
            contains(c) { return el.className.split(/\s+/).includes(c); },
          },
          dataset: new Proxy({}, {
            get(_t, p) { return el._attrs.get('data-' + toKebab(String(p))); },
            set(_t, p, v) { el.setAttribute('data-' + toKebab(String(p)), String(v)); return true; },
          }),
          get hidden() { return el._attrs.has('hidden'); },
          set hidden(v) { if (v) el._attrs.set('hidden', ''); else el._attrs.delete('hidden'); },
          get textContent() { return el.children.length ? el.children.map(c => c.textContent).join('') : el._text; },
          set textContent(v) { el.children = []; el._text = String(v ?? ''); },
          set innerHTML(html) {
            el.children = [];
            el._text = '';
            const stack = [el];
            for (const tok of String(html || '').split(/(<\/?[^>]+>)/g)) {
              if (!tok) continue;
              if (tok.startsWith('</')) { if (stack.length > 1) stack.pop(); continue; }
              if (tok.startsWith('<')) {
                const selfClose = tok.endsWith('/>');
                const inner = tok.slice(1, selfClose ? -2 : -1).trim();
                const sp = inner.search(/\s/);
                const tName = sp >= 0 ? inner.slice(0, sp) : inner;
                const child = createMockEl(tName);
                const rest = sp >= 0 ? inner.slice(sp + 1) : '';
                for (const m of rest.matchAll(/([a-zA-Z0-9_-]+)(?:="([^"]*)")?/g)) {
                  child.setAttribute(m[1], m[2] ?? '');
                }
                stack[stack.length - 1].appendChild(child);
                if (!selfClose && tName.toLowerCase() !== 'path') stack.push(child);
              } else {
                const top = stack[stack.length - 1];
                if (!top.children.length) top._text += tok;
              }
            }
          },
          get firstElementChild() { return el.children[0] || null; },
          get lastElementChild() { return el.children[el.children.length - 1] || null; },
          setAttribute(k, v) { el._attrs.set(String(k), String(v)); },
          getAttribute(k) { return el._attrs.get(String(k)) ?? null; },
          hasAttribute(k) { return el._attrs.has(String(k)); },
          removeAttribute(k) { el._attrs.delete(String(k)); },
          appendChild(c) { c.parentElement = el; el.children.push(c); return c; },
          append(...nodes) { nodes.forEach(n => el.appendChild(n)); },
          remove() { if (el.parentElement) el.parentElement.children = el.parentElement.children.filter(x => x !== el); el.parentElement = null; },
          addEventListener(type, fn) { const list = el._listeners.get(type) || []; list.push(fn); el._listeners.set(type, list); },
          dispatchEvent(ev) {
            ev.target = ev.target || el;
            let stopped = false;
            ev.stopPropagation = () => { stopped = true; };
            ev.preventDefault = () => {};
            let cur = el;
            while (cur && !stopped) {
              ev.currentTarget = cur;
              for (const fn of cur._listeners.get(ev.type) || []) fn(ev);
              cur = cur.parentElement;
            }
          },
          matches(sel) { return matchesSel(el, sel); },
          closest(sel) { for (let c = el; c; c = c.parentElement) if (matchesSel(c, sel)) return c; return null; },
          querySelector(sel) { return el.querySelectorAll(sel)[0] || null; },
          querySelectorAll(sel) {
            const found = [];
            const walk = node => {
              for (const ch of node.children) {
                if (matchesSel(ch, sel)) found.push(ch);
                walk(ch);
              }
            };
            walk(el);
            return found;
          },
          showPopover() { el._popoverOpen = true; el.dispatchEvent({ type: 'beforetoggle', newState: 'open' }); },
          hidePopover() { el._popoverOpen = false; el.dispatchEvent({ type: 'beforetoggle', newState: 'closed' }); },
          getBoundingClientRect() { return { left: 100, top: 600, right: 300, bottom: 630, width: 200, height: 30 }; },
        };
        return el;
      };
      globalThis.document = { createElement: createMockEl };
      globalThis.innerWidth = 1280;
      globalThis.innerHeight = 800;

      const selectCalls = [];
      const effortRefreshes = [];
      let effortChoose = null;
      let orchToggle = null;
      const wrap = createMockEl('div');
      const pickerFactory = createT3ComposerPicker({
        effortEffects: () => ({ readSettings: () => ({}), onSettingsChange: () => () => {} }),
        motionThemes: createMotionThemes,
        mountEffortBar(choose) {
          effortChoose = choose;
          const element = createMockEl('div');
          return {
            element,
            setOpen() {},
            refresh(group, selected, pending, label) {
              effortRefreshes.push({ group, selected, pending, label });
            },
          };
        },
        mountOrchestratorSwitch(onToggle) {
          orchToggle = onToggle;
          const element = createMockEl('div');
          return { element, setState(st) { element.hidden = !st.visible; }, setOpen() {}, dispose() {} };
        },
        escapeHtml: s => String(s),
      });

      const host = pickerFactory.createPickerHost(wrap, {
        onSelectModel(instId, slug, opts) { selectCalls.push([instId, slug, opts]); },
      });

      const claudeDesc = {
        id: 'thought_level',
        options: [
          { id: 'low', label: 'Low', isDefault: false },
          { id: 'medium', label: 'Medium', isDefault: true },
          { id: 'high', label: 'High', isDefault: false },
        ],
        currentValue: '',
      };
      const catalog = {
        instances: [
          {
            instanceId: 'ag-1',
            displayName: '1_never',
            driver: 'antigravity',
            models: [
              { slug: 'gemini-4-neon', name: 'Gemini 4 Neon', isDefault: true, effortOptionId: 'thought_level', effortOptions: claudeDesc.options, effortDescriptor: claudeDesc },
              { slug: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
            ],
          },
          {
            instanceId: 'ag-2',
            displayName: '4_benign',
            driver: 'antigravity',
            models: [
              { slug: 'gemini-4-neon', name: 'Gemini 4 Neon', isDefault: true, effortOptionId: 'thought_level', effortOptions: claudeDesc.options, effortDescriptor: claudeDesc },
              { slug: 'claude-opus-5-5', name: 'Claude Opus 5.5', effortOptionId: 'thought_level', effortOptions: claudeDesc.options, effortDescriptor: claudeDesc },
              { slug: 'gemini-pro-orchestrator-neon', name: 'Orchestrator (Neon)' },
            ],
          },
        ],
      };
      const baseState = {
        prefs: { language: 'zh-CN', orchestratorMode: 'follow', showEffortBar: true },
        catalog,
        modelSelection: { instanceId: 'ag-2', model: 'claude-opus-5-5', options: [{ id: 'thought_level', value: 'medium' }] },
        modelText: 'Claude Opus 5.5',
        exhaustions: [],
      };
      host.update(baseState);
      const pill = wrap.querySelector('[data-el="modelPicker"]');
      const panel = wrap.querySelector('.dk-model-options');
      panel.showPopover();

      const activeAccts = panel.querySelectorAll('.dk-mp-acct-btn.is-active');
      assert.equal(panel.querySelectorAll('.dk-mp-acct-btn').length, 2);
      assert.equal(activeAccts.length, 1, 'only active account tab may have .is-active');
      assert.equal(activeAccts[0].dataset.instId, 'ag-2');
      const activeRows = panel.querySelectorAll('.dk-model-row.is-active');
      assert.equal(activeRows.length, 1);
      assert.equal(activeRows[0].dataset.modelSlug, 'claude-opus-5-5');

      // Effort changes must send exact instanceId & update both slider state and pill label (never stuck on Med)
      effortChoose('High');
      assert.deepEqual(selectCalls.at(-1), ['ag-2', 'claude-opus-5-5', [{ id: 'thought_level', value: 'high' }]]);
      assert.equal(effortRefreshes.at(-1).selected, 'High');
      assert.equal(pill.querySelector('[data-mp="effort"]').textContent, 'High');

      effortChoose('Low');
      assert.deepEqual(selectCalls.at(-1), ['ag-2', 'claude-opus-5-5', [{ id: 'thought_level', value: 'low' }]]);
      assert.equal(effortRefreshes.at(-1).selected, 'Low');
      assert.equal(pill.querySelector('[data-mp="effort"]').textContent, 'Low');

      // Same-state update while open preserves account & model DOM nodes without wiping
      const acctContainer = panel.querySelector('.dk-mp-accounts');
      const modelContainer = panel.querySelector('.dk-model-list');
      const firstAcctRef = acctContainer.children[0];
      const firstRowRef = modelContainer.children[0];
      host.update({
        ...baseState,
        modelSelection: { instanceId: 'ag-2', model: 'claude-opus-5-5', options: [{ id: 'thought_level', value: 'low' }] },
      });
      assert.equal(acctContainer.children[0], firstAcctRef, 'unchanged open popup update must preserve account DOM nodes');
      assert.equal(modelContainer.children[0], firstRowRef, 'unchanged open popup update must preserve model list DOM nodes');

      // Clicking a model row calls onSelectModel with real instanceId
      const neonRow = modelContainer.querySelector('[data-model-slug="gemini-4-neon"]');
      neonRow.dispatchEvent({ type: 'click', target: neonRow });
      assert.deepEqual(selectCalls.at(-1), ['ag-2', 'gemini-4-neon', null]);

      // Toggling Orchestrator ON -> OFF uses real instanceId and restores non-orch model
      orchToggle();
      assert.deepEqual(selectCalls.at(-1), ['ag-2', 'gemini-pro-orchestrator-neon', null]);
      orchToggle();
      assert.deepEqual(selectCalls.at(-1), ['ag-2', 'gemini-4-neon', null]);

      // Clicking another account tab switches instanceId cleanly
      const acct1Btn = acctContainer.querySelector('[data-inst-id="ag-1"]');
      acct1Btn.dispatchEvent({ type: 'click', target: acct1Btn });
      assert.equal(selectCalls.at(-1)[0], 'ag-1');
      assert.equal(selectCalls.at(-1)[2], null);

      // Degraded effort-sync banner shows when canWriteOptions === false on a reasoning model, hides when true
      const degradedBanner = panel.querySelector('.dk-mp-degraded');
      assert.ok(degradedBanner, 'degraded banner element must exist in model picker panel');
      assert.equal(degradedBanner.hidden, true);
      host.update({
        ...baseState,
        modelSelection: { instanceId: 'ag-2', model: 'claude-opus-5-5', options: [{ id: 'thought_level', value: 'medium' }] },
        canWriteOptions: false,
      });
      assert.equal(degradedBanner.hidden, false, 'degraded banner must appear when canWriteOptions is false');
      assert.ok(degradedBanner.textContent.length > 5);
      host.update({
        ...baseState,
        modelSelection: { instanceId: 'ag-2', model: 'claude-opus-5-5', options: [{ id: 'thought_level', value: 'medium' }] },
        canWriteOptions: true,
      });
      assert.equal(degradedBanner.hidden, true, 'degraded banner must hide when canWriteOptions is true');

      host.dispose();
      assert.ok(bundle.code.includes('setStickyModelSelection') && bundle.code.includes('resolveDraftStoreActions'));
      console.log('[PASS] Composer picker instanceId, effort tracking, Orchestrator toggle & DOM stability verified');
    } finally {
      globalThis.document = prevDoc;
      globalThis.innerWidth = prevW;
      globalThis.innerHeight = prevH;
    }
  }

  // 9. Upgrade-resilience contract checks & mocked upstream sync checker
  {
    const mockUpToDateFetch = async url => {
      if (url.includes('/releases/latest')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { tag_name: 'v1.6.7', name: 'v1.6.7', published_at: '2026-12-04T04:12:07Z', html_url: 'https://github.com/Lumidarin/agy-capsule/releases/tag/v1.6.7' };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return { ahead_by: 0, commits: [] };
        },
      };
    };
    const upOk = await checkUpstream({ fetchImpl: mockUpToDateFetch });
    assert.equal(upOk.ok, true);
    assert.equal(upOk.upToDate, true);
    assert.equal(upOk.aheadBy, 0);
    assert.equal(upOk.latestTag, 'v1.6.7');

    const mockBehindFetch = async url => {
      if (url.includes('/releases/latest')) {
        return {
          ok: true,
          status: 200,
          async json() {
            return { tag_name: 'v1.6.8', name: 'v1.6.8', published_at: '2026-12-05T00:00:00Z', html_url: 'https://github.com/Lumidarin/agy-capsule/releases/tag/v1.6.8' };
          },
        };
      }
      return {
        ok: true,
        status: 200,
        async json() {
          return {
            ahead_by: 2,
            commits: [
              { sha: 'aaaaaaa1111111', commit: { message: 'fix: minor tweak', committer: { date: '2026-12-04T05:00:00Z' } }, html_url: 'https://example.com/1' },
              { sha: 'bbbbbbb2222222', commit: { message: 'chore: release 1.6.8\n\nnotes', committer: { date: '2026-12-05T00:00:00Z' } }, html_url: 'https://example.com/2' },
            ],
          };
        },
      };
    };
    const upBehind = await checkUpstream({ fetchImpl: mockBehindFetch });
    assert.equal(upBehind.ok, true);
    assert.equal(upBehind.upToDate, false);
    assert.equal(upBehind.aheadBy, 2);
    assert.equal(upBehind.latestTag, 'v1.6.8');
    assert.equal(upBehind.latestSha, 'bbbbbbb2222222');
    assert.equal(upBehind.commits.length, 2);
    assert.equal(upBehind.commits[1].message, 'chore: release 1.6.8');

    const upFail = await checkUpstream({
      fetchImpl: async () => { throw new Error('offline'); },
    });
    assert.equal(upFail.ok, false);
    assert.equal(upFail.upToDate, false);
    assert.ok(upFail.error.includes('offline'));
    console.log('[PASS] Upgrade contract diagnostics, degraded notice & mocked upstream sync checker verified');
  }

  // 10. agy-capsule v1.6.2 parity suite (WAL/SHM stamp, speed avg/std, timeline, bubble colors, launch panel, pets, UI v22)
  {
    // SQLite DB / WAL / SHM header fingerprinting
    const stampDbPath = join(TMP_ROOT, 'stamp-test.db');
    const stampDb = new DatabaseSync(stampDbPath);
    stampDb.exec('CREATE TABLE t (v INTEGER); INSERT INTO t VALUES (1);');
    stampDb.close();
    const fixedT = new Date(1_750_000_000_000);
    utimesSync(stampDbPath, fixedT, fixedT);
    const s1 = sqlitePairStamp(stampDbPath, { ignoreEmptyWal: true });
    assert.ok(s1 && !s1.hasWal);

    const stampDb2 = new DatabaseSync(stampDbPath);
    stampDb2.exec('INSERT INTO t VALUES (2);');
    stampDb2.close();
    utimesSync(stampDbPath, fixedT, fixedT);
    const s2 = sqlitePairStamp(stampDbPath, { ignoreEmptyWal: true });
    assert.notEqual(s2.key, s1.key, 'sqlitePairStamp must detect DB change counter bumps even with unchanged mtime');

    const walBuf = Buffer.alloc(64);
    walBuf.writeUInt32BE(0x377f0682, 0);
    walBuf.writeUInt32BE(1, 12);
    const shmBuf = Buffer.alloc(96, 1);
    writeFileSync(stampDbPath + '-wal', walBuf);
    writeFileSync(stampDbPath + '-shm', shmBuf);
    utimesSync(stampDbPath + '-wal', fixedT, fixedT);
    utimesSync(stampDbPath + '-shm', fixedT, fixedT);
    const w1 = sqlitePairStamp(stampDbPath, { ignoreEmptyWal: true });
    assert.equal(w1.hasWal, true);

    shmBuf[10] = 9;
    writeFileSync(stampDbPath + '-shm', shmBuf);
    utimesSync(stampDbPath + '-wal', fixedT, fixedT);
    utimesSync(stampDbPath + '-shm', fixedT, fixedT);
    const w2 = sqlitePairStamp(stampDbPath, { ignoreEmptyWal: true });
    assert.notEqual(w2.key, w1.key, 'sqlitePairStamp must detect -shm index header changes with identical size/mtime');

    walBuf.writeUInt32BE(77, 16);
    writeFileSync(stampDbPath + '-wal', walBuf);
    utimesSync(stampDbPath + '-wal', fixedT, fixedT);
    const w3 = sqlitePairStamp(stampDbPath, { ignoreEmptyWal: true });
    assert.notEqual(w3.key, w2.key, 'sqlitePairStamp must detect -wal salt/checkpoint changes');

    // Conversation speed avg + std dev
    const convSpeed = summarizeConversationSpeed([
      { requestError: { kind: 'none' }, generation: { ttft: 1, streaming: 1, output: 100 } },
      { requestError: { kind: 'none' }, generation: { ttft: 1, streaming: 3, output: 100 } },
      { requestError: { kind: 'rate_limited' }, generation: { ttft: 1, streaming: 1, output: 500 } },
    ]);
    assert.equal(convSpeed.measuredRequests, 2);
    assert.ok(Math.abs(convSpeed.avgTps - 200 / 6) < 0.01);
    assert.ok(Math.abs(convSpeed.tpsStdDev - 12.5) < 0.01);

    // T3 SQLite timeline reader
    const tlUd = join(TMP_ROOT, 'tl-ud');
    mkdirSync(tlUd, { recursive: true });
    const tlDb = new DatabaseSync(join(tlUd, 'statev2.sqlite'));
    tlDb.exec(`
      CREATE TABLE orchestration_v2_projection_threads (thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_runs (run_id TEXT);
      CREATE TABLE orchestration_v2_projection_run_attempts (thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_provider_threads (thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_provider_turns (thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_turn_items (thread_id TEXT);
      CREATE TABLE orchestration_v2_projection_messages (message_id TEXT, thread_id TEXT, role TEXT, created_at TEXT, payload_json TEXT);
    `);
    tlDb.prepare('INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?, ?, ?)').run(
      'msg-1', 'thread-tl-1', 'user', '2026-12-01T01:00:00Z', JSON.stringify({ text: 'First line prompt\nSecond line' })
    );
    tlDb.prepare('INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?, ?, ?)').run(
      'msg-a', 'thread-tl-1', 'assistant', '2026-12-01T01:00:05Z', JSON.stringify({ text: 'Assistant reply' })
    );
    tlDb.prepare('INSERT INTO orchestration_v2_projection_messages VALUES (?, ?, ?, ?, ?)').run(
      'msg-2', 'thread-tl-1', 'user', '2026-12-01T01:01:00Z', JSON.stringify({ text: 'A'.repeat(80) })
    );
    tlDb.close();
    const tlItems = readThreadTimeline('thread-tl-1', tlUd);
    assert.equal(tlItems.length, 2);
    assert.equal(tlItems[0].id, 'msg-1');
    assert.equal(tlItems[0].summary, 'First line prompt');
    assert.ok(tlItems[0].createdAtMs > 0);
    assert.equal(tlItems[1].summary.length, 64);
    assert.ok(tlItems[1].summary.endsWith('…'));

    // Config defaults, migrations, and warning/critical threshold clamping
    assert.equal(DEFAULT_CONFIG.showTimeline, true);
    assert.equal(DEFAULT_CONFIG.showDesktopPet, false);
    assert.equal(DEFAULT_CONFIG.launchPanel, false);
    assert.equal(DEFAULT_CONFIG.inputPet, false);
    assert.equal(DEFAULT_CONFIG.customBubbleColorEnabled, false);
    assert.equal(DEFAULT_CONFIG.hoverModelMenu, false);
    const v162Cfg = normalizeConfig({
      contextWarnPct: 90,
      contextCriticalPct: 80,
      customFont: 'Inter; color:red{}',
      launchLayout: 'stacked',
      themeColor: 'teal',
      hoverModelMenu: true,
    });
    assert.equal(v162Cfg.contextWarnPct, 90);
    assert.equal(v162Cfg.contextCriticalPct, 91);
    assert.equal(v162Cfg.customLatinFont, 'Inter color:red');
    assert.equal(v162Cfg.launchLayout, 'bottom-right');
    assert.equal(v162Cfg.themeColor, 'teal');
    assert.equal(v162Cfg.hoverModelMenu, true);

    // Bubble colors store
    const bcPath = join(TMP_ROOT, 'capsule-data', 'bubble-colors.json');
    const bcStore = createBubbleColorStore(bcPath);
    bcStore.applyPatches([
      { convId: 'conv-1', turnKey: 'm-1', colorId: 'amber' },
      { convId: 'conv-1', turnKey: 'm-2', colorId: 'invalid-color' },
    ]);
    assert.deepEqual(bcStore.readConversation('conv-1'), { 'm-1': 'amber' });
    const bcStore2 = createBubbleColorStore(bcPath);
    assert.deepEqual(bcStore2.readConversation('conv-1'), { 'm-1': 'amber' });
    bcStore2.applyPatches([{ convId: 'conv-1', turnKey: 'm-1', colorId: '' }]);
    assert.deepEqual(bcStore2.readConversation('conv-1'), {});

    // Launch panel helpers & media stores (valid 1x1 PNG)
    const minPngBuf = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const minPngDataUrl = 'data:image/png;base64,' + minPngBuf.toString('base64');
    const wpDir = join(TMP_ROOT, 'lp-media');
    const wpStore = createWallpaperStore(wpDir);
    assert.equal(wpStore.save('data:text/plain;base64,SGVsbG8=').error, 'type');
    assert.equal(wpStore.save(minPngDataUrl).ok, true);
    assert.ok(wpStore.read()?.dataUrl.startsWith('data:image/png;base64,'));
    wpStore.remove();
    assert.equal(wpStore.read(), null);

    const paceNow = Date.UTC(2026, 11, 1, 12, 0, 0);
    assert.ok(Math.abs(quotaPace({ window: '5h', resetTime: new Date(paceNow + 2.5 * 3600_000).toISOString() }, paceNow) - 0.5) < 0.001);
    const greet = launchGreeting('Hi {period} {weekday}', new Date('2026-12-01T09:00:00'), 'en');
    assert.ok(greet.startsWith('Hi morning '));
    const nodePres = createNodePresentation();
    const usagePres = createNodeUsagePresentation();
    const todayDay = usagePres.localDay(paceNow);
    const mockUsageForLp = {
      ready: true,
      days: [{ date: todayDay, requests: 2, uncached: 500, cacheRead: 1500, cacheWrite: 0, output: 300, models: [{ name: 'Claude Opus 4.5', requests: 2, uncached: 500, cacheRead: 1500, cacheWrite: 0, output: 300 }] }],
      undated: { requests: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    };
    const shares = modelShares(mockUsageForLp, todayDay, usagePres, nodePres.formatTokens, 'Other');
    assert.equal(shares.week.length, 1);
    assert.equal(shares.week[0].pct, '100%');
    const lpView = buildLaunchView({
      prefs: { ...DEFAULT_CONFIG, launchPanel: true },
      quotaGroups: mockGroups,
      usage: mockUsageForLp,
      wallpaperKey: 'image/png:100:1',
      presentation: nodePres,
      now: paceNow,
    });
    assert.ok(lpView.pools.length >= 1);
    assert.equal(lpView.heat.length, 53);
    assert.equal(launchSignature(lpView).length, 16);

    // Input pet store & view
    const petStore = createPetImageStore(wpDir);
    assert.equal(petStore.save('idle', minPngDataUrl).ok, true);
    assert.equal(petStore.save('sleeping', minPngDataUrl).ok, true);
    assert.deepEqual(petStore.present(), ['idle', 'sleeping']);
    const petView = buildPetView({
      prefs: { language: 'zh-CN', inputPetKind: 'custom', inputPetSize: 72 },
      presentation: nodePres,
      images: { idle: { key: 'k-idle' } },
    });
    assert.equal(petView.kind, 'custom');
    assert.equal(petView.size, 72);
    assert.equal(petSignature(petView).length, 16);
    petStore.remove('idle');
    assert.deepEqual(petStore.present(), ['sleeping']);

    // Desktop pet turn state & PowerShell syntax + BOM check
    assert.equal(desktopPetTurnState('id-1', { turnQueue: { hasStreamingPlanner: true } }), 'streaming');
    assert.equal(desktopPetTurnState('id-1', { turnQueue: { hasActiveTool: true } }), 'running');
    assert.equal(desktopPetTurnState('id-1', { turnQueue: { hasPendingPlanner: true } }), 'thinking');
    assert.equal(desktopPetTurnState('id-1', { turnMetrics: { state: 'completed' } }), 'completed');
    assert.equal(desktopPetTurnState('id-1', { turnMetrics: { state: 'failed' } }), 'failed');
    assert.equal(desktopPetTurnState('id-1', { threadId: 'id-1' }), 'idle');
    assert.equal(isConversationId('11111111-2222-3333-4444-555555555555'), true);
    assert.equal(isConversationId('not-a-uuid'), false);
    assert.equal(isProjectId('proj_1:alpha'), true);
    const ps1Path = new URL('../src/desktop_pet.ps1', import.meta.url);
    const ps1Bytes = readFileSync(ps1Path);
    assert.ok(ps1Bytes[0] === 0xef && ps1Bytes[1] === 0xbb && ps1Bytes[2] === 0xbf, 'desktop_pet.ps1 must keep UTF-8 BOM for PowerShell 5.1');
    if (process.platform === 'win32') {
      const ps1File = fileURLToPath(ps1Path).replace(/'/g, "''");
      const astErrs = execFileSync(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-Command', `$e=$null;$t=$null;[void][System.Management.Automation.Language.Parser]::ParseFile('${ps1File}',[ref]$t,[ref]$e);$e.Count`],
        { encoding: 'utf8', windowsHide: true, timeout: 10_000 }
      ).trim().split(/\r?\n/).pop();
      assert.equal(astErrs, '0', 'desktop_pet.ps1 must parse with zero PowerShell AST errors');
    }

    // UI presentation v1.6.2 view fields & bundle exports
    const uiCtx3 = { globalThis: {} };
    runInNewContext(buildPresentationCode(), uiCtx3);
    const ui3 = uiCtx3.globalThis.__t3CapsuleUI;
    const v162View = ui3.computeView({
      contextTokens: 65_000,
      maxContextTokens: 100_000,
      cachedIn: 5_000,
      cacheMissCount: 2,
      compactionCount: 3,
      avgTps: 42.5,
      tpsStdDev: 3.2,
      measuredSpeedRequests: 4,
      conversationUsage: { total: 12_000, requests: 4, cacheRead: 9_000, uncached: 2_000, output: 1_000 },
      prefs: {
        language: 'en',
        cacheHitDecimal: true,
        showCompactionCount: true,
        showAvgTps: true,
        showConversationUsage: true,
        autoCompactEnabled: false,
        contextWarnPct: 60,
        contextCriticalPct: 70,
      },
    });
    assert.equal(v162View.cacheHitText, '7.7%');
    assert.equal(v162View.cacheMissSuffix, ' (2 miss)');
    assert.equal(v162View.compactionPrefix, '3 comp · ');
    assert.equal(v162View.avgSpeedText, '42.5 ± 3.2 tok/s');
    assert.equal(v162View.convUsage?.total, '12K');
    assert.equal(v162View.convUsage?.requestsText, '(4 reqs)');
    assert.equal(v162View.contextTone, 'warning');
    const vCrit = ui3.computeView({
      contextTokens: 75_000,
      maxContextTokens: 100_000,
      prefs: { autoCompactEnabled: false, contextWarnPct: 60, contextCriticalPct: 70 },
    });
    assert.equal(vCrit.contextTone, 'error');
    assert.equal(THEME_ACCENTS.blue, '#3b82f6');
    for (const sym of [
      'applyBubbleColors', 'applyTimeline', 'applyLaunchPanel', 'applyLaunchWallpaper',
      'applyInputPet', 'hoverModelMenu', 'desktopPetSupported', 'startNewChat', 'openThread',
    ]) {
      assert.ok(bundle.code.includes(sym), `Runtime bundle must expose/contain ${sym}`);
    }

    // Loopback HTTP bridge media & bubble color endpoints
    let httpWallpaper = 'none';
    const httpPet = new Set();
    const httpBc = createBubbleColorStore(join(TMP_ROOT, 'http-bc.json'));
    const srv162 = startHttpBridge({
      port: 0,
      getStatus: () => ({ ok: true }),
      getQuota: () => ({ groups: [] }),
      onLaunchWallpaper: body => {
        httpWallpaper = body?.remove ? 'none' : 'custom';
        return { ok: true, launchWallpaper: httpWallpaper };
      },
      onPetImage: body => {
        if (!['idle', 'running', 'done', 'failed', 'sleeping'].includes(body?.state)) return { error: 'state' };
        if (body?.remove) httpPet.delete(body.state);
        else httpPet.add(body.state);
        return { ok: true, inputPetImages: [...httpPet] };
      },
      getBubbleColors: cid => (cid ? httpBc.readConversation(cid) : httpBc.readAll()),
      onBubbleColors: body => {
        httpBc.applyPatches(body?.patches || [{ convId: body.convId, turnKey: body.turnKey, colorId: body.colorId || '' }]);
        return { ok: true };
      },
    });
    await new Promise(resolve => srv162.once('listening', resolve));
    const p162 = srv162.address().port;
    try {
      const rWpSave = await fetch(`http://127.0.0.1:${p162}/api/launch-wallpaper`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl: minPngDataUrl }),
      });
      assert.equal(rWpSave.status, 200);
      assert.equal((await rWpSave.json()).launchWallpaper, 'custom');

      const rPetSave = await fetch(`http://127.0.0.1:${p162}/api/pet-image`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: 'idle', dataUrl: minPngDataUrl }),
      });
      assert.equal(rPetSave.status, 200);
      assert.deepEqual((await rPetSave.json()).inputPetImages, ['idle']);

      const rPetBad = await fetch(`http://127.0.0.1:${p162}/api/pet-image`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ state: 'bad', dataUrl: minPngDataUrl }),
      });
      assert.equal(rPetBad.status, 400);

      const rBcPost = await fetch(`http://127.0.0.1:${p162}/api/bubble-colors`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ convId: 'c-http', turnKey: 't-1', colorId: 'teal' }),
      });
      assert.equal(rBcPost.status, 200);
      const rBcGet = await fetch(`http://127.0.0.1:${p162}/api/bubble-colors?convId=c-http`);
      assert.equal(rBcGet.status, 200);
      assert.deepEqual(await rBcGet.json(), { 't-1': 'teal' });
    } finally {
      await new Promise(resolve => srv162.close(resolve));
    }

    console.log('[PASS] agy-capsule v1.6.2 parity suite (WAL/SHM stamp, speed avg/std, timeline, bubble colors, launch panel, pets, bridge) verified');
  }

  // 11. agy-capsule v1.6.3 - v1.6.7 parity suite (quota scheduler, tooltips, calendar, gallery, crop, z-index, UI v23)
  {
    // 11a. classifyQuotaFailure & createQuotaScheduler
    assert.equal(classifyQuotaFailure({ status: 429 }), 'rate_limited');
    assert.equal(classifyQuotaFailure({ status: 403 }), 'rate_limited');
    assert.equal(classifyQuotaFailure({ body: { error: { status: 'RESOURCE_EXHAUSTED' } } }), 'rate_limited');
    assert.equal(classifyQuotaFailure({ error: { message: 'HTTP 429 Too Many Requests' } }), 'rate_limited');
    assert.equal(classifyQuotaFailure({ status: 502, error: { message: 'bad gateway' } }), 'transient');

    let fakeNow = 1_800_000_000_000;
    let nextTimerId = 1;
    const timers = new Map();
    const fakeSetTimer = (fn, ms) => {
      const id = nextTimerId++;
      timers.set(id, { fn, at: fakeNow + ms });
      return id;
    };
    const fakeClearTimer = id => { timers.delete(id); };
    const flushMicrotasks = async () => {
      for (let i = 0; i < 8; i++) await Promise.resolve();
    };
    const runDueTimers = async () => {
      await flushMicrotasks();
      while (true) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= fakeNow).sort((a, b) => a[1].at - b[1].at);
        if (!due.length) break;
        const [id, t] = due[0];
        timers.delete(id);
        await t.fn();
        await flushMicrotasks();
      }
    };

    let fetchMode = { ok: true };
    let fetchCount = 0;
    const sched = createQuotaScheduler({
      initialActive: false,
      now: () => fakeNow,
      random: () => 0.5,
      setTimer: fakeSetTimer,
      clearTimer: fakeClearTimer,
      fetcher: async () => {
        fetchCount++;
        return fetchMode;
      },
    });
    assert.equal(fetchCount, 0, 'inactive scheduler must not fetch');
    assert.equal(timers.size, 0, 'inactive scheduler must schedule no timers');

    sched.setActive(true);
    await flushMicrotasks();
    assert.equal(fetchCount, 1, 'activating with cold cache fetches immediately');
    assert.equal(timers.size, 1, 'schedules fallback timer when active');

    sched.setActive(false);
    assert.equal(timers.size, 0, 'deactivating immediately cancels timers');

    fakeNow += 10_000; // < 30s focus cooldown
    sched.setActive(true);
    await flushMicrotasks();
    assert.equal(fetchCount, 1, 'reactivating within focusCooldownMs skips fetch');
    assert.equal(timers.size, 1);

    sched.notifyCompletion();
    fakeNow += 2_000;
    await runDueTimers();
    assert.equal(fetchCount, 2, 'notifyCompletion fires fetch after completion delay');

    // Rate-limit pauses for 15m; manual refresh clears pause
    fetchMode = { ok: false, kind: 'rate_limited' };
    fakeNow += 60_000;
    await runDueTimers();
    assert.equal(sched.getState().paused, true);
    assert.equal(sched.getState().pausedReason, 'rate_limited');
    const pausedCount = fetchCount;
    sched.notifyCompletion();
    fakeNow += 5_000;
    await runDueTimers();
    assert.equal(fetchCount, pausedCount, 'completion hooks do not fire while rate-limit paused');

    fetchMode = { ok: true };
    fakeNow += 2_000;
    sched.requestManualRefresh();
    await flushMicrotasks();
    assert.equal(sched.getState().paused, false, 'manual refresh clears 403/429 pause');
    assert.equal(fetchCount, pausedCount + 1);

    // Transient error exponential backoff: 2m -> 5m -> 10m
    fetchMode = { ok: false, kind: 'transient' };
    fakeNow += 60_000;
    await runDueTimers();
    assert.equal(sched.getState().consecutiveErrors, 1);
    assert.equal(sched.getState().nextDueAt - fakeNow, 2 * 60_000);
    fakeNow += 2 * 60_000;
    await runDueTimers();
    assert.equal(sched.getState().consecutiveErrors, 2);
    assert.equal(sched.getState().nextDueAt - fakeNow, 5 * 60_000);
    sched.dispose();

    // 11b. Usage tooltips, calendar picker & full-year label
    const usageCtx = { globalThis: {} };
    runInNewContext(buildUsageUiCode(), usageCtx);
    const uUi = usageCtx.globalThis.__t3CapsuleUsageUI;
    const sampleUsage = {
      ready: true,
      days: [
        { date: '2025-02-10', requests: 2, uncached: 400, cacheRead: 600, cacheWrite: 0, output: 200, models: [{ name: 'Gemini 4 Neon', requests: 2, uncached: 400, cacheRead: 600, cacheWrite: 0, output: 200 }] },
        { date: '2025-12-01', requests: 3, uncached: 500, cacheRead: 1500, cacheWrite: 100, output: 300, models: [{ name: 'Claude Opus 5.5', requests: 3, uncached: 500, cacheRead: 1500, cacheWrite: 100, output: 300 }] },
      ],
      undated: { requests: 0, uncached: 0, cacheRead: 0, cacheWrite: 0, output: 0 },
    };
    const actHtmlStr = uUi.activityHtml(sampleUsage, { today: '2025-12-04', language: 'en' });
    assert.ok(actHtmlStr.includes('data-usage-tip="'), 'activityHtml must emit structured data-usage-tip payloads');
    const modHtmlStr = uUi.modelsHtml(sampleUsage, { today: '2025-12-04', period: 'day', language: 'en' });
    assert.ok(modHtmlStr.includes('data-usage-calendar-toggle'), 'modelsHtml day mode renders calendar toggle button');
    const yearView = uUi.modelView(sampleUsage, { today: '2025-12-04', period: 'month' });
    assert.equal(yearView.range, '2025', 'full calendar year month view uses YYYY label');
    const calDay = uUi.calendarHtml(sampleUsage, { today: '2025-12-04', period: 'day', language: 'en' });
    assert.ok(calDay.includes('data-usage-cal-pick="2025-12-01"'));
    const calWeek = uUi.calendarHtml(sampleUsage, { today: '2025-12-04', period: 'week', language: 'en' });
    assert.ok(calWeek.includes('usage-cal-months'));
    assert.equal(uUi.calendarHtml(sampleUsage, { today: '2025-12-04', period: 'month', language: 'en' }), '');
    const tipRendered = uUi.tooltipHtml(JSON.stringify({
      title: '2025-12-01',
      meta: '3 request(s)',
      total: '2,400 tokens',
      groups: [[{ label: 'Gemini', value: '1,200', color: '#388bfd' }, { label: 'Bad', value: '1', color: 'red;position:fixed' }]],
      notes: ['Foot'],
    }));
    assert.ok(tipRendered.includes('background:#388bfd') && !tipRendered.includes('position:fixed'), 'tooltipHtml must sanitize unsafe dot colors');

    // 11c. Wallpaper gallery (images + H5 live wallpaper), legacy migration, crop & z-index guards
    assert.equal(HTML_WALLPAPER_MAX_BYTES, 15 * 1024 * 1024);
    assert.equal(WALLPAPER_MAX_ITEMS, 30);
    const minPngBuf11 = Buffer.from(
      '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
      'hex'
    );
    const minPng11 = 'data:image/png;base64,' + minPngBuf11.toString('base64');
    const galDir = join(TMP_ROOT, 'wp-gallery');
    mkdirSync(galDir, { recursive: true });
    writeFileSync(join(galDir, 'launch-wallpaper.png'), minPngBuf11);
    const galStore = createWallpaperStore(galDir);
    const migratedList = galStore.list();
    assert.equal(migratedList.length, 1);
    assert.equal(migratedList[0].id, 'wp-legacy');
    const addedHtml = galStore.add({ html: '<!doctype html><html><body><canvas id="c"></canvas></body></html>', name: 'argon.html' });
    assert.equal(addedHtml.ok, true);
    assert.equal(addedHtml.item.kind, 'html');
    assert.equal(galStore.list().length, 2);
    assert.ok(galStore.read(addedHtml.item.id)?.dataUrl.startsWith('data:text/html;base64,'));
    galStore.updateMeta('wp-legacy', { focusX: 66, focusY: 33, zoom: 175 });
    const croppedWp = galStore.read('wp-legacy');
    assert.deepEqual([croppedWp.focusX, croppedWp.focusY, croppedWp.zoom], [66, 33, 175]);
    galStore.remove('wp-legacy');
    assert.deepEqual(galStore.list().map(i => i.id), [addedHtml.item.id]);
    galStore.remove();
    assert.deepEqual(galStore.list(), []);

    // 11d. Config defaults & normalization for v1.6.7
    assert.equal(DEFAULT_CONFIG.usageTooltipDelay, false);
    assert.equal(DEFAULT_CONFIG.launchLayout, 'bottom-right');
    assert.equal(DEFAULT_CONFIG.launchArrangement, 'horizontal-fill');
    assert.equal(DEFAULT_CONFIG.launchStyle, 'split');
    assert.equal(DEFAULT_CONFIG.launchHeaderStyle, 'poster');
    assert.equal(DEFAULT_CONFIG.launchImageEdge, 'crisp');
    assert.equal(DEFAULT_CONFIG.launchModelsStyle, 'vertical');
    assert.equal(DEFAULT_CONFIG.launchInfoWidth, 60);
    assert.equal(DEFAULT_CONFIG.launchFocusX, 50);
    assert.equal(DEFAULT_CONFIG.launchImageZoom, 100);
    const v167Cfg = normalizeConfig({
      usageTooltipDelay: true,
      launchLayout: 'top-left',
      launchArrangement: 'vertical',
      launchStyle: 'dock',
      launchHeaderStyle: 'pill',
      launchImageEdge: 'frame',
      launchModelsStyle: 'horizontal',
      launchWallpaper: addedHtml.item.id,
      launchInfoWidth: 18,
      launchFocusX: 80,
      launchImageZoom: 250,
      launchPanelWidth: 1440,
      launchPanelHeight: 960,
    });
    assert.equal(v167Cfg.usageTooltipDelay, true);
    assert.equal(v167Cfg.launchLayout, 'top-left');
    assert.equal(v167Cfg.launchArrangement, 'vertical');
    assert.equal(v167Cfg.launchStyle, 'dock');
    assert.equal(v167Cfg.launchHeaderStyle, 'pill');
    assert.equal(v167Cfg.launchImageEdge, 'frame');
    assert.equal(v167Cfg.launchModelsStyle, 'horizontal');
    assert.equal(v167Cfg.launchWallpaper, addedHtml.item.id);
    assert.deepEqual([v167Cfg.launchInfoWidth, v167Cfg.launchFocusX, v167Cfg.launchImageZoom], [18, 80, 250]);

    // 11e. z-index & DOM mount order guards + UI v23 presentation + sidebar DOM hooks
    assert.match(INPUT_PET_CSS, /:host\{[^}]*z-index:0\b/, 'INPUT_PET_CSS keeps z-index:0 below slash popups');
    assert.match(LAUNCH_PANEL_CSS, /:host\{[^}]*z-index:0\b/, 'LAUNCH_PANEL_CSS keeps z-index:0 below slash popups');
    assert.equal(UI_VERSION, 23);
    assert.ok(bundle.code.includes('scope.insertBefore(host, anchor'), 'launch panel mounts before composer anchor in DOM order');
    assert.ok(bundle.code.includes('/api/quota/refresh'), 'bundle wires manual quota refresh endpoint');
    assert.doesNotThrow(() => new Function(bundle.code), 'v23 runtime bundle must parse cleanly');

    for (const id of ['usage-tooltip', 'usage-calendar', 'launch-wallpaper-grid', 'launch-crop-modal', 'opt-usage-tooltip-delay']) {
      assert.ok(SIDEBAR_HTML.includes(`id="${id}"`), `SIDEBAR_HTML must contain #${id}`);
    }
    const uiCtx4 = { globalThis: {} };
    runInNewContext(buildPresentationCode(), uiCtx4);
    const ui4 = uiCtx4.globalThis.__t3CapsuleUI;
    assert.ok(ui4.quotaStaleNote(1_800_000_000_000, { language: 'en' }, true).includes('Paused · click to retry'));
    assert.ok(ui4.quotaStaleNote(1_800_000_000_000, { language: 'zh-CN' }, true).includes('已暂停 · 点击重试'));
    const pausedView = ui4.computeView({
      quota: { groups: mockGroups, at: 1_800_000_000_000, stale: true, paused: true },
      prefs: { language: 'zh-CN' },
    });
    assert.equal(pausedView.quotaPaused, true);
    assert.ok(pausedView.quotaStale.includes('已暂停 · 点击重试'));

    // 11f. Managed createQuotaProvider + /api/quota/refresh + gallery HTTP endpoints
    let quotaFetchCalls = 0;
    const managedDir = join(TMP_ROOT, 'managed-quota');
    mkdirSync(managedDir, { recursive: true });
    const managedQuota = createQuotaProvider(
      { enableAntigravityCdpBridge: true, enableAgyCliQuotaBridge: false, quotaStaleLimitSec: 180 },
      join(managedDir, 'MissingPort'),
      join(managedDir, 'cache.json'),
      () => 1_800_000_000_000,
      {
        managed: true,
        fetchCdp: async () => {
          quotaFetchCalls++;
          return { status: 'ok', emailHash: '', groups: mockGroups };
        },
      }
    );
    const q1 = await managedQuota.getQuota({ activeDriver: 'antigravity', antigravityInstanceCount: 1 });
    assert.equal(q1.groups.length, 2);
    assert.equal(quotaFetchCalls, 1, 'managed mode initializes once');
    await managedQuota.getQuota({ activeDriver: 'antigravity', antigravityInstanceCount: 1 });
    assert.equal(quotaFetchCalls, 1, 'managed getQuota reads memory without bypassing scheduler');

    let manualRefreshCalls = 0;
    const httpStore167 = createWallpaperStore(join(TMP_ROOT, 'http-gallery'));
    const srv167 = startHttpBridge({
      port: 0,
      getStatus: () => ({ ok: true }),
      getQuota: () => managedQuota.peekCached(),
      onQuotaRefresh: () => { manualRefreshCalls++; },
      onLaunchWallpaper: body => {
        if (body?.action === 'list') return { items: httpStore167.list(), activeId: 'none' };
        if (body?.action === 'remove') return httpStore167.remove(body.id);
        if (body?.action === 'crop') return httpStore167.updateMeta(body.id, body);
        const r = httpStore167.add({ dataUrl: body?.dataUrl, html: body?.html, name: body?.name });
        return r.error ? r : { ok: true, item: r.item, items: httpStore167.list() };
      },
    });
    await new Promise(resolve => srv167.once('listening', resolve));
    const p167 = srv167.address().port;
    try {
      const rRefresh = await fetch(`http://127.0.0.1:${p167}/api/quota/refresh`, { method: 'POST' });
      assert.equal(rRefresh.status, 200);
      assert.equal(manualRefreshCalls, 1);

      const rAdd = await fetch(`http://127.0.0.1:${p167}/api/launch-wallpaper`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'add', dataUrl: minPng11, name: 'test.png' }),
      });
      assert.equal(rAdd.status, 200);
      const addJson = await rAdd.json();
      assert.equal(addJson.item.kind, 'image');

      const rList = await fetch(`http://127.0.0.1:${p167}/api/launch-wallpaper`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'list' }),
      });
      assert.equal((await rList.json()).items.length, 1);
    } finally {
      managedQuota.dispose();
      await new Promise(resolve => srv167.close(resolve));
    }

    console.log('[PASS] agy-capsule v1.6.3 - v1.6.7 parity suite (quota scheduler, tooltips, calendar, gallery, crop, z-index, UI v23) verified');
  }
} finally {
  rmSync(TMP_ROOT, { recursive: true, force: true });
}
