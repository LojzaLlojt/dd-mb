#!/bin/sh

echo "DD-MB - Integration Tests"
echo "========================="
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

# Install backend dependencies if needed
if [ ! -d "src/backend/node_modules" ]; then
    echo ""
    echo "Installing backend dependencies..."
    npm --prefix src/backend install
    echo "Backend dependencies installed."
fi

echo ""
echo "Running integration tests..."
echo ""

node --test src/backend/test/dispatch.test.js
EXIT_CODE=$?

echo ""
if [ $EXIT_CODE -eq 0 ]; then
    echo "All tests passed."
else
    echo "Some tests failed (exit code $EXIT_CODE)."
fi

exit $EXIT_CODE
