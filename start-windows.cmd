@echo off
setlocal
where node >nul 2>nul
if errorlevel 1 (
  echo [t3code-capsule] Node.js ^>= 22.5 is required.
  pause
  exit /b 1
)
cd /d "%~dp0"
node src\injector.mjs --ensure-t3 %*
pause
