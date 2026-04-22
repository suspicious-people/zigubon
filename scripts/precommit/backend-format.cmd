@echo off
setlocal EnableExtensions

set "BACKEND_FILES="

:collect
if "%~1"=="" goto run_hooks

if exist "%~f1" set "BACKEND_FILES=%BACKEND_FILES% "%~f1""

shift
goto collect

:run_hooks
if not defined BACKEND_FILES exit /b 0

call pnpm --dir apps/frontend exec prettier --plugin prettier-plugin-java --write -- %BACKEND_FILES%
if errorlevel 1 (
  exit /b 1
)

exit /b 0
