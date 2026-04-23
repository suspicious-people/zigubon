@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "FRONTEND_FILES="

:collect
if "%~1"=="" goto run_hooks

if not "%~1"=="" set "FRONTEND_FILES=!FRONTEND_FILES! "%~1""

shift
goto collect

:run_hooks
if not defined FRONTEND_FILES exit /b 0

call pnpm --dir apps/frontend run check:staged -- --files %FRONTEND_FILES%
if errorlevel 1 (
  exit /b 1
)

exit /b 0
