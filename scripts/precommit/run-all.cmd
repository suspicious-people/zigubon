@echo off
setlocal EnableExtensions

python -m pre_commit run --all-files
exit /b %errorlevel%
