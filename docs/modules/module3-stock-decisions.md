# Módulo 3 — Estoque e recebimentos: decisões de refinamento

Refinamento de 11–12/12/2026. Fonte das regras do Módulo 3 para as tarefas em `automation/backlog/angular-module1-v0.9.0.json`. As tarefas não inventam regras fora daqui; dúvidas novas viram `OQ-M3-xx` em `design/specifications/open-questions.md`.

Base já existente (Módulo 2): catálogo (`products`, `product_presentations`, `presentation_barcodes`), locais (`storage_locations`), local padrão do terminal, biblioteca de unidades (`backend/src/catalog/units.ts`), operações de terminal com PIN (`operation_requests`), deploy automático de `backend/sql/` em homologação (`docs/backend/sql-deploy.md`).

## Regras de negócio

| ID | Regra |
|---|---|
| M3-R01 | Saldo sempre em **inteiro na unidade-base** do produto (g, ml, un), por produto e por local. O saldo **nunca fica negativo**. |
| M3-R02 | **BULK** é controlado em **lotes**: produto + local + validade. A validade é **opcional** na entrada; lote sem validade é permitido. Entradas com o mesmo produto, local e validade (ou ambos sem validade) somam no mesmo lote. |
| M3-R03 | Retirada, transferência, descarte e ajuste negativo de BULK consomem os lotes do local automaticamente: **primeiro os que vencem antes** (validade mais antiga), depois os **sem validade** pela ordem de entrada. O funcionário não escolhe lote. |
| M3-R04 | **PACKAGE** é controlado por **embalagem individual**. Cada embalagem recebe na entrada um **código próprio sequencial `JG-000001`** (texto do QR e da etiqueta), com produto, apresentação (opcional), quantidade na unidade-base, local, validade opcional, data de entrada e responsável. Situações: `in_stock`, `withdrawn`, `discarded`, `adjusted_out`. |
| M3-R05 | **Peso variável é sempre PACKAGE**, com etiqueta própria do restaurante. Não há leitura de EAN de balança (prefixo 2). |
| M3-R06 | Entrada de BULK exige apresentação ativa com **código de barras ativo** (M2-R05) e **conteúdo fixo** (unitária com `default_content`, ou coletiva que contém uma unitária com `default_content`). O funcionário informa **quantas unidades/caixas**; o sistema converte com a biblioteca de unidades. Apresentação BULK sem conteúdo não pode receber entrada (orientar a cadastrar o conteúdo ou mudar para PACKAGE). |
| M3-R07 | Entrada de PACKAGE: para cada embalagem o funcionário informa a **quantidade** (peso/volume/unidades) — obrigatória — e, opcionalmente, validade. Ao confirmar, o sistema cria as embalagens e oferece a **etiqueta mínima em PDF/página de impressão** (Módulo 6 fará a térmica). |
| M3-R08 | Uma entrada pode ter **vários itens**, de produtos e locais diferentes, e é confirmada com **um único PIN**. Cada item pode ter **valor da compra opcional** (total do item, em centavos). O método de custo é do Módulo 9; a nota fiscal (Módulo 7) preencherá o valor automaticamente. |
| M3-R09 | O local de cada item começa no **local padrão do terminal** e pode ser trocado. Se o produto tiver **conservação recomendada** e o tipo do local (seco/refrigerado/congelado) for diferente dela, mostrar **aviso**, sem bloquear. Produto sem conservação recomendada não gera aviso. |
| M3-R10 | **Retirada** sai sempre por embalagem inteira (sem consumo parcial) e exige um **destino** da lista cadastrada pelo admin (ex.: Cozinha, Produção, Buffet do dia). BULK: ler o código, informar quantas unidades/caixas, escolher o local de onde sai (padrão do terminal). PACKAGE: ler o QR da embalagem. |
| M3-R11 | **Saldo insuficiente não bloqueia a retirada de BULK**: a movimentação registra a **quantidade pedida**, baixa só o que existe (saldo vai a zero, nunca negativo) e grava a **diferença** como divergência, visível no histórico do admin. O mesmo vale para transferência e descarte de BULK (só move/baixa o que existe). |
| M3-R12 | Embalagem PACKAGE que **não está em estoque** (já retirada, descartada ou ajustada) não pode ser retirada, transferida ou descartada de novo: a operação é recusada com a situação e a data da última movimentação. |
| M3-R13 | **Transferência** muda o local sem contar como consumo. BULK preserva a validade dos lotes movidos. PACKAGE muda o local da embalagem. |
| M3-R14 | **Descarte** (com motivo: vencido, estragado, avaria, outro + observação) e **ajuste** (positivo ou negativo, com motivo obrigatório) exigem **PIN de gestor ou administrador**. Ajuste positivo de BULK cria/soma lote (validade opcional); ajuste de PACKAGE só existe como baixa (`adjusted_out`); embalagem que apareceu sem registro entra pela entrada normal. |
| M3-R15 | Entrada, retirada e transferência podem ser confirmadas por qualquer funcionário ativo (operador, gestor ou administrador). |
| M3-R16 | A **primeira movimentação** de uma apresentação preenche `conversion_locked_at` (M2-R09). |
| M3-R17 | Toda movimentação é **imutável**: correções são novas movimentações (ajuste). Cada item guarda quantidade pedida, aplicada e diferença, lotes/embalagens afetados, local de origem/destino, funcionário, terminal, operação e correlação. Replay e confirmações concorrentes não duplicam efeito; falha técnica não deixa efeito parcial. |
| M3-R18 | Contagem completa de estoque (inventário por local) fica fora do Módulo 3 (Módulo 9). |

## Permissões

| Ação | Onde | Quem |
|---|---|---|
| Entrada, retirada, transferência | Terminal, PIN | Funcionário ativo com qualquer papel |
| Descarte e ajuste | Terminal, PIN | `stock_manager` ou `administrator` |
| Consultar saldo e local | Terminal | Qualquer terminal ativo |
| Cadastrar destinos de retirada | Admin | Administrador |
| Ver estoque, abaixo do mínimo e histórico | Admin | Administrador |

**Identificação nas operações de estoque (OQ-M3-01, decidida em 15/12/2026).** As telas T06 (entrada), T07 (retirada), T08 (transferência) e T10 (descarte e ajuste) usam `GET /terminal/employees?purpose=stock`, que lista uma vez cada funcionário ativo com papel `operator`, `stock_manager` ou `administrator`, com `hasPin`. Quem não tem PIN aparece bloqueado na lista. Funcionário ativo sem nenhum papel não aparece e não confirma operações de estoque. A seleção não autoriza nada: a confirmação por PIN decide, e na T10 quem não é gestor ou administrador recebe a mesma recusa neutra da T03.

## Modelo de dados proposto

- `withdrawal_destinations(id, name, active, version, …)` — cadastrados no admin junto de locais (A11).
- `stock_lots(id, product_id, location_id, expiry_date null, quantity bigint ≥ 0, received_at, …)` — unicidade `(product_id, location_id, expiry_date) NULLS NOT DISTINCT` para lotes com saldo; somente BULK.
- `stock_packages(id, code 'JG-000001' único, product_id, presentation_id null, location_id, quantity bigint > 0, expiry_date null, status, received_at, received_by_employee, …)` — somente PACKAGE; sequência no banco.
- `stock_movements(id, kind ['receipt','withdrawal','transfer','discard','adjust_in','adjust_out'], operation_id, employee_id, terminal_id, destination_id null, reason null, note null, correlation_id, created_at)`.
- `stock_movement_items(id, movement_id, product_id, presentation_id null, lot_id null, package_id null, from_location_id null, to_location_id null, unit_count null, requested_quantity, applied_quantity, shortfall_quantity, purchase_value_cents null, expiry_date null)`.

Escrita somente via RPCs transacionais `jg_` chamadas pela confirmação de operação; RLS em todas as tabelas; leitura de saldo pelo terminal só via RPC/API.

## Operações de terminal

Novos tipos em `operation_requests`, com comando versionado e confirmação pelo fluxo de PIN existente: `jg_stock_receipt`, `jg_stock_withdrawal`, `jg_stock_transfer` (qualquer papel) e `jg_stock_correction` (descarte ou ajuste; gestor/admin). O PIN nunca entra no comando.

## Fora do escopo
Fracionamento e transformação (Módulo 4), regras e alertas de validade e conservação (Módulo 5), impressão térmica e layout configurável de etiqueta (Módulo 6), nota fiscal (Módulo 7), inventário, custos e relatórios (Módulo 9).
