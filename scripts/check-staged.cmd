@echo off
setlocal EnableExtensions EnableDelayedExpansion

set "HAS_STAGED="
set "FRONTEND_FILES="
set "BACKEND_FILES="

for /f "usebackq delims=" %%F in (`git diff --cached --name-only --diff-filter=ACMR`) do (
  set "HAS_STAGED=1"
  set "FILE=%%F"
  set "EXT=%%~xF"

  if /I "!FILE:~0,14!"=="apps/frontend/" (
    if /I "!EXT!"==".ts" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".tsx" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".js" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".jsx" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".mjs" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".cjs" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".css" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".scss" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".json" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
    if /I "!EXT!"==".md" set "FRONTEND_FILES=!FRONTEND_FILES! "%%F""
  )

  if /I "!FILE:~0,17!"=="apps/backend/src/" (
    if /I "!EXT!"==".java" set "BACKEND_FILES=!BACKEND_FILES! "%%F""
  )
)

if not defined HAS_STAGED (
  echo No staged files to check.
  exit /b 0
)

call scripts\precommit\staged-whitespace-eof-check.cmd
if errorlevel 1 exit /b 1

if defined FRONTEND_FILES (
  call scripts\precommit\frontend-lint-format.cmd %FRONTEND_FILES%
  if errorlevel 1 exit /b 1
)

if defined BACKEND_FILES (
  call scripts\precommit\backend-format.cmd %BACKEND_FILES%
  if errorlevel 1 exit /b 1
)

echo Staged checks passed.
exit /b 0
