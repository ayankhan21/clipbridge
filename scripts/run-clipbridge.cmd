@echo off
rem Keeps ClipBridge running: restarts the server 5 seconds after it exits for any reason.
rem Started (hidden) by the ClipBridge sign-in task; %1 is the full path to node.exe.
cd /d "%~dp0.."
:loop
"%~1" --env-file=.env dist\server.js
ping -n 6 127.0.0.1 >nul
goto loop
