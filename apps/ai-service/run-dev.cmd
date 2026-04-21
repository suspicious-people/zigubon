@echo off
setlocal

pushd %~dp0

if not exist .venv (
    python -m venv .venv
)

call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
python -m pip install -r requirements.txt

set AI_SERVICE_PORT=
if exist .env (
    for /f "usebackq tokens=1,* delims==" %%A in (".env") do (
        if /I "%%A"=="AI_SERVICE_PORT" set AI_SERVICE_PORT=%%B
    )
)
if "%AI_SERVICE_PORT%"=="" set AI_SERVICE_PORT=8000

uvicorn app.main:app --reload --host 0.0.0.0 --port %AI_SERVICE_PORT%

popd
