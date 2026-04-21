@echo off
setlocal

pushd %~dp0

if "%BACKEND_PORT%"=="" set BACKEND_PORT=8080

gradlew.bat bootRun --args="--server.port=%BACKEND_PORT%"

popd
