---
id: A11
name: Categorias, marcas e locais
version: 1.2.0
status: approved
approved_at: 2026-12-14
route: { page: catalogo }
references: screens/A11/
briefing: "docs/modules/module2-design-brief.md (A11); padrões adotados em docs/modules/module2-catalog-decisions.md"
---

# A11 · Categorias, marcas e locais · 1.2.0 APROVADO (14/12/2026)

> **1.2.0 (14/12/2026, Módulo 3), aprovado.** Nova seção **Destinos de retirada** (`withdrawal_destinations`), abaixo das três listas. As outras listas continuam como na 1.1.0 aprovada; o texto do cabeçalho passa a “Organizam o cadastro de produtos, dos terminais e das retiradas.”
> - Mesmo padrão das outras listas: adicionar na própria lista (`cat-refs.destination-input`, `cat-refs.destination-add`), renomear (`cat-refs.destination-rename`, `cat-refs.destination-rename-input`, `cat-refs.destination-rename-save`), desativar e reativar (`cat-refs.destination-toggle`), erros (`cat-refs.destination-error`). Card `cat-refs.destinations`, linhas `cat-refs.destination`.
> - Exemplo: “Ex.: Cozinha”. Ajuda: “Nome único entre os destinos ativos. Aparece para escolher na retirada, no terminal.” Duplicado: “Já existe um destino ativo com esse nome.”
> - Uso exibido: “N retiradas” (ou “Sem uso”).
> - Desativar: “Desativar o destino “Cozinha”?” · “Ele deixa de aparecer na retirada dos terminais. As retiradas já registradas continuam com este destino.” (OQ-M3-12).
> - Novos estados: `destination-add-duplicate` (ação `dest-add-duplicate`) e `destination-deactivate-confirm` (ação `dest-deactivate:1`).
> - **A11-AC11** Destinos ativos aparecem na T07 na mesma ordem alfabética; desativados não aparecem.
> - **A11-AC12** Destino duplicado entre os ativos é recusado com `cat-refs.destination-error`.
> - **A11-AC13** Desativar um destino não altera as retiradas já registradas.


> **1.1.0 (aprovada em 10/12/2026):** terceira lista, **Locais de armazenamento** (decisão de 10/12/2026), e a tela passa a se chamar **“Categorias, marcas e locais”**. Categorias e marcas iguais à 1.0.1 aprovada.

> **1.0.1 (10/12/2026):** só o texto da confirmação de desativação muda, com a decisão da OQ-M2-03 (não altera o que já está registrado). A 1.0.0 foi aprovada em 09/12/2026.

## Objetivo
Manter as duas listas de apoio do cadastro de produtos. Marca é opcional nos produtos (ex.: hortifrúti). Só o Administrador acessa.

## Acesso
Botão “Categorias, marcas e locais” em A09 (`prod-list.refs`) e no estado vazio. Breadcrumb: Produtos › Categorias, marcas e locais.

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

## Locais de armazenamento (1.1.0)
Terceira lista, com o mesmo padrão das outras duas, mais o **tipo de armazenamento**:

| Elemento | testid |
|---|---|
| Card | `cat-refs.locations` |
| Adicionar: nome + tipo (Seco, Refrigerado, Congelado) + Adicionar | `cat-refs.location-input`, `cat-refs.location-type`, `cat-refs.location-add` |
| Linha: nome, tipo com ícone e “padrão de N terminais” | `cat-refs.location` |
| Editar (nome e tipo na linha) | `cat-refs.location-rename`, `cat-refs.location-rename-input`, `cat-refs.location-rename-type`, `cat-refs.location-rename-save` |
| Desativar / Reativar | `cat-refs.location-toggle` |
| Erro | `cat-refs.location-error` |

Regras: nome obrigatório e único entre os locais ativos (“Já existe um local ativo com esse nome.”); tipo obrigatório (“Escolha o tipo de armazenamento.”). Desativar: “Desativar o local “Freezer 1”? Ele deixa de aparecer como opção de local padrão dos terminais.” Se algum terminal usa: “1 terminal usa este local como padrão. Ele continua como está.” (OQ-M2-03). O local padrão é atribuído em A07/A08. A **consulta por local** no terminal fica para o **Módulo 3**. Layout: três colunas no desktop; abaixo de 1.100 px, categorias e marcas lado a lado e locais embaixo; no celular, empilhadas.

## Estados (referências `screens/A11/<estado>--{desktop,mobile}.png`)
| Estado | Reproduzir | Comportamento |
|---|---|---|
| `default` | `page=catalogo` | 5 categorias e 5 marcas ativas, 1 inativa em cada |
| `add-duplicate` | `ref-add-duplicate` | “laticinios” recusado como duplicado |
| `rename` | `ref-rename:2` | Linha “Dona Clara” em edição |
| `deactivate-confirm` | `cat-deactivate:5` | Confirmação para “Bebidas” (2 produtos) |
| `location-edit` | `loc-edit:1` | Local “Câmara fria” em edição (nome e tipo) |
| `location-add-duplicate` | `loc-add-duplicate` | “freezer 1” recusado |
| `location-deactivate-confirm` | `loc-deactivate:4` | Confirmação para “Estoque seco” (padrão de 1 terminal) |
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
- **A11-AC09** Locais exigem nome único entre os ativos e um tipo (Seco, Refrigerado ou Congelado); editar permite mudar nome e tipo.
- **A11-AC10** Cada local mostra o tipo e quantos terminais o usam como padrão; desativar avisa e não altera os terminais.
