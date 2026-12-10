# API-CAT-ADMIN-REFS — referências administrativas do catálogo

Contrato HTTP da API administrativa de categorias e marcas. As rotas não têm
prefixo global.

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
