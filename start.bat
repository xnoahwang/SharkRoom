@echo off
chcp 65001 >nul
echo Building Shark Room for production...
call npm run build
echo.
echo Starting production server...
start "Shark Room" cmd /k "chcp 65001 >nul && cd /d %~dp0 && npm start"
timeout /t 3 /nobreak >nul
start http://localhost:3000
