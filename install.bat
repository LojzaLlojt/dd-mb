@echo off
setlocal EnableDelayedExpansion

:: =============================================================================
:: DD-MB - Dopravni denik - Moduly Brno
:: Installation script for Windows
::
:: What this script does:
::   1. Checks whether Node.js (>= v20) is installed; attempts auto-install via
::      winget (built into Windows 10 1709+ and Windows 11) if not found
::   2. Verifies npm is available (bundled with every Node.js installer)
::   3. Installs backend npm dependencies  (src\backend\node_modules)
::   4. Installs frontend npm dependencies (src\frontend\node_modules)
::   5. Builds the frontend into dist\ so the server can serve static files
::
:: Requirements (installed automatically if missing):
::   - Node.js >= 20  (npm is bundled with Node.js)
::   - winget         (pre-installed on Windows 10 1709+ and Windows 11;
::                     used only when Node.js is missing)
::
:: Usage:
::   Double-click install.bat  -or-  run it from a Command Prompt
:: =============================================================================

:: Change to the directory that contains this script so relative paths work
cd /d "%~dp0"

echo ==============================================
echo   DD-MB - Dopravni denik - Moduly Brno
echo   Installation Script
echo ==============================================
echo.

:: =============================================================================
:: 1. Node.js check and optional auto-install
::    The app requires Node.js >= 20. npm is bundled with every official
::    Node.js release so it is not checked separately here.
:: =============================================================================
set NODE_MIN=20
set NODE_OK=0

:: Test whether the node command is on PATH at all
node --version >nul 2>&1
if errorlevel 1 goto TryInstallNode

:: node is present -- extract the major version number for comparison
for /f "tokens=*" %%v in ('node -e "process.stdout.write(process.versions.node)"') do set NODE_VER=%%v
for /f "tokens=1 delims=." %%m in ("!NODE_VER!") do set NODE_MAJOR=%%m

if !NODE_MAJOR! GEQ %NODE_MIN% goto NodeVersionOK

echo Node.js !NODE_VER! found but version %NODE_MIN%+ is required.
goto TryInstallNode

:NodeVersionOK
echo Node.js !NODE_VER! found. OK.
set NODE_OK=1
goto NodeReady

:: -- Auto-install Node.js -------------------------------------------------------
:TryInstallNode
echo.
echo Node.js %NODE_MIN%+ is required. Attempting to install...
echo.

:: winget is the Windows Package Manager, built into Windows 10 (1709+) and
:: Windows 11. It is the recommended method for silent software installs.
winget --version >nul 2>&1
if not errorlevel 1 (
  echo Using winget to install Node.js LTS...
  winget install --id OpenJS.NodeJS.LTS --accept-source-agreements --accept-package-agreements
  if errorlevel 1 (
    echo winget install failed. See manual install instructions below.
    goto ManualNodeInstall
  )
  echo.
  echo Node.js installed via winget.
  echo.
  echo IMPORTANT: You must close this window and open a NEW Command Prompt so
  echo that the updated PATH (added by the Node.js installer) takes effect.
  echo Then run install.bat again.
  echo.
  pause
  exit /b 0
)

:: winget is not available (older Windows versions)
:ManualNodeInstall
echo winget is not available on this system.
echo.
echo Please install Node.js %NODE_MIN%+ manually:
echo   1. Go to https://nodejs.org
echo   2. Download the LTS installer (version %NODE_MIN% or later)
echo   3. Run the installer and follow the prompts
echo   4. Open a new Command Prompt and run install.bat again
echo.
pause
exit /b 1

:: -- Node.js version verified ---------------------------------------------------
:NodeReady
if %NODE_OK%==0 (
  echo ERROR: Node.js check failed. Please install Node.js %NODE_MIN%+ from https://nodejs.org
  pause
  exit /b 1
)

:: =============================================================================
:: 2. npm check
::    npm is bundled with every official Node.js installer. This check exists
::    only to catch broken or incomplete Node.js installations.
:: =============================================================================
npm --version >nul 2>&1
if errorlevel 1 (
  echo ERROR: npm is not available. It should be bundled with Node.js.
  echo Please reinstall Node.js from https://nodejs.org
  pause
  exit /b 1
)
for /f "tokens=*" %%v in ('npm --version') do echo npm %%v found. OK.
echo.

:: =============================================================================
:: 3. Install backend npm dependencies
::    Packages are defined in src\backend\package.json.
::    Key runtime packages: express, socket.io, bcryptjs, multer, adm-zip, dotenv
:: =============================================================================
echo ----------------------------------------------
echo Installing backend dependencies...
echo ----------------------------------------------
npm --prefix src\backend install
if errorlevel 1 (
  echo ERROR: Failed to install backend dependencies.
  echo Check the error messages above and re-run install.bat.
  pause
  exit /b 1
)
echo.
echo Backend dependencies installed.
echo.

:: =============================================================================
:: 4. Install frontend npm dependencies
::    Packages are defined in src\frontend\package.json.
::    Key packages: react, react-dom, socket.io-client, vite, tailwindcss
:: =============================================================================
echo ----------------------------------------------
echo Installing frontend dependencies...
echo ----------------------------------------------
npm --prefix src\frontend install
if errorlevel 1 (
  echo ERROR: Failed to install frontend dependencies.
  echo Check the error messages above and re-run install.bat.
  pause
  exit /b 1
)
echo.
echo Frontend dependencies installed.
echo.

:: =============================================================================
:: 5. Build the frontend
::    Vite compiles the React + Tailwind source into static files in dist\.
::    The Node.js backend serves these files directly; no separate web server
::    (IIS, nginx, etc.) is needed.
:: =============================================================================
echo ----------------------------------------------
echo Building frontend...
echo ----------------------------------------------
npm --prefix src\frontend run build
if errorlevel 1 (
  echo ERROR: Failed to build frontend.
  echo Check the error messages above and re-run install.bat.
  pause
  exit /b 1
)
echo.
echo Frontend built successfully.
echo.

:: =============================================================================
:: Done
:: =============================================================================
echo ==============================================
echo   Installation complete!
echo ==============================================
echo.
echo To start DD-MB, double-click start.bat or run:
echo   start.bat
echo.
echo Then open your browser at:
echo   http://localhost:3000
echo.
echo Default admin password: admin123
echo (Set the ADMIN_PASSWORD environment variable to change it)
echo.
pause

