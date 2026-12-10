# Contrato DB-CAT-RPC-ADMIN

As escritas administrativas do catálogo são as RPCs públicas definidas em
`backend/sql/catalog-003-admin-rpcs.sql`. Todas recebem uma chave UUID de
idempotência e uma correlação UUID, exigem `jg_is_admin()` dentro da própria
transação e retornam `{id, entity[, active]}`. A mesma chave só pode ser
reutilizada com a mesma operação e payload; replay devolve o mesmo resultado.

Há operações de criar, editar e alterar `active` para categoria, marca,
produto e apresentação. Para código de apresentação há criar, editar e
alterar `active`. Desativação é lógica; nenhum registro é apagado. As RPCs
não são concedidas a `anon` nem a `service_role`, e as tabelas continuam sem
grants de DML.

Produtos e apresentações unitárias podem ser criados sem código, em qualquer
`control_mode`. A validação de dígito é aplicada a `ean8`, `ean13`, `upca` e
`gtin14`; `other` exige somente uma sequência não vazia. A unicidade parcial
de códigos ativos e o trigger de apresentação preservam, respectivamente,
duplicidade e a regra de coletiva contendo unidade do mesmo produto.

Se `conversion_locked_at` estiver preenchido, uma edição que altere
`default_content`, `contained_presentation_id` ou `contained_quantity` falha
com `55000`; campos descritivos ainda podem ser corrigidos. Cada mutação
bem-sucedida chama `jg_private.write_audit` na mesma transação, com
`before`, `after`, entidade, id, responsável e correlação.

As evidências executáveis estão em
`backend/integration/catalog-admin-rpc.int.spec.ts`. Elas cobrem autorização,
cadastro sem código, código inválido/duplicado, coletiva de outro produto,
bloqueio de conversão, auditoria, replay e chamadas concorrentes.
