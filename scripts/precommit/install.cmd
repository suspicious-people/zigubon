@echo off
setlocal EnableExtensions

python -m pip show pre-commit >nul 2>nul
if errorlevel 1 (
  echo [pre-commit] Installing pre-commit...
  python -m pip install pre-commit
  if errorlevel 1 exit /b 1
)

echo [pre-commit] Installing git hook...
python -m pre_commit install
if errorlevel 1 exit /b 1

echo [pre-commit] Installing hook environments...
python -m pre_commit install-hooks
if errorlevel 1 exit /b 1

echo [pre-commit] Setup completed.
exit /b 0
