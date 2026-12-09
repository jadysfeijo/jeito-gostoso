# A02 · Shell administrativo e Painel

O painel está em `/admin` e usa as listagens administrativas de funcionários e terminais. Cada funcionário ativo sem PIN ou sem perfil contribui uma ocorrência em cada categoria aplicável. Aguardando ativação é um estado próprio do terminal. O painel usa somente o indicador de PIN configurado que já faz parte da listagem de funcionários.

## Cobertura automatizada

Os testes de navegador em `backend/integration/dashboard.int.spec.ts` executam o Angular compilado em Chromium headless. O runner precisa do Chromium e das dependências instaladas do frontend. Os testes constroem as variantes necessárias quando os arquivos compilados ainda não existem.

| Critério | Verificação |
| --- | --- |
| A02-AC01 / A02-AC02 | Texto e atributo do total, ordem e contagem das três categorias de pendência. |
| A02-AC03 | Teste unitário da exclusão de funcionários inativos sem PIN ou perfil. |
| A02-AC04 | Clique em Configurar PIN, rota de funcionários, filtros selecionados e 3 resultados de 12. |
| A02-AC05 | Contagens exibidas nos cards de funcionários e terminais. |
| A02-AC06 | Primeiros passos no cenário vazio e pendências quando há cadastros. |
| A02-AC07 / A02-AC08 | Gaveta em 390px, fechamento com Esc e alternância desktop entre 256px e 76px. |
| A02-AC09 | Sessão emitida pelo Supabase local para usuário criado pelo teste, resposta HTTP 403, tela de acesso negado e ausência da barra lateral. |
| A02-AC10 | Validação manual de Esc e clique no fundo do modal. |
| A02-AC11 | Teste unitário do recálculo com conjuntos vazios e alterados. |

Os cenários de layout e conteúdo usam os fixtures da aplicação. O cenário de acesso usa a variante de produção e encaminha a requisição do navegador de `/admin/me` à API de integração.

## Roteiro para validar com fixtures

Inicie `npm --prefix frontend run start:fixture`.

- Em `/admin`, verifique os cards e as pendências. Clique em **Configurar PIN** e confira os dois filtros e **3 resultados de 12**.
- Em `/admin?sim=empty`, verifique `dash.first-steps` e a ausência de `dash.pending`.
- Em 390px, abra a gaveta em `/admin` e feche com Esc. Em desktop, alterne entre 256px e 76px.
- Em `/admin?sim=denied`, confira `state.access-denied` e a ausência de `shell.sidebar`. Em `/admin?sim=session-expired`, confirme que Esc e um clique no fundo mantêm o modal aberto.

Os atalhos de cadastro e de terminais apontam para as rotas administrativas existentes. As telas de cadastro e as telas completas de terminais dependem das respectivas tarefas.
