#!/usr/bin/env bash
set -euo pipefail
umask 077
mode="$1"
[[ "$mode" == smoke || "$mode" == candidate ]]
[[ "$QA_TASK" =~ ^(ANG|SEC)-[A-Z0-9-]+-v[0-9]+-[0-9]+-[0-9]+$ && "$QA_SHA" =~ ^[a-f0-9]{40}$ ]]
[[ "$(git -C target rev-parse HEAD)" == "$QA_SHA" ]]
[[ "$(git -C control rev-parse HEAD)" == "$GITHUB_SHA" ]]
root="$RUNNER_TEMP/jg-functional"
mkdir -p "$root" "$RUNNER_TEMP/execution"
net="jg-functional-$GITHUB_RUN_ID"
bridge="br-jgqa"
backend="jg-backend-$GITHUB_RUN_ID"
frontend="jg-frontend-$GITHUB_RUN_ID"
runner="jg-candidate-$GITHUB_RUN_ID"
localdir="$root/local"
mkdir -p "$localdir"
original_bridge=""
cleanup(){
  local result=0
  for c in "$runner" "$frontend" "$backend"; do
    if docker inspect "$c" >/dev/null 2>&1; then docker rm -f "$c" >/dev/null 2>&1 || result=1; fi
  done
  if [[ -f "$localdir/supabase/config.toml" ]]; then (cd "$localdir" && supabase stop --no-backup >/dev/null 2>&1) || result=1; fi
  if docker network inspect "$net" >/dev/null 2>&1; then docker network rm "$net" >/dev/null 2>&1 || result=1; fi
  for b in "$bridge" "$original_bridge"; do
    [[ -n "$b" ]] || continue
    if sudo iptables -C INPUT -i "$b" -j DROP 2>/dev/null; then sudo iptables -D INPUT -i "$b" -j DROP || result=1; fi
    if sudo iptables -C DOCKER-USER -i "$b" ! -o "$b" -j DROP 2>/dev/null; then sudo iptables -D DOCKER-USER -i "$b" ! -o "$b" -j DROP || result=1; fi
  done
  rm -f "$root/local.env" "$root/runner.env" "$root/backend.env" "$root/output.json" "$root/start.log"
  return "$result"
}
trap 'cleanup || true' EXIT
# Build target code in Docker without checkout credentials or production secrets.
mkdir -p "$root/build"
git -C target archive "$QA_SHA" backend | tar -x -C "$root/build"
cat > "$root/build/backend/Dockerfile.qa" <<'DOCKER'
FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
COPY . .
RUN npm run build
USER node
CMD ["node","dist/main.js"]
DOCKER
docker build -q -f "$root/build/backend/Dockerfile.qa" -t jg-functional-backend:local "$root/build/backend" >/dev/null
mkdir -p "$root/runner-build"
cat > "$root/runner-build/Dockerfile" <<'DOCKER'
FROM mcr.microsoft.com/playwright:v1.56.1-noble
WORKDIR /qa
RUN npm install --no-audit --no-fund --no-save --no-package-lock playwright@1.56.1 pg@8.16.3 @supabase/supabase-js@2.89.0
RUN chmod -R a+rX /qa
USER 65534:65534
DOCKER
docker build -q -t jg-functional-runner:local "$root/runner-build" >/dev/null
if [[ "$QA_TASK" == ANG-* ]]; then
  git -C target archive "$QA_SHA" frontend | tar -x -C "$root/build"
  cat > "$root/build/frontend/Dockerfile.qa" <<'DOCKER'
FROM node:22-bookworm-slim
WORKDIR /app
COPY package*.json ./
RUN if [ -f package-lock.json ]; then npm ci --no-audit --no-fund; else npm install --no-audit --no-fund; fi
COPY . .
RUN ./node_modules/.bin/ng build && test -f /app/dist/jeito-gostoso/browser/index.html
COPY --chown=root:root --chmod=0444 qa-server.mjs /app/qa-server.mjs
RUN chmod -R a+rX /app/dist/jeito-gostoso/browser
USER node
RUN test -r /app/qa-server.mjs && test -r /app/dist/jeito-gostoso/browser/index.html
CMD ["node","/app/qa-server.mjs"]
DOCKER
  cp control/automation/specialized-qa/qa-server.mjs "$root/build/frontend/qa-server.mjs"
  docker build -q -f "$root/build/frontend/Dockerfile.qa" -t jg-functional-frontend:local "$root/build/frontend" >/dev/null
  # Validate the actual optimized HTML and server startup before starting Supabase.
  docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges -e QA_PUBLIC_KEY=synthetic-public-key --entrypoint node jg-functional-frontend:local --input-type=module -e 'import("./qa-server.mjs");for(let i=0;i<20;i++){await new Promise(r=>setTimeout(r,100));try{const r=await fetch("http://127.0.0.1:4200/login");const body=await r.text();if(r.ok&&body.includes("synthetic-public-key")&&body.includes("http://qa-backend:3000"))process.exit(0);}catch{}}process.exit(1);'
fi
(
 cd "$localdir"
 supabase init
 sed -i 's/^enable_anonymous_sign_ins = false$/enable_anonymous_sign_ins = true/;s|^site_url = .*|site_url = "http://qa-frontend:4200"|' supabase/config.toml
 grep -q '^enable_anonymous_sign_ins = true$' supabase/config.toml
 supabase start > "$root/start.log" 2>&1
 supabase status -o env > "$root/local.env"
)
set -a
source "$root/local.env"
set +a
[[ "$API_URL" == http://127.0.0.1:54321 && "$DB_URL" == postgresql://*127.0.0.1:54322/* || "$API_URL" == http://127.0.0.1:54321 && "$DB_URL" == postgresql://*localhost:54322/* ]]
# Current SEC-PIN/ANG-A01 PRs have no migration changes. Fail closed for other
# migrations until a reviewed, isolated SQL migration executor is registered.
# Compare PR changes from its merge-base, not main (which includes QA changes).
[[ -f "$RUNNER_TEMP/functional-changes.json" ]]
jq -e 'type=="array" and all(.[]; (.filename|test("\\.sql$|(^|/)migrations/")|not))' "$RUNNER_TEMP/functional-changes.json" >/dev/null
for file in control/automation/api-qa/baseline/[0-9]*.sql; do
 psql --no-psqlrc -q -v ON_ERROR_STOP=1 "$DB_URL" -f "$file" >/dev/null
done
psql --no-psqlrc -q -v ON_ERROR_STOP=1 "$DB_URL" -c "NOTIFY pgrst, 'reload schema';" >/dev/null
# Seed real synthetic administrator/nonadministrator identities.
password="$(openssl rand -hex 18)"
for email in admin-qa@example.test nonadmin-qa@example.test; do
  jq -nc --arg email "$email" --arg password "$password" '{email:$email,password:$password,email_confirm:true}' | curl -fsS --max-time 20 -X POST "$API_URL/auth/v1/admin/users" -H "apikey: $SERVICE_ROLE_KEY" -H "Authorization: Bearer $SERVICE_ROLE_KEY" -H 'Content-Type: application/json' -d @- >/dev/null
done
psql --no-psqlrc -q -v ON_ERROR_STOP=1 "$DB_URL" -c "SELECT jg_private.bootstrap_first_admin('admin-qa@example.test','QA administrator');" >/dev/null
mapfile -t kong < <(docker ps --format '{{.Names}}' | grep '^supabase_kong_')
mapfile -t db < <(docker ps --format '{{.Names}}' | grep '^supabase_db_')
[[ "${#kong[@]}" == 1 && "${#db[@]}" == 1 ]]
original="$(docker inspect "${kong[0]}" | jq -er '.[0].NetworkSettings.Networks|keys|select(length==1)|.[0]')"
[[ "$(docker inspect "${db[0]}" | jq -er '.[0].NetworkSettings.Networks|keys|select(length==1)|.[0]')" == "$original" ]]
original_bridge="$(docker network inspect "$original" | jq -er '.[0] | .Options["com.docker.network.bridge.name"] // ("br-"+.Id[0:12])')"
[[ "$original_bridge" =~ ^br-[a-zA-Z0-9_-]+$ ]]
docker network create --internal --opt "com.docker.network.bridge.name=$bridge" "$net" >/dev/null
docker network connect --alias qa-supabase "$net" "${kong[0]}"
docker network connect --alias qa-db "$net" "${db[0]}"
# Prevent container-to-host access and forwarding to other networks on both
# bridges. Docker internal bridge also has no default external route.
for b in "$bridge" "$original_bridge"; do
 sudo iptables -I INPUT 1 -i "$b" -j DROP
 sudo iptables -I DOCKER-USER 1 -i "$b" ! -o "$b" -j DROP
done
[[ "$(docker network inspect "$net" --format '{{.Internal}}')" == true ]]
pepper="$(openssl rand -hex 32)"; attempt="$(openssl rand -hex 32)"
printf 'SUPABASE_URL=http://qa-supabase:8000\nSUPABASE_ANON_KEY=%s\nJG_SUPABASE_SERVICE_KEY=%s\nSUPABASE_SERVICE_ROLE_KEY=%s\nPIN_PEPPER_V1=%s\nATTEMPT_HMAC_KEY=%s\nPORT=3000\nCORS_ORIGIN=http://qa-frontend:4200\n' "$ANON_KEY" "$SERVICE_ROLE_KEY" "$SERVICE_ROLE_KEY" "$pepper" "$attempt" > "$root/backend.env"
docker run -d --name "$backend" --network "$net" --network-alias qa-backend --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp:rw,noexec,nosuid,size=32m --env-file "$root/backend.env" jg-functional-backend:local >/dev/null
if [[ "$QA_TASK" == ANG-* ]]; then
 docker run -d --name "$frontend" --network "$net" --network-alias qa-frontend --read-only --cap-drop ALL --security-opt no-new-privileges --tmpfs /tmp:rw,noexec,nosuid,size=32m -e "QA_PUBLIC_KEY=$ANON_KEY" jg-functional-frontend:local >/dev/null
fi
# Only local fixture credentials are deliberately supplied to candidate.
# No secrets from Actions, production database, host mounts or Docker socket.
printf 'QA_TASK=%s\nQA_API_URL=http://qa-backend:3000\nQA_SUPABASE_URL=http://qa-supabase:8000\nQA_FRONTEND_URL=http://qa-frontend:4200\nQA_ANON_KEY=%s\nQA_SERVICE_KEY=%s\nQA_DB_URL=postgresql://postgres:postgres@qa-db:5432/postgres\nQA_ADMIN_EMAIL=admin-qa@example.test\nQA_NONADMIN_EMAIL=nonadmin-qa@example.test\nQA_PASSWORD=%s\nQA_PIN_PEPPER=%s\nQA_ATTEMPT_HMAC=%s\nHOME=/tmp\n' "$QA_TASK" "$ANON_KEY" "$SERVICE_ROLE_KEY" "$password" "$pepper" "$attempt" > "$root/runner.env"
chmod 444 control/automation/specialized-qa/functional-smoke.mjs
common=(--rm --network "$net" --read-only --cap-drop ALL --security-opt no-new-privileges --user 65534:65534 --pids-limit 256 --memory 2g --cpus 2 --tmpfs /tmp:rw,nosuid,size=512m --shm-size 256m --env-file "$root/runner.env")
if ! timeout 180 docker run "${common[@]}" --mount "type=bind,src=$GITHUB_WORKSPACE/control/automation/specialized-qa/functional-smoke.mjs,dst=/qa/smoke.mjs,readonly" --entrypoint node jg-functional-runner:local /qa/smoke.mjs; then
 for service in "$backend" "$frontend"; do
  if docker inspect "$service" >/dev/null 2>&1; then
   docker inspect --format 'service={{.Name}} state={{.State.Status}} exit={{.State.ExitCode}}' "$service"
  fi
 done
 # The trusted frontend server never logs fixture credentials; backend logs are not printed.
 if [[ "$QA_TASK" == ANG-* ]]; then docker logs --tail 15 "$frontend" 2>&1 | grep -E 'frontend meta tag missing|frontend public key missing|ENOENT|SyntaxError|Error: listen' || true; fi
 exit 1
fi
if [[ "$mode" == candidate ]]; then
  chmod 444 "$RUNNER_TEMP/candidate/candidate.mjs"
  set +e
  (ulimit -f 512; timeout 240 docker run --name "$runner" "${common[@]}" --mount "type=bind,src=$RUNNER_TEMP/candidate/candidate.mjs,dst=/qa/candidate.mjs,readonly" --entrypoint node jg-functional-runner:local /qa/candidate.mjs) >"$root/output.json" 2>"$root/candidate.stderr"
  code=$?
  set -e
  node control/automation/specialized-qa/execution-report.mjs "$RUNNER_TEMP/review/review-receipt.json" "$RUNNER_TEMP/candidate/proposal-receipt.json" "$root/output.json" "$code" "$RUNNER_TEMP/execution/report.pending.json"
fi
cleanup
trap - EXIT
if [[ "$mode" == candidate ]]; then
 jq '.+{cleanup_verified:true}' "$RUNNER_TEMP/execution/report.pending.json" > "$RUNNER_TEMP/execution/report.json"
 rm -f "$RUNNER_TEMP/execution/report.pending.json" "$root/candidate.stderr"
 jq -e '.status=="candidate_evidence" and .cleanup_verified==true and (.checks|length>0)' "$RUNNER_TEMP/execution/report.json" >/dev/null
fi
echo 'FUNCTIONAL_FIXTURE_AND_CLEANUP_PASSED'
