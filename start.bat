@echo off
setlocal

echo DD-MB - Dopravni denik - Moduly Brno
echo ======================================
echo.

:: Check for Node.js
node --version >nul 2>&1
if errorlevel 1 (
    echo ERROR: Node.js is not installed or not in PATH.
    echo Please run install.bat first or install Node.js from https://nodejs.org
    pause
    exit /b 1
)

echo Node.js found:
node --version

:: Check if port 3000 is already in use - kill existing instance if found
netstat -ano 2>nul | findstr ":3000 " | findstr "LISTENING" >nul 2>&1
if not errorlevel 1 (
    echo.
    echo Port 3000 in use - stopping existing instance...
    for /f "tokens=5" %%a in ('netstat -ano 2^>nul ^| findstr ":3000 " ^| findstr "LISTENING"') do (
        taskkill /PID %%a /F >nul 2>&1
    )
    timeout /t 1 /nobreak >nul
)

:: Install backend dependencies if needed
if not exist "src\backend\node_modules" (
    echo.
    echo Installing backend dependencies...
    npm --prefix src\backend install
    if errorlevel 1 (
        echo ERROR: Failed to install backend dependencies.
        echo Please run install.bat first.
        pause
        exit /b 1
    )
    echo Backend dependencies installed.
)

:: Install frontend dependencies and build if dist is missing
if not exist "dist\index.html" (
    echo.
    echo Installing frontend dependencies...
    npm --prefix src\frontend install
    if errorlevel 1 (
        echo ERROR: Failed to install frontend dependencies.
        echo Please run install.bat first.
        pause
        exit /b 1
    )
    echo.
    echo Building frontend...
    npm --prefix src\frontend run build
    if errorlevel 1 (
        echo ERROR: Failed to build frontend.
        echo Please run install.bat first.
        pause
        exit /b 1
    )
    echo Frontend built successfully.
)

echo.
echo Starting DD-MB server on http://localhost:3000
if "%ADMIN_PASSWORD%"=="" (
    echo Admin password: admin123 (default - set ADMIN_PASSWORD env var to change)
) else (
    echo Admin password: %ADMIN_PASSWORD%
)
echo.
echo Press Ctrl+C to stop the server.
echo.

:: Run node directly in foreground.
:: Piping 'echo Y' auto-answers the "Terminate batch job (Y/N)?" prompt on Ctrl+C.
echo Y | node src\backend\server.js
