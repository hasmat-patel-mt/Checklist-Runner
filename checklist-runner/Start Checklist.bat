@echo off
title Checklist Runner
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed. Install it from https://nodejs.org and run this again.
  pause
  exit /b 1
)
set NEED=
if not exist node_modules\lighthouse set NEED=1
if not exist node_modules\@anthropic-ai\sdk set NEED=1
if not exist node_modules\@google\genai set NEED=1
if defined NEED (
  echo Installing for first use...
  call npm install --no-audit --no-fund
)
node server.js
pause
