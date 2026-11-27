param(
  [switch]$DryRun,
  [switch]$Remove,
  [int]$Port = 0
)

$ErrorActionPreference = 'Stop'
$flag = "--remote-debugging-port=$Port"

$roots = @(
  "$env:USERPROFILE\Desktop",
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar",
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\StartMenu"
) | Where-Object { Test-Path $_ }

$shortcuts = @(foreach ($r in $roots) {
  Get-ChildItem -Path $r -Recurse -Filter '*T3 Code*.lnk' -ErrorAction SilentlyContinue
}) | Sort-Object -Property FullName -Unique

if (-not $shortcuts) {
  Write-Host 'No T3 Code shortcuts (.lnk) found in Desktop or Start Menu.' -ForegroundColor Yellow
  exit 0
}

$shell = New-Object -ComObject WScript.Shell
foreach ($item in $shortcuts) {
  $lnk = $shell.CreateShortcut($item.FullName)
  $args = [string]($lnk.Arguments)
  $hasFlag = $args -match '--remote-debugging-port=\d+'

  if ($Remove) {
    $nextArgs = ($args -replace '\s*--remote-debugging-port=\d+', '').Trim()
    if ($nextArgs -ne $args.Trim()) {
      Write-Host "[REMOVE] $($item.FullName)"
      Write-Host "  Target: $($lnk.TargetPath)"
      Write-Host "  Args  : '$args' -> '$nextArgs'"
      if (-not $DryRun) {
        $lnk.Arguments = $nextArgs
        $lnk.Save()
      }
    } else {
      Write-Host "[UNCHANGED] $($item.FullName)"
    }
    continue
  }

  if ($hasFlag) {
    Write-Host "[OK] Already enabled: $($item.FullName) (Args: $args)"
    continue
  }

  $nextArgs = if ([string]::IsNullOrWhiteSpace($args)) { $flag } else { "$($args.Trim()) $flag" }
  Write-Host "[UPDATE] $($item.FullName)"
  Write-Host "  Target: $($lnk.TargetPath)"
  Write-Host "  Args  : '$args' -> '$nextArgs'"
  if (-not $DryRun) {
    $lnk.Arguments = $nextArgs
    $lnk.Save()
  }
}

if ($DryRun) {
  Write-Host "`nDry-run mode: no shortcuts were modified." -ForegroundColor Cyan
} elseif (-not $Remove) {
  Write-Host "`nDone. Quit T3 Code completely when your running tasks finish, reopen from the shortcut, then run start-windows.cmd." -ForegroundColor Green
}
