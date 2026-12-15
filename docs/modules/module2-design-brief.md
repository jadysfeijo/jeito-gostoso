# Módulo 2 — Briefing de design (Produtos e apresentações)

Regras completas em `docs/modules/module2-catalog-decisions.md`. Seguir o design system e o workflow de `design/specifications/workflow.md`: cada tela entra no `manifest.json`, com spec, estados, testids, fixtures e critérios `<id>-ACnn`. As tarefas de implementação só abrem com a tela `approved`.

## Conceitos para a interface
- **Produto**: o item consolidado no estoque (ex.: Creme de leite), com unidade-base g, ml ou un.
- **Apresentação unitária**: marca + tamanho (ex.: Marca A 200 g). O conteúdo é opcional e só pré-preenche a quantidade na entrada do estoque.
- **Apresentação coletiva**: caixa/fardo com N unidades de uma unitária (ex.: Caixa com 27).
- **Código não é exigido no cadastro**: só na entrada do estoque (código de barras para BULK, QR da etiqueta gerado na entrada para PACKAGE).
- **Modo de controle**: `BULK` (rastreado pelo código de barras de fábrica) ou `PACKAGE` (rastreado pela etiqueta individual, módulos futuros). A interface deve explicar a diferença em linguagem simples, porque é a escolha mais importante do cadastro.

## Telas

### A09 — Produtos (lista) · admin, desktop prioritário
Busca por nome; filtros por categoria, modo de controle, tipo de armazenamento e situação. Colunas: nome, categoria, unidade-base, modo, armazenamento, nº de apresentações, situação. Ação "Novo produto". Item "Produtos" no menu do shell (A02).
Estados: default, loading, empty, no-results, load-error, no-permission.

### A10 — Produto (cadastro e detalhe) · admin
- Dados: nome, categoria, unidade-base, modo de controle, conservação recomendada opcional (seco/refrigerado/congelado), estoque mínimo opcional.
- Seção **Apresentações**: unitárias e, aninhadas, suas coletivas, com a equivalência calculada (ex.: "Caixa 27 × 200 g = 5.400 g").
- Seção **Códigos** por apresentação: adicionar (campo que aceita leitor USB, câmera e digitação; tipo EAN/GTIN/outro), desativar.
- Códigos são opcionais no cadastro, para qualquer modo. Mostrar um aviso discreto em apresentação BULK sem código: "Sem código de barras — será preciso vincular antes de dar entrada".
- Conversão bloqueada após o primeiro uso: mostrar campos travados e o caminho "desativar e criar nova apresentação".
Estados: novo, novo-inválido, detalhe, detalhe-inativo, código-duplicado (mostrar a qual produto o código já pertence), dígito-verificador-inválido, conversão-bloqueada, confirmação de desativação, salvando, erro.

### A11 — Categorias e marcas · admin
Duas listas simples com cadastro inline, renomear e ativar/desativar. Nome duplicado recusado.

### T04 — Escanear e consultar produto · terminal, celular prioritário
Componente de leitura (câmera + leitor USB + digitação). Resultado: produto, apresentação, marca, conteúdo/equivalência e armazenamento. Código desconhecido: "Código não cadastrado — chame o gestor", com ação "Vincular código (gestor)".
Estados: pronto-para-ler, câmera (pedindo, negada, indisponível, lendo), encontrado, não-encontrado, erro de rede, offline.

### T05 — Vincular código novo · terminal, somente gestor
Fluxo: código lido → buscar produto por nome → escolher a apresentação → revisar → identificar funcionário e confirmar PIN (reusar T02/T03). Recusa genérica quando o funcionário não é gestor ou admin (mesma mensagem única da T03).
Estados: busca, sem-resultados, revisão, confirmando, sucesso, código-já-vinculado-nesse-meio-tempo, recusado, offline.

## Componente novo para o design system
**Leitor de código**: campo com botão de câmera, aceita leitor USB e digitação, mostra o tipo detectado. Será reutilizado nos Módulos 3 a 7.

## Fora deste pacote
Estoque, entradas e saídas (Módulo 3), etiquetas e QR de embalagem (Módulos 4 e 6), validade (Módulo 5), notas fiscais (Módulo 7).
