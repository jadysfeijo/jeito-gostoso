# Arquitetura inicial

- Frontend: Angular.
- Backend: NestJS.
- Persistência: Supabase/PostgreSQL (homologação isolada de produção).
- Orquestração: n8n, com executor de desenvolvimento e QA independente.
- Repositório: GitHub; tarefas isoladas em branches e pull requests.

## Contrato de execução planejado
Cada tarefa terá identificador, escopo permitido, branch, commit, comandos executados, códigos de saída, evidências e referência ao PR. O QA consulta o diff e os resultados da CI independentemente, e não aceita apenas declarações do desenvolvedor.

## Restrições
Sem publicação automática, segredos em commits, desativação de RLS ou execução de alterações destrutivas em produção.
