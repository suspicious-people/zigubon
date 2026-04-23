@echo off
setlocal EnableExtensions

git diff --cached --check -- .
if errorlevel 1 (
  exit /b 1
)

exit /b 0
