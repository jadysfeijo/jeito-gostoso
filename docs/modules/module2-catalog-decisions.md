# Módulo 2 — Produtos e apresentações: decisões de refinamento

Refinamento de 09/12/2026. Este documento é a fonte das regras do Módulo 2 para as tarefas do Módulo 2 em `automation/backlog/angular-module1-v0.9.0.json` (arquivo lido pelo coordenador). As tarefas não devem inventar regras fora daqui; dúvidas novas viram `OQ-M2-xx`.

## Correção ao planejamento original
- O PIN de confirmação tem **4 dígitos** (conforme `SEC-PIN` e `docs/contracts/module1-api-security.md`), e não 6 como no planejamento de 17/11/2026.

## Regras de negócio

| ID | Regra |
|---|---|
| M2-R01 | Quantidades são números **inteiros** na unidade-base do produto: `g`, `ml` ou `un`. Nenhuma operação arredonda; valores que gerariam fração são recusados. Somas usam `bigint`. |
| M2-R02 | Um produto tem uma única unidade-base. Marcas e tamanhos diferentes são **apresentações** do mesmo produto e consolidam no mesmo estoque. |
| M2-R03 | Apenas **dois níveis** de embalagem: apresentação **unitária** e apresentação **coletiva** (caixa, fardo, pacote). A coletiva contém N (inteiro ≥ 2) unidades de **uma** apresentação unitária do mesmo produto. Coletiva não contém coletiva. |
| M2-R04 | A apresentação unitária tem um **conteúdo padrão** opcional na unidade-base (ex.: 200 g). Ele serve só para **pré-preencher** a quantidade nas operações; a quantidade é sempre informada/confirmada pelo funcionário no momento da entrada (Módulo 3). Não existe marcação de "peso variável". Produto com unidade-base `un` tem conteúdo fixo 1 na apresentação unitária. |
| M2-R05 | **O cadastro do produto não exige código** (nem de barras, nem QR). O código passa a ser obrigatório **na entrada do estoque** (Módulo 3): todo item que entra precisa ser rastreável e baixável por leitura, por **código de barras comercial** (`BULK`) ou **QR da etiqueta individual** (`PACKAGE`). Não existe código interno de produto; o QR carrega o id da embalagem gerado na entrada. |
| M2-R06 | Códigos de barras são **opcionais** em qualquer apresentação no cadastro e podem ser vinculados depois (pelo admin ou pelo gestor no terminal). Produto que nunca terá código de fábrica deve ser `PACKAGE`. A exigência de código para dar entrada em item `BULK` é regra do Módulo 3. |
| M2-R07 | Um código de barras pertence a uma única apresentação ativa. Uma apresentação pode ter vários códigos. |
| M2-R08 | O código pode ser lido (câmera ou leitor USB) ou digitado; o sistema não valida nem registra a forma de entrada. O dígito verificador é conferido apenas para códigos marcados como EAN-8, EAN-13, UPC-A ou GTIN-14; o tipo `other` aceita qualquer sequência. |
| M2-R09 | Campos de conversão (conteúdo padrão, quantidade da coletiva, unidade contida) ficam **bloqueados após o primeiro uso** em movimentação (`conversion_locked_at`, preenchido pelo Módulo 3). Para mudar: desativar a apresentação e criar outra. Antes do primeiro uso podem ser editados. |
| M2-R10 | O cadastro pode guardar a **conservação recomendada**: seco, refrigerado ou congelado. O campo é **opcional** (decisão de 2026-12-14): onde cada item fica guardado é escolhido na entrada de estoque, pelo local. Regras de validade e conservação ficam no Módulo 5. Não há campo "exige etiqueta". |
| M2-R11 | Estoque mínimo opcional, inteiro na unidade-base. |
| M2-R12 | Unidade de consumo e fichas técnicas ficam fora do Módulo 2. |
| M2-R13 | Nada é apagado: produtos, apresentações, marcas, categorias e códigos são **desativados**. Toda escrita gera evento em `audit_events` com estado anterior e posterior, responsável e correlação. |

## Permissões

| Ação | Onde | Quem |
|---|---|---|
| Cadastrar/editar/desativar produtos, apresentações, marcas e categorias | Interface administrativa | Administrador (login e-mail/senha) |
| Vincular/desvincular código de barras | Interface administrativa | Administrador |
| Vincular **código novo a apresentação existente** | Terminal, confirmado por PIN | Funcionário com papel `stock_manager` ou `administrator` |
| Consultar produto pelo código | Terminal | Qualquer terminal ativo (sem PIN) |

Operador que lê um código desconhecido vê "Código não cadastrado — chame o gestor". O gestor não ganha acesso à interface administrativa nesta versão.

## Padrões adotados (revisáveis)
- Categorias e marcas são cadastráveis pelo administrador. Marca é opcional (ex.: hortifrúti).
- Nomes de produto, marca e categoria são únicos entre ativos, sem diferenciar caixa e acentos.

## Modelo de dados proposto

- `product_categories(id, name, active, …)`
- `brands(id, name, active, …)`
- `products(id, name, category_id, base_unit ['g','ml','un'], control_mode ['bulk','package'], storage_type ['dry','refrigerated','frozen'], min_stock bigint null, active, version, …)`
- `product_presentations(id, product_id, brand_id null, description, kind ['unit','pack'], default_content bigint null, contained_presentation_id null, contained_quantity int null, conversion_locked_at null, active, version, …)`
- `presentation_barcodes(id, presentation_id, code, symbology ['ean8','ean13','upca','gtin14','other'], active, created_by_user null, created_by_employee null, terminal_id null, …)`

Restrições no banco: unicidade parcial de `code` entre ativos; checks de `kind` × campos de conversão; coletiva aponta para unitária do mesmo produto; RLS em todas as tabelas; escrita somente via RPCs `jg_` transacionais e idempotentes.

## Pendência para o Módulo 3
- **OQ-M3-01**: produtos `PACKAGE` só ficam rastreáveis com embalagem individual e etiqueta (Módulos 4 e 6). Decidir se o Módulo 3 antecipa a criação da embalagem com id e uma etiqueta mínima em PDF com QR, ou se os `PACKAGE` só entram em uso após os Módulos 4 e 6.

## Fora do escopo
Mapeamento fornecedor/NF-e (Módulo 7), leitura de peso dentro do EAN de balança (Módulo 3), etiquetas e QR de embalagem (Módulos 4 e 6), regras de validade (Módulo 5).
