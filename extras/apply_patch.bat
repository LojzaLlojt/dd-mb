@echo off
rem Usage: apply_patch.bat C:\path\to\grafikon-5.3.0
if "%~1"=="" (
    echo Usage: %~nx0 path\to\grafikon-5.3.0
    exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply_patch.ps1" -GrafikonDir "%~1"
exit /b %ERRORLEVEL%
