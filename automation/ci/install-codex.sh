#!/usr/bin/env bash
set -euo pipefail
# Validate the CLI locally before credentials or model calls.
npm install --global --include=optional @openai/codex
if ! codex --version; then
  root="$(npm root -g)/@openai/codex"
  spec="$(node -p 'require(process.argv[1]).optionalDependencies?.["@openai/codex-linux-x64"] || ""' "$root/package.json")"
  [[ -n "$spec" ]] || { echo "::error::Missing Linux x64 dependency declaration"; exit 1; }
  [[ "$(uname -s)" == Linux && "$(uname -m)" == x86_64 ]] || { echo "::error::Unexpected runner platform"; exit 1; }
  npm install --prefix "$root" --no-save --package-lock=false --include=optional "@openai/codex-linux-x64@$spec"
  codex --version
fi
