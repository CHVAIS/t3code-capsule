#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

if ! command -v node >/dev/null 2>&1; then
  echo "[t3code-capsule] Node.js >= 22.5 is required." >&2
  exit 1
fi

install_skill() {
  local src="$ROOT_DIR/skills/t3code-bottom-capsule/SKILL.md"
  local dst_dir="$HOME/.gemini/config/skills/t3code-bottom-capsule"
  mkdir -p "$dst_dir"
  cp "$src" "$dst_dir/SKILL.md"
  echo "[t3code-capsule] Installed global skill -> $dst_dir/SKILL.md"

  local t3_prov_root="$HOME/.t3/userdata/providers/antigravity"
  if [[ -d "$t3_prov_root" ]]; then
    for inst in "$t3_prov_root"/*; do
      [[ -d "$inst/config" ]] || continue
      if [[ ! -e "$inst/config/skills" ]]; then
        ln -s "$HOME/.gemini/config/skills" "$inst/config/skills" 2>/dev/null || true
      fi
    done
  fi
}

find_t3_app() {
  local candidates=(
    "/Applications/T3 Code.app"
    "/Applications/T3 Code (Beta).app"
    "$HOME/Applications/T3 Code.app"
    "$HOME/Applications/T3 Code (Beta).app"
  )
  for c in "${candidates[@]}"; do
    if [[ -d "$c" ]]; then
      echo "$c"
      return 0
    fi
  done
  local root
  for root in "/Applications" "$HOME/Applications"; do
    [[ -d "$root" ]] || continue
    for c in "$root"/T3\ Code*.app; do
      if [[ -d "$c" ]]; then
        echo "$c"
        return 0
      fi
    done
  done
  return 1
}

NO_RELAUNCH=0
INSTALL_ONLY=0
for arg in "$@"; do
  case "$arg" in
    --install-skill) install_skill ;;
    --install-skill-only) install_skill; INSTALL_ONLY=1 ;;
    --no-relaunch) NO_RELAUNCH=1 ;;
    --launch-t3) ;; # default behavior unless --no-relaunch is set
  esac
done

if [[ "$INSTALL_ONLY" -eq 1 ]]; then
  exit 0
fi

if [[ "$NO_RELAUNCH" -eq 0 ]]; then
  if APP_PATH="$(find_t3_app)"; then
    APP_NAME="$(basename "$APP_PATH" .app)"
    MAIN_PROC="$(ps -ax -o pid=,command= | grep -F "$APP_PATH/Contents/MacOS/" | grep -v -- '--type=' | grep -v 'server.asar' | grep -v grep || true)"
    if [[ -z "$MAIN_PROC" ]]; then
      echo "[t3code-capsule] Starting $APP_NAME with --remote-debugging-port=0 ..."
      open -a "$APP_PATH" --args --remote-debugging-port=0 --remote-debugging-address=127.0.0.1
      sleep 2
    elif [[ "$MAIN_PROC" != *"--remote-debugging-port="* ]]; then
      echo "[t3code-capsule] Relaunching $APP_NAME with --remote-debugging-port=0 (existing instance lacked CDP flag)..."
      osascript -e "tell application \"$APP_NAME\" to quit" >/dev/null 2>&1 || true
      for _ in {1..15}; do
        sleep 0.3
        pgrep -f "$APP_PATH/Contents/MacOS/" >/dev/null 2>&1 || break
      done
      open -a "$APP_PATH" --args --remote-debugging-port=0 --remote-debugging-address=127.0.0.1
      sleep 2
    fi
  fi

  # Optional: if Antigravity.app is NOT running yet and user passes --with-agy, launch it with CDP too
  for arg in "$@"; do
    if [[ "$arg" == "--with-agy" ]] && [[ -d "/Applications/Antigravity.app" ]]; then
      if ! pgrep -f "/Applications/Antigravity.app/Contents/MacOS/" >/dev/null 2>&1; then
        open -a "/Applications/Antigravity.app" --args --remote-debugging-port=0 --remote-debugging-address=127.0.0.1
      fi
    fi
  done
fi

cd "$ROOT_DIR"
exec node src/injector.mjs
