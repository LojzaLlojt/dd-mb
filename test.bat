@echo off
setlocal

echo DD-MB - Integration Tests
echo =========================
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

echo.
echo Running integration tests...
echo.

node --test src\backend\test\dispatch.test.js
set EXIT_CODE=%ERRORLEVEL%

echo.
if %EXIT_CODE% == 0 (
    echo All tests passed.
) else (
    echo Some tests failed (exit code %EXIT_CODE%).
)

exit /b %EXIT_CODE%
