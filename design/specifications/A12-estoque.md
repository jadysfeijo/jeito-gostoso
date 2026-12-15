---
id: A12
name: Estoque (saldo por produto e local)
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { page: estoque }
references: screens/A12/
briefing: "docs/modules/module3-design-brief.md (A12); regras M3-R01…R05"
---

# A12 · Estoque · APROVADO (14/12/2026)

## Objetivo
O administrador vê o saldo atual de cada produto ativo, onde ele está e o que está abaixo do mínimo. **Somente leitura**: movimentar estoque é feito nos terminais, com PIN.

## Acesso
Menu lateral **Estoque** (`nav.estoque`), que deixa de ser “Em breve” (A02 1.3.0). Também por “Ver no estoque” no produto (A10) e pelo filtro “Abaixo do mínimo” da lista de produtos (A09).

## Lista (`page: estoque`)
- Cabeçalho “Estoque” · “Saldo atual por produto e local. Entradas, retiradas e ajustes são feitos nos terminais, com PIN.” Botão **Movimentações** (`stock-list.movements` → A13).
- Resumo (`stock-list.summary`): “3 abaixo do mínimo” (`stock-list.summary-low`) e “2 sem estoque” (`stock-list.summary-none`). Tocar filtra; tocar de novo limpa.
- Filtros: Buscar (`stock-list.search`), Categoria (`stock-list.filter-category`), Local (`stock-list.filter-location`), Armazenamento (`stock-list.filter-storage`) e Situação (`stock-list.filter-situation`: Todas, Abaixo do mínimo, Sem estoque, Suficiente). Contagem `stock-list.count` e **Limpar filtros** (`stock-list.clear-filters`).
- Tabela (`stock-list.table`, linhas `stock-list.row` com `data-sit`): Produto (com a forma de identificação), Categoria, **Saldo** (`stock-list.total`; com filtro de local vira “Saldo no local”), Mínimo (“Não definido”), Onde está (até 3 locais com quantidade, “+N locais”) e Situação.
- Ordem: Sem estoque, Abaixo do mínimo, Suficiente; dentro de cada grupo, por nome.
- Celular: cards (`stock-list.cards`, `stock-list.card`).
- Paginação (`stock-list.pagination`) com 8 por página, como nas outras listas.

### Situação
| Situação | Regra | Selo |
|---|---|---|
| Sem estoque | saldo = 0 | vermelho “Sem estoque” |
| Abaixo do mínimo | mínimo definido e saldo < mínimo | amarelo “Abaixo do mínimo” |
| Suficiente | demais casos (inclui produto sem mínimo, OQ-M3-13) | verde “Suficiente” |

## Detalhe do produto no estoque (`page: estDet`)
- Voltar “Estoque”, nome (`stock-detail.name`), selo da situação, identificação e armazenamento. **Ver produto** (`stock-detail.product` → A10).
- Alerta `stock-detail.low` “Abaixo do mínimo — Saldo de 2.425 g; o mínimo é 3.000 g.” ou `stock-detail.none` “Sem estoque”.
- Card **Onde está** (`stock-detail.locations`): “Total de 5.400 g · mínimo 2.000 g” (`stock-detail.total`); um bloco por local (`stock-detail.location`) com tipo e total; tabela de lotes (`stock-detail.lot`: entrada, validade, quantidade; selo “Vencido”) e de embalagens (`stock-detail.package`: código JG, validade, entrada e responsável, quantidade). Local de tipo diferente do produto: “tipo diferente do produto” em amarelo. Sem saldo: `stock-detail.empty` “Nada em estoque”.
- Card **Últimas movimentações** (`stock-detail.movements`): 5 últimas deste produto (`stock-detail.movement`), com tipo, data, funcionário, quantidade e selo “Divergência”; tocar abre o detalhe da A13. **Ver todas** (`stock-detail.all-movements`) abre a A13 filtrada pelo produto.

## Estados (referências `screens/A12/<estado>--{desktop,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `default` | `{page:'estoque'}` |
| `filter-low` | `{page:'estoque', kfilters:{sit:'low'}}` |
| `filter-location` | `{page:'estoque', kfilters:{loc:'2'}}` |
| `no-results` | `{page:'estoque', kfilters:{q:'requeijão'}}` |
| `empty` / `loading` / `load-error` | `sim: empty / loadingPage / listError` |
| `detail` / `detail-package` / `detail-none` | ação `stock-detail:1` / `:5` / `:10` |

Sem conexão: banner do shell (`shell.offline-banner`).

## Contrato esperado
API-STOCK-ADMIN-READS: saldo por produto (total e por local), lotes e embalagens em estoque, últimas movimentações por produto.

## Critérios de aceite
- **A12-AC01** O menu “Estoque” abre a lista com todos os produtos ativos e o saldo total na unidade-base.
- **A12-AC02** A situação segue a tabela acima; produto sem mínimo nunca aparece como “Abaixo do mínimo”.
- **A12-AC03** O resumo mostra a quantidade de produtos abaixo do mínimo e sem estoque e filtra ao tocar.
- **A12-AC04** Os filtros combinam entre si; com filtro de local, o saldo exibido é o do local e produtos sem saldo nele saem da lista.
- **A12-AC05** A lista ordena Sem estoque, Abaixo do mínimo, Suficiente e depois por nome.
- **A12-AC06** O detalhe mostra o saldo por local, os lotes com validade e as embalagens com código JG.
- **A12-AC07** Lotes e embalagens vencidos mostram o selo “Vencido”.
- **A12-AC08** “Ver todas” abre a A13 filtrada pelo produto.
- **A12-AC09** Nenhuma ação da A12 altera o estoque.
- **A12-AC10** Carregando, erro, vazio e sem resultados seguem os padrões do admin (`state.loading`, `state.load-error`, `stock-list.empty`, `stock-list.no-results`).

## Pendências
OQ-M3-02, OQ-M3-13, OQ-M3-14.
