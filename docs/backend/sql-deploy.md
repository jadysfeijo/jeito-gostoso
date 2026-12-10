# Aplicação de `backend/sql/` em homologação

A Integration CI aplica `automation/api-qa/baseline/` + `backend/sql/*.sql` num Supabase local descartável. Isso **não** chega ao banco de homologação. Quem leva o SQL até lá é o workflow `.github/workflows/deploy-sql-homologacao.yml`, que roda a cada push na `main` que altere `backend/sql/` (ou manualmente).

## Como funciona
- Os arquivos são aplicados em ordem alfabética (`LC_ALL=C`), a mesma da Integration CI.
- `jg_private.sql_deployments` guarda `file`, `sha256`, `commit_sha` e `applied_at`. Arquivo com o mesmo hash é ignorado; arquivo novo ou alterado é aplicado.
- Cada arquivo roda numa única transação junto com o seu registro. `BEGIN;`/`COMMIT;` de linha inteira dentro do arquivo são removidos para não quebrar essa transação.
- Falha em qualquer arquivo interrompe o workflow; nada daquele arquivo fica aplicado e os seguintes não rodam.
- Usa o segredo `JG_HML_SUPABASE_ACCESS_TOKEN` do ambiente `homologation` e a Management API do Supabase, somente no projeto de homologação `uxdlobvqebropitefkdm`. Produção não é tocada.

## Regras para quem escreve SQL
- **Mudança nova = arquivo novo** com prefixo ordenável (ex.: `catalog-003-rpc-admin.sql`). Não reescreva um arquivo que cria tabelas (`CREATE TABLE`) depois de aplicado: a reaplicação falharia.
- Arquivos que só definem funções devem usar `CREATE OR REPLACE FUNCTION` (ou `DROP ... IF EXISTS` antes), para poderem ser reaplicados quando alterados.
- Nunca dependa de dados de teste nem apague dados nesses arquivos.
