# t3code-capsule

Zero-dependency bottom-bar capsule & nested hover/click popovers for **T3 Code** (reproducing the Antigravity `agy-capsule` UX):

- **Native Model Selector** kept untouched on the left
- **Context + Speed Capsule**: `XX% · XX.X tok/s` (with color-coded breathing status dot) + nested popover showing `cache XX%`, `used / limit`, 4-segment progress bar (`turn0`, `read`, `think`, `write`), and `TTFT` / speed
- **Quota Capsule**: `5h XX%` + `weekly XX%` + nested popover showing grouped `5 hours` / `weekly` rings & reset countdowns (`Gemini`, `Claude`, etc.)

## Requirements

- **Node.js >= 22.5** (uses built-in `node:sqlite`, `WebSocket`, `fetch`, `http`, `crypto` — zero `npm install`, zero `node_modules`)
- T3 Code launched with `--remote-debugging-port=0`

## Quick Start (Windows)

1. When no active tasks are running in T3 Code, add `--remote-debugging-port=0` to your T3 Code shortcuts (preview first with `-DryRun`):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\setup-windows.ps1 -DryRun
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts\setup-windows.ps1
   ```
   *(To revert shortcuts later: `scripts\setup-windows.ps1 -Remove`)*
2. Fully quit T3 Code and reopen it from the updated shortcut.
3. Run `start-windows.cmd` (or `node src/injector.mjs`).

## Quick Start (macOS / Linux)

```bash
git clone <your-repo-url>
cd t3code-capsule
chmod +x scripts/start-macos.sh
./scripts/start-macos.sh --launch-t3
```

## Multi-Source Quota Support

1. **Antigravity Desktop CDP Bridge (default `enableAntigravityCdpBridge: true`)**: When Antigravity Desktop is running with `--remote-debugging-port=0`, reads live `5 hours` / `weekly` quotas across all model groups (`Gemini`, `Claude`, etc.).
2. **T3 Code Native Limits**: Automatically falls back to T3 Code's built-in provider limits (Claude, Codex, Grok, etc.) when present in the active view.
3. **Optional HTTP JSON Endpoint (`quotaUrl`)** & **Local T3 Bridge (`http://127.0.0.1:47831/t3-quota.json`)**: Outputs standard T3 Code `HttpQuotaResponse` v1 JSON.

Copy `config.example.json` to `config.json` to customize language (`"en"` or `"zh-CN"`), thresholds, or HTTP endpoints.

## Verify

```bash
node test/verify.mjs
```
