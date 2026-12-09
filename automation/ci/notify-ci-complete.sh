#!/usr/bin/env bash
# Usage: notify-ci-complete.sh <head_sha> [wait_seconds]
# When all required CI workflows have completed for the open codex/* PR at <head_sha>,
# (re)apply the "ci-complete" label so the n8n coordinator's pull_request webhook wakes up.
# With wait_seconds > 0 it polls until CI completes or the time runs out.
# Needs GH_TOKEN (pull-requests/issues write, actions read) and REPO (owner/name).
set -euo pipefail
sha="$1"; wait_s="${2:-0}"
[[ "$sha" =~ ^[a-f0-9]{40}$ ]] || { echo "invalid sha"; exit 0; }
pr="$(gh api --paginate "repos/$REPO/pulls?state=open&per_page=100" --jq ".[] | select(.head.sha == \"$sha\" and (.head.ref | startswith(\"codex/\")) and .head.repo.full_name == \"$REPO\") | .number" | head -1)"
[ -n "$pr" ] || { echo "No open codex PR at $sha"; exit 0; }
deadline=$(( $(date +%s) + wait_s ))
while :; do
  # Same matching rule as the coordinator ("Codex QA - Validar CI").
  pending=0
  for pair in "App CI:app-ci.yml" "Repository checks:repository-checks.yml" "Migration backend CI:migration-backend-ci.yml" "Integration CI:integration-ci.yml"; do
    name="${pair%%:*}"; file="${pair##*:}"
    state="$(gh api "repos/$REPO/actions/workflows/$file/runs?per_page=100" --jq "[.workflow_runs[] | select(.conclusion != \"action_required\") | select((.event == \"pull_request\" and .head_sha == \"$sha\") or (.event == \"workflow_dispatch\" and ((\"$name\" == \"Migration backend CI\" and .head_sha == \"$sha\") or .display_title == \"$name SHA $sha\")))] | sort_by(.created_at) | last | if . == null then \"missing\" else .status end")"
    echo "$name: $state"
    [ "$state" = "completed" ] || pending=1
  done
  [ "$pending" = 0 ] && break
  if [ "$(date +%s)" -ge "$deadline" ]; then echo "CI still running or missing for PR #$pr"; exit 0; fi
  sleep 30
done
# Still the PR head? (a newer push will notify for itself)
[ "$(gh api "repos/$REPO/pulls/$pr" --jq .head.sha)" = "$sha" ] || { echo "PR head moved; skipping"; exit 0; }
gh api "repos/$REPO/labels/ci-complete" >/dev/null 2>&1 || gh api -X POST "repos/$REPO/labels" -f name=ci-complete -f color=0e8a16 -f description="Required CI finished for the PR head (wakes the coordinator)" >/dev/null
gh api -X DELETE "repos/$REPO/issues/$pr/labels/ci-complete" >/dev/null 2>&1 || true
gh api -X POST "repos/$REPO/issues/$pr/labels" -f "labels[]=ci-complete" >/dev/null
echo "ci-complete label applied to PR #$pr at $sha"
