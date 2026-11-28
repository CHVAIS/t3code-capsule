param(
  [switch]$DryRun,
  [switch]$Remove,
  [switch]$NoAutoStart,
  [int]$Port = 0
)

$ErrorActionPreference = 'Stop'
$flag = "--remote-debugging-port=$Port"
$rootDir = Split-Path -Parent $PSScriptRoot
$vbsPath = Join-Path $PSScriptRoot 'launch-hidden.vbs'
$taskName = 'T3CodeCapsule'
$runKeyPath = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run'
$runValueName = 'T3CodeCapsule'
$wscriptExe = Join-Path $env:SystemRoot 'System32\wscript.exe'
$wscriptArgs = "//B //NoLogo `"$vbsPath`""

$roots = @(
  "$env:USERPROFILE\Desktop",
  "$env:PUBLIC\Desktop",
  "$env:APPDATA\Microsoft\Windows\Start Menu\Programs",
  "$env:ProgramData\Microsoft\Windows\Start Menu\Programs",
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\TaskBar",
  "$env:APPDATA\Microsoft\Internet Explorer\Quick Launch\User Pinned\StartMenu"
) | Where-Object { Test-Path $_ }

$shortcuts = @(foreach ($r in $roots) {
  Get-ChildItem -Path $r -Recurse -Filter '*T3 Code*.lnk' -ErrorAction SilentlyContinue
}) | Sort-Object -Property FullName -Unique

if (-not $shortcuts) {
  Write-Host 'No T3 Code shortcuts (.lnk) found in Desktop or Start Menu.' -ForegroundColor Yellow
} else {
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
          try {
            $lnk.Save()
          } catch {
            Write-Host "[WARN] Could not save shortcut $($item.FullName): $($_.Exception.Message)" -ForegroundColor Yellow
          }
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
      try {
        $lnk.Save()
      } catch {
        Write-Host "[WARN] Could not save shortcut $($item.FullName): $($_.Exception.Message)" -ForegroundColor Yellow
      }
    }
  }
}

if (Test-Path $runKeyPath) {
  $runProps = Get-ItemProperty -Path $runKeyPath -ErrorAction SilentlyContinue
  if ($runProps) {
    foreach ($prop in $runProps.PSObject.Properties) {
      if ($prop.Name -like 'PS*' -or $prop.Name -eq $runValueName) { continue }
      $val = [string]$prop.Value
      if ($val -notmatch '(?i)(?:^|["''\\])T3\s*Code[^"''\\]*\.exe\b' -or $val -match '(?i)Uninstall|Setup|Update|Installer') { continue }
      $hasFlag = $val -match '--remote-debugging-port=\d+'
      if ($Remove) {
        $nextVal = ($val -replace '\s*--remote-debugging-port=\d+', '').Trim()
        if ($nextVal -ne $val.Trim()) {
          Write-Host "[REMOVE] HKCU Run\$($prop.Name)"
          Write-Host "  Cmd   : '$val' -> '$nextVal'"
          if (-not $DryRun) {
            Set-ItemProperty -Path $runKeyPath -Name $prop.Name -Value $nextVal
          }
        } else {
          Write-Host "[UNCHANGED] HKCU Run\$($prop.Name)"
        }
        continue
      }
      if ($hasFlag) {
        Write-Host "[OK] Already enabled: HKCU Run\$($prop.Name)"
        continue
      }
      $nextVal = "$($val.Trim()) $flag"
      Write-Host "[UPDATE] HKCU Run\$($prop.Name)"
      Write-Host "  Cmd   : '$val' -> '$nextVal'"
      if (-not $DryRun) {
        Set-ItemProperty -Path $runKeyPath -Name $prop.Name -Value $nextVal
      }
    }
  }
}

if (-not $NoAutoStart) {
  $existingTask = Get-ScheduledTask -TaskName $taskName -ErrorAction SilentlyContinue
  $legacyRun = (Get-ItemProperty -Path $runKeyPath -Name $runValueName -ErrorAction SilentlyContinue).$runValueName
  if ($Remove) {
    if ($existingTask) {
      Write-Host "[REMOVE AUTOSTART TASK] $taskName"
      if (-not $DryRun) {
        Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue
      }
    } else {
      Write-Host "[UNCHANGED AUTOSTART TASK] $taskName not set"
    }
    if ($null -ne $legacyRun) {
      Write-Host "[REMOVE LEGACY RUN] $runKeyPath\$runValueName"
      if (-not $DryRun) {
        Remove-ItemProperty -Path $runKeyPath -Name $runValueName -ErrorAction SilentlyContinue
      }
    }
  } elseif (-not (Test-Path $vbsPath)) {
    Write-Host "[WARN] Missing hidden launcher: $vbsPath" -ForegroundColor Yellow
  } else {
    Write-Host "[AUTOSTART TASK] $taskName (AtLogOn + 5m keepalive) -> $wscriptExe $wscriptArgs"
    if (-not $DryRun) {
      if ($null -ne $legacyRun) {
        Remove-ItemProperty -Path $runKeyPath -Name $runValueName -ErrorAction SilentlyContinue
      }
      $act = New-ScheduledTaskAction -Execute $wscriptExe -Argument $wscriptArgs -WorkingDirectory $rootDir
      $trigLogon = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
      $trigKeepAlive = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 5)
      $trigKeepAlive.Repetition.StopAtDurationEnd = $false
      $set = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -Hidden -ExecutionTimeLimit (New-TimeSpan -Seconds 0) -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)
      Register-ScheduledTask -TaskName $taskName -Action $act -Trigger @($trigLogon, $trigKeepAlive) -Settings $set -Force | Out-Null
    }
  }
}

if ($DryRun) {
  Write-Host "`nDry-run mode: no shortcuts or startup entries were modified." -ForegroundColor Cyan
} elseif (-not $Remove) {
  Write-Host "`nDone. Shortcuts and Windows login auto-start are configured." -ForegroundColor Green
}
