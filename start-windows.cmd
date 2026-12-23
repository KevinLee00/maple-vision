@echo off
cd /d "%~dp0"
where node >nul 2>&1
if errorlevel 1 (
  echo Node.js is missing. Install Node.js LTS from https://nodejs.org/
  pause
  exit /b 1
)
if not exist node_modules\.bin\vite.cmd (
  echo Installing application dependencies...
  call npm.cmd ci
  if errorlevel 1 (
    echo Dependency installation failed. Please inspect the output above.
    pause
    exit /b 1
  )
)
echo Starting Maple Scroll Scanner...
call npm.cmd run dev
pause
