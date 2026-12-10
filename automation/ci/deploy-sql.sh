#!/usr/bin/env bash
# Aplica no Supabase de homologação os arquivos de backend/sql/ novos ou alterados.
# O registro fica em jg_private.sql_deployments (arquivo + sha256). Cada arquivo roda
# numa única transação junto com o registro: se falhar, nada dele é aplicado.
set -euo pipefail
: "${SUPABASE_PROJECT_REF:?}" "${SUPABASE_ACCESS_TOKEN:?}"
API="https://api.supabase.com/v1/projects/${SUPABASE_PROJECT_REF}/database/query"
RESP="${RUNNER_TEMP:-/tmp}/sql-deploy-response.json"

query() {
  jq -n --arg q "$1" '{query: $q}' | curl -sS -o "$RESP" -w '%{http_code}' -X POST "$API" \
    -H "Authorization: Bearer ${SUPABASE_ACCESS_TOKEN}" -H 'Content-Type: application/json' --data-binary @-
}
ok() { [ "$1" -ge 200 ] && [ "$1" -lt 300 ]; }

code=$(query "select coalesce(jsonb_object_agg(file, sha256), '{}'::jsonb) as ledger from jg_private.sql_deployments")
ok "$code" || { echo "::error::Não foi possível ler jg_private.sql_deployments (HTTP $code)"; cat "$RESP"; exit 1; }
ledger=$(jq -c '.[0].ledger' "$RESP")

applied=0
while IFS= read -r f; do
  name=$(basename "$f")
  [[ "$name" =~ ^[a-z0-9][a-z0-9-]*\.sql$ ]] || { echo "::error file=$f::Nome de arquivo inválido"; exit 1; }
  sha=$(sha256sum "$f" | cut -d' ' -f1)
  current=$(jq -r --arg n "$name" '.[$n] // empty' <<<"$ledger")
  if [ "$current" = "$sha" ]; then echo "= $name (já aplicado)"; continue; fi
  [ -n "$current" ] && echo "~ $name foi alterado desde a última aplicação; reaplicando"
  body=$(sed -E '/^[[:space:]]*(begin|BEGIN|commit|COMMIT)[[:space:]]*;[[:space:]]*$/d' "$f")
  sql="begin;
${body}
insert into jg_private.sql_deployments(file, sha256, commit_sha, applied_at)
values ('${name}', '${sha}', '${GITHUB_SHA:-manual}', now())
on conflict (file) do update set sha256 = excluded.sha256, commit_sha = excluded.commit_sha, applied_at = excluded.applied_at;
commit;"
  code=$(query "$sql")
  if ! ok "$code"; then
    echo "::error file=$f::Falha ao aplicar em homologação (HTTP $code). Nada deste arquivo foi aplicado."
    cat "$RESP"; exit 1
  fi
  echo "+ $name aplicado"
  applied=$((applied + 1))
done < <(find backend/sql -maxdepth 1 -name '*.sql' -type f | LC_ALL=C sort)

if [ "$applied" -gt 0 ]; then
  code=$(query "notify pgrst, 'reload schema';"); ok "$code" || echo "::warning::Falha ao recarregar o schema do PostgREST (HTTP $code)"
fi
echo "Arquivos aplicados: $applied"
