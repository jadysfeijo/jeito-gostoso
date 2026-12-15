---
id: A09
name: Produtos — listagem
version: 1.1.0
status: approved
approved_at: 2026-12-14
route: { page: produtos }
references: screens/A09/
briefing: "docs/modules/module2-design-brief.md (A09); regras M2-R01…R13 em docs/modules/module2-catalog-decisions.md"
---

# A09 · Produtos: listagem · 1.1.0 APROVADO (14/12/2026)

> **1.1.0 (14/12/2026, Módulo 3), aprovado.** O resto é igual à 1.0.1 aprovada.
> - Coluna **Saldo** na tabela (e linha no card do celular): saldo total na unidade-base (`prod-list.stock`), com o selo “Abaixo do mínimo” ou “Sem estoque” para produtos ativos fora do normal (mesma regra da A12).
> - Filtro **Abaixo do mínimo** (`prod-list.filter-low`, caixa de seleção ao lado dos filtros): mostra só produtos ativos abaixo do mínimo ou sem estoque. Entra em “Limpar filtros”.
> - Novo estado `filter-low` (`{page:'produtos', pfilters:{low:true}}`).
> - **A09-AC10** O filtro “Abaixo do mínimo” mostra exatamente os produtos ativos com situação “Abaixo do mínimo” ou “Sem estoque” na A12.
> - **A09-AC11** A coluna Saldo mostra o mesmo total da A12.


> **1.0.1 (aprovada em 10/12/2026):** só o texto do botão muda para **“Categorias, marcas e locais”** (A11 1.1.0). O resto é igual à 1.0.0 aprovada.

> Design aprovado.

## Objetivo
Encontrar produtos do catálogo, ver como cada um é identificado no estoque e chegar ao cadastro (A10) e a Categorias e marcas (A11). Só o Administrador acessa (permissões do Módulo 2).

## Acesso
Item **Produtos** no menu lateral (`nav.produtos`, A02 1.2.0). O item continua marcado em A10 e A11.

## Layout e componentes
1. Cabeçalho: h1 “Produtos”, texto “Itens do estoque e as marcas e tamanhos em que chegam.”, botão secundário “Categorias, marcas e locais” (`prod-list.refs`, abre A11) e primário “Novo produto” (`prod-list.new`, abre A10 em modo novo).
2. Alerta “Somente consulta” (`state.read-only`) sem permissão de escrita; “Novo produto” fica desabilitado.
3. Filtros (`role="search"`):

| Campo | testid | Opções |
|---|---|---|
| Buscar | `prod-list.search` | Nome contém o texto, sem diferenciar acento nem maiúsculas; filtra a cada tecla |
| Categoria | `prod-list.filter-category` | Todas + categorias ativas |
| Identificação | `prod-list.filter-mode` | Todas · Código de barras (`bulk`) · Etiqueta individual (`package`) |
| Armazenamento | `prod-list.filter-storage` | Todos · Seco · Refrigerado · Congelado |
| Situação | `prod-list.filter-status` | **Ativos (padrão)** · Inativos · Todos |

4. Barra de resultado: `prod-list.count` mostra “N produtos ativos” no padrão e “N resultados de T” com qualquer filtro (T inclui inativos). “Limpar filtros” (`prod-list.clear-filters`) volta ao padrão.
5. Tabela (`prod-list.table`, linhas `prod-list.row` com `data-id`), ordenada por nome (pt-BR):

| Coluna | Conteúdo |
|---|---|
| Nome | Botão-link para A10 |
| Categoria | Nome da categoria |
| Unidade | `g`, `ml` ou `un` (fonte mono) |
| Identificação | Badge com ícone: “Código de barras” ou “Etiqueta individual” |
| Armazenamento | Ícone + Seco / Refrigerado / Congelado |
| Apresentações | Nº de apresentações ativas; em produto `bulk`, badge de atenção “N sem código” quando alguma apresentação ativa não tem código ativo |
| Situação | Ativo / Inativo |

6. Mobile (< 720 px de conteúdo): cards (`prod-list.cards`, `prod-list.card`) com nome, situação, categoria, unidade, identificação, armazenamento e apresentações.
7. Paginação (`prod-list.pagination`): 8 por página; mudar busca ou filtro volta à página 1.

## Estados (referências `screens/A09/<estado>--{desktop,mobile}.png`)
| Estado | Reproduzir | Comportamento |
|---|---|---|
| `default` | `page=produtos` | “14 produtos ativos”, página 1 de 2 |
| `page-2` | `pfilters.pg=2` | “Mostrando 9–14 de 14” |
| `filtered` | `pfilters.mode=package` | “5 resultados de 15” |
| `no-results` | `pfilters.q=zzz` | `prod-list.no-results`: “Nenhum produto encontrado” + Limpar filtros |
| `empty` | `sim=empty` | `prod-list.empty`: “Nenhum produto cadastrado”, com atalhos para Categorias e marcas e Novo produto |
| `loading` | `sim=loadingPage` | Esqueleto (`state.loading`) |
| `load-error` | `sim=listError` | `state.load-error` com “Tentar de novo” |
| `no-permission` | `sim=noPerm` | `state.read-only`; “Novo produto” desabilitado |

## Responsividade
Desktop prioritário. Filtros em 5 colunas no desktop; em telas médias a busca ocupa a linha inteira e os 4 selects ficam abaixo; no mobile, 2 por linha. Botões do cabeçalho ocupam a largura toda no mobile.

## Acessibilidade
Rótulos visíveis em todos os filtros; contagem em `aria-live="polite"`; status nunca só por cor (ícone + texto).

## Pendências técnicas
- API administrativa de produtos (`API-CAT-ADMIN-PRODUCTS`, backlog): filtros e contagem de apresentações sem código devem vir do servidor ou ser calculáveis a partir da resposta.

## Critérios de aceite
- **A09-AC01** `nav.produtos` abre a lista com `aria-current="page"`, e o item segue marcado em A10 e A11.
- **A09-AC02** Sem filtros, só aparecem produtos ativos e `prod-list.count` mostra “14 produtos ativos” com as fixtures.
- **A09-AC03** A busca ignora acentos e maiúsculas (“LEITE” encontra 3 produtos) e volta à página 1.
- **A09-AC04** Cada filtro restringe a lista; combinados, se somam. “Limpar filtros” restaura Situação = Ativos.
- **A09-AC05** A coluna Apresentações mostra a contagem de apresentações ativas e, em produto `bulk`, o badge “N sem código” quando houver apresentação ativa sem código ativo. Produto `package` nunca mostra o badge.
- **A09-AC06** Clicar no nome abre A10 do produto.
- **A09-AC07** Com 14 ativos, a paginação mostra 2 páginas de até 8.
- **A09-AC08** Lista vazia, sem resultado, carregando, erro e somente consulta usam os testids da tabela de estados.
- **A09-AC09** Em 390 px, a lista vira cards sem perder nenhuma coluna.
