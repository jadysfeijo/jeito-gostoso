# Contrato — operação de entrada de estoque v0.15.0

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
