---
id: T07
name: Terminal — retirada
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t07 }
references: screens/T07/
briefing: "docs/modules/module3-design-brief.md (T07); regras M3-R03, R10–R12, R15, R17"
---

# T07 · Terminal: retirada · APROVADO (14/12/2026)

## Objetivo
Dar saída de itens do estoque para um **destino** (cozinha, produção…). Uma retirada junta vários itens e é confirmada com **um único PIN**. Qualquer funcionário ativo pode confirmar (M3-R15).

## Fluxo
```
T04 menu ─ Retirar do estoque ─► Destino ─► Lista de itens
   ├─ código de barras (BULK) ─► Item: quantidade + equivalência + local de origem com saldo ─► Lista
   │        └─ saldo insuficiente ─► aviso claro, sem bloquear (M3-R11)
   └─ QR da etiqueta JG (PACKAGE) ─► embalagem inteira entra na lista (M3-R10)
            ├─ já retirada, descartada ou baixada ─► recusa com situação e data (M3-R12)
            └─ já na lista ─► aviso “Embalagem já está na lista”
Lista ─ Revisar ─► Revisão ─ Confirmar com PIN ─► T02 “Quem está retirando?” ─► T03 ─► Retirada registrada
```

### Destino (`t07.destination`)
“Retirada” · “Para onde vão os itens?” Um botão por destino ativo (`t07.destination-option`, `data-id`), cadastrados no A11. Sem destinos: `t07.no-destinations` “Nenhum destino cadastrado. Peça ao administrador para cadastrar em Produtos › Categorias, marcas e locais.” Depois de escolhido, o destino aparece no topo da lista (`op.context` “Destino: Cozinha” com **Trocar**, `op.change-context`).

### Lista de itens (`t07.screen`)
Igual à T06, com rótulo “Código de barras ou etiqueta JG” e dica “Com leitor USB, é só ler. Embalagem com etiqueta: leia o QR JG.” Sem busca por nome (OQ-M3-07).
Mensagens (`op.message`, `data-kind`): `pkg-out` **“Esta embalagem não está em estoque”** + “JG-000117 · Filé de frango: Retirada em 08/12/2026 às 14:10.” · `pkg-unknown` “Etiqueta não encontrada” · `pkg-dup` · `unknown` · `invalid` · `network` · `unavailable`.

### Item BULK (`op.item`)
Quantidade com equivalência (como na T06) e **“Sai de”** (`op.location`): locais ativos com o saldo disponível (“Câmara fria · 9.000 ml disponível”), começando pelo local do terminal. O consumo segue a validade mais próxima primeiro (M3-R03), sem escolha de lote.
**Saldo insuficiente** (`op.shortfall`, alerta amarelo): “Saldo insuficiente em Câmara fria — Há 6.000 ml. A retirada de 12.000 ml será registrada, o saldo ficará em zero e a diferença de 6.000 ml aparece como divergência para o administrador.” O botão continua ativo. O saldo considera os itens já na lista (OQ-M3-06).

### Embalagem PACKAGE
Linha com o código JG, “Embalagem inteira” e a quantidade da embalagem; local = onde ela está.

### Revisão (`t07.review`)
“Revise a retirada”, destino no topo, aviso geral `op.review-shortfall` “1 item com saldo insuficiente — A saída será registrada, o saldo ficará em zero e a diferença aparece para o administrador.” Cada linha com falta mostra `oplist.warning` `data-kind="shortfall"`.

### PIN
T02 “Quem está retirando?”; T03 com “Retirada · N itens · destino Cozinha” (`data-operation-type="jg_stock_withdrawal"`).

### Sucesso (`t07.success`)
“Retirada registrada”. Com falta: `op.success-shortfall` “1 item com divergência — A saída pedida foi registrada, o saldo ficou em zero e a diferença ficou registrada para o administrador.” **Nova retirada** e **Início**.

## Estados (referências `screens/T07/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `destination` / `empty` / `list` / `item-bulk` / `shortfall` / `package-out` | `t07:<estado>` |
| `review-shortfall` / `pin` / `denied` / `offline` / `success` | `t07:<estado>` |

## Critérios de aceite
- **T07-AC01** A retirada começa pelo destino; só destinos ativos aparecem; sem destino escolhido não há lista.
- **T07-AC02** O destino escolhido aparece no topo da lista, da revisão e no cartão da T03, e pode ser trocado.
- **T07-AC03** Código de barras BULK abre o item com quantidade, equivalência e local de origem com o saldo disponível.
- **T07-AC04** Quantidade maior que o saldo do local mostra `op.shortfall` com o saldo existente, a quantidade pedida e a diferença, e **não** bloqueia adicionar.
- **T07-AC05** O saldo disponível desconta itens do mesmo produto e local já na lista.
- **T07-AC06** QR de embalagem em estoque adiciona a embalagem inteira; não há campo de quantidade.
- **T07-AC07** QR de embalagem retirada, descartada ou baixada é recusado com `op.message` `data-kind="pkg-out"`, mostrando a situação e a data da última movimentação.
- **T07-AC08** A mesma embalagem não entra duas vezes na lista (`pkg-dup`).
- **T07-AC09** A revisão avisa quantos itens têm saldo insuficiente; a retirada é confirmada com um único PIN.
- **T07-AC10** O sucesso informa quando houve divergência.
- **T07-AC11** Recusa, falta de conexão e 503 seguem a T03; nada é registrado.

## Pendências
OQ-M3-01, OQ-M3-02, OQ-M3-06, OQ-M3-07, OQ-M3-10 (lote vencido), OQ-18.
