# Registers a Task Scheduler task that starts ClipBridge, hidden, whenever you sign in.
# It must run in your interactive session: the Windows clipboard is per-session, so a
# service or "run whether user is logged on or not" task could not copy anything.
# Re-run this after changing Node versions or moving the repo. No admin rights needed.

$ErrorActionPreference = "Stop"
$TaskName = "ClipBridge"
$Root = Split-Path -Parent $PSScriptRoot

# Resolve the real node.exe (nvm's C:\Program Files\nodejs is a symlink that `nvm use` repoints).
$node = (Get-Command node -ErrorAction Stop).Source
$item = Get-Item $node
if ($item.LinkType) {
  $node = Join-Path ($item.Target | Select-Object -First 1) "node.exe"
} elseif ((Get-Item (Split-Path $node)).LinkType) {
  $dir = Get-Item (Split-Path $node)
  $node = Join-Path ($dir.Target | Select-Object -First 1) "node.exe"
}
$major = [int]((& $node --version).TrimStart("v").Split(".")[0])
if ($major -lt 22) { throw "Node 22+ is required (found $(& $node --version) at $node). Run 'nvm use 22...' and try again." }

if (-not (Test-Path (Join-Path $Root ".env"))) { throw ".env not found in $Root. Create it with CLIPBRIDGE_SECRET (see README)." }
if (-not (Test-Path (Join-Path $Root "dist\server.js"))) { throw "dist\server.js not found. Run 'npm run build' first." }

# conhost --headless runs everything with no console window; output is discarded on purpose
# (the request log contains clipboard text previews). run-clipbridge.cmd restarts the server
# if it ever exits: Task Scheduler's own restart-on-failure never fires here, because
# conhost reports success when node dies.
# "call" matters: conhost re-quotes each argument it passes on, which breaks cmd's usual
# /c ""script" "arg"" form when the paths contain spaces.
$action = New-ScheduledTaskAction -Execute "$env:WINDIR\System32\conhost.exe" `
  -Argument "--headless cmd.exe /c call `"$Root\scripts\run-clipbridge.cmd`" `"$node`"" -WorkingDirectory $Root
$trigger = New-ScheduledTaskTrigger -AtLogOn -User "$env:USERDOMAIN\$env:USERNAME"
$principal = New-ScheduledTaskPrincipal -UserId "$env:USERDOMAIN\$env:USERNAME" -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartInterval (New-TimeSpan -Minutes 1) -RestartCount 999 `
  -MultipleInstances IgnoreNew -StartWhenAvailable

if (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName $TaskName
  Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
}
# Free the port if an earlier copy is still running. Stop the restart loop first,
# or it would start node again.
Get-CimInstance Win32_Process -Filter "Name = 'cmd.exe'" |
  Where-Object { $_.CommandLine -like "*run-clipbridge.cmd*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -like "*dist\server.js*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Register-ScheduledTask -TaskName $TaskName -Action $action -Trigger $trigger -Principal $principal `
  -Settings $settings -Description "ClipBridge: iPhone -> Windows clipboard server ($Root)" | Out-Null

Start-ScheduledTask -TaskName $TaskName
Write-Host "Registered '$TaskName' using $node"

# The first start after sign-in or install can be slow, so wait up to 30 s.
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Seconds 1
  try {
    # 127.0.0.1, not localhost: the server listens on IPv4 only, and Windows PowerShell
    # tries ::1 first and can time out before it falls back.
    $res = Invoke-RestMethod -Uri "http://127.0.0.1:38473/health" -TimeoutSec 2
    if ($res.success) { Write-Host "ClipBridge is running: http://localhost:38473/health OK"; exit 0 }
  } catch { }
}
Write-Warning "Task started but /health did not respond within 30 s. Run scripts\uninstall-startup.ps1, then 'npm start' by hand to see the error."
exit 1
