@echo off
setlocal EnableExtensions

set "FRONTEND_FILES="

:collect
if "%~1"=="" goto run_hooks

if exist "%~f1" set "FRONTEND_FILES=%FRONTEND_FILES% "%~f1""

shift
goto collect

:run_hooks
if not defined FRONTEND_FILES exit /b 0

call pnpm --dir apps/frontend run format:staged -- %FRONTEND_FILES%
if errorlevel 1 (
  exit /b 1
)

call pnpm --dir apps/frontend run lint:staged -- %FRONTEND_FILES%
if errorlevel 1 (
  exit /b 1
)

exit /b 0
