# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões do repositório em semver; a versão de cada tela está no `manifest.json`.

## [0.26.1] · 2026-12-14 · Módulo 3 aprovado

### Aprovado
- T06, T07, T08, T09, T10, T11, A12, A13 (1.0.0); T04 1.1.0; A09 1.1.0; A10 1.2.0; A11 1.2.0; A02 1.3.0; DS-COMPONENTS 1.3.0; DS-ICONS 1.1.0; fluxos F09 e F10.
- Bloqueios de implementação (`blockedBy`): OQ-18 em todas as telas do terminal; OQ-M3-01 em T06, T07, T08 e T10. As demais OQ-M3 têm recomendação e não bloqueiam.

## [0.26.0] · 2026-12-14 · Módulo 3: estoque e recebimentos (em revisão)

### Adicionado (em revisão)
- **Terminal:** T06 Entrada, T07 Retirada, T08 Transferência, T09 Consultar por local, T10 Descarte e ajuste (gestor) e T11 Etiqueta 60 × 40 mm. Uma operação junta vários itens e é confirmada com um único PIN (reuso de T02 e T03, como na T05): `jg_stock_receipt`, `jg_stock_withdrawal`, `jg_stock_transfer`, `jg_stock_correction`.
- **Painel:** A12 Estoque (saldo por produto e local, situação, lotes e embalagens) e A13 Movimentações (histórico imutável com pedida, aplicada e diferença).
- **DS-COMPONENTS 1.3.0:** Lista de itens da operação (produto, quantidade com equivalência, local, avisos e remover), com seção na página do Design System.
- **DS-ICONS 1.1.0:** ícone `download` (Baixar PDF da etiqueta).
- **Fixtures 2.0.0:** `stock` (lotes, embalagens JG-000115…123, destinos, 14 movimentações com uma divergência), `demo.stock`, apresentação “Galão” sem conteúdo (Óleo de soja) para o estado “sem conteúdo”. Saiu `catalog.products[].stockOnHand`: o saldo passa a ser calculado de lotes e embalagens (Creme de leite continua com 5.400 g).
- **OQ-M3-01…14** em `open-questions.md`, cada uma com tela afetada e recomendação.
- Fluxos F09 e F10.

### Alterado (em revisão)
- **T04 1.1.0:** menu com as novas opções e saldo real por local.
- **A09 1.1.0:** coluna Saldo e filtro “Abaixo do mínimo”. **A10 1.2.0:** card Estoque. **A11 1.2.0:** Destinos de retirada. **A02 1.3.0:** menu Estoque e Movimentações (saem de “Em breve”).
- As referências de A03–A08 foram regeradas só por causa do menu lateral, e a da página do Design System (DS-FOUNDATIONS) por causa da nova seção; essas telas não mudaram. T01–T03 e T05 não mudaram.

## [0.25.1] · 2026-12-10 · OQ-20 resolvida

### Alterado
- **OQ-20 resolvida** (`GET /terminal/employees`): bloqueio removido de T02, T03 e T05.
- **OQ-M2-06** passa a incluir: listar na identificação da T05 também quem tem só `stock_manager` ou `administrator` (o endpoint atual traz só `operator`).

## [0.25.0] · 2026-12-10 · Módulo 2 completo aprovado + ícones para o frontend

### Status
- **Aprovados (10/12/2026):** T01 1.0.1, T02 1.1.0, T04 1.0.0, T05 1.0.0, A07 1.1.0, A08 1.2.0, A09 1.0.1, A11 1.1.0 e o fluxo F08. `blockedBy`: T04 por OQ-18; T05 por OQ-M2-06, OQ-18 e OQ-20.

### Adicionado
- **DS-ICONS:** `design-system/icons/*.svg` (um por ícone), `icons.json` e `LICENSE`, gerados por `npm run build` a partir de `prototypes/js/icons.js` e verificados por `npm run check`. Regras em `design-system/icons.md`.

### Alterado
- **T05** alinhada ao contrato `jg_catalog_link_barcode` (PR #115): preparo + confirmação; recusa neutra; conflito identificado consultando o código depois de `denied`. OQ-M2-06 reduzida à listagem de apresentações no terminal.
- Backlog `automation/backlog/angular-module1-v0.9.0.json`: tarefas do Módulo 2 saem de `awaiting_design`; tarefas de A07, A08, T01, T02 e A09 recebem a nova versão de design; novas tarefas `API-LOCATIONS` e `API-CAT-TERM-PRESENTATIONS`.

## [0.24.0] · 2026-12-10 · Locais de armazenamento e local padrão do terminal (em revisão)

### Adicionado
- **A11 1.1.0** “Categorias, marcas e locais”: lista de **locais de armazenamento** com tipo (seco, refrigerado, congelado), nome único entre ativos, editar, desativar e reativar.
- **A07 1.1.0** e **A08 1.2.0**: **local padrão** do terminal (coluna na lista; campo no cadastro; item editável no detalhe).
- Fixtures 1.10.0: `catalog.locations` e `terminals[].defaultLocationId`.

### Alterado
- **A09 1.0.1**: botão “Categorias, marcas e locais”.
- **T04**: opção do menu renomeada para “Consultar por local de armazenamento” (Módulo 3). OQ-M2-07 decidida.

## [0.23.0] · 2026-12-10 · T04: menu inicial e busca por nome (em revisão)

### Alterado
- **T04** (em revisão): tela inicial vira menu (Buscar produto; Ver o que tem em um local e Retirar do estoque “Em breve”). Busca única por **nome ou código**: lista enquanto digita (`/terminal/catalog/search`), código por Enter, leitor USB ou câmera (`/lookup`). Novo “produto pelo nome” com embalagens e saldo (Módulo 3). Pendência **OQ-M2-07** (locais).
- Protótipo: atalho **“Ir para”** na barra da visão Terminal (T01, T04, T05, T02).

## [0.22.0] · 2026-12-10 · Módulo 2: terminal (T04, T05) em revisão

### Adicionado
- **T04 Consultar produto 1.0.0** (em revisão): tela inicial do terminal ativado; câmera, leitor USB e digitação; resultado com produto, apresentação, conteúdo ou equivalência e armazenamento; “Código não cadastrado — chame o gestor”. Contrato `GET /terminal/catalog/lookup` existente.
- **T05 Vincular código novo 1.0.0** (em revisão): produto → apresentação → revisão → T02/T03 em modo vínculo → vinculado, recusado ou conflito. Pendência **OQ-M2-06**.
- Fluxo **F08**, fixtures 1.9.0 (`demo.terminalLookup`, `demo.linkOperation`), simulações `lookupDown` e `linkConflict`, ícone `link`.

### Alterado
- **F07** aprovado (10/12/2026).
- **T01 1.0.1** (em revisão): “Começar a usar” leva à T04. **T02 1.1.0** (em revisão): Voltar e modo vínculo. T03 inalterada na conferência (o modo vínculo é parte da T05).

## [0.21.0] · 2026-12-10 · A10 1.1.0 e A11 1.0.1 aprovadas

### Status
- **A10 Produto 1.1.0** e **A11 Categorias e marcas 1.0.1** → **aprovadas** (10/12/2026). Sem `blockedBy`: OQ-M2-01 a OQ-M2-05 decididas.
- F07 continua em revisão (fluxo).

## [0.20.0] · 2026-12-10 · OQ-M2-05: troca de unidade com fator de conversão (em revisão)

### Alterado
- **A10 1.1.0** (em revisão): trocar a unidade-base sem estoque é direto; com estoque, pede fator inteiro, mostra a prévia (saldo, mínimo, conteúdos) e recusa frações. Estados `unit-conversion`, `unit-conversion-fraction`, `unit-change-free`; critério A10-AC21. Sem `blockedBy`.
- Fixtures 1.8.0: `stockOnHand` fictício nos produtos (demonstração; o estoque é do Módulo 3).

## [0.19.0] · 2026-12-10 · OQ-M2-03 e OQ-M2-04 revistas (em revisão)

### Alterado
- **A10 1.1.0** (em revisão): a descrição da apresentação volta (OQ-M2-04 revista); desativar apresentação não altera coletivas nem códigos já registrados (coletivas de unitária inativa aparecem em `pres.orphans`); reativação recusada se um código antigo já pertencer a outra apresentação ativa. `blockedBy`: só OQ-M2-05. Fixtures 1.7.0 com `description`.
- **A11 1.0.1** (em revisão): confirmação de desativação diz que os cadastros existentes continuam como estão; sem `blockedBy`.
- `open-questions.md`: OQ-M2-03 decidida; OQ-M2-04 revista.

## [0.18.0] · 2026-12-09 · A10 1.1.0: decisões OQ-M2-01, 02, 03 (produto) e 04 (em revisão)

### Alterado
- **A10 1.1.0:** unidade-base editável (identificação travada), reativação de produto e apresentação, apresentação sem descrição com nome gerado (“Vale Bom · 200 g”, “Embalagem com 27”) e recusa de apresentação repetida. Nova pendência **OQ-M2-05** (efeitos da troca de unidade). `blockedBy` do A10: OQ-M2-03 e OQ-M2-05. Fixtures 1.6.0 sem `description`.
- **A10 1.1.0** (em revisão): desativar o produto desativa em cascata as apresentações (unitárias e coletivas) e os códigos delas. A confirmação mostra as quantidades (`prod-detail.cascade`). Novo critério A10-AC17.
- `open-questions.md`: decisão de produto registrada; OQ-M2-03 fica parcialmente decidida.

## [0.17.0] · 2026-12-09 · Módulo 2 admin aprovado

### Status
- **A09 Produtos 1.0.0**, **A10 Produto 1.0.0**, **A11 Categorias e marcas 1.0.0**, **DS-COMPONENTS 1.2.0** (Leitor de código) e **A02 1.2.0** (menu Produtos) → **aprovados**.
- `blockedBy`: A10 por OQ-M2-01 a OQ-M2-04; A11 por OQ-M2-03.
- F07 continua em revisão (fluxo).

## [0.16.0] · 2026-12-09 · Módulo 2: catálogo no admin (em revisão)

### Adicionado
- **A09 Produtos: listagem 1.0.0**, **A10 Produto: cadastro, detalhe, apresentações e códigos 1.0.0** e **A11 Categorias e marcas 1.0.0** (em revisão), seguindo `docs/modules/module2-catalog-decisions.md`.
- Componente **Leitor de código** (DS-COMPONENTS 1.2.0, em revisão): leitor USB, câmera e digitação, tipo detectado e dígito verificador. Seção nova na página do Design System.
- Catálogo fictício em `fixtures.json → catalog` (fixtures 1.5.0; códigos GS1 2xx de circulação restrita), ações `JG` do Módulo 2, testids `prod-list.*`, `prod-form.*`, `prod-detail.*`, `pres.*`, `code.*`, `code-reader.*`, `cat-refs.*`, fluxo F07 e pendências OQ-M2-01 a OQ-M2-04.
- `planned`: T04 e T05 (segunda revisão do Módulo 2).

### Alterado
- **A02 1.2.0** (em revisão): “Produtos” sai de “Em breve” e entra no menu. As referências de A02–A08 e da página do Design System foram regeradas só por causa do menu lateral e da nova seção; essas telas não mudaram.
- `manifest.schema.json`: `blockedBy` aceita ids `OQ-M2-xx`.

### Inalterado
- A01, A03–A08 e T01–T03 (aprovados).

## [0.15.0] · 2026-12-07 · T03 aprovada

### Status
- **T03 Terminal: confirmação de operação por PIN 1.0.0** → **aprovada**. Implementação bloqueada por **OQ-18**, **OQ-19**, **OQ-20** e **OQ-21** (`blockedBy`).

## [0.14.0] · 2026-12-07 · T03 Confirmação por PIN (em revisão)

### Adicionado
- **T03 Terminal: confirmação de operação por PIN 1.0.0** (em revisão): operação e funcionário em destaque, PIN de 4 dígitos em pontos, teclado na tela e físico, confirmando, recusado (`denied`), indisponível (503), sem conexão e operação confirmada.
- `js/screen-t03.js`, estados `t03:<estado>`, simulação `confirmDown`, testids `t03.*`, operação fictícia em `fixtures.json → demo.terminalOperation`, 24 referências.
- Pendência **OQ-22** (granularidade da recusa `denied`).

### Removido
- Placeholder provisório da T03 (`term.t03-placeholder`, `term.back-to-t02`).

### Inalterado
- A01–A08, T01 e T02 (aprovados). Contrato `POST terminal/operations/confirm` sem alteração.

## [0.13.0] · 2026-12-07 · T02 aprovada

### Status
- **T02 Terminal: identificação do funcionário 1.0.0** → **aprovada**. Implementação bloqueada por **OQ-18** e **OQ-20** (`blockedBy`).

## [0.12.0] · 2026-12-07 · T02 Identificação (em revisão)

### Adicionado
- **T02 Terminal: identificação do funcionário 1.0.0** (em revisão): grade de funcionários ativos com perfil Operador, busca (a partir de 7 pessoas), seleção com ✓ e barra “Vai operar”, aviso para quem não tem PIN, carregando, erro, sem conexão, nenhum disponível e busca sem resultado.
- `js/screen-t02.js`, estados `t02:<estado>`, simulações `loadingList`, `listError` e `noEmployees`, testids `t02.*`, 27 referências (desktop, tablet e mobile).
- Pendências **OQ-20** (lista de funcionários para o terminal) e **OQ-21** (preparo e catálogo de operações).

### Inalterado
- A01–A08 e T01 (aprovados).

## [0.11.0] · 2026-12-07 · T01 aprovada

### Status
- **T01 Terminal: ativação do dispositivo 1.0.0** → **aprovada**. Implementação bloqueada até a **OQ-18** (mecanismo de ativação no backend); campo `blockedBy` no manifesto.

## [0.10.0] · 2026-12-07 · T01 Ativação do terminal (em revisão)

### Adicionado
- **T01 Terminal: ativação do dispositivo 1.0.0** (em revisão): início, leitura do QR Code (aguardando permissão, lendo, câmera indisponível, permissão negada), digitação do código com contador e validação, ativando, erros (não reconhecido, expirado, sem conexão, 503) e ativado → T02.
- Nova visão `#terminal` no protótipo (`js/terminal-core.js`, `styles/terminal-app.css`), seletor “Simular” próprio, ação `t01:<estado>`, testids `term.*`/`t01.*`, códigos fictícios em `fixtures.json → demo.terminalActivation`.
- 45 referências em `screens/T01/` (desktop, tablet e mobile).
- Pendências **OQ-18** (mecanismo de ativação inexistente no backend, bloqueante) e **OQ-19** (backend exige PIN de 6 dígitos; decisão é 4).

### Inalterado
- Status e versões de A01–A08, DS-FOUNDATIONS e DS-COMPONENTS.

## [0.9.0] · 2026-12-06 · A01 aprovada

### Status
- **A01 Login administrativo e recuperação de senha 1.0.0** → **aprovada**. Fluxo **F01** aprovado.
- Todo o painel administrativo do Módulo 1 (A01–A08) está aprovado. Faltam as telas do terminal (T01–T03).
- Pendências OQ-14 a OQ-17 seguem abertas e devem virar tarefas de alinhamento, não suposições.

## [0.8.0] · 2026-12-06 · A01 Login (em revisão)

### Adicionado
- **A01 Login administrativo e recuperação de senha 1.0.0** (em revisão): login, validação, mostrar/ocultar senha, autenticando, sucesso, credenciais incorretas, acesso negado (403), falha de conexão, verificação indisponível (503), retorno após sessão expirada, saída; recuperação por e-mail com confirmação neutra, nova senha, senhas divergentes, link inválido ou expirado e senha alterada.
- Comportamento baseado nos contratos existentes: Supabase Auth no cliente + `GET admin/me` (200/401/403/503). Nenhum endpoint novo.
- Proteção de rotas com retorno ao destino; sair, sessão expirada e “Sair e entrar com outra conta” agora levam ao login no protótipo, como já previa a spec de A02 (sem mudança visual em telas aprovadas).
- 41 referências novas em `screens/A01/` (desktop, mobile e o login padrão em tablet), estados `loggedOut` e `authDown` no simulador, ação `auth:<estado>`, testids `auth.*`, pendências OQ-14 a OQ-17.

## [0.7.0] · 2026-12-06 · A08 v1.1.0 aprovada

### Status
- **A08 Terminal: cadastro, detalhe e revogação 1.1.0** (ativação por QR Code + digitação) → **aprovada**. Todo o lado admin do Módulo 1 (A02–A08) está aprovado.
- F04 segue em revisão até a ativação no dispositivo (T01).

## [0.6.0] · 2026-12-06 · Decisões de produto aplicadas

Fonte: `specifications/open-questions.md`, seção “Decisões de produto aprovadas (06/12/2026)”.

### Alterado
- **A06 PIN 2.0.0** (aprovado): exatamente 4 dígitos numéricos (OQ-06). Campos com `maxlength=4`, mensagem “O PIN precisa ter 4 números.”, novo critério A06-AC07.
- **A04 1.0.1**: cadastro só com nome, sem novos campos (OQ-03).
- **A08 1.1.0 → em revisão**: ativação por **QR Code** junto da digitação manual (PR-01). QR gerado localmente (biblioteca `qrcode-generator`, MIT, em `prototypes/vendor/`) com o mesmo código; some junto com ele. Terminal não pode ser renomeado (OQ-11). Novos critérios A08-AC07 a AC09 e testid `trm-detail.qr`.
- DS-FOUNDATIONS 1.2.1: identidade própria confirmada (OQ-12). DS-COMPONENTS 1.1.1 e T-COMPONENTS 0.1.1: teclado do terminal com 4 dígitos fixos.
- Planejados: A01 com recuperação de senha por e-mail (OQ-13); T01 com leitura de QR e digitação.

## [0.5.0] · 2026-12-06 · Etapa 2: Terminais (admin) aprovada

### Status
- A07 Terminais: listagem 1.0.0 e A08 Terminal: cadastro, detalhe e revogação 1.0.0 → **aprovados**.
- F04 continua em revisão: falta a ativação no dispositivo (T01).
- Pendências técnicas OQ-07 a OQ-11 seguem abertas e devem virar tarefas de alinhamento, não suposições.

## [0.4.0] · 2026-12-04

### Adicionado
- Estrutura versionável: `manifest.json` + JSON Schema, `design-system/tokens.json` (DTCG), `specifications/fixtures.json`, specs por tela com critérios de aceite, catálogo de `data-testid`, pendências técnicas (OQ-01…OQ-13).
- Protótipo dividido em arquivos (`styles/`, `js/`), fontes locais (OFL), modo captura `?embed=1`, parâmetros de URL e API `window.JG`.
- Ferramentas: `build` (tokens e fixtures), `serve`, `capture` (88 referências desktop/mobile + `screens.lock.json`), `validate`, `check`.
- Workflow de CI `design-check.yml`.
- Referências de `screens/` geradas dentro da imagem de CI `mcr.microsoft.com/playwright:v1.63.0-noble` (Chromium 153). É a base oficial; regerar sempre nesse ambiente.

### Status
- A07 Terminais: listagem 1.0.0 e A08 Terminal: cadastro/detalhe 1.0.0 → **em revisão**.

## [0.3.0] · 2026-12-04 · Etapa 2: Funcionários aprovada

### Adicionado
- A03 Listagem, A04 Cadastro e detalhe, A05 Permissões, A06 PIN (fluxos F02, F03) → **aprovados**.
- Estados simulados: falha ao salvar, erro ao carregar, sem permissão.

## [0.2.0] · 2026-12-04 · Etapa 1 aprovada com ajustes

### Alterado
- A02 Painel 1.1.0: removida a seção “Próximos módulos”; o contador de pendências passa a somar **ocorrências** (ex.: 3 + 1 + 1 = 5); região reservada para indicadores futuros; cards alinhados pelo topo; breakpoints por largura de conteúdo.

### Status
- DS-FOUNDATIONS, DS-COMPONENTS, A02 → **aprovados**.

## [0.1.0] · 2026-12-04 · Etapa 1 (proposta)

- Identidade visual, paleta, tipografia, componentes, shell administrativo e painel.
