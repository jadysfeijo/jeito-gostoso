# A02 · Shell administrativo e Painel

O painel está em `/admin` e usa as listagens administrativas de funcionários e terminais. Cada funcionário ativo sem PIN ou sem perfil contribui uma ocorrência em cada categoria aplicável. Aguardando ativação é um estado próprio do terminal. O painel usa somente o indicador de PIN configurado que já faz parte da listagem de funcionários.

## Cobertura automatizada

Os testes em `frontend/tests/ui/dashboard.ui.spec.mjs` executam o Angular compilado com Playwright em Chromium headless. Em `frontend/`, execute `npm run build` e depois `npm run test:ui`. O App CI publica o resultado por critério no relatório `UI_REPORT`.

| Critério | Verificação |
| --- | --- |
| A02-AC01 / A02-AC02 | Texto e atributo do total, ordem e contagem das três categorias de pendência. |
| A02-AC03 | Exclusão de uma funcionária inativa sem PIN e sem perfil das duas categorias de pendência no painel. |
| A02-AC04 | Clique em Configurar PIN, rota de funcionários, filtros selecionados e 3 resultados de 12. |
| A02-AC05 | Contagens exibidas nos cards de funcionários e terminais. |
| A02-AC06 | Primeiros passos no cenário vazio e pendências quando há cadastros. |
| A02-AC07 / A02-AC08 | Gaveta em 390px, fechamento com Esc e alternância desktop entre 256px e 76px. |
| A02-AC09 | Sessão de teste, resposta HTTP 403 simulada em `/admin/me`, tela de acesso negado e ausência da barra lateral. |
| A02-AC10 | Uma resposta HTTP 401 ao carregar a lista abre o modal de sessão expirada, que permanece aberto após Esc e clique no fundo. |
| A02-AC11 | O painel volta a exibir as contagens ao retornar do cenário vazio, passando pela lista de funcionários. |

Os cenários de layout e conteúdo usam os fixtures da aplicação. Os cenários de acesso, sessão expirada e recuperação após HTTP 503 usam a variante de produção com respostas simuladas no navegador.

## Roteiro para validar com fixtures

Inicie `npm --prefix frontend run start:fixture`.

- Em `/admin`, verifique os cards e as pendências. Clique em **Configurar PIN** e confira os dois filtros e **3 resultados de 12**.
- Em `/admin?sim=empty`, verifique `dash.first-steps` e a ausência de `dash.pending`.
- Em 390px, abra a gaveta em `/admin` e feche com Esc. Em desktop, alterne entre 256px e 76px.
- Em `/admin?sim=denied`, confira `state.access-denied` e a ausência de `shell.sidebar`. Em `/admin?sim=session-expired`, confirme que Esc e um clique no fundo mantêm o modal aberto.

Os atalhos de cadastro e de terminais apontam para as rotas administrativas existentes. As telas de cadastro e as telas completas de terminais dependem das respectivas tarefas.
