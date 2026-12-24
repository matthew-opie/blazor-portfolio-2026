#!/usr/bin/env bash
# Generate readable, route-specific HTML before publishing the WASM shell.
set -euo pipefail

ROOT="${1:-wwwroot}"
INDEX="$ROOT/index.html"

if [[ ! -f "$INDEX" ]]; then
  echo "Missing $INDEX — run dotnet publish first." >&2
  exit 1
fi

node "$(dirname "$0")/generate-route-pages.cjs" "$ROOT"
