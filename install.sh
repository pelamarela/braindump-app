#!/bin/bash
# Installs braindump: builds the screens and makes braindump.app in this folder.
# Run it again after pulling new code.
cd "$(dirname "$0")" || exit 1

fail() { echo; echo "braindump: $1"; exit 1; }

# Node 26 or newer (the server uses Node's built-in SQLite)
command -v node >/dev/null || fail "Node.js is missing. Install Node 26 or newer from https://nodejs.org, then run this again."
major=$(node -p 'process.versions.node.split(".")[0]')
[ "$major" -ge 26 ] || fail "braindump needs Node 26 or newer, you have $(node -v). Update it from https://nodejs.org, then run this again."

# Swift compiler for the Mac app
command -v swiftc >/dev/null || fail "Apple's command line tools are missing. Run: xcode-select --install, then run this again."

echo "1/3 Installing packages for the screens"
npm --prefix web install --no-fund --no-audit || fail "npm install did not finish."

echo "2/3 Building the screens"
npm --prefix web run build || fail "The build did not finish."

echo "3/3 Making braindump.app"
bash scripts/app/build.sh || fail "The Mac app did not build."

# A place for the Claude key (optional)
[ -f .env ] || cp .env.example .env

echo
echo "Done. Open braindump.app in this folder, then drag it to the dock to keep it there."
echo "To use the Claude features, put your key in .env (see the README)."
