# Contrato — operações de estoque v0.15.0

## `jg_stock_withdrawal`

`POST /terminal/operations/prepare` aceita uma retirada versionada com destino
obrigatório. O comando é fechado; cada item é exatamente uma das formas abaixo
(sem `productId` no item BULK):

```json
{
  "kind": "stock_withdrawal",
  "v": 1,
  "destinationId": "uuid",
  "items": [
    { "presentationId": "uuid", "unitCount": 4, "locationId": "uuid" },
    { "packageCode": "JG-000001" }
  ]
}
```

O servidor exige que o destino esteja ativo. BULK é baixado por unidade-base,
na ordem FIFO dos lotes do local; quando o saldo é menor que o pedido, baixa o
saldo existente, nunca fica negativo, e grava `requested_quantity`,
`applied_quantity` e `shortfall_quantity` por item. PACKAGE sempre sai inteiro.
Se qualquer embalagem não estiver em `in_stock`, a confirmação inteira é
recusada e nenhuma movimentação, baixa ou item parcial permanece.

Qualquer funcionário ativo com papel `operator`, `stock_manager` ou
`administrator` pode confirmar. A operação preparada é vinculada à sessão e à
chave de idempotência do terminal; locks transacionais fazem replay e
confirmações concorrentes produzirem no máximo um efeito por operação/embalagem.
O resultado usa `{ok:true, operationId, movementId}`. Recusa de destino
inativo, embalagem indisponível ou outra indisponibilidade de estoque usa a
resposta neutra `{ok:false, reason:"unavailable"}` no fluxo de confirmação.

As escritas são feitas somente pela RPC `SECURITY DEFINER`
`public.jg_execute_stock_operation`, concedida apenas a `service_role`, e
seguem `SECURITY_IMPLEMENTATION_GUARDED`.

## `jg_stock_receipt`

`POST /terminal/operations/prepare` aceita `jg_stock_receipt` com o comando
versionado abaixo. O comando é fechado: campos desconhecidos, tipos inválidos,
quantidades não inteiras/positivas e datas fora de `YYYY-MM-DD` são recusados.
O PIN nunca faz parte do comando.

```json
{
  "kind": "stock_receipt",
  "v": 1,
  "items": [
    {
      "presentationId": "uuid",
      "unitCount": 4,
      "locationId": "uuid",
      "expiryDate": "2032-04-05",
      "purchaseValueCents": 12500
    },
    {
      "productId": "uuid",
      "presentationId": "uuid",
      "packages": [
        { "quantity": 350, "expiryDate": "2032-05-06" },
        { "quantity": 475 }
      ],
      "locationId": "uuid",
      "purchaseValueCents": 22000
    }
  ]
}
```

Um item BULK usa `presentationId`, `unitCount` e `locationId`; `expiryDate` e
`purchaseValueCents` são opcionais. O produto é derivado da apresentação
ativa. A entrada exige código de barras ativo e conteúdo fixo, e converte a
quantidade para a unidade-base no servidor.

Um item PACKAGE usa `productId`, `packages` e `locationId`; `presentationId`
e `purchaseValueCents` são opcionais. Cada `packages[].quantity` é obrigatório
e cada embalagem recebe um código sequencial `JG-000001`.

Uma única confirmação pelo fluxo de PIN existente autoriza todos os itens.
Qualquer funcionário ativo com papel `operator`, `stock_manager` ou
`administrator` pode confirmar. PIN inválido, funcionário inelegível,
operação inválida, sessão inválida ou credencial inativa têm a recusa neutra
`{ "ok": false, "reason": "denied" }`.

Em sucesso, a resposta contém `{ok:true, operationId, movementId}` e, quando
houver PACKAGE, `packageCodes` com todos os códigos criados. A movimentação,
seus itens, saldos, auditoria e o resultado da operação são gravados na mesma
transação. O tipo de conservação do local pode divergir do recomendado pelo
produto: isso é aviso de interface, não bloqueio; apresentação, produto,
local, conversão e quantidades são validados no servidor.

O preparo usa chave de idempotência por terminal. A confirmação bloqueia a
operação e usa locks/índices transacionais; replay ou confirmações concorrentes
não criam uma segunda movimentação nem uma segunda embalagem. Falha técnica
faz rollback integral e mantém a operação preparada para nova tentativa.

As escritas só são acessíveis pela RPC `SECURITY DEFINER`
`public.jg_execute_stock_operation`, concedida apenas a `service_role`; as
tabelas de estoque permanecem sem DML para clientes. A implementação segue
`SECURITY_IMPLEMENTATION_GUARDED`.

## `jg_stock_transfer`

`POST /terminal/operations/prepare` aceita uma transferência versionada com um
único destino. O comando é fechado e cada item é exatamente BULK (uma única
chave entre `presentationId` e `productId`, `quantity` inteira positiva e
`fromLocationId`) ou PACKAGE (`packageCode`):

```json
{
  "kind": "stock_transfer",
  "v": 1,
  "toLocationId": "uuid",
  "items": [
    { "presentationId": "uuid", "quantity": 12000, "fromLocationId": "uuid" },
    { "packageCode": "JG-000001" }
  ]
}
```

`quantity` é quantidade na unidade-base. BULK é consumido por validade mais
antiga (depois lotes sem validade, por entrada) e recriado no destino com a
mesma validade. Se o saldo for insuficiente, move somente o existente e grava
`requested_quantity`, `applied_quantity` e `shortfall_quantity`; o saldo nunca
fica negativo. A origem deve ser diferente do destino. PACKAGE muda de local
inteiro; embalagem indisponível ou já localizada no destino recusa a operação
inteira sem efeito parcial. Transferência não é consumo e não grava destino de
retirada.

Qualquer funcionário ativo com papel `operator`, `stock_manager` ou
`administrator` pode confirmar. A confirmação usa o mesmo PIN, sessão,
idempotência e RPC `SECURITY_IMPLEMENTATION_GUARDED` descritos acima.

## `jg_stock_correction`

`POST /terminal/operations/prepare` aceita o comando fechado abaixo. O PIN
nunca faz parte do comando; `note` é opcional. `reason` é obrigatório para
qualquer modo e, no descarte, só pode ser `vencido`, `estragado`, `avaria` ou
`outro`.

```json
{
  "kind": "stock_correction",
  "v": 1,
  "mode": "discard",
  "reason": "avaria",
  "note": "Embalagem danificada no recebimento",
  "items": [
    { "presentationId": "uuid", "unitCount": 2, "locationId": "uuid" },
    { "packageCode": "JG-000001" }
  ]
}
```

Um item BULK usa `presentationId`, `unitCount` e `locationId`; `expiryDate` é
opcional e só tem efeito ao fazer `adjust_in`. BULK positivo cria ou soma o
lote do produto, local e validade. Descarte e `adjust_out` baixam o saldo
existente, registrando pedido, aplicado e diferença. Um item PACKAGE só é
aceito em `discard` ou `adjust_out` e sempre baixa a embalagem inteira,
marcando-a como `discarded` ou `adjusted_out`; `adjust_in` de PACKAGE é
recusado.

Somente funcionário ativo com papel `stock_manager` ou `administrator` pode
confirmar. Operador e demais papéis recebem a mesma resposta neutra
`{ "ok": false, "reason": "denied" }`. A confirmação, os locks, a
autorização de uso único, a movimentação e a auditoria seguem a RPC
`SECURITY_IMPLEMENTATION_GUARDED` descrita acima.
