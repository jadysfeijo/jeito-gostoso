# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões do repositório em semver; a versão de cada tela está no `manifest.json`.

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
