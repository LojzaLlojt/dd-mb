#!/bin/sh

echo "DD-MB - Dopravni denik - Moduly Brno"
echo "======================================"
echo ""

# Resolve script directory so it works from any working directory
SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
cd "$SCRIPT_DIR"

# Check for Node.js
if ! command -v node >/dev/null 2>&1; then
    echo "ERROR: Node.js is not installed or not in PATH."
    echo "Please install Node.js from https://nodejs.org"
    exit 1
fi

echo "Node.js found: $(node --version)"

# Check if port 3000 is already in use — kill existing MB-DD instance if found
PORT=3000
if command -v lsof >/dev/null 2>&1; then
    EXISTING=$(lsof -ti:$PORT 2>/dev/null || true)
    if [ -n "$EXISTING" ]; then
        echo ""
        echo "Port $PORT in use (PID $(echo $EXISTING | tr '\n' ' ')) — stopping existing instance..."
        echo "$EXISTING" | xargs kill 2>/dev/null || true
        sleep 1
    fi
elif command -v ss >/dev/null 2>&1; then
    if ss -ltn 2>/dev/null | grep -q ":$PORT "; then
        echo ""
        echo "Port $PORT in use — waiting for it to be released..."
        sleep 2
    fi
fi

# Install backend dependencies if needed
if [ ! -d "src/backend/node_modules" ]; then
    echo ""
    echo "Installing backend dependencies..."
    npm --prefix src/backend install
    echo "Backend dependencies installed."
fi

# Install frontend dependencies and build if dist is missing
if [ ! -f "dist/index.html" ]; then
    echo ""
    echo "Installing frontend dependencies..."
    npm --prefix src/frontend install

    echo ""
    echo "Building frontend..."
    npm --prefix src/frontend run build
    echo "Frontend built successfully."
fi

echo ""
echo "Starting DD-MB server on http://localhost:$PORT"
if [ -n "$ADMIN_PASSWORD" ]; then
    echo "Admin password: $ADMIN_PASSWORD"
else
    echo "Admin password: admin123 (default - set ADMIN_PASSWORD env var to change)"
fi
echo ""
echo "Press Ctrl+C to stop the server."
echo ""

# exec replaces this shell with node - Ctrl+C goes straight to node, no cleanup needed
exec node src/backend/server.js
