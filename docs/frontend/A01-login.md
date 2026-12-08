# Login administrativo e recuperação de senha

O frontend lê a configuração pública das meta tags em `frontend/src/index.html`.

| Meta tag | Valor esperado |
| --- | --- |
| `jg-supabase-url` | URL pública do projeto Supabase do ambiente |
| `jg-supabase-public-key` | Chave publicável do Supabase ou chave legada `anon` |
| `jg-api-base` | Origem e prefixo da API, ou somente o prefixo na mesma origem. O valor vazio usa `/admin/me` e `/admin/employees` na origem do frontend |

O link de recuperação retorna a `/login/nova-senha`. O frontend aceita o retorno implícito do Supabase com `type=recovery` no fragmento e o link com `type=recovery` e `token_hash` na query. O endereço de retorno precisa estar na lista de URLs permitidas pelo Supabase do ambiente. A sessão de recuperação fica em memória e é encerrada após a troca de senha. O formulário exige oito caracteres e o provedor aplica sua própria política ao salvar.

A configuração Angular `fixture` mantém o acesso ao painel com dados fictícios. Use a configuração padrão para validar os fluxos protegidos contra serviços simulados.

## Validação local de ANG-A01-v0-15-0

- `npm test --prefix frontend` passou, incluindo quatro testes novos de validação de campos, destinos internos e classificação dos erros de autenticação.
- `git diff --check` passou.
- O build e o typecheck ficaram bloqueados pela ausência das dependências. O registro npm retornou `EAI_AGAIN` e a solicitação de execução fora do sandbox foi rejeitada.
- Ficaram pendentes os testes em navegador com Supabase e API simulados, incluindo a ausência de requisição com formulário inválido, navegação após expiração, encerramento da sessão de recuperação e comparação visual em 390 px e 1440 px.
