#!/usr/bin/env bash
# Runs backend/integration against a disposable local Supabase, the same way Integration CI does,
# so Codex sees real database/HTTP failures before pushing (it cannot run them inside its sandbox).
# Called by codex-self-check.sh. Exit 0 = passed (or environment unavailable: that is not the
# model's fault and CI still decides); exit 1 = schema or test failures in the working tree.
# Code written by the model (backend server, tests) runs with env -i: no tokens or API keys.
set -uo pipefail
root="$(git rev-parse --show-toplevel)"; cd "$root"
state="${RUNNER_TEMP:-/tmp}/sb-selfcheck"
if ! command -v supabase >/dev/null || ! command -v docker >/dev/null || ! docker info >/dev/null 2>&1; then
  echo "integration self-check skipped: local Supabase unavailable in this runner"; exit 0
fi
mkdir -p "$state"
if [ ! -f "$state/sb.env" ]; then
  if ! (cd "$state" && supabase init >/dev/null 2>&1 && supabase start -x studio,imgproxy,edge-runtime,logflare,vector,supavisor,realtime,storage-api > start.log 2>&1); then
    tail -20 "$state/start.log"; echo "integration self-check skipped: local Supabase failed to start (infrastructure)"; exit 0
  fi
  (cd "$state" && supabase status -o env > sb.env)
else
  # Fresh database for every round so earlier rounds' schema and rows do not leak in.
  (cd "$state" && supabase db reset --local > reset.log 2>&1) || { tail -20 "$state/reset.log"; echo "integration self-check skipped: database reset failed (infrastructure)"; exit 0; }
fi
set -a; source "$state/sb.env"; set +a
echo "### apply schema (baseline + backend/sql)"
for f in automation/api-qa/baseline/[0-9]*.sql backend/sql/*.sql; do
  [[ -f "$f" ]] || continue
  if ! out="$(psql --no-psqlrc -q -v ON_ERROR_STOP=1 "$DB_URL" -f "$f" 2>&1 >/dev/null)"; then
    echo "### FAILED: applying $f"; echo "$out" | tail -20; exit 1
  fi
done
psql --no-psqlrc -q "$DB_URL" -c "NOTIFY pgrst, 'reload schema';" >/dev/null 2>&1 || true
password="$(openssl rand -hex 18)"; pepper="$(openssl rand -hex 32)"; hmac="$(openssl rand -hex 32)"
for email in admin-it@example.test nonadmin-it@example.test; do
  jq -nc --arg email "$email" --arg password "$password" '{email:$email,password:$password,email_confirm:true}' \
    | curl -fsS --max-time 20 -X POST "$API_URL/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" \
      -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: application/json' -d @- >/dev/null \
    || { echo "integration self-check skipped: could not seed users (infrastructure)"; exit 0; }
done
psql --no-psqlrc -q -v ON_ERROR_STOP=1 "$DB_URL" -c "SELECT jg_private.bootstrap_first_admin('admin-it@example.test','IT administrator');" >/dev/null 2>&1 \
  || { echo "### FAILED: bootstrap_first_admin (schema problem)"; exit 1; }
cd backend
[ -d node_modules ] || npm install --no-audit --no-fund --no-package-lock >/dev/null 2>&1
node -e 'process.exit(require("./package.json").devDependencies?.pg?0:1)' || npm install --no-audit --no-fund --no-save --no-package-lock pg@8.16.3 @types/pg@8 >/dev/null 2>&1
echo "### backend build"
env -i PATH="$PATH" HOME="$HOME" npm run build 2>&1 | tail -30 || true
[ -f dist/main.js ] || { echo "### FAILED: backend build"; exit 1; }
env -i PATH="$PATH" HOME="$HOME" SUPABASE_URL="$API_URL" SUPABASE_ANON_KEY="$ANON_KEY" JG_SUPABASE_SERVICE_KEY="$SERVICE_ROLE_KEY" \
  SUPABASE_SERVICE_ROLE_KEY="$SERVICE_ROLE_KEY" PIN_PEPPER_V1="$pepper" ATTEMPT_HMAC_KEY="$hmac" PORT=3999 \
  CORS_ORIGIN=http://localhost:4200 node dist/main.js > "$state/backend.log" 2>&1 &
server=$!
trap 'kill "$server" 2>/dev/null; rm -f jest.integration.self.cjs' EXIT
for i in $(seq 1 40); do curl -fsS http://127.0.0.1:3999/health >/dev/null 2>&1 && break; sleep 0.5; done
curl -fsS http://127.0.0.1:3999/health >/dev/null 2>&1 || { echo "### FAILED: backend did not start"; tail -30 "$state/backend.log"; exit 1; }
cp ../automation/integration-ci/jest.config.cjs jest.integration.self.cjs
echo "### backend integration tests (local Supabase)"
env -i PATH="$PATH" HOME="$HOME" IT_API_URL=http://127.0.0.1:3999 IT_SUPABASE_URL="$API_URL" IT_ANON_KEY="$ANON_KEY" \
  IT_SERVICE_KEY="$SERVICE_ROLE_KEY" IT_DB_URL="$DB_URL" IT_ADMIN_EMAIL=admin-it@example.test IT_NONADMIN_EMAIL=nonadmin-it@example.test \
  IT_PASSWORD="$password" IT_PIN_PEPPER="$pepper" IT_ATTEMPT_HMAC="$hmac" \
  npx jest -c jest.integration.self.cjs --runInBand > "$state/jest.log" 2>&1
code=$?
grep -vE '^\s*$' "$state/jest.log" | grep -vE '^\s+at ' | tail -n 200
if [ "$code" != 0 ]; then echo "### FAILED: backend integration tests"; echo "### backend log (tail)"; tail -15 "$state/backend.log"; fi
exit "$code"
