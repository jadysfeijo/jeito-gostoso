# A02 · Shell administrativo e Painel

O painel está em `/admin` e usa as listagens administrativas de funcionários e terminais. Cada funcionário ativo sem PIN ou sem perfil contribui uma ocorrência em cada categoria aplicável. Aguardando ativação é um estado próprio do terminal. O painel usa somente o indicador de PIN configurado que já faz parte da listagem de funcionários.

## Evidências executadas

`node --experimental-test-isolation=none --test frontend/tests/*.test.mjs` executou 16 testes com sucesso, incluindo cinco casos novos em `frontend/tests/dashboard.test.mjs`. `git diff --check` também passou.

| Critério | Evidência e cobertura pendente |
| --- | --- |
| A02-AC01 / A02-AC02 | Teste unitário confirmou 5 ocorrências e as contagens 3, 1 e 1 por grupo. Texto, atributos e ordem final no DOM aguardam validação no navegador. |
| A02-AC03 | Teste unitário confirmou a exclusão de funcionários inativos sem PIN ou perfil. |
| A02-AC04 | Teste unitário confirmou 3 correspondências em 12 funcionários com os filtros Ativos e Sem PIN. Clique, seletores e texto final aguardam validação no navegador. |
| A02-AC05 | Teste unitário confirmou 10 ativos e 2 inativos, 3 terminais ativos e 1 revogado. Os textos dos cards aguardam validação no navegador. |
| A02-AC06 | Teste unitário confirmou contagens zeradas com listas vazias. A troca para Primeiros passos aguarda validação no navegador. |
| A02-AC07 / A02-AC08 | Gaveta, Esc e alternância de 256px e 76px aguardam validação no navegador. |
| A02-AC09 | O cenário sem perfil Administrador aguarda validação no navegador e com Auth real. |
| A02-AC10 | Esc e clique no backdrop aguardam validação no navegador. |
| A02-AC11 | Teste unitário confirmou que conjuntos vazios e alterados recalculam os indicadores. A leitura HTTP e a renderização aguardam validação. |

A instalação das dependências falhou com `EAI_AGAIN` no registro npm. O ambiente rejeitou a solicitação de execução com acesso ao registro. O build Angular parou com `ng: not found`; a validação de templates e navegador ficou pendente. A reserva da tarefa permite escrever em `frontend/` e `docs/frontend/`. Por isso este registro está aqui, e a cobertura com HTTP real, Auth e Supabase ficou pendente.

## Roteiro para validar com fixtures

Inicie `npm --prefix frontend run start:fixture`.

- Em `/admin`, verifique os cards e as pendências. Clique em **Configurar PIN** e confira os dois filtros e **3 resultados de 12**.
- Em `/admin?sim=empty`, verifique `dash.first-steps` e a ausência de `dash.pending`.
- Em 390px, abra a gaveta em `/admin` e feche com Esc. Em desktop, alterne entre 256px e 76px.
- Em `/admin?sim=denied`, confira `state.access-denied` e a ausência de `shell.sidebar`. Em `/admin?sim=session-expired`, confirme que Esc e um clique no fundo mantêm o modal aberto.

Os atalhos de cadastro e de terminais apontam para as rotas administrativas existentes. As telas de cadastro e as telas completas de terminais dependem das respectivas tarefas.
