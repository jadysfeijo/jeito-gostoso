# Migração do Screenshot Match — Jeito Gostoso

## Arquitetura aprovada
- **Frontend:** Angular, com novo design (não migrar React/TanStack).
- **Backend:** Node.js + TypeScript + NestJS; expor API HTTP independente do Lovable.
- **Dados:** Supabase/PostgreSQL de homologação, preservando políticas RLS, funções SQL e contratos existentes.
- **Fonte de referência:** Lovable `Screenshot Match` (projeto `5255094d-a044-4eb2-8c65-f06858e0022a`, commit inspecionado `d61efa995c8cce7d2109c53de561621701e46fe5`).

## Regras da migração
1. Não sobrescrever `main`; trabalhar nesta branch e abrir PRs.
2. Inventariar todos os contratos de backend em `src/lib/**/*.server.ts`, `src/lib/**/*.functions.ts`, `src/routes`, SQL, autenticação, permissões, PIN e auditoria.
3. Reimplementar lógica em módulos/controllers/services NestJS, sem dependências do TanStack Start.
4. Preservar as regras de autorização, segregação por terminal/funcionário, transações e auditoria.
5. Não copiar chaves, tokens, `.env` nem dados reais; usar variáveis de ambiente e ambiente de homologação.
6. Migrar testes de unidade/integração, verificar equivalência de comportamento e CI.
7. Implementar o novo frontend Angular separadamente, consumindo contratos de API versionados.
8. QA deve validar requisitos funcionais além de build, lint e testes; falhas geram diagnóstico e correção com tentativas limitadas.
9. Não ativar o coordenador principal ou iniciar tarefas de produção automaticamente antes de confirmar guardas de execução.

## Estrutura-alvo
- `backend/`: NestJS, testes e configuração.
- `frontend/`: Angular, novo design e testes.
- `docs/migration/`: inventário de contratos, mapeamento de endpoints e evidências.

## Primeiro marco
Inventário do backend do Screenshot Match e matriz de equivalência entre funções atuais e endpoints NestJS. Em seguida, migrar autenticação, autorização e terminais por incrementos verificáveis.
