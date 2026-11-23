@echo off
rem Usage: apply_patch.bat C:\path\to\grafikon-x.y.z
if "%~1"=="" (
    echo Usage: %~nx0 path\to\grafikon-x.y.z
    exit /b 1
)
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0apply_patch.ps1" -GrafikonDir "%~1"
exit /b %ERRORLEVEL%
