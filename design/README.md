# Jeito Gostoso · Design (Estoque · Módulo 1)

> Pasta `design/` do repositório `jeito-gostoso`. Todos os comandos abaixo rodam **dentro de `design/`** (`cd design`). O CI está em `.github/workflows/design-check.yml`, na raiz, e só roda quando algo em `design/` muda.

Pasta de **design** do sistema de estoque do restaurante Jeito Gostoso: protótipo interativo, design tokens, especificações por tela, referências visuais e dados fictícios fixos.

> **Isto não é a aplicação.** A implementação definitiva (Angular + NestJS + Supabase) fica no restante deste repositório e não importa nada desta pasta. Esta pasta é a fonte de verdade do *comportamento e da aparência* aprovados e pode ser lido por agentes de desenvolvimento e QA sem depender de nenhuma conversa.

## Comece por aqui

| Você é… | Leia |
|---|---|
| Coordenador automatizado | [`manifest.json`](manifest.json) → [`specifications/workflow.md`](specifications/workflow.md) |
| Agente de implementação | [`specifications/`](specifications) + [`design-system/components.md`](design-system/components.md) + [`design-system/tokens.json`](design-system/tokens.json) + [`specifications/angular-handoff.md`](specifications/angular-handoff.md) |
| Agente de QA | Critérios de aceite em cada spec + [`specifications/testids.md`](specifications/testids.md) + [`specifications/flows.md`](specifications/flows.md) + [`screens/`](screens) + [`specifications/fixtures.json`](specifications/fixtures.json) |
| Pessoa revisora | Abra o protótipo (abaixo) |

## Estado atual (v0.24.0 · 10/12/2026)

| ID | Tela | Versão | Status |
|---|---|---|---|
| DS-FOUNDATIONS | Fundamentos (identidade, cores, tipografia, espaço, layout) | 1.2.1 | ✅ aprovado |
| DS-COMPONENTS | Componentes do admin (+ Leitor de código) | 1.2.0 | ✅ aprovado |
| A01 | Login administrativo e recuperação de senha | 1.0.0 | ✅ aprovado |
| A02 | Shell administrativo e Painel (menu Produtos) | 1.2.0 | ✅ aprovado |
| A03 | Funcionários: listagem | 1.0.0 | ✅ aprovado |
| A04 | Funcionário: cadastro e detalhe | 1.0.1 | ✅ aprovado |
| A05 | Permissões | 1.0.0 | ✅ aprovado |
| A06 | PIN (4 dígitos) | 2.0.0 | ✅ aprovado |
| A07 | Terminais: listagem | 1.1.0 | 🔍 em revisão (1.0.0 aprovada; local padrão) |
| A08 | Terminal: cadastro, detalhe e revogação (com QR Code) | 1.2.0 | 🔍 em revisão (1.1.0 aprovada; local padrão) |
| A09 | Produtos: listagem | 1.0.1 | 🔍 em revisão (1.0.0 aprovada; texto do botão) |
| A10 | Produto: cadastro, detalhe, apresentações e códigos | 1.1.0 | ✅ aprovado |
| A11 | Categorias, marcas e locais | 1.1.0 | 🔍 em revisão (1.0.1 aprovada; locais) |
| T-COMPONENTS | Componentes-base do terminal | 0.1.1 | 🔍 em revisão |
| T01 | Terminal: ativação do dispositivo | 1.0.1 | 🔍 em revisão (1.0.0 aprovada; navegação) |
| T02 | Terminal: identificação do funcionário | 1.1.0 | 🔍 em revisão (1.0.0 aprovada; Voltar e modo vínculo) |
| T03 | Terminal: confirmação por PIN | 1.0.0 | ✅ aprovado |
| T04 | Terminal: início e buscar produto (nome ou código) | 1.0.0 | 🔍 em revisão |
| T05 | Terminal: vincular código novo (gestor) | 1.0.0 | 🔍 em revisão |

A fonte de verdade dos status é o `manifest.json`. Esta tabela é só um resumo.

## Rodar o protótipo localmente

Requisitos: Node 20+.

```bash
npm ci                                   # instala playwright, pixelmatch etc. (só para captura e validação)
npm run serve                            # http://localhost:4300/
```

O protótipo também abre direto pelo arquivo `prototypes/index.html`, sem servidor. Ele não tem dependências externas: fontes locais e nenhum CDN.

- `#design-system`: catálogo de fundamentos e componentes.
- `#prototipo`: app administrativo com seletor de viewport e de estados simulados na barra superior.
- `#terminal`: app do terminal (T01–T03), com seletor de viewport e de estados próprios.
- Estado direto por URL, por exemplo `http://localhost:4300/?view=app&page=funcDet&emp=3&action=pin:3`. Lista completa em [`specifications/states.md`](specifications/states.md).

## Gerar as mesmas telas de forma reproduzível

```bash
npx playwright install chromium          # uma vez (pule se o Chromium do Playwright já estiver instalado)
npm run build                            # tokens.json → tokens.css; fixtures.json → fixtures.js
npm run capture                          # gera screens/<tela>/<estado>--<desktop|mobile>.png + screens.lock.json
npm run check                            # confere gerados em dia, manifesto/specs/testids e compara as PNGs
```

- Viewports: desktop 1440×900 e mobile 390×844 (mais tablet 834×1112 no login), `deviceScaleFactor` 1, locale `pt-BR`, fuso `America/Sao_Paulo`.
- O modo captura (`?embed=1`) remove a barra do protótipo e desliga animações e toasts.
- Os dados vêm de `specifications/fixtures.json`. O código de ativação usa semente fixa, então sai sempre igual.
- `capture --check` tolera até 0,2% de pixels diferentes (`--threshold` ajusta). A renderização de fontes varia um pouco entre sistemas operacionais; para CI estável, gere a base de referência no mesmo ambiente do CI (veja [`specifications/workflow.md`](specifications/workflow.md#referências-em-ci)).
- Opções: `--only A03,A04` e `--status approved`.

## Estrutura

```
design/
├── design-system/        Cores, tipografia e componentes
│   ├── tokens.json         design tokens (W3C DTCG), FONTE ÚNICA
│   ├── tokens.flat.json    gerado: tokens resolvidos em mapa plano
│   ├── foundations.md      identidade, cores, tipografia, espaço, ícones, layout do painel
│   ├── components.md       catálogo de componentes (admin + terminal)
│   └── responsive.md       breakpoints de viewport e de conteúdo
├── prototypes/           Código navegável exportado do Claude
│   ├── index.html          entrada (#design-system | #prototipo)
│   ├── styles/             tokens.css (gerado), components.css, app.css…
│   ├── js/                 fixtures.js (gerado), screen-*.js, main.js (modo captura, API window.JG)
│   ├── assets/fonts/       fontes locais (OFL)
│   └── tools/              build, serve, capture, validate
├── screens/              Referências visuais por tela
│   ├── A02/ … A08/         <estado>--desktop.png / <estado>--mobile.png
│   └── screens.lock.json   hash, parâmetros e versão de cada PNG
├── specifications/       Campos, ações, regras e estados
│   ├── A02-painel.md … A08-terminal-cadastro-detalhe.md   uma spec por tela, com critérios de aceite
│   ├── flows.md · states.md · testids.md · open-questions.md
│   ├── fixtures.json       dados fictícios fixos + valores esperados nos testes
│   └── workflow.md · angular-handoff.md
├── manifest.json         Versões e status de aprovação
├── manifest.schema.json  JSON Schema do manifesto
├── package.json          scripts: build, serve, capture, check, validate
├── README.md · CHANGELOG.md
```

## Licenças de terceiros

- Plus Jakarta Sans e JetBrains Mono: SIL Open Font License 1.1 (`prototypes/assets/fonts/OFL-*.txt`).
- Geometria dos ícones baseada no Lucide (ISC). No Angular, use `lucide-angular`.
