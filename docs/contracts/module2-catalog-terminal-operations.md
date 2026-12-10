# Contrato — operação de terminal do catálogo v0.15.0

## `jg_catalog_link_barcode`

`POST /terminal/operations/prepare` aceita o tipo
`jg_catalog_link_barcode` e o comando exato:

```json
{
  "kind": "catalog_link_barcode",
  "v": 1,
  "code": "7890000000000",
  "symbology": "ean13",
  "presentationId": "uuid"
}
```

O preparo persiste o comando no `operation_requests` ligado ao terminal e à
sessão autenticada. O código deve ser novo e a apresentação deve ser
existente e ativa no momento da confirmação; o PIN não é recebido nem
armazenado no comando.

A confirmação segue o fluxo de PIN do Módulo 1. Somente funcionário ativo com
papel `stock_manager` ou `administrator` pode confirmar. PIN incorreto,
funcionário sem o papel, inativo, credencial inválida, sessão inválida ou
operação inválida retornam a mesma resposta neutra `{ "ok": false,
"reason": "denied" }`.

Na confirmação, a RPC transacional bloqueia a operação, revalida a
apresentação e o código, grava o vínculo com funcionário e terminal, grava a
auditoria, consome a autorização de uso único e marca a operação como
`confirmed`. O índice de código ativo e os locks fazem replay e confirmações
concorrentes convergirem sem duplicar. Se outro vínculo ocorreu depois do
preparo, a confirmação é recusada e a operação permanece preparada.
