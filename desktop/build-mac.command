#!/bin/bash
set -e
cd "$(dirname "$0")/.."
if [ ! -d "node_modules" ]; then
  npm install
fi
cd "$(dirname "$0")"
if [ ! -d "node_modules" ]; then
  npm install
fi
npm run build:mac
echo ""
echo "Done! Your standalone FolioPress .app / .dmg is inside: desktop/release"
