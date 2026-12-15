# DB-STOCK-ENGINE-v0-15-0

O motor de estoque é aplicado por `backend/sql/stock-002-engine.sql`, depois do
schema de estoque. A única superfície pública de execução é
`public.jg_execute_stock_operation`, concedida somente a `service_role`; o
backend só a chama depois de autenticar o terminal, validar o comando e
autorizar o funcionário pelo PIN. As funções `jg_private.stock_*` não têm
permissão de execução para clientes.

Os comandos preparados usam `v: 1` e `kind` igual ao tipo sem o prefixo `jg_`:

- `stock_receipt`: itens BULK usam `presentationId`, `unitCount` e `locationId`,
  com validade opcional. PACKAGE usa `productId`, `presentationId` opcional e
  `packages`, uma entrada por embalagem, com `quantity` obrigatório e validade
  opcional. A confirmação devolve `movementId` e, para PACKAGE, `packageCodes`
  com os códigos `JG-` gerados, que também ficam persistidos no resultado da
  operação para impressão das etiquetas.
- `stock_withdrawal`: BULK usa `unitCount` e `locationId`; PACKAGE usa
  `packageCode`. A divergência é persistida em `shortfall_quantity`.
- `stock_transfer`: usa `toLocationId` e itens BULK com uma única chave entre
  `presentationId`/`productId`, `quantity` na unidade-base e `fromLocationId`,
  ou itens PACKAGE com `packageCode`. Preserva a validade dos lotes, move a
  embalagem inteira, registra divergência quando o saldo é insuficiente e
  recusa origem igual ao destino.
- `stock_correction`: usa `mode` (`discard`, `adjust_in`, `adjust_out`),
  motivo e observação. Requer `stock_manager` ou `administrator`.

Cada confirmação bloqueia a operação, consome a autorização PIN e efetiva
movimento, itens, saldo e auditoria na mesma transação. Lotes são consumidos
por validade ascendente e depois por entrada; embalagens usam `FOR UPDATE` e
são aceitas apenas em `in_stock`. Uma operação já confirmada retorna seu mesmo
id sem reaplicar o efeito.

Limitação deliberada do contrato v0: a impressão de etiquetas e consultas de
estoque permanecem fora deste arquivo, conforme o briefing do Módulo 3.
