---
id: T06
name: Terminal — entrada de mercadorias
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t06 }
references: screens/T06/
briefing: "docs/modules/module3-design-brief.md (T06); regras M3-R01…R09, R15–R17 em docs/modules/module3-stock-decisions.md"
---

# T06 · Terminal: entrada de mercadorias · APROVADO (14/12/2026)

## Objetivo
Registrar a mercadoria que chegou. Uma entrada junta **vários itens** e é confirmada com **um único PIN** (M3-R08). Qualquer funcionário ativo pode confirmar (M3-R15).

## Fluxo
```
T04 menu ─ Dar entrada ─► Lista de itens (vazia)
   ├─ lê código de barras ──► BULK: Item (quantidade + equivalência, validade, local, valor) ─ Adicionar ─► Lista
   │        ├─ apresentação sem conteúdo ─► “Esta embalagem não tem conteúdo cadastrado” (bloqueia, M3-R06)
   │        ├─ código não cadastrado ─► aviso “chame o gestor” (vínculo pela T04/T05)
   │        └─ código inválido ─► aviso do Leitor de código
   ├─ digita o nome ──► resultados ─► BULK: “Qual embalagem chegou?” ─► Item
   │                               └─ PACKAGE: Item com embalagens (quantidade obrigatória cada) ─► Lista
   └─ lê etiqueta JG ─► aviso “Esta etiqueta já é de uma embalagem”
Lista ─ Revisar ─► Revisão ─ Confirmar com PIN ─► T02 “Quem está recebendo?” ─► T03 PIN
   ├─ ok ─► Entrada registrada ─► Imprimir etiquetas (N) → T11 | Nova entrada | Início
   └─ recusa / rede / 503 ─► mensagens da T03 (Cancelar volta à Revisão)
```

### Lista de itens (`t06.screen`, `data-state`: `empty` | `list`)
- Cabeçalho: “Início” (`op.back`) e título **Entrada de mercadorias**.
- Campo único do Leitor de código (`code-reader`, `code-reader.input`) com rótulo “Código de barras ou nome do produto”, câmera (`op.camera`) e dica “Com leitor USB, é só ler. Produto com etiqueta individual: busque pelo nome.” Enquanto consulta: “Consultando…”.
- Nome com 2 letras ou mais lista produtos ativos (`op.results`, `op.result`); sem resultado: `op.no-results` “Nenhum produto ativo com “…”.”
- Mensagens (`op.message`, `data-kind`): `unknown` “Código não cadastrado — chame o gestor” · `invalid` “Código inválido” · `pkg-receipt` “Esta etiqueta já é de uma embalagem” · `network` · `unavailable` · `added` “Item adicionado”.
- Itens: componente **Lista de itens da operação** (`oplist`). Vazia: `op.empty` “Nenhum item ainda.”
- Barra inferior (`op.bottom`): “Entrada · N itens” e **Revisar** (`op.go-review`, desabilitado sem itens).

### Item BULK (`op.item`, `data-type="bulk"`)
Cartão com produto, apresentação, equivalência da coletiva e código lido.
- “Quantas caixas?” / “Quantos fardos?” / “Quantas unidades?” com − e + (`op.qty-minus`, `op.qty`, `op.qty-plus`). A equivalência aparece logo abaixo (`op.equivalence`): **“3 caixas × 27 = 81 un = 16.200 g”**; unitária: “10 un × 200 g = 2.000 g”; produto em unidades: “12 un”.
- Validade opcional (`op.expiry`). Lotes com a mesma validade no mesmo local somam (M3-R02).
- Local (`op.location`): começa no local padrão do terminal. Tipo diferente do produto mostra o aviso **informativo** `op.location-warning` “Local de tipo diferente — Creme de leite é guardado em seco; Câmara fria é refrigerado. Confira antes de continuar.” Não bloqueia (M3-R09). Terminal sem local padrão: “Escolha o local…” e erro `op.error-location` “Escolha o local.” (OQ-M3-09).
- Valor da compra opcional, total do item em R$ (`op.value`); inválido: `op.error-value` “Use um valor em reais, como 189,90.”
- Quantidade inválida: `op.error-qty` “Informe um número inteiro maior que zero.”
- Ações: **Cancelar** (`op.item-cancel`) e **Adicionar à entrada** (`op.item-add`).

### Item PACKAGE (`op.item`, `data-type="newpkg"`)
- Apresentação opcional (`op.presentation`).
- Embalagens (`op.package-row`): quantidade **obrigatória** na unidade-base (`op.package-qty`) e validade opcional (`op.package-expiry`); remover (`op.package-remove`) e **Adicionar embalagem** (`op.package-add`). Sem quantidade: `op.error-package-qty` “Informe a quantidade em g, número inteiro.” Cada embalagem gera um código JG na confirmação (M3-R04, R07).
- Local e valor como no BULK.

### Escolha da embalagem pelo nome (`t06.choose`)
“Qual embalagem chegou?” lista as apresentações ativas (`t06.presentation`); sem código ou sem conteúdo aparecem desabilitadas com o motivo (“Sem código de barras: o gestor precisa vincular antes” / “Sem conteúdo cadastrado: peça ao administrador”).

### Sem conteúdo (`t06.no-content`)
“Esta embalagem não tem conteúdo cadastrado” · “… não tem o conteúdo (peso, volume ou unidades) que a entrada precisa para calcular o saldo.” · “Peça ao administrador para cadastrar o conteúdo da apresentação, ou para mudar o produto para etiqueta individual.” Ação: Voltar à lista (`t06.no-content-back`).

### Revisão (`t06.review`)
“Revise a entrada” · “N itens. Um único PIN confirma tudo.” Aviso `op.review-labels` quando há embalagens novas (“2 embalagens vão receber etiqueta JG”). Lista com remover. **Confirmar com PIN** (`op.confirm`) e **Adicionar mais itens** (`op.add-more`).

### PIN (reuso de T02 e T03)
T02 com título “Quem está recebendo?” e barra “Vai confirmar”. T03 com o cartão da operação “Entrada de mercadorias · N itens” (`t03.operation`, `data-operation-type="jg_stock_receipt"`). Regras do PIN e mensagens idênticas à T03.

### Sucesso (`t06.success`)
“Entrada registrada · N itens · por <nome>”. Lista sem remover. Quando há embalagens: `t06.codes` “Etiquetas geradas” com os códigos JG e **Imprimir N etiquetas** (`t06.print-labels` → T11). **Nova entrada** (`op.again`) e **Início** (`op.home`).

## Estados (referências `screens/T06/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `empty` / `list` / `unknown-code` / `name-search` | `t06:<estado>` |
| `item-bulk` / `item-location-warning` / `item-package` / `item-package-invalid` | `t06:<estado>` |
| `choose-presentation` / `no-content` | `t06:<estado>` |
| `review` / `identify` / `pin` / `denied` / `offline` / `success` | `t06:<estado>` |

Carregando = “Consultando…” no campo (mesmo padrão da T04). Protótipo: PIN `1234`; exemplos na caixa “Só no protótipo”.

## Contrato esperado
Operação `jg_stock_receipt` via `POST /terminal/operations/prepare` com o comando versionado (itens com produto, apresentação, contagem, quantidade na unidade-base, validade, local, valor em centavos; embalagens com quantidade e validade) e `confirm` da T03. O PIN nunca entra no comando. A resposta do sucesso traz os códigos JG gerados (DB-STOCK-ENGINE, SEC-OP-STOCK-*). Identificação: OQ-M3-01.

## Responsividade
Celular: uma coluna; linhas das embalagens com quantidade e validade lado a lado. Tablet e computador: coluna central; a lista ocupa a largura da coluna.

## Critérios de aceite
- **T06-AC01** “Dar entrada” na T04 abre a lista vazia com o campo do Leitor de código em foco.
- **T06-AC02** Código de barras de apresentação BULK ativa com conteúdo abre o item com a quantidade 1 e a equivalência calculada.
- **T06-AC03** Mudar a quantidade atualiza a equivalência no formato “3 caixas × 27 = 81 un = 16.200 g”.
- **T06-AC04** Quantidade vazia, zero ou fracionada impede adicionar e mostra `op.error-qty`.
- **T06-AC05** Apresentação BULK sem conteúdo abre `t06.no-content` e não permite adicionar.
- **T06-AC06** Código não cadastrado mostra `op.message` `data-kind="unknown"`; código com dígito inválido mostra `invalid`; nenhum dos dois adiciona item.
- **T06-AC07** Produto PACKAGE exige quantidade inteira maior que zero em cada embalagem; validade é opcional.
- **T06-AC08** Local de tipo diferente do armazenamento do produto mostra `op.location-warning` e ainda permite adicionar.
- **T06-AC09** O local começa no local padrão do terminal; sem local padrão, nada vem selecionado e adicionar exige escolher.
- **T06-AC10** Valor da compra é opcional; valor fora do formato de reais mostra `op.error-value`.
- **T06-AC11** “Revisar” fica desabilitado sem itens; a revisão lista todos os itens e permite remover.
- **T06-AC12** Uma entrada com vários itens é confirmada com um único PIN (uma chamada `confirm`).
- **T06-AC13** Recusa, falta de conexão e 503 mostram as mensagens da T03; nada é registrado.
- **T06-AC14** O sucesso mostra os itens, quem confirmou e, quando houver embalagens, os códigos JG e “Imprimir N etiquetas”.
- **T06-AC15** Remover um item (`oplist.remove`) tira só aquele item da lista.

## Pendências
OQ-M3-01 (identificação), OQ-M3-02 (unidade exibida), OQ-M3-08 (validade já vencida), OQ-M3-09 (terminal sem local padrão), OQ-M3-11 (etiqueta), OQ-18.
