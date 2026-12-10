---
id: A11
name: Categorias e marcas
version: 1.0.1
status: approved
approved_at: 2026-12-10
route: { page: catalogo }
references: screens/A11/
briefing: "docs/modules/module2-design-brief.md (A11); padrões adotados em docs/modules/module2-catalog-decisions.md"
---

# A11 · Categorias e marcas · 1.0.1 APROVADO (10/12/2026)

> **1.0.1 (10/12/2026):** só o texto da confirmação de desativação muda, com a decisão da OQ-M2-03 (não altera o que já está registrado). A 1.0.0 foi aprovada em 09/12/2026.

## Objetivo
Manter as duas listas de apoio do cadastro de produtos. Marca é opcional nos produtos (ex.: hortifrúti). Só o Administrador acessa.

## Acesso
Botão “Categorias e marcas” em A09 (`prod-list.refs`) e no estado vazio. Breadcrumb: Produtos › Categorias e marcas.

## Layout e componentes
Duas listas iguais, lado a lado no desktop e empilhadas abaixo de 900 px de conteúdo:

| Elemento | Categorias | Marcas |
|---|---|---|
| Card | `cat-refs.categories` | `cat-refs.brands` |
| Subtítulo | “N ativas” | “N ativas” |
| Adicionar (campo + botão, Enter envia) | `cat-refs.category-input` / `cat-refs.category-add` | `cat-refs.brand-input` / `cat-refs.brand-add` |
| Linha | `cat-refs.category` (`data-id`): nome + “N produtos” | `cat-refs.brand`: nome + “N apresentações” |
| Renomear (lápis, edição na linha) | `cat-refs.category-rename` → `cat-refs.category-rename-input` / `cat-refs.category-rename-save` | `cat-refs.brand-rename` → `…-rename-input` / `…-rename-save` |
| Desativar / Reativar | `cat-refs.category-toggle` | `cat-refs.brand-toggle` |
| Erro | `cat-refs.category-error` | `cat-refs.brand-error` |

Ordem: ativas primeiro, depois inativas (badge “Inativa”, texto acinzentado), por nome.

## Regras
- Nome obrigatório e **único entre os ativos do mesmo tipo**, sem diferenciar maiúsculas e acentos; espaços extras são removidos. Mensagens: “Já existe uma categoria ativa com esse nome.” / “Já existe uma marca ativa com esse nome.”
- Desativar pede confirmação: “Desativar a categoria “Bebidas”? Ela deixa de aparecer no cadastro de produtos. Você pode reativá-la quando quiser.” Se estiver em uso: “2 produtos usam esta categoria. Eles continuam como estão.” (OQ-M2-03: desativar não altera o que já está registrado).
- Reativar é direto; se já existir outra ativa com o mesmo nome, é recusado com aviso para renomear antes.
- Nada é apagado (M2-R13).

## Estados (referências `screens/A11/<estado>--{desktop,mobile}.png`)
| Estado | Reproduzir | Comportamento |
|---|---|---|
| `default` | `page=catalogo` | 5 categorias e 5 marcas ativas, 1 inativa em cada |
| `add-duplicate` | `ref-add-duplicate` | “laticinios” recusado como duplicado |
| `rename` | `ref-rename:2` | Linha “Dona Clara” em edição |
| `deactivate-confirm` | `cat-deactivate:5` | Confirmação para “Bebidas” (2 produtos) |
| `empty` | `sim=empty` | Listas vazias com exemplos e o campo de adicionar (`cat-refs.empty`) |
| `loading` | `sim=loadingPage` | Esqueleto |
| `load-error` | `sim=listError` | `state.load-error` |
| `no-permission` | `sim=noPerm` | `state.read-only`; sem campo de adicionar nem ações |

## Acessibilidade
Rótulo visível no campo de adicionar; botão de renomear com `aria-label` “Renomear <nome>”; erros com ícone e `aria-describedby`; foco volta ao campo depois de adicionar.

## Pendências técnicas
- API `API-CAT-ADMIN-REFS` (backlog).

## Critérios de aceite
- **A11-AC01** Adicionar categoria ou marca com nome válido a inclui na lista como ativa.
- **A11-AC02** Nome vazio é recusado; nome igual a outro ativo do mesmo tipo, ignorando maiúsculas, acentos e espaços extras, é recusado com a mensagem da regra.
- **A11-AC03** Renomear aplica a mesma validação de nome único, ignorando o próprio item.
- **A11-AC04** Desativar pede confirmação e informa quantos produtos (categoria) ou apresentações (marca) usam o item.
- **A11-AC05** Reativar um item inativo o devolve à lista de ativos, exceto se houver conflito de nome.
- **A11-AC06** Categorias e marcas inativas não aparecem para escolha no cadastro de produto (A10), mas continuam visíveis aqui.
- **A11-AC07** Sem permissão, as listas ficam só para consulta.
- **A11-AC08** Em 390 px, as duas listas ficam empilhadas e todas as ações continuam acessíveis.
