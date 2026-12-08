#!/usr/bin/env bash
# output.json prompt.txt validator command [args...]
set -euo pipefail
umask 077
out="$1"; prompt="$2"; shift 2
work="$(mktemp -d "$RUNNER_TEMP/generator.XXXXXX")"
trap 'rm -rf "$work"' EXIT
cp "$prompt" "$work/prompt.txt"
diagnostic="$RUNNER_TEMP/specialized-qa-diagnostic.jsonl"
record(){
  # Only fixed enumerated diagnostic codes and numeric metadata. No raw logs.
  printf 'SPECIALIZED_GENERATION stage=%s attempt=%s reason=%s prompt_bytes=%s exit=%s\n' "$stage" "$attempt" "$reason" "$bytes" "$rc" >&2
  printf '{"stage":"%s","attempt":%s,"reason":"%s","prompt_bytes":%s,"exit_code":%s}\n' "$stage" "$attempt" "$reason" "$bytes" "$rc" >> "$diagnostic"
}
case "$(basename "$out")" in
 proposal.json) stage=proposal;;
 source.json) stage=implementation;;
 review-*.json|raw.json) stage=review;;
 repaired.json) stage=repair;;
 *) stage=unknown;;
esac
reason=unknown; rc=0; bytes=0; attempt=0
compact(){
 node - "$work/prompt.txt" <<'JS'
const fs=require('fs');const p=process.argv[2];const lines=fs.readFileSync(p,'utf8').split('\n');let changed=false;
for(let i=0;i<lines.length;i++){let c;try{c=JSON.parse(lines[i]);}catch{continue;}if(!c||!Array.isArray(c.files)||!Array.isArray(c.baseline)||!c.sql_selection)continue;
 const drop=c.files.filter(f=>f.required===false);if(!drop.length)continue;
 c.files=c.files.filter(f=>f.required!==false);c.omitted=[...new Set([...(c.omitted||[]),...drop.map(f=>f.path)])];lines[i]=JSON.stringify(c);changed=true;
}
if(!changed)process.exit(1);fs.writeFileSync(p,lines.join('\n'));
JS
}
for attempt in 1 2 3; do
 rm -f "$out" "$work/validator.log" "$work/codex.log"
 bytes="$(wc -c < "$work/prompt.txt" | tr -d ' ')"
 if [[ "$bytes" -gt 300000 ]]; then
   if compact; then bytes="$(wc -c < "$work/prompt.txt" | tr -d ' ')"; fi
   if [[ "$bytes" -gt 300000 ]]; then reason=context_budget; rc=1; record; exit 1; fi
 fi
 echo "Specialized generation attempt $attempt/3 (prompt bytes: $bytes)" >&2
 rc=0
 timeout 300 codex --ask-for-approval never exec --sandbox read-only --skip-git-repo-check --output-last-message "$out" - < "$work/prompt.txt" >"$work/codex.log" 2>&1 || rc=$?
 if [[ "$rc" -ne 0 ]]; then
   if grep -Eiq 'context_length_exceeded|context window|maximum context|too many tokens|input.*too (long|large)|prompt.*too (long|large)' "$work/codex.log"; then reason=context_limit
   elif grep -Eiq 'invalid_api_key|authentication failed|unauthorized|invalid API key|HTTP 401|status code: 401|insufficient_quota|billing' "$work/codex.log"; then reason=auth_or_quota
   elif [[ "$rc" -eq 124 ]]; then reason=timeout
   elif grep -Eiq 'rate.limit|429|503|502|504|connection|network|transport|stream disconnected|timed out' "$work/codex.log"; then reason=transport
   else reason=codex_exit; fi
   record
   case "$reason" in
     auth_or_quota|codex_exit) exit 1;;
     context_limit) compact || exit 1;;
   esac
 elif [[ ! -s "$out" ]]; then reason=empty_output; rc=1; record
 elif ! node -e 'JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"))' "$out" >/dev/null 2>&1; then reason=invalid_json; rc=1; record
 else
   rc=0
   "$@" >"$work/validator.log" 2>&1 || rc=$?
   if [[ "$rc" -eq 0 ]]; then reason=success; record; exit 0; fi
   reason=contract_rejected
   # Factory validator emits only predefined reason codes; never repeat model text.
   for code in invalid_contract invalid_context task_or_executor_mismatch registry_executor_mismatch invalid_proposal_shape unrequested_or_duplicate_criterion unknown_existing_check requirements_omitted invalid_plan invalid_security_fixture missing_requested_criterion; do
     if grep -Fq "QA_VALIDATION_REASON=$code" "$work/validator.log"; then reason="$code"; break; fi
   done
   record
 fi
 if [[ "$attempt" -lt 3 ]]; then
   case "$reason" in
     transport|timeout|context_limit) ;;
     *) printf '\nPrevious response was rejected by the trusted validator: %s. Return valid JSON only, conform exactly to all required keys and preserve the original requested check verbatim. Do not weaken any check. Do not repeat the invalid response.\n' "$reason" >> "$work/prompt.txt";;
   esac
   sleep "$((attempt*5))"
 fi
done
rm -f "$out"
exit 1
