#!/usr/bin/env bash
cd "$(dirname "$0")" || exit 1
if ! command -v node >/dev/null 2>&1; then
  echo "Node.js is not installed. Install it from https://nodejs.org and run this again."
  read -r -p "Press Enter to close..." _
  exit 1
fi
if [ ! -d node_modules/playwright-core ] || [ ! -d node_modules/axe-core ] || [ ! -d node_modules/pdfjs-dist ] || [ ! -d node_modules/lighthouse ] || [ ! -d node_modules/@anthropic-ai/sdk ] || [ ! -d node_modules/@google/genai ]; then
  echo "Installing for first use..."
  npm install --no-audit --no-fund
fi
if [ "$#" -gt 0 ]; then
  node run.js "$@"
else
  node server.js
fi
