@echo off
chcp 65001 >nul
title Jinkuk Lab dev server
cd /d "%~dp0"
set "NODE=node"
where node >nul 2>nul || set "NODE=%USERPROFILE%\.aside\runtime\bin\node.cmd"
start "" /b cmd /c "timeout /t 2 >nul & start http://localhost:5180"
call "%NODE%" server.js
echo.
echo Server stopped.
pause
