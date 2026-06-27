@echo off
setlocal
cd /d "%~dp0"

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js is not installed or is not in PATH.
  pause
  exit /b 1
)

if not exist node_modules (
  echo Installing dependencies...
  call npm.cmd install
  if errorlevel 1 (
    echo Failed to install dependencies.
    pause
    exit /b 1
  )
)

echo Starting Open City Six Prototype...
echo Open this URL if the browser does not open automatically:
echo http://127.0.0.1:5173/
start "" "http://127.0.0.1:5173/"

netstat -ano | findstr /R /C:":5173 .*LISTENING" >nul
if not errorlevel 1 (
  echo A local server is already running on port 5173.
  echo Close this window when you are done playing.
  pause
  exit /b 0
)

call npm.cmd run dev -- --port 5173 --strictPort

pause
