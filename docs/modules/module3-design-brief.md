# Módulo 3 — Briefing de design (Estoque e recebimentos)

Regras completas em `docs/modules/module3-stock-decisions.md`. Seguir o design system e `design/specifications/workflow.md`: cada tela nova ou alterada entra no `manifest.json` com spec, estados, testids, fixtures e critérios `<id>-ACnn`. As tarefas de implementação só abrem com a tela `approved`.

## Conceitos para a interface
- **Saldo** é sempre mostrado na unidade do estoque do produto (kg/g, L/ml, un), por local.
- **BULK** (código de barras de fábrica): o funcionário conta **unidades ou caixas**; o sistema converte. Validade é opcional.
- **PACKAGE** (etiqueta própria): cada embalagem tem um código `JG-000123` no QR. Peso variável é sempre PACKAGE.
- **Uma operação, vários itens, um PIN**: o funcionário monta a lista e confirma uma vez (reusar T02/T03).
- **Saldo insuficiente não trava a retirada**: a retirada é registrada, o saldo fica em zero e aparece um aviso de divergência.

## Telas do terminal (celular prioritário)

### T04 — Início e produto (alteração)
Ativar "Consultar por local" e "Retirar do estoque" e incluir "Dar entrada", "Transferir" e "Descarte e ajuste (gestor)". No produto, `Saldo em estoque` passa a mostrar total e por local; para PACKAGE, quantidade de embalagens.

### T06 — Entrada de mercadorias
Lista de itens. Para cada item: ler código (ou buscar pelo nome) → produto/apresentação → **BULK:** quantidade de unidades/caixas com equivalência ("3 caixas × 27 = 81 un"), validade opcional; **PACKAGE:** uma linha por embalagem com quantidade obrigatória e validade opcional → local (padrão do terminal, trocável, aviso de tipo diferente) → valor da compra opcional. Revisar → funcionário + PIN → sucesso com **Imprimir etiquetas** quando houver PACKAGE.
Estados: lista vazia, item BULK sem código/sem conteúdo (orientação), código desconhecido ("chame o gestor"), aviso de tipo de local, revisão, confirmando, sucesso, recusa, offline.

### T07 — Retirada
Escolher destino (lista do admin) → ler itens: BULK com quantidade de unidades/caixas e local de origem; PACKAGE pelo QR (sai a embalagem inteira) → revisar → PIN.
Estados: destino não escolhido, embalagem já fora de estoque (situação e data), **saldo insuficiente** (aviso claro de que a retirada será registrada e o saldo ficará em zero), sucesso, recusa, offline.

### T08 — Transferência
Local de destino → ler itens (BULK com quantidade e local de origem; PACKAGE pelo QR) → revisar → PIN. Mesmo aviso de saldo insuficiente.

### T09 — Consultar por local
Escolher local (começa no local padrão) → itens com saldo: BULK por produto com lotes/validades; PACKAGE por embalagem (código, quantidade, validade). Busca dentro do local.
Estados: local vazio, carregando, erro, offline.

### T10 — Descarte e ajuste (gestor)
Escolher descarte ou ajuste → itens (BULK quantidade + local; PACKAGE pelo QR) → motivo (descarte: vencido, estragado, avaria, outro; ajuste: positivo/negativo com motivo) e observação → PIN de **gestor/admin** (recusa genérica para outros papéis, como T05).

### T11 — Etiqueta mínima (impressão)
Página de impressão do navegador, uma etiqueta por página no tamanho padrão **60 × 40 mm**: nome do produto, quantidade, data de entrada, validade (se houver), local, responsável, código `JG-…` e QR. Impressão em lote após a entrada e reimpressão pela consulta da embalagem.

## Telas do admin (desktop prioritário)

### A11 — Categorias, marcas e locais (alteração)
Nova seção **Destinos de retirada**, igual à de locais (nome, ativar/desativar, nome único entre ativos).

### A12 — Estoque
Lista de produtos com saldo total, estoque mínimo e situação (suficiente, abaixo do mínimo, sem estoque); filtros por categoria, local, armazenamento e "abaixo do mínimo"; detalhe por local, lotes (BULK) e embalagens (PACKAGE).

### A13 — Movimentações
Histórico com filtros por período, tipo, produto, local, funcionário, destino e **"com divergência"**. Detalhe da movimentação: itens, quantidade pedida × aplicada × diferença, lotes/embalagens, terminal, funcionário, valor informado.

### A09/A10 — Produtos (alteração)
A09: filtro "abaixo do mínimo" (hoje reservado). A10: saldo real no lugar da demonstração, com link para A12.

## Componente
**Lista de itens da operação** (linha com produto, quantidade/equivalência, local, remover), reutilizada em T06, T07, T08 e T10.

## Fora deste pacote
Fracionamento (Módulo 4), alertas de validade (Módulo 5), etiqueta térmica configurável (Módulo 6), nota fiscal (Módulo 7), inventário e relatórios (Módulo 9).
