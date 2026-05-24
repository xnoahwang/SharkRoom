@echo off
chcp 65001 >nul
echo Starting Shark Room (dev mode with hot reload)...
start "Shark Room Dev" cmd /k "chcp 65001 >nul && cd /d %~dp0 && npm run dev"
timeout /t 3 /nobreak >nul
start http://localhost:3000
