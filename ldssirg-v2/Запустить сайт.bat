@echo off
setlocal EnableExtensions
chcp 65001 >nul
title LDSSIRG v2 server
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo Node.js not found.
  echo Install Node.js 18+ from https://nodejs.org/ and run this file again.
  echo.
  pause
  exit /b 1
)

for /f "tokens=1 delims=." %%v in ('node -p "process.versions.node"') do set NODE_MAJOR=%%v
if %NODE_MAJOR% LSS 18 (
  echo.
  echo Node.js 18+ is required. Current version:
  node -v
  echo.
  pause
  exit /b 1
)

if not defined PORT set PORT=8080
if not defined HOST set HOST=0.0.0.0

for /f %%p in ('powershell -NoProfile -ExecutionPolicy Bypass -Command "$p=[int]$env:PORT; while($true){ try { $l=[Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback,$p); $l.Start(); $l.Stop(); break } catch { $p++ } }; Write-Output $p"') do set PORT=%%p

echo.
echo ==========================================
echo   LDSSIRG v2 server
echo   URL:  http://localhost:%PORT%
echo   DB:   data\db.json
echo   Admin login: slip
echo   Admin pass:  slip2026
echo.
echo   Stop: Ctrl+C
echo ==========================================
echo.

start "" "http://localhost:%PORT%"
node server.js

echo.
echo Server stopped.
pause
