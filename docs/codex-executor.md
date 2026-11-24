# Executor Codex via GitHub Actions

Workflow: `.github/workflows/codex-task.yml`, disparado manualmente (`workflow_dispatch`) em uma branch que contenha esse arquivo.

## Pré-requisitos
1. Cadastrar `OPENAI_API_KEY` em **Settings > Secrets and variables > Actions** do repositório (nunca compartilhar a chave no chat ou commit).
2. Em **Settings > Actions > General**, permitir que o `GITHUB_TOKEN` crie pull requests, se essa opção estiver disponível.
3. Definir a branch base contendo Angular/NestJS. Até a aprovação dos PRs iniciais, `main` ainda não contém essas aplicações.
4. Executar um teste controlado com `task_id` único e prompt simples; confirmar commit, PR rascunho, evidências e CI.

## Fluxo
`workflow_dispatch` -> checkout da branch base -> Codex CLI com sandbox `workspace-write` -> validação de caminhos -> commit em `codex/<task_id>` -> PR rascunho -> artefato de evidências. O executor **não aprova nem faz merge**.

## Integração n8n pendente
A credencial OpenAI do n8n não configura automaticamente o segredo do GitHub Actions. O n8n também precisa de autenticação GitHub para disparar workflows e ler seus resultados. O coordenador segue desativado até teste real e QA independente.

## Limites de segurança
O workflow é uma primeira implementação para homologação. Não concede acesso ao Supabase nem a ambientes de produção. O controle de arquivos permitido precisa de teste adversarial e o uso de branches existentes precisa de tratamento idempotente antes de operação autônoma contínua. Não considerar pronto para ativação automática.
