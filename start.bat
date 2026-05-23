@echo off
echo Starting Pitch Room...
start "Pitch Room" cmd /k "cd /d %~dp0 && npm run dev"
timeout /t 3 /nobreak >nul
start http://localhost:3000
