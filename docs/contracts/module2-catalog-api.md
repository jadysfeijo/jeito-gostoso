# API-CAT-ADMIN-REFS — referências administrativas do catálogo

Contrato HTTP da API administrativa de categorias, marcas e locais. As rotas não têm
prefixo global.

## Locais de armazenamento e local padrão do terminal

`GET /admin/catalog/locations` retorna `{items}` com `id`, `name`,
`storageType`, `active` e `terminalCount`. `POST` recebe `{name,
storageType}`; `PATCH /admin/catalog/locations/:id` aceita `{name,
storageType}` ou `{active}`. Os tipos são `dry`, `refrigerated` e `frozen`.
O nome é único entre os registros ativos após trim, caixa e acentos;
desativar é lógico e nunca remove o registro.

`POST /admin/terminals` aceita opcionalmente `defaultLocationId` e
`PATCH /admin/terminals/:id` aceita `defaultLocationId`, inclusive `null`.
Um vínculo novo só aceita local ativo. Desativar um local não altera os
terminais que já o usam. As escritas são feitas pelas RPCs transacionais
`jg_admin_*`; clientes não recebem DML direto nas tabelas.

## Autorização e respostas comuns

Todas as rotas exigem `Authorization: Bearer <JWT>` de uma identidade Auth
não anônima que seja administradora segundo `jg_is_admin()` no banco. JWT
ausente, inválido ou expirado retorna `401`; identidade válida sem permissão
retorna `403`. Falha do Auth ou do banco retorna `503`, sem expor detalhes do
banco, tokens ou segredos. Toda resposta destas rotas inclui
`Cache-Control: no-store`.

Nomes são strings não vazias, aparadas nas extremidades e com no máximo 120
caracteres. A unicidade é aplicada entre registros ativos sem diferenciar
caixa ou acentos. Nome duplicado ativo retorna `409`; nome ou UUID inválido,
corpo sem o formato previsto e identificador de mutação inválido retornam
`400`.

`Idempotency-Key` e `X-Correlation-Id`, quando enviados, devem ser UUIDs. Se
omitidos, são gerados pelo servidor. As escritas chamam somente as RPCs
`jg_admin_*`, que verificam o administrador, aplicam a mutação lógica e
registram auditoria. Nenhuma rota apaga dados.

## Categorias e marcas

| Método | Rota | Resposta |
|---|---|---|
| GET | `/admin/catalog/categories` | `200 {"items":[{"id","name","active"}]}` |
| POST | `/admin/catalog/categories` | `201 {"id","entity":"category"}` |
| PATCH | `/admin/catalog/categories/:id` | `200 {"id","entity":"category"}` |
| GET | `/admin/catalog/brands` | `200 {"items":[{"id","name","active"}]}` |
| POST | `/admin/catalog/brands` | `201 {"id","entity":"brand"}` |
| PATCH | `/admin/catalog/brands/:id` | `200 {"id","entity":"brand"}` |

As listagens incluem ativos e inativos, ordenados por nome e depois UUID.

`POST` recebe `{ "name": string }`. `PATCH` recebe exatamente um dos campos
`{ "name": string }` ou `{ "active": boolean }`; portanto a ativação e a
desativação são feitas por `PATCH /:id` com `{ "active": true|false }`.

Uma tentativa de reutilizar `Idempotency-Key` com outra operação ou payload
retorna `409`. Registros desativados permanecem na base e podem ser
reativados, desde que não exista outro registro ativo com o mesmo nome.

## Produtos

As rotas de produto têm o mesmo requisito de administrador, respostas de erro e
`Cache-Control: no-store` descritos acima. Os nomes têm no máximo 160
caracteres; `baseUnit` é `g|ml|un`, `controlMode` é `bulk|package`,
`storageType` é `dry|refrigerated|frozen`, `categoryId` é um UUID ou `null` e
`minStock` é um inteiro não negativo ou `null`. A API usa camelCase no JSON.

| Método | Rota | Resposta |
|---|---|---|
| GET | `/admin/catalog/products` | `200 {"items":[ProductSummary]}` |
| GET | `/admin/catalog/products/:id` | `200 ProductDetail` |
| POST | `/admin/catalog/products` | `201 {"id","entity":"product"}` |
| PATCH | `/admin/catalog/products/:id` | `200 {"id","entity":"product"[,"active"]}` |

`GET /products` aceita `search`, `categoryId`, `controlMode`, `storageType` e
`active=true|false`. Sem `active`, ativos e inativos são retornados. O filtro
`belowMinimum` é reservado para o Módulo 3 e, nesta versão, retorna `400` em
vez de inventar um saldo: o estoque ainda não faz parte do modelo do Módulo 2.

`ProductSummary` contém `id`, `name`, `categoryId`, `categoryName`, `baseUnit`,
`controlMode`, `storageType`, `minStock` e `active`. O detalhe contém os mesmos
campos e `presentations`; cada apresentação inclui seus campos de conversão,
`conversionLockedAt`, `brandName`, `active` e `codes` com `id`, `code`,
`symbology` e `active`.

`POST` recebe `name`, `categoryId`, `baseUnit`, `controlMode`, `storageType` e
`minStock` (categoria e estoque mínimo podem ser nulos). `PATCH` aceita um ou
mais desses campos; `{ "active": true|false }` é a operação exclusiva de
reativação/desativação. `Idempotency-Key` e `X-Correlation-Id` seguem as regras
comuns. Produto não é apagado.

Depois que qualquer apresentação do produto tiver `conversionLockedAt`, uma
alteração de `baseUnit` ou `controlMode` retorna `409`; os demais campos do
produto continuam editáveis.

## Apresentações e códigos

As rotas abaixo exigem o mesmo administrador, `Cache-Control: no-store`,
idempotência e auditoria descritos nas seções anteriores. O cadastro de uma
apresentação nunca exige código de barras.

| Método | Rota | Resposta |
|---|---|---|
| POST | `/admin/catalog/presentations` | `201 {id,entity:"presentation",hasBarcode,baseQuantity}` |
| PATCH | `/admin/catalog/presentations/:id` | `200 {id,entity:"presentation",hasBarcode,baseQuantity[,active]}` |
| POST | `/admin/catalog/presentations/:id/barcodes` | `201 {id,entity:"barcode",code,symbology,active}` |
| PATCH | `/admin/catalog/barcodes/:id` | `200 {id,entity:"barcode",code,symbology}` or `{id,entity:"barcode",active}` |
| GET | `/admin/catalog/barcodes/:code` | `200 {code,symbology,active,product,presentation}` |

Uma apresentação unitária recebe `productId`, `description`, `kind: "unit"`,
`brandId` opcional e `defaultContent` opcional. Uma coletiva recebe
`kind: "pack"`, `containedPresentationId` e `containedQuantity` (inteiro
maior ou igual a 2); ela não recebe `defaultContent`. `PATCH {active}` é a
operação exclusiva de ativação/desativação. Os campos de conversão são
recusados pela RPC após `conversionLockedAt`.

`hasBarcode` indica a existência de ao menos um código ativo. `baseQuantity` é
a quantidade inteira equivalente na unidade-base: o conteúdo padrão da
unitária, ou esse conteúdo multiplicado pela quantidade contida na coletiva.
Quando a conversão não pode ser calculada, o valor é `null`.

Código ativo é único globalmente. Uma tentativa de vinculá-lo a outra
apresentação retorna `409` com `current.productId`, `current.productName`,
`current.presentationId` e `current.presentationDescription`. O tipo `other`
aceita qualquer sequência não vazia; `ean8`, `ean13`, `upca` e `gtin14` têm o
dígito verificador validado pela RPC. `GET /barcodes/:code` retorna o produto e
a apresentação atualmente vinculados, para conferência antes de um vínculo;
código desconhecido retorna `404`.

`PATCH /admin/catalog/barcodes/:id {active:false|true}` desativa ou reativa o
código sem apagá-lo; editar código/simbologia usa os dois campos juntos.

## Consulta do terminal — v0.15.0

Este é o contrato de leitura consumido pelo Módulo 3. As rotas exigem uma
sessão de terminal anônima ativa. Não retornam auditoria, usuário responsável,
datas de cadastro ou qualquer outro metadado administrativo. Todas as
respostas incluem `Cache-Control: no-store`.

| Método | Rota | Resposta |
|---|---|---|
| GET | `/terminal/catalog/lookup?code={code}` | `200 LookupResult` |
| GET | `/terminal/catalog/search?q={query}` | `200 {"items":[ProductSelection]}` |
| GET | `/terminal/catalog/products/:productId/presentations` | `200 {"items":[TerminalPresentation]}` |

The equivalent query form `/terminal/catalog/presentations?productId={productId}`
is accepted for clients that do not use nested resource routes.

`LookupResult` é `{ "status": "not_found" }` quando o código não existe ou
quando o código, a apresentação ou o produto está inativo. Quando encontrado,
é:

```json
{
  "status": "found",
  "product": {
    "id": "uuid", "name": "string", "baseUnit": "g|ml|un",
    "controlMode": "bulk|package", "storageType": "dry|refrigerated|frozen"
  },
  "presentation": {
    "id": "uuid", "kind": "unit|pack", "description": "string",
    "brand": "string|null", "defaultContent": "integer|null",
    "containedQuantity": "integer|null", "baseQuantity": "integer|null"
  }
}
```

`baseQuantity` é o conteúdo padrão da apresentação unitária ou, para uma
apresentação coletiva, o conteúdo padrão da unitária multiplicado por
`containedQuantity`; permanece `null` quando essa conversão não pode ser
calculada. `brand` é o nome da marca ativa, ou `null`.

`ProductSelection` contém somente `id`, `name`, `baseUnit`, `controlMode` e
`storageType`. A busca é textual, sem diferenciar caixa ou acentos: cada palavra
digitada precisa aparecer no nome, em qualquer ordem ("leite 2ded" encontra
"Leite Integral 2ded…"). Considera somente produtos ativos e ordena por nome e UUID.

`TerminalPresentation` contém somente `id`, `kind`, `description`, `brand`,
`defaultContent`, `containedQuantity`, `baseQuantity` e `barcodeCount`. A rota
considera somente o produto e as apresentações ativos; `barcodeCount` conta
apenas códigos ativos. Não expõe datas, versões, IDs de usuário/terminal ou
outros metadados administrativos. A ordem é unitárias primeiro, depois
coletivas, por descrição e UUID.

`GET /terminal/employees` mantém a lista de operadores. Para a identificação do
vínculo, `GET /terminal/employees?purpose=catalog_link_barcode` inclui também
funcionários ativos com papel `stock_manager` ou `administrator` (inclusive os
que acumulam papéis), retornando os mesmos campos `id`, `displayName` e
`hasPin`. A seleção não autoriza a operação; a autorização continua no PIN.

No Módulo 3 (OQ-M3-01), `GET /terminal/employees?purpose=stock` lista os
funcionários ativos com papel `operator`, `stock_manager` ou `administrator`,
uma vez cada, com os mesmos campos. Funcionários sem papel não aparecem. É a
lista usada pelas telas de entrada, retirada, transferência e descarte/ajuste;
`purpose` desconhecido retorna `400`.

Para uma apresentação coletiva, `LookupResult.presentation` inclui ainda
`containedPresentation: {"name": string, "content": integer|null}` quando a
unitária contida está ativa. Esse campo é opcional e não altera o contrato das
apresentações unitárias.

Código ausente, vazio ou consulta `q` ausente/vazia retorna `400`. Token
ausente, inválido, expirado ou sem sessão de terminal válida retorna `401`;
terminal revogado retorna `403`; falhas de dependência retornam `503` sem
detalhes internos.
