#!/usr/bin/env bash
# Invocation: output.json prompt.txt validator command [args...]
set -euo pipefail
out="$1"; prompt="$2"; shift 2
for attempt in 1 2 3; do
  rm -f "$out"
  echo "Specialized generation attempt $attempt/3"
  if codex --ask-for-approval never exec --sandbox read-only --skip-git-repo-check --output-last-message "$out" - < "$prompt" >"$RUNNER_TEMP/codex-attempt.log" 2>&1 && [[ -s "$out" ]] && "$@"; then
    rm -f "$RUNNER_TEMP/codex-attempt.log"
    exit 0
  fi
  echo "Attempt rejected by transport or strict validation"
  rm -f "$out" "$RUNNER_TEMP/codex-attempt.log"
  if [[ "$attempt" != 3 ]]; then sleep "$((attempt*5))"; fi
done
exit 1
