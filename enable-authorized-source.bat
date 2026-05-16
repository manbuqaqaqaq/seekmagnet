@echo off
chcp 65001 >nul
setlocal

cd /d "%~dp0"

echo.
echo SeekMagnet authorized source enabler
echo -----------------------------------
echo.

where node >nul 2>nul
if errorlevel 1 (
  echo Node.js was not found. Please install Node.js first.
  pause
  exit /b 1
)

node scripts\enable-authorized-source.mjs %*
set SCRIPT_EXIT=%ERRORLEVEL%

if "%SCRIPT_EXIT%"=="0" (
  echo.
  echo Running verification...
  call npm run lint
  if errorlevel 1 (
    echo.
    echo Lint failed. Please review the messages above.
    pause
    exit /b 1
  )

  call npm run build
  if errorlevel 1 (
    echo.
    echo Build failed. Please review the messages above.
    pause
    exit /b 1
  )

  echo.
  echo Done. The authorized source is enabled and the project passed checks.
  pause
  exit /b 0
)

echo.
if "%SCRIPT_EXIT%"=="2" (
  echo Authorization template was created. Fill it in, then run this BAT again.
) else (
  echo Source enablement did not complete.
)
pause
exit /b %SCRIPT_EXIT%
