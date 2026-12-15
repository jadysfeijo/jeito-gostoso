---
id: A13
name: Movimentações (histórico de estoque)
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { page: movimentacoes }
references: screens/A13/
briefing: "docs/modules/module3-design-brief.md (A13); regras M3-R11, R17"
---

# A13 · Movimentações · APROVADO (14/12/2026)

## Objetivo
Histórico de entradas, retiradas, transferências, descartes e ajustes feitos nos terminais. Movimentações são **imutáveis** (M3-R17): não há editar nem excluir; correção é um ajuste no terminal (T10).

## Lista (`page: movimentacoes`)
- Menu lateral **Movimentações** (`nav.movimentacoes`). Cabeçalho “Movimentações” · “Histórico de entradas, retiradas, transferências, descartes e ajustes feitos nos terminais. Registros não podem ser editados.” Botão **Estoque** (`mov-list.stock`).
- Filtros: Período (`mov-list.filter-period`: Hoje, Últimos 7 dias (padrão), Últimos 30 dias, Tudo), Tipo (`mov-list.filter-kind`: Entrada, Retirada, Transferência, Descarte, Ajuste), Produto (`mov-list.filter-product`), Local (`mov-list.filter-location`, origem ou destino), Funcionário (`mov-list.filter-employee`), Destino (`mov-list.filter-destination`, inclui inativos) e **Só com divergência** (`mov-list.filter-divergence`). Contagem `mov-list.count`, **Limpar filtros** (`mov-list.clear-filters`).
- Tabela (`mov-list.table`, linhas `mov-list.row` com `data-kind` e `data-divergence`), mais recentes primeiro: Data (data e hora), Tipo (ícone e nome; selo **Divergência** `mov.divergence` quando algum item teve diferença), Itens (“Leite integral + 1 item”), Local (“Estoque seco → Prateleira da cozinha” na transferência), Destino ou motivo (destino da retirada, motivo do descarte ou do ajuste) e Funcionário.
- Celular: cards (`mov-list.cards`, `mov-list.card`).

## Detalhe (diálogo `mov.detail`)
Abre ao tocar na data (ou no card). Título “Retirada · 1 item”. Texto: “Registro imutável. Para corrigir, faça um ajuste no terminal.” ou, com divergência, “Saldo insuficiente em parte dos itens: a saída pedida foi registrada, o saldo ficou em zero e a diferença está abaixo.”
Dados: data, funcionário, terminal, destino ou motivo (+ observação). Itens (`mov.item`): produto, apresentação e contagem (“Fardo com 12 · 1 fardo”) ou código JG, local, validade e valor da compra quando houver, quantidade aplicada (`mov.item-applied`) e, com diferença, `mov.item-shortfall` “Pedido 12.000 ml · aplicado 3.000 ml · diferença 9.000 ml”. Botão **Fechar**.

## Estados (referências `screens/A13/<estado>--{desktop,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `default` | `{page:'movimentacoes'}` |
| `divergence` | `{page:'movimentacoes', mfilters:{div:true, per:'todos'}}` |
| `filter-product` | `{page:'movimentacoes', mfilters:{prod:'1', per:'todos'}}` |
| `no-results` | `{page:'movimentacoes', mfilters:{per:'1', kind:'discard'}}` |
| `detail` / `detail-shortfall` | ação `mov-detail:1006` / `mov-detail:1005` |
| `empty` / `loading` / `load-error` | `sim: empty / loadingPage / listError` |

## Contrato esperado
API-STOCK-ADMIN-READS: movimentações com filtros e paginação no servidor; cada item com `requested`, `applied`, `shortfall` (M3-R17).

## Critérios de aceite
- **A13-AC01** A lista abre com os últimos 7 dias, mais recentes primeiro.
- **A13-AC02** Cada filtro restringe o resultado e eles combinam; “Limpar filtros” volta ao padrão.
- **A13-AC03** “Só com divergência” mostra só movimentações com algum item com diferença maior que zero.
- **A13-AC04** Retiradas mostram o destino; descartes e ajustes mostram o motivo; transferências mostram origem → destino.
- **A13-AC05** O detalhe mostra todos os itens com a quantidade aplicada e, quando houver, pedida, aplicada e diferença.
- **A13-AC06** Não existe ação de editar ou excluir em nenhum lugar da A13.
- **A13-AC07** Destinos e locais inativos continuam aparecendo nas movimentações antigas e no filtro.
- **A13-AC08** Carregando, erro, vazio e sem resultados seguem os padrões do admin.

## Pendências
OQ-M3-02, OQ-M3-14.
