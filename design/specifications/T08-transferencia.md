---
id: T08
name: Terminal — transferência entre locais
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t08 }
references: screens/T08/
briefing: "docs/modules/module3-design-brief.md (T08); regras M3-R09, R10, R11, R13, R15"
---

# T08 · Terminal: transferência · APROVADO (14/12/2026)

## Objetivo
Mudar itens de local (ex.: do estoque seco para a prateleira da cozinha). Uma transferência tem **um local de destino**, vários itens e **um único PIN**. A validade dos lotes é preservada (M3-R13).

## Fluxo
```
T04 menu ─ Transferir ─► Para qual local? ─► Lista de itens
   ├─ código de barras (BULK) ─► Item: quantidade + equivalência + “Sai de” (com saldo) ─► Lista
   └─ QR JG (PACKAGE) ─► embalagem inteira; recusada se fora de estoque; aviso se já estiver no destino
Lista ─ Revisar ─► Revisão ─ Confirmar com PIN ─► T02 “Quem está transferindo?” ─► T03 ─► Transferência registrada
```

### Local de destino (`t08.destination`)
“Transferência” · “Para qual local os itens vão?” Um botão por local ativo (`t08.location-option`) com nome, tipo e “este terminal” no local padrão. O destino fica no topo (`op.context` “Para: Freezer 2 · Congelado” com **Trocar**).

### Lista e itens
Mesmo padrão da T07. Cada linha mostra “origem → destino” (`oplist.item`).
- **Origem igual ao destino** (BULK): erro `op.error-location` “O destino da transferência é Freezer 2. Escolha outro local de origem.” (OQ-M3-03).
- **Embalagem que já está no destino:** `op.message` `data-kind="pkg-here"` “A embalagem já está neste local” (não entra na lista, OQ-M3-03).
- **Tipo do destino diferente do produto:** aviso informativo na linha (`oplist.warning` `data-kind="location-type"`): “Creme de leite é seco; Freezer 1 é congelado.” Não bloqueia (M3-R09).
- **Saldo insuficiente na origem:** aviso amarelo no item: “A transferência de 12.000 ml será registrada, só o que existe será movido e a diferença … aparece como divergência para o administrador.” (M3-R11).
- Embalagem fora de estoque: recusa igual à T07 (`pkg-out`).

### Revisão, PIN e sucesso
“Revise a transferência” (`t08.review`); T02 “Quem está transferindo?”; T03 “Transferência · N itens · para Freezer 2” (`data-operation-type="jg_stock_transfer"`); sucesso `t08.success` “Transferência registrada”, com aviso de divergência quando houver.

## Estados (referências `screens/T08/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `destination` / `empty` / `list` / `item-bulk` / `location-warning` / `shortfall` / `package-here` | `t08:<estado>` |
| `review` / `pin` / `denied` / `success` | `t08:<estado>` |

Sem conexão e 503: mesmas mensagens da T03 e do campo de leitura (ver T07).

## Critérios de aceite
- **T08-AC01** A transferência começa pela escolha do local de destino, entre os locais ativos.
- **T08-AC02** Cada linha mostra o local de origem e o de destino.
- **T08-AC03** Origem igual ao destino impede adicionar o item BULK e mostra `op.error-location`.
- **T08-AC04** Embalagem que já está no destino não entra na lista e mostra `pkg-here`.
- **T08-AC05** Destino de tipo diferente do armazenamento do produto mostra o aviso `location-type` e não bloqueia.
- **T08-AC06** Saldo insuficiente na origem avisa que só o que existe será movido e não bloqueia.
- **T08-AC07** Embalagem fora de estoque é recusada com situação e data.
- **T08-AC08** A transferência é confirmada com um único PIN; o sucesso mostra os itens e o destino.

## Pendências
OQ-M3-01, OQ-M3-03, OQ-M3-06, OQ-M3-07, OQ-18.
