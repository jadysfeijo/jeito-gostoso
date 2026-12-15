# API-STOCK-DESTINATIONS — destinos de retirada

Esta superfície implementa o cadastro administrativo de destinos usados em
retiradas de estoque. O nome é único entre destinos ativos depois de `trim`,
caixa e acentos (`unaccent`). Desativação é lógica; um registro desativado
permanece disponível para reativação quando não houver outro ativo com o mesmo
nome.

## Administração

Todas as rotas exigem um JWT Auth não anônimo cujo usuário seja administrador
segundo `jg_is_admin()`. JWT ausente, inválido ou expirado retorna `401`; um
usuário autenticado sem permissão retorna `403`; entrada inválida retorna `400`;
conflito de nome ativo retorna `409`; falha de dependência retorna `503`. Toda
resposta contém `Cache-Control: no-store`.

| Método | Rota | Corpo | Resposta |
|---|---|---|---|
| GET | `/admin/stock/destinations` | — | `200 {items:[{id,name,active}]}` |
| POST | `/admin/stock/destinations` | `{name}` | `201 {id,entity:"withdrawal_destination"}` |
| PATCH | `/admin/stock/destinations/:id` | `{name}` ou `{active}` | `200 {id,entity,active?}` |

`PATCH` aceita exatamente um campo. `Idempotency-Key` e
`X-Correlation-Id`, quando presentes, precisam ser UUIDs; quando omitidos são
gerados pelo backend. As escritas chamam somente as RPCs
`jg_admin_create_withdrawal_destination`, `jg_admin_edit_withdrawal_destination`
e `jg_admin_set_withdrawal_destination_active`, que são `SECURITY DEFINER`,
auditadas e protegidas por chave de idempotência. A tabela não concede DML a
clientes.

## Terminal

`GET /terminal/stock/destinations` exige uma sessão anônima de terminal ativa,
com vínculo de sessão vigente e terminal não revogado. Responde `200` com
`{items:[{id,name}]}` e lista somente destinos ativos, em ordem por nome e UUID.
JWT/sessão inválida ou expirada retorna `401`; terminal válido porém revogado
ou inativo retorna `403`; indisponibilidade retorna `503`. A resposta também é
`no-store`. A leitura é feita pela RPC protegida
`jg_terminal_list_withdrawal_destinations`; não há leitura direta da tabela.

As RPCs e as rotas são parte da implementação `SECURITY_IMPLEMENTATION_GUARDED`.

## Consultas de saldo no terminal

As três rotas abaixo exigem a mesma sessão anônima de terminal ativa. Todas
respondem `Cache-Control: no-store`, não retornam auditoria e usam somente RPCs
`SECURITY DEFINER` protegidas; sessão ausente/expirada retorna `401`, terminal
inativo ou revogado retorna `403`, entrada inválida `400`, registro inexistente
`404` e indisponibilidade `503`.

| Método | Rota | Resposta |
|---|---|---|
| GET | `/terminal/stock/products/:id` | `200 {product,totalQuantity,locations,lots,packages}` |
| GET | `/terminal/stock/locations/:id?q=nome` | `200 {location,items}` |
| GET | `/terminal/stock/packages/:code` | `200 {code,status,location,quantity,expiryDate,lastMovementAt,product}` |

`totalQuantity` e `quantity` são inteiros na unidade-base. Para produtos
`BULK`, `lots` contém validade opcional e quantidade; para `PACKAGE`,
`packages` contém somente embalagens `in_stock`. A consulta por local agrega
somente itens com saldo positivo e `q` busca pelo nome do produto. A consulta
de embalagem inclui qualquer situação (`in_stock`, `withdrawn`, `discarded` ou
`adjusted_out`) para permitir conferência e reimpressão de etiqueta.
