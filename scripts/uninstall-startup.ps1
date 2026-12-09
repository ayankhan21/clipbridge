# Stops ClipBridge and removes the sign-in task created by install-startup.ps1.

$ErrorActionPreference = "Stop"
$TaskName = "ClipBridge"

if (-not (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) {
  Write-Host "No '$TaskName' task registered."
  exit 0
}
Stop-ScheduledTask -TaskName $TaskName
Unregister-ScheduledTask -TaskName $TaskName -Confirm:$false
# Stopping the task ends conhost only. Stop the restart loop first (or it would start
# node again), then the server itself.
Get-CimInstance Win32_Process -Filter "Name = 'cmd.exe'" |
  Where-Object { $_.CommandLine -like "*run-clipbridge.cmd*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Get-CimInstance Win32_Process -Filter "Name = 'node.exe'" |
  Where-Object { $_.CommandLine -like "*dist\server.js*" } |
  ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
Write-Host "Removed '$TaskName'. ClipBridge will no longer start at sign-in."
