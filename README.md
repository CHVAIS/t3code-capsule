# t3code-capsule

Zero-dependency bottom-bar telemetry, quota capsule, and right-side `agy-capsule` statistics/settings/model panel for **T3 Code** (`macOS` & `Windows`), with **zero `node_modules`** and **no `app.asar` patching**:

- **Enhanced Model & Effort Capsule** (`modelEffortPicker`, `hoverModelMenu`, 1-click toggle back to T3 Native Model Trigger): Multi-account tabs, quota cooldown indicators, customizable visible model list (`customizeModelList` / `hiddenModels`), animated Canvas FX thinking/effort slider (`物理/流光/星云` Gemini, `点阵/百叶窗/闪烁` Claude, Codex), and 3D Orchestrator switch (`chamber`, `helix`, `orbital`, `c-matrix`, `c-louver`, `c-spark`, `nebula`, `beam`, `orb`)
- **Context + Cache + Speed Pill (`XX% · cache XX.X% ✓ · ● XX.X tok/s`)**: Shows Context % (with configurable `contextWarnPct` / `contextCriticalPct`), 1-decimal or integer Cache hit % (`cacheHitDecimal`) & miss count, freshness status, session compaction count (`showCompactionCount`), session average `tok/s ± std dev` (`showAvgTps`), and session cumulative usage (`showConversationUsage`), with a nested hover/click popover showing `used / limit`, 4-segment breakdown (`turn0`, `read`, `think`, `write`), optional turn breakdown (`showTurnMetrics`), `TTFT–duration`, and `tok/s` (15s color hold)
- **Quota Pill (`5h XX%` + `weekly XX%`)**: Auto-matches active model pool (`Gemini`, `Claude`, `Codex`) via unified `src/quota_scheduler.mjs` (60s ± 15s activity-gated polling, 403/429 15m pause with 1-click manual retry, transient 2m→5m→10m backoff) + nested hover/click popover showing active account label, all pools' `5 hours` / `weekly` rings/bars & reset countdowns, and `Cooldown (other accounts)`
- **Chat Window & Companion Features (synced to `agy-capsule v1.6.7`)**:
  - **Right-Edge Conversation Timeline** (`showTimeline`): Minimal jump ticks along the right edge of conversations showing prompt summaries & timestamps on hover and smooth scroll + flash on click (`src/conversation_timeline.mjs`)
  - **Bubble Colors & Unified Theme Accent** (`themeColor`, `customBubbleColorEnabled`): Applies theme accents across capsules, timeline, launch panel, user bubbles, and assistant reply left borders, with per-turn color override dots persisted in `.capsule-data/bubble-colors.json` (`src/bubble_colors.mjs`)
  - **Launch Panel** (`launchPanel`): Optional new/empty-thread card above the composer with multi-item wallpaper gallery (static images & single-file HTML5 live wallpapers in `.capsule-data/launch-wallpapers/`), pan-zoom crop modal, 4-corner placement (`launchLayout` / `launchArrangement` / `launchStyle` / `launchHeaderStyle` / `launchImageEdge`), customizable greeting (`|`, `{period}`, `{weekday}`, `{date}`), quota pace bars, usage totals (tucked into model share/quota when heatmap is hidden), 53-week activity heatmap, and model share chart (`launchModelsStyle`: vertical links / compact bar) (`src/launch_panel.mjs`)
  - **Composer Input Pet & Windows Desktop Pet** (`inputPet`, `showDesktopPet`): Animated pixel cat (`idle`, `running`, `done`, `failed`, `sleeping`) or custom GIF/APNG/WebP sprites anchored at the composer top-right at `z-index: 0` so native slash menus stay on top (`src/input_pet.mjs`), plus an optional draggable Windows Gemini Argon desktop pet (`src/desktop_pet.mjs`, `src/desktop_pet.ps1`, `src/pet-assets/*`)
- **Request Failure & First-Token Queue Wait Pill (`grpError`)**: Classifies upstream & T3 `turn_items` errors (`429 限流`, `额度耗尽`, `超时`, `上下文溢出`, etc.) and live queue wait timers (`等待 Xs`) above `queueWarnSec` with expandable diagnostics
- **Desktop-Free Live Quota (`agy` CLI `statusLine` Bridge)**: Displays live Gemini + Claude `5h` and `weekly` remaining percentages **without opening Antigravity Desktop GUI**, via official `agy` CLI `statusLine` telemetry (sign in once with `agy`)
- **Right-Side `agy-capsule` Panel (`统计 | 设置 | 模型`)**:
  - **统计**: Health diagnostics (`S3`/`S4`), request/queue alerts, context & cache breakdown, multi-pool quotas (with clickable retry banner when rate-limit paused), **`token activity`** 53-week GitHub-style heatmap (`daily | weekly`), **`usage by model`** stacked bar chart (`day | week | month`, `‹ / ›` paging, interactive date/month calendar picker, full-year labels), and structured floating hover tooltip cards (optional 1s hover delay via `usageTooltipDelay`)
  - **设置**: Categorized live editor (`外观 | 会话胶囊 | 额度胶囊 | 提醒胶囊 | 对话窗 | 启动面板 | 桌宠 | 用量统计`) synced via HTTP `GET/POST /api/settings`, `/api/quota/refresh`, `/api/launch-wallpaper`, `/api/pet-image`, and `GET/POST /api/bubble-colors` with `themeColor`, dual Latin/CJK font picker (`fontFamily`, `customLatinFont`, `customCjkFont`), `panelShadow`, `panelAnimation`, `cacheHitDecimal`, `showCompactionCount`, `showAvgTps`, `showConversationUsage`, `contextWarnPct`/`contextCriticalPct`, `showTimeline`, `customBubbleColorEnabled`, launch panel wallpaper gallery/crop/layout controls, input pet & Windows desktop pet toggles, `usageScope` (`t3` / `all`), `usageTooltipDelay`, column order drag/toggle editor, `/btw` side-chat capsules, narrow-bar weekly quota (`showWeeklyInCompact`), request error & queue wait alerts, and **auto-compact context** (`autoCompactEnabled` + `autoCompactThresholdPct` default `85%` + absolute `autoCompactThresholdK` default `200`k tokens, whichever is reached first; `0` disables the absolute budget)
  - **模型**: T3 provider account & model switcher (`退回原生模型胶囊` toggle, `hoverModelMenu`, `hideModelTags`, `hideDefaultEffort`, `hiddenModels` checklist) + live 60fps Canvas **Elemental FX Studio** (`motion_themes.mjs` & `effort_bar.mjs`)
  - Integrates politely as `[logo] agy-capsule` tab when T3's right panel is open (without stealing focus from an active `/btw` chat), or auto-docks beside the conversation when closed (`#t3-capsule-topbar-toggle` button in workspace controls; automatically expands into a compact `5h / wk` quota pill on pages without a composer).

---

## macOS 快速使用（下次在 Mac 直接跑这三行）

要求：**Node.js >= 22.5**（使用内置 `node:sqlite` / `WebSocket` / `fetch`，无需 `npm install`）

```bash
git clone https://github.com/CHVAIS/t3code-capsule.git ~/t3code-capsule
cd ~/t3code-capsule && chmod +x scripts/start-macos.sh
./scripts/start-macos.sh --install-skill
```

- **免开桌面端实时配额（推荐）**：只需在终端运行一次 `agy` 完成登录并 `Ctrl+D` 退出，之后 `t3code-capsule` 会按 `agyCliQuotaIntervalSec`（默认 `60s`）后台静默刷新 `Gemini` 与 `Claude` 配额。
- `--install-skill` 会自动将仓库内置的全局 Skill（`skills/t3code-bottom-capsule/SKILL.md`）安装到 `~/.gemini/config/skills/t3code-bottom-capsule/SKILL.md` 并关联到 T3 Code 的 Antigravity profile。
- `start-macos.sh` 会自动检测 `/Applications/T3 Code.app` / `T3 Code (Beta).app`（及任何 `T3 Code*.app`）：如果未启动或当前实例未开启 `--remote-debugging-port=0`，会自动重开补齐参数并挂载底边栏胶囊与右侧边栏（禁止自动重开加 `--no-relaunch`；如需同步用调试端口开 Antigravity 桌面端可加 `--with-agy`）。

---

## Windows 快速使用（含开机自启与无控制台后台运行）

```powershell
git clone https://github.com/CHVAIS/t3code-capsule.git D:\AI_tools\agy_downloads\t3code-capsule
powershell -NoProfile -ExecutionPolicy Bypass -File D:\AI_tools\agy_downloads\t3code-capsule\scripts\setup-windows.ps1
```

- `scripts/setup-windows.ps1` 会：
  1. 为桌面（含公共桌面）、开始菜单（含公共开始菜单）、任务栏（`User Pinned\TaskBar` / `StartMenu`）中所有 `*T3 Code*.lnk` 以及 `HKCU\...\Run` 自启项补全 `--remote-debugging-port=0`；
  2. 注册 Windows 登录自启与 5 分钟保活任务 **`T3CodeCapsule`**（通过 `scripts/launch-hidden.vbs` 检查进程存活后无黑窗运行 `node src\injector.mjs --relaunch-if-no-cdp`，并由 `.injector.lock` 单实例锁防止重复拉起）。
- 如需手动启动当前会话：运行 `D:\AI_tools\agy_downloads\t3code-capsule\start-windows.cmd` 或 `Start-ScheduledTask -TaskName 'T3CodeCapsule'`。
- 在终端运行一次 `agy` 登录后即可不打开 Antigravity Desktop 实时显示配额（如需按旧方式后台自动拉起桌面版，可在 `config.json` 设 `"autoLaunchAntigravityForQuota": true`）。
- *(卸载开机自启与还原快捷方式：`scripts\setup-windows.ps1 -Remove`)*

---

## T3 Code 升级防失效机制与诊断

- **动态路径与版本发现 (`src/paths.mjs`, `src/injector.mjs`)**：自动扫描 `T3 Code*.exe` / `T3 Code*.app`、`t3code-v*` 下最新的 `DevToolsActivePort` 及 `statev*.sqlite`。
- **升级后自动修复快捷方式**：每 5 分钟、以及检测到 T3 Code 可执行文件或 `app.asar` 版本变化（通过 `.t3-install-state.json` 比对）时，后台异步执行 `setup-windows.ps1 -NoAutoStart`，把被安装包覆盖掉的 `--remote-debugging-port=0` 补回快捷方式（只改缺参数的 `.lnk`，不碰正在运行的 T3 Code）。
- **胶囊始终跟随 T3 Code 显示，且不打断任务**：若 T3 Code 不是从带参数的快捷方式启动（如更新后自重启），仅当它**启动 60 秒内**且**没有任何任务在运行**时才自动带参数重开一次（10 分钟内最多一次）；超过 60 秒或有任务在跑则只记录提示，绝不关闭正在使用的窗口。
- **集中适配层 (`src/t3_adapter.mjs`)**：所有 T3 Code DOM 选择器（含 `modelTriggerIcon`）、React Fiber 属性名（含 `composerModelOptions` / `draftModelOptionsChangePaths`）、Zustand store action 匹配签名（`T3_DRAFT_STORE_MATCHERS`）与 SQLite 表前缀版本集中维护，避免散落硬编码。若升级导致写入失效，模型浮层自动提示一键退回原生控件。
- **升级后自动契约自检与实机冒烟 (`scripts/doctor.mjs`, `scripts/smoke-live.mjs`)**：检测到 T3 Code 升级后，首次挂载底栏时自动执行 `diagnose()` 契约校验并写入 `.t3-install-state.json`；也可随时运行一键诊断与可逆实机冒烟：
  ```bash
  node scripts/doctor.mjs --live-smoke --check-upstream
  ```
  自动检查 Node 版本、T3 安装路径与 `app.asar` 版本、快捷方式与 `T3CodeCapsule` 任务状态、CDP 连通性、`state*.sqlite` 表结构、页面 DOM/Fiber 与 `effortContractOk` 命中率、桥接配额状态、模型切换/思考强度可逆冒烟，以及上游 `Lumidarin/agy-capsule` 同步状态（`upstream-sync.json`）。若 T3 升级改动了契约，还会列出候选 `domAttrs`、`fiberProps` 与 `storeActionHints` 协助快速适配。

---

## 核心架构与踩坑总结（Core Architecture & Key Lessons）

1. **零侵入外部 CDP + Shadow DOM 注入（不改 `asar`、零依赖）**：
   - 通过 Electron 的 `DevToolsActivePort` 连接页面，注入隔离的底部 Shadow DOM（`#t3-capsule-host`）与右侧栏 Shadow DOM（`#t3-capsule-sidebar-host`），T3 Code 版本升级不会被覆盖，且无任何 `node_modules` 磁盘占用。
2. **自定义协议 + Hash 路由会话提取**：
   - T3 Code Desktop 页面路由为 `t3code://app/#/<environmentId>/<threadId>`（`location.pathname` 恒为 `/`），因此必须从 `location.pathname + ' ' + location.hash` 提取最后一个 UUID 作为当前 `threadId`。
3. **双数据库只读链路（`state*.sqlite` -> `conversations/<id>.db`）**：
   - 用 Node 内置 `node:sqlite` 只读查询 `~/.t3/userdata/statev2.sqlite`（自动适配高版本 `statev*.sqlite` 与 `orchestration_v*_projection_*`），将 `threadId` 映射到 `{ providerInstanceId, nativeThreadId, model }`。
   - 再定位到 `<t3UserData>/providers/antigravity/<sha256(providerInstanceId)>/antigravity-acp/conversations/<nativeThreadId>.db`，解码 `gen_metadata` 与 `steps` 的 protobuf 字段，识别压缩周期，拆分 `turn0 / read / think / write`、`cache %`、`TTFT`、`tok/s` 及本轮累计 `turnMetrics`。
   - 同时由 `src/usage_history.mjs` 扫描本机对话历史（按 `usageScope`: `t3` 或 `all`），聚合 **`token activity`** 53 周热力图与 **`usage by model`** 分模型堆叠柱状图（跨文件同 ID 响应去重，不落盘）。
4. **T3 Code 双态、多输入框并发挂载、无输入框兜底与右侧边栏礼貌共存**：
   - 支持同时挂载主会话与 `/btw` 右侧边栏（`[data-side-chat-pane]`）底边栏，并在宽度 `< 580px` / `< 430px` 时自动紧凑排版（可选开启 `showWeeklyInCompact` 在 `< 430px` 窄边栏保留周额度）；在无输入框页面（如设置页/空白区），右上角 `#t3-capsule-topbar-toggle` 自动展开为紧凑 `5h / wk` 配额胶囊。
   - 当原生右侧面板已打开（例如 `/btw` 边栏）时，右侧标签栏追加 `[logo] agy-capsule` 标签且默认不抢焦点；无原生右侧面板且 `showRightSidebar !== false` 时自动在工作区右侧停靠可拖拽调宽的 `agy-capsule` 面板。
5. **合规多源配额解析、账号隔离与限额归零叠加（`.quota-cache.json` v2 + `state*.sqlite`）**：
   - 优先级：可选 `quotaUrl` -> Antigravity Desktop CDP（若已运行）-> **`agy` CLI 官方 `statusLine` 桥接（免开桌面版）** -> T3 原生配额 -> `.quota-cache.json` v2。
   - 严格按 `emailHash` 隔离多账号缓存并在 `quotaStaleLimitSec = 180`s 后失效至 `--%`，同时叠加 `statev2.sqlite` 的 `usage_limit` 错误在浮层显示当前账号 0% 重置倒计时与其他冷却中账号。
   - 本地桥接端口默认 `http://127.0.0.1:47831`：提供 `/health`、`/t3-quota.json`、`/api/status`、`/api/doctor`、`POST /api/quota/refresh`、`GET/POST /api/settings`、`/api/usage`、`/api/launch-wallpaper`、`/api/pet-image` 及 `GET/POST /api/bubble-colors`。

---

## 个性化配置与自检

- 复制 `config.example.json` 为 `config.json`（或在右侧 `设置` 页签实时调整，自动持久化到 `config.json`）。
- 运行自检、实机可逆冒烟与上游同步检查（基线版本追踪在 `upstream-sync.json`）：
  ```bash
  node test/verify.mjs
  node scripts/doctor.mjs --live-smoke --check-upstream
  node scripts/smoke-live.mjs
  node scripts/check-upstream.mjs
  ```
