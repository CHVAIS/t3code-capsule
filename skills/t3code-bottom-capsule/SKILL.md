---
name: t3code-bottom-capsule
description: >-
  Architecture, core implementation principles, anti-regression rules, and
  cross-platform deployment runbook for the T3 Code bottom-bar telemetry &
  quota capsule + right-side agy-capsule sidebar (t3code-capsule: simultaneous
  model selector, context %, cache %, real-time tok/s, per-account 5-hour &
  weekly remaining quota %, desktop-free agy CLI statusLine quota bridge,
  auto-compact at 85% or 200k tokens (whichever first), exhaustion cooldown tracking, token activity heatmap,
  usage by model charts, update-resilience diagnostics, and Windows/macOS
  autostart). Activate whenever setting up, migrating across macOS/Windows
  machines, debugging quota/telemetry anomalies, upgrading T3 Code, or
  extending UI displays in T3 Code.
---

# T3 Code Telemetry & Quota Capsule + Right-Side Panel (`t3code-capsule`)

Canonical repository: `https://github.com/CHVAIS/t3code-capsule` (local Windows path: `D:\AI_tools\agy_downloads\t3code-capsule`).

## 1. Core Design Principles

1. **Zero-Intrusive External CDP Sidecar (No `asar` Patching, Zero `node_modules`)**:
   - Do **not** modify `app.asar` or `server.asar` (survives T3 Code auto-updates) and install **zero** npm dependencies.
   - Use pure Node.js `>=22.5` built-ins (`node:sqlite`, `WebSocket`, `fetch`, `node:http`, `node:crypto`) to attach to T3 Code via Chrome DevTools Protocol (`DevToolsActivePort`) and inject isolated **Shadow DOM** hosts for both composer bottom strips (`#t3-capsule-host`) and the right-side `agy-capsule` sidebar (`#t3-capsule-sidebar-host`).
2. **Simultaneous Bottom-Bar Capsules + Request/Queue Alerts + Enhanced Model/Effort Capsule (`UI_VERSION = 23`, `agy-capsule v1.6.7` Parity)**:
   - **Enhanced Model & Effort Capsule (`src/composer_picker.mjs`, toggleable via `modelEffortPicker`, `hoverModelMenu`)**: Renders T3 multi-instance model picker with account tabs, cooldown badges, optional hover-to-open + click-to-pin (`hoverModelMenu`), custom model filtering (`customizeModelList`/`hiddenModels`), `hideModelTags`, `hideDefaultEffort`, animated `mountEffortBar` Canvas FX slider (`geminiTheme`/`claudeTheme`/`codexTheme`), `mountOrchestratorSwitch` (`orchestratorMode`/`orchestrator3dStyle`/`orchestratorIcon`), and an automatic `.dk-mp-degraded` fallback warning banner when `canWriteOptions === false` after a breaking T3 update, while keeping an instant 1-click fallback (`退回原生`) to T3's native trigger button.
   - **Context, Cache & Speed Pill (`XX% · cache XX.X% ✓ · ● XX.X tok/s`)**: Shows Context % (configurable `contextWarnPct` / `contextCriticalPct`), 1-decimal or integer Cache hit % (`cacheHitDecimal`), miss count (`cacheMissCount`), freshness status, compaction count (`showCompactionCount`), session avg `tok/s ± std dev` (`showAvgTps`, `summarizeConversationSpeed`), and session cumulative usage (`showConversationUsage`); nested hover/click popover shows `cache XX%` (`icon`/`ring`/`bar`), `used / max` tokens, 4-segment breakdown (`turn0`, `read`, `think`, `write`), optional turn breakdown (`showTurnMetrics`), and `TTFT–duration` + `tok/s` (15s hold when `speedEffects !== false`).
   - **Quota Pill (`5h XX%` + `weekly XX%`)**: Matches active pool (`Gemini`, `Claude`, `Codex`) scheduled by `src/quota_scheduler.mjs` (`60s ± 15s` activity-gated recursive `setTimeout`, 403/429 15m pause with clickable retry `POST /api/quota/refresh`, transient error backoff `2m → 5m → 10m`) + nested popover showing active account, `5 hours` / `weekly` rings or bars, reset countdown (`compact` / `localized`), and `Cooldown (other accounts)`.
   - **Request Failure & First-Token Queue Wait Pill (`grpError`, `src/errors.mjs`, `src/metrics.mjs`)**: Displays classified upstream/T3 `turn_items` request failures (red alert) and live first-token queue wait warnings (amber alert `等待 Xs` / `等待×N` above `queueWarnSec`) with expandable diagnostic popover.
   - **Non-Composer Topbar Fallback (`updateTopbarStatus`)**: When no composer is mounted (`hasFooter = false`, e.g., Settings or empty workspace), `#t3-capsule-topbar-toggle` expands into a compact `5h XX% · wk XX%` pill, shrinking back to icon-only with hover tooltip whenever a bottom capsule is visible.
   - **Chat Window & Companion Enhancements (`v1.6.7`)**: Right-edge conversation timeline (`src/conversation_timeline.mjs`, `showTimeline`, T3 timeline DB fallback via `readThreadTimeline`), bubble coloring + unified `themeColor` accent (`src/bubble_colors.mjs`, `customBubbleColorEnabled`), empty-thread launch panel (`src/launch_panel.mjs`, `launchPanel`, multi-item wallpaper gallery + HTML5 live wallpapers under `.capsule-data/launch-wallpapers/`, 4-corner `launchLayout`, `launchArrangement`, `launchStyle`, `launchHeaderStyle`, `launchImageEdge`, `launchInfoWidth`, `launchFocusX`/`launchFocusY`/`launchImageZoom` crop modal, `launchModelsStyle`, usage tuck-in, DOM-ordered `z-index: 0` below slash menus), top-right composer pixel/custom sprite pet (`src/input_pet.mjs`, `inputPet`, `z-index: 0`), and optional Windows Gemini Argon desktop pet (`src/desktop_pet.mjs`, `src/desktop_pet.ps1` with UTF-8 BOM, `src/pet-assets/*`, `showDesktopPet`). Persisted media/turn colors live in gitignored `.capsule-data/`.
3. **Full Right-Side `agy-capsule` Panel (`统计 | 设置 | 模型`)**:
   - **统计**: Health diagnostic banner (`S3`/`S4`/`F3`/`F4`), active request/queue alert card, Context breakdown & cache bar, multi-pool quotas (with clickable retry banner when rate-limit paused), optional request/turn/session metrics, **`token activity`** 53-week responsive heatmap with `daily | weekly` toggle + today/week/month/all-time totals, **`usage by model`** stacked bars with `day | week | month` + `‹ / ›` paging + interactive date/month calendar picker + full-year range labels, and structured floating hover tooltip cards (`usageTooltipDelay` optional 1s delay). Usage polling in `injector.mjs` pauses automatically when the sidebar is collapsed or not on `stats` (`state.wantUsage`, `agy-capsule` v1.5.3 parity).
   - **设置**: Categorized live visual preference editor (`appearance`, `session`, `quota`, `alerts`, `chatWindow`, `launch`, `inputPet`, `usage`) synced via HTTP `GET/POST /api/settings`, `/api/quota/refresh`, `/api/launch-wallpaper`, `/api/pet-image`, and `GET/POST /api/bubble-colors` (plus CDP `pendingSettingsPatch` fallback), persisting validated UI keys & legacy aliases (`showCacheHitInFooter`/`speedAnimation`, `customFont -> customLatinFont`) into `config.json` (`themeColor`, dual Latin/CJK `fontFamily`/`customLatinFont`/`customCjkFont`, `panelShadow`, `panelAnimation`, `cacheWarnMin`/`cacheColdMin`, `contextWarnPct`/`contextCriticalPct`, `showRequestErrors`, `showQueueWarnings`, `queueWarnSec`, `autoCompactEnabled`/`autoCompactThresholdPct`/`autoCompactThresholdK`, `showWeeklyInCompact`, `showTimeline`, `customBubbleColorEnabled`, `usageTooltipDelay`, `launchPanel*`/`launchArrangement`/`launchStyle`/`launchHeaderStyle`/`launchImageEdge`/`launchInfoWidth`/`launchFocusX`/`launchImageZoom`/`launchModelsStyle`, `inputPet*`, `showDesktopPet`).
   - **模型**: Live T3 provider account & model switcher reading `providerStatuses` + `onProviderModelSelect` + `composerModelOptions` + `T3_DRAFT_STORE_MATCHERS` (`setModelSelection` / `setStickyModelSelection`) / `draftModelOptionsChangePaths` from T3 Code's React Fiber, interactive `modelEffortPicker` / `hoverModelMenu` / `hideModelTags` / `hideDefaultEffort` / `customizeModelList` (`hiddenModels`) checklist, 60fps Canvas **Elemental Motion Studio** (`src/motion_themes.mjs`, `src/effort_bar.mjs`) that pauses cleanly when collapsed or `document.hidden` (`setVisible` + `visibilitychange`), and all 9 Orchestrator 3D/Classic styles + 4 icons.
4. **Draft-Preserving Auto-Compaction (`>= 85%` OR `>= 200k` tokens)**:
   - **Dual threshold (anti-regression)**: `evaluate({ thresholdPct, thresholdK })` fires when EITHER `contextTokens / maxContextTokens >= autoCompactThresholdPct` (50-95, default 85) OR `contextTokens >= autoCompactThresholdK * 1000` (0-2000, default **200**, `0` = off). The absolute budget is mandatory on 1M-window Gemini models where 85% alone would only fire near 850k (observed 2026-11: threads grew to 537k uncompacted, each agent step resending the full context). The absolute rule also works when `maxContextTokens` is unknown. Sidebar exposes it as a second `k` input next to `%`; capsule `errPct` tone uses `min(pct, K*1000/max)`. Covered by `test/verify.mjs` block 5a.
   - `createAutoCompactController` in `src/injector.mjs` monitors `contextTokens / maxContextTokens`, thread activity, and post-compaction epochs (`compactionRunning` + `compactedAwaitingNextTurn` from `state*.sqlite` and `conversations/<id>.db`), triggering `globalThis.__t3CapsuleDeck.triggerCompact(threadId)` (via React Fiber `onCompactContext`) only when idle & settled (`settleMs`), leaving composer draft text untouched and preventing repeat triggers in the same epoch. While `compactedAwaitingNextTurn` is true, UI displays `compacted ✓` / `已压缩 ✓` (`next turn · was XX%` / `下轮更新 · 原 XX%`) with cleared breakdown segments and `--%` cache instead of stale pre-compaction percentages; `telemetry.mjs` keeps raw `contextTokens` intact for `lockedAtTokens` and clears `compactedAwaitingNextTurn` immediately via `hasPostCompactionTurn` once the first post-checkpoint `gen_metadata` turn arrives.

---

## 2. Data Pipeline & Internal Mappings

1. **Multi-Format Thread & Route Extraction**:
   - T3 Code creates both UUID threads and non-UUID threads (`mcp:launch:<hex>`, `thread:subagent:<hex>`). Extract `threadId` first from React Fiber (`activeThreadId`, `threadId`, `routeThreadRef`, `composerDraftTarget`, `threadRef`, `activeThread`, stopping side-pane Fiber walks at `[data-side-chat-pane]`) using `isValidThreadId()`.
   - When falling back to `t3code://app/#/<environmentId>/<threadId>`, use `extractThreadIdFromRoute(location.pathname, location.hash)` to decode `#/<envId>/<threadId>` or `#/threads/<threadId>` (never falling back to `<environmentId>` on `/new` or draft routes).
   - `resolveThreadMapping()` / `inspectThread()` in `src/telemetry.mjs` keep up to 8 candidate `run_attempts`/`provider_threads` and fall back to a prior non-zero conversation DB when a new attempt DB has `0` context tokens (and `!compactedAwaitingNextTurn`).
   - `injector.mjs` passes `byThread` alongside `slots` and re-applies on `state.missingMount` / `state.missingTopbar` (also querying `hasTopbar` on non-composer pages) so detached/remounted strips and topbar controls self-heal immediately without flashing `0%`.
2. **Read-Only Dynamic SQLite Mapping (`~/.t3/userdata/state*.sqlite`) & WAL/SHM Fingerprinting**:
   - `resolveT3StateDbPath(userDataDir)` discovers the active `statev*.sqlite` (including `statev2.sqlite`, `statev3.sqlite`) and `resolveT3SqliteTables(db)` in `src/t3_adapter.mjs` picks the highest `orchestration_v*_projection_*` schema present (including optional `messages` table for `readThreadTimeline()`).
   - Always open `state*.sqlite` with `new DatabaseSync(..., { readOnly: true })` and close handles in `finally`. For idle Antigravity conversation DBs (`!hasActiveWal`), open with `immutable=1` + `sqlitePairStamp` (DB/WAL/SHM header fingerprinting in `src/sqlite_cache.mjs`) + `createSqliteSnapshotCache` (stamp before read, reuse last good snapshot on transient `SQLITE_BUSY`, report `S4` health after repeated failures) — never creating stray `-wal`/`-shm` files.
3. **Antigravity ACP Conversation Protobuf Telemetry & Usage History**:
   - Located at `<t3UserData>/providers/antigravity/<sha256(providerInstanceId)>/antigravity-acp/conversations/<nativeThreadId>.db`.
   - Decode `gen_metadata`, `steps`, and `executor_metadata` protobuf blobs to compute context breakdown, `cache %`, `TTFT`, `tok/s`, `speedCompletedAtMs`, and `turnMetrics`. Fall back to `turnTokenUsage` for non-Antigravity providers.
   - `src/usage_history.mjs` scans `resolveUsageDirectories(userDataDir, usageScope)` incrementally by `db+wal` file stamp, deduplicating requests across files by `response_id`/`message_id`.
4. **Compliant Multi-Source Quota Resolution, Account Isolation & Exhaustion Overlay**:
   - Priority: (1) Optional `quotaUrl` (`HttpQuotaResponse` v1) -> (2) Antigravity Desktop CDP Fiber RPC (`retrieveUserQuotaSummary()` + `getUserStatus()` via `Antigravity/DevToolsActivePort`, when Desktop is already running) -> (3) **Desktop-Free `agy` CLI `statusLine` Bridge (`fetchAgyCliQuotaDetailed`, default `agyCliQuotaIntervalSec = 60`s)** -> (4) T3 Code native React Fiber `usage` limits filtered by `instanceId` -> (5) Local `.quota-cache.json` v2 (`quotaStaleLimitSec = 180`s hard expiry).
   - **Compliance Rule**: Never extract Antigravity OAuth tokens from disk to call undocumented internal APIs. Always use the official `agy --log-file NUL --settings '{"statusLine":...}'` interface with `buildCleanAgyCliEnv()` (stripping `SSH_*` / `AGY_ACP_*` / `ANTIGRAVITY_*` / `GEMINI_HOME` so `agy` reads normal OS keyring auth, and prepending `dirname(process.execPath)` to `PATH`).
   - **Authoritative `state*.sqlite` Exhaustion Overlay**: Scans `turn_items` (`type = 'error'`, `failure.class = 'usage_limit'` / `RESOURCE_EXHAUSTED`) to force `0%` + reset countdown on the active account and show other exhausted accounts under `Cooldown (other accounts)`.
   - Local loopback endpoints (`http://127.0.0.1:47831`): `/health`, `/api/status`, `/api/doctor`, `/t3-quota.json`, `POST /api/quota/refresh`, `GET/POST /api/settings` (CORS enabled), `GET/POST /api/usage`, `POST /api/launch-wallpaper`, `POST /api/pet-image`, and `GET/POST /api/bubble-colors`.

---

## 3. Critical DOM, Quota, Update-Resilience & OS Pitfalls (Anti-Regression Rules)

1. **Multi-Composer & Dual Composer Modes (`resting` vs `footer` + `/btw` `[data-side-chat-pane]`)**:
   - Track `[data-slot="composer-shell"]` via `WeakMap` (`slotId`); support both `[data-chat-composer-footer="true"]` and `[data-chat-composer-resting-controls="true"]`; extract each shell's own `activeThreadId` and `modelSelection` from React Fiber (never fall back a `/btw` side-pane composer to `location.hash`). Optional `showWeeklyInCompact` keeps `pairWk` visible even in `<430px` (`compact="2"`) narrow side-chat composers.
   - **Renderer-freeze guard (v10 incident)**: `qAll()` is priority-first-match, never a union of selectors; drop shells nested inside another matched shell; dedupe by `seenControls`; coalesce `MutationObserver`/`resize` via `requestAnimationFrame`; keep the `loopGuard` circuit breaker (>20 remounts / 2s → pause layout sync with 2s→60s backoff, exposed in `diagnose().loopGuard`). Two slots sharing one `controls` node caused an infinite remount loop that froze T3 Code at 100% CPU.
   - **Autostart survivability & single-instance lock**: the hidden `wscript` launch has no supervisor, so `injector.mjs` must never die on stray errors (`tick()` catches everything, `uncaughtException`/`unhandledRejection` are logged, logs tee to `capsule.log` with 1 MB rotation). `acquireSingleInstanceLock()` (`.injector.lock` with `O_CREAT|O_EXCL` + dead-PID/pre-boot reclamation) guarantees at most one live injector, while `scripts/launch-hidden.vbs` short-circuits via WMI (`IsInjectorRunning()`) before spawning Node. HTTP bridge retries `EADDRINUSE` every 15s and exposes `pid` on `/health`. The flagless-relaunch path must skip `*Setup*`/`*Update*`/`*Installer*` processes (never kill a T3 updater).
2. **Right-Side Panel Coexistence (`#t3-capsule-tab` vs `#t3-capsule-right-dock`)**:
   - When `[data-workspace-area="panel"]` is open, inject `#t3-capsule-tab` politely (`capsuleTabActive = false` initially when side-chat/native tab is active). When closed, mount resizable `<aside id="t3-capsule-right-dock">` and account for `.wco` topbar inset on Windows.
   - Use `.sidebar-root[data-*]` selectors inside the sidebar `ShadowRoot` (never `document.body`).
3. **Centralized T3 Adapter & Update Resilience (`src/t3_adapter.mjs` + `scripts/doctor.mjs`)**:
   - Never hardcode `T3 Code (Beta).exe`, `t3code-v2`, `statev2.sqlite`, or `orchestration_v2_projection_*` in runtime logic; use `resolveT3WindowsExecutable()`, `resolveT3AsarPath()`, `resolveT3DevToolsPortFile()`, `resolveT3StateDbPath()`, `readAsarPackageVersion()`, and `resolveT3SqliteTables()`.
   - When Windows NSIS updates overwrite `.lnk` shortcuts, `maybeAutoRepairWindowsShortcuts()` re-runs `setup-windows.ps1 -NoAutoStart` **asynchronously** (`execFile`, never blocking `tick()`) every `SHORTCUT_RECHECK_MS` (5 min) and immediately when the `.exe`/`app.asar` signature changes (`.t3-install-state.json`). It only edits `.lnk` files that lack the flag and never touches the running app.
   - Keep all T3 DOM selectors (including `modelTriggerIcon`), Fiber prop names (`composerModelOptions`, `draftId`, `routeKind`, `routeThreadRef`, `composerDraftTarget`, `draftModelOptionsChangePaths`), Zustand store matchers (`T3_DRAFT_STORE_MATCHERS`), and `buildNativeModelBubbleCss()` centralized in `src/t3_adapter.mjs`. `diagnose()` verifies both core Fiber props and `effortContractOk` (emitting `domAttrs`, `fiberProps`, and `storeActionHints` on drift), `injector.mjs` runs a post-upgrade contract probe stored as `lastContractCheck` in `.t3-install-state.json`, and `scripts/smoke-live.mjs` + `scripts/check-upstream.mjs` (`upstream-sync.json`) verify compatibility anytime via `node scripts/doctor.mjs --live-smoke --check-upstream` or `GET /api/doctor`.
4. **Windows `agy` CLI `statusLine.command` No-Quotes Pitfall**:
   - On Windows, `agy.exe` (`v1.5.x`) fails (`hit: 0`) whenever `statusLine.command` contains double quotes (`"`). Ensure `node` directory is on `PATH` in `buildCleanAgyCliEnv()`, spawn with `cwd: dirname(bridgeScript)`, and pass `node <bridgeScript> <url>` with **zero double quotes**, `stdin.end()` immediately, `--log-file NUL` (Windows) / `/dev/null` (POSIX), and `windowsHide: true`.
5. **Windows Login Autostart, 5-Min Keep-Alive & Safe Mid-Turn Hot-Reload**:
   - `scripts/setup-windows.ps1` patches Desktop (user + `$env:PUBLIC\Desktop`), Start Menu (user + `$env:ProgramData`), TaskBar/StartMenu pinned `*T3 Code*.lnk` files, and `HKCU:\Software\Microsoft\Windows\CurrentVersion\Run` T3 Code entries, and registers Scheduled Task **`T3CodeCapsule`** with dual triggers (`AtLogOn` + 5-minute `RepetitionInterval` keep-alive -> `wscript.exe //B //NoLogo scripts\launch-hidden.vbs` -> `node.exe "src\injector.mjs" --relaunch-if-no-cdp`).
   - Note that `CommandLine` is `"src\injector.mjs" --relaunch-if-no-cdp` (relative to `WorkingDirectory`), so when hot-reloading, always match `*injector.mjs*` — stop ONLY that `node.exe` PID, wait briefly for port `47831` release, then start `T3CodeCapsule` (`Start-ScheduledTask -TaskName 'T3CodeCapsule'`). **Never** kill or restart `T3 Code*.exe` or `Antigravity.exe` mid-turn.
   - `hasActiveT3Runs(userDataDir)` blocks `--relaunch-if-no-cdp` from killing a flagless T3 instance while any run is `running|starting|preparing|queued|waiting` (any DB uncertainty counts as busy).
    - **Startup-window-only restart**: a flagless T3 Code is auto-restarted only within `FLAGLESS_RESTART_WINDOW_MS` (60s) of its process start, at most once per `RESTART_COOLDOWN_MS` (10 min). Older/in-use windows are never closed; only a log hint is written.
6. **Strict Quota Anti-Fake-100% Rules**:
   - Enforce `quotaStaleLimitSec = 180`s expiry (never use multi-hour disk caches), isolate every account strictly by `emailHash` (`cdp:<hash>` / `cli:<hash>`), and always overlay `state*.sqlite` `usage_limit` / `RESOURCE_EXHAUSTED` exhaustions. Also map epoch-0 placeholders (`1970-01-01T00:00:00Z`) from `agy` CLI `statusLine` to `undefined`.

---

## 4. Quick Start, Upgrade Check & Verification

- **macOS**:
  ```bash
  git clone https://github.com/CHVAIS/t3code-capsule.git ~/t3code-capsule
  cd ~/t3code-capsule && chmod +x scripts/start-macos.sh
  ./scripts/start-macos.sh --install-skill
  ```
- **Windows**:
  ```powershell
  git clone https://github.com/CHVAIS/t3code-capsule.git D:\AI_tools\agy_downloads\t3code-capsule
  powershell -NoProfile -ExecutionPolicy Bypass -File D:\AI_tools\agy_downloads\t3code-capsule\scripts\setup-windows.ps1
  ```
- **Verification & Doctor**:
  - `node test/verify.mjs` (set `T3_CAPSULE_TEST_THREAD_ID=<uuid>` for live DB checks; cleans up `.tmp-test`).
  - `node scripts/doctor.mjs --live-smoke --check-upstream` (and `node scripts/smoke-live.mjs`, `node scripts/check-upstream.mjs`, `GET http://127.0.0.1:47831/api/doctor`, `/api/status`, `/api/settings`, `/api/usage`).
  - Via T3 CDP: confirm `globalThis.__t3CapsuleDeck?.readState().version === 23` and `globalThis.__t3CapsuleDeck?.diagnose().effortContractOk === true`.
  - **Self-Mutation & UTF-8 BOM Guards**: `capsule_ui.mjs`'s `MutationObserver` must skip `SELF_OVERLAY_SEL` (`.agy-turn-color-*`, `[data-agy-timeline]`, `[data-agy-launch-panel]`, `[data-agy-input-pet]`) so overlay hover/DOM updates never trigger composer relayout loops. Keep UTF-8 BOM on `src/desktop_pet.ps1` so Windows PowerShell 5.1 parses CJK UI strings without syntax errors.
