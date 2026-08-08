#!/bin/sh
# =============================================================================
# DD-MB - Dopravni denik - Moduly Brno
# Installation script for macOS and Linux
#
# What this script does:
#   1. Detects the operating system (macOS / Linux)
#   2. Checks whether Node.js (>= v20) is installed; attempts auto-install if not
#   3. Checks whether curl is available (needed for Linux NodeSource setup)
#   4. Installs backend npm dependencies  (src/backend/node_modules)
#   5. Installs frontend npm dependencies (src/frontend/node_modules)
#   6. Builds the frontend into dist/ so the server can serve static files
#   7. Sets executable permissions on start.sh and test.sh
#
# Requirements (installed automatically if missing):
#   - Node.js >= 20  (npm is bundled with Node.js)
#   - curl           (only needed on Linux to download the NodeSource setup script)
#
# Usage:
#   chmod +x install.sh
#   ./install.sh
# =============================================================================

# Exit immediately if any command fails so errors are not silently ignored
set -e

# Resolve the directory that contains this script so it works from any CWD
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

echo "=============================================="
echo "  DD-MB - Dopravni denik - Moduly Brno"
echo "  Installation Script"
echo "=============================================="
echo ""

# =============================================================================
# 1. Detect operating system
# =============================================================================
OS="unknown"
case "$(uname -s)" in
  Darwin) OS="mac"   ;;
  Linux)  OS="linux" ;;
  *)      echo "WARNING: Unrecognized OS: $(uname -s). Continuing anyway." ;;
esac

echo "Detected OS: $OS"
echo ""

# =============================================================================
# 2. Node.js check and optional auto-install
#    The app requires Node.js >= 20 (npm is bundled with every Node.js release).
# =============================================================================
NODE_MIN=20

# Returns 0 (success) when Node.js >= NODE_MIN is found, 1 otherwise
check_node_version() {
  if command -v node >/dev/null 2>&1; then
    NODE_VER="$(node -e 'process.stdout.write(process.versions.node)')"
    NODE_MAJOR="$(echo "$NODE_VER" | cut -d. -f1)"
    if [ "$NODE_MAJOR" -ge "$NODE_MIN" ]; then
      echo "Node.js $NODE_VER found. OK."
      return 0
    else
      echo "Node.js $NODE_VER found but version $NODE_MIN+ is required."
      return 1
    fi
  fi
  # node command not found at all
  return 1
}

if ! check_node_version; then
  echo ""
  echo "Node.js $NODE_MIN+ is required. Attempting to install..."
  echo ""

  if [ "$OS" = "mac" ]; then
    # On macOS, Homebrew is the easiest way to install Node.js
    if command -v brew >/dev/null 2>&1; then
      echo "Using Homebrew to install Node.js..."
      brew install node
    else
      echo "Homebrew is not installed."
      echo ""
      echo "Option 1 (recommended): Install Homebrew first, then re-run this script."
      echo "  /bin/bash -c \"\$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)\""
      echo ""
      echo "Option 2: Download Node.js manually from https://nodejs.org"
      echo "  Install the LTS version ($NODE_MIN or later), then re-run this script."
      echo ""
      exit 1
    fi

  elif [ "$OS" = "linux" ]; then
    # On Linux, use the NodeSource setup script (requires curl and sudo).
    # NodeSource adds an apt/yum/dnf repository and installs the requested
    # major version of Node.js from the official NodeSource distribution.
    if command -v apt-get >/dev/null 2>&1; then
      echo "Using NodeSource + apt to install Node.js $NODE_MIN..."
      curl -fsSL "https://deb.nodesource.com/setup_${NODE_MIN}.x" | sudo -E bash -
      sudo apt-get install -y nodejs
    elif command -v yum >/dev/null 2>&1; then
      echo "Using NodeSource + yum to install Node.js $NODE_MIN..."
      curl -fsSL "https://rpm.nodesource.com/setup_${NODE_MIN}.x" | sudo bash -
      sudo yum install -y nodejs
    elif command -v dnf >/dev/null 2>&1; then
      echo "Using NodeSource + dnf to install Node.js $NODE_MIN..."
      curl -fsSL "https://rpm.nodesource.com/setup_${NODE_MIN}.x" | sudo bash -
      sudo dnf install -y nodejs
    else
      echo "Could not detect a supported package manager (apt/yum/dnf)."
      echo ""
      echo "Please install Node.js $NODE_MIN+ manually from https://nodejs.org"
      echo "or via your distribution's package manager, then re-run this script."
      echo ""
      exit 1
    fi

  else
    echo "Cannot auto-install Node.js on this platform."
    echo "Please install Node.js $NODE_MIN+ from https://nodejs.org, then re-run this script."
    echo ""
    exit 1
  fi

  # Verify the installation succeeded and version is acceptable
  echo ""
  if ! check_node_version; then
    echo "ERROR: Node.js installation failed or version is still below $NODE_MIN."
    echo "Please install Node.js $NODE_MIN+ manually from https://nodejs.org"
    exit 1
  fi
fi

# =============================================================================
# 3. npm check
#    npm is bundled with every official Node.js installer, so this should
#    never fail unless the Node.js installation is broken or incomplete.
# =============================================================================
if ! command -v npm >/dev/null 2>&1; then
  echo "ERROR: npm is not available. It should be bundled with Node.js."
  echo "Please reinstall Node.js from https://nodejs.org"
  exit 1
fi
echo "npm $(npm --version) found. OK."
echo ""

# =============================================================================
# 4. curl check (Linux only - needed above to download NodeSource setup script)
#    On macOS curl ships with the OS. On most Linux distros it is pre-installed,
#    but we verify so the user gets a clear message if it is missing.
# =============================================================================
if [ "$OS" = "linux" ] && ! command -v curl >/dev/null 2>&1; then
  echo "WARNING: curl is not available. It is required if Node.js needs to be"
  echo "auto-installed in the future. To install curl:"
  echo "  sudo apt-get install -y curl   # Debian/Ubuntu"
  echo "  sudo yum install -y curl       # CentOS/RHEL"
  echo "  sudo dnf install -y curl       # Fedora"
  echo ""
fi

# =============================================================================
# 5. Install backend npm dependencies
#    Packages are defined in src/backend/package.json.
#    Key runtime packages: express, socket.io, bcryptjs, multer, adm-zip, dotenv
# =============================================================================
echo "----------------------------------------------"
echo "Installing backend dependencies..."
echo "----------------------------------------------"
npm --prefix src/backend install
if [ $? -ne 0 ]; then
  echo "ERROR: Failed to install backend dependencies."
  exit 1
fi
echo ""
echo "Backend dependencies installed."
echo ""

# =============================================================================
# 6. Install frontend npm dependencies
#    Packages are defined in src/frontend/package.json.
#    Key packages: react, react-dom, socket.io-client, vite, tailwindcss
# =============================================================================
echo "----------------------------------------------"
echo "Installing frontend dependencies..."
echo "----------------------------------------------"
npm --prefix src/frontend install
if [ $? -ne 0 ]; then
  echo "ERROR: Failed to install frontend dependencies."
  exit 1
fi
echo ""
echo "Frontend dependencies installed."
echo ""

# =============================================================================
# 7. Build the frontend
#    Vite compiles the React + Tailwind source into static files in dist/.
#    The Node.js backend serves these files directly; no separate web server
#    is needed.
# =============================================================================
echo "----------------------------------------------"
echo "Building frontend..."
echo "----------------------------------------------"
npm --prefix src/frontend run build
if [ $? -ne 0 ]; then
  echo "ERROR: Failed to build frontend."
  exit 1
fi
echo ""
echo "Frontend built successfully."
echo ""

# =============================================================================
# 8. Set executable permissions on helper scripts
# =============================================================================
chmod +x "$SCRIPT_DIR/start.sh"
if [ -f "$SCRIPT_DIR/test.sh" ]; then
  chmod +x "$SCRIPT_DIR/test.sh"
fi
echo "Executable permissions set on start.sh and test.sh."
echo ""

# =============================================================================
# Done
# =============================================================================
echo "=============================================="
echo "  Installation complete!"
echo "=============================================="
echo ""
echo "To start DD-MB, run:"
echo "  ./start.sh"
echo ""
echo "Then open your browser at:"
echo "  http://localhost:3000"
echo ""
echo "Default admin password: admin123"
echo "(Set the ADMIN_PASSWORD environment variable to change it)"
echo ""

