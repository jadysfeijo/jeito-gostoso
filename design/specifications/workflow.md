# Workflow de design → implementação → validação

Este documento é para o coordenador automatizado (GPT + n8n) e para quem mantém o repositório.

## Ciclo de vida de uma tela

```
draft (rascunho) ──► in_review (em revisão) ──► approved (aprovado)
     ▲                                              │
     └──────── nova versão (alteração pedida) ◄─────┘
```

| Status | Significado | O coordenador pode… |
|---|---|---|
| `draft` | Em construção ou não iniciado | Ignorar |
| `in_review` | Pronto para avaliação humana; pode mudar | Ler para contexto. **Não** criar tarefas de implementação |
| `approved` | Aprovado pelo responsável (data em `approvedAt`) | Criar tarefas de implementação e de QA |

- Só uma pessoa aprova; o design nunca se autoaprova. A aprovação é registrada no `manifest.json` (`status`, `approvedAt`), no front matter da spec e no `CHANGELOG.md`, no mesmo commit.
- Uma tela aprovada que precisa mudar ganha **nova versão** e volta para `in_review`. A versão aprovada anterior continua recuperável pela tag git.

## Versionamento

- **Repositório:** `designVersion` (semver) no manifesto e no `package.json`. Tag git `design-vX.Y.Z` a cada pacote entregue.
- **Tela:** `version` no manifesto e na spec. *Major*: muda regra ou comportamento (ex.: confirmação passa a ser obrigatória). *Minor*: novo estado, campo ou ação. *Patch*: texto ou ajuste visual sem efeito no comportamento.
- **Tokens:** `$version` em `tokens.json`. Mudar o valor de um token já usado é *minor*; renomear ou remover é *major*.

## Como o coordenador transforma telas em tarefas

1. Ler `manifest.json` e validar contra `manifest.schema.json`.
2. Para cada item em `screens` com `status == "approved"`, comparar `id@version` com o que já foi implementado (o registro fica do lado da implementação, ex.: `frontend/design-lock.json`, fora de `design/`).
3. Se o item tiver `blockedBy` (ex.: `["OQ-18"]`), abra **primeiro** as tarefas de alinhamento dessas pendências; as de implementação e QA só depois que elas forem resolvidas.
4. Para cada tela nova ou com versão maior:
   - **Tarefa de implementação**: spec (`spec`), componentes citados (`design-system/components.md`), tokens (`design-system/tokens.json` → gerar CSS/SCSS no Angular), referências (`screens/<id>/`).
   - **Tarefa de QA**: critérios de aceite (`<id>-ACnn`) da spec, transformados em testes E2E usando os `data-testid` de `specifications/testids.md` e os dados de `specifications/fixtures.json` (incluindo `expected`).
   - **Tarefas de alinhamento** para cada pendência `OQ-xx` citada na spec e ainda aberta em `specifications/open-questions.md`. A implementação não deve inventar a regra.
5. Cada critério de aceite vira um teste com o mesmo id no nome, para rastrear.
6. Diferença de versão *patch*: tarefa só de ajuste visual ou de texto.

## Validação visual da implementação

- A implementação Angular deve oferecer um modo de testes com os mesmos dados de `specifications/fixtures.json`, por exemplo com um interceptor HTTP mockado.
- O QA abre cada estado listado no manifesto (mesmos `params` e `action`, traduzidos para a navegação real) e captura nos mesmos viewports.
- Comparação recomendada: **estrutural primeiro** (testids, textos, estados, ordem) e **visual depois**, com tolerância. O protótipo e o Angular não serão idênticos pixel a pixel (antialiasing, fontes, pequenas diferenças de layout). Comece com um limite generoso (ex.: 3–5% de pixels) e use as PNGs para revisão humana quando o limite estourar.
- Quando a referência e a spec divergirem, **a spec vence**: abra uma issue no repositório de design.

## Referências em CI

A renderização de fontes muda entre sistemas. Para `npm run check` estável no CI:

1. Use a imagem oficial do Playwright na mesma versão do `package.json` (`mcr.microsoft.com/playwright:v1.63.0-noble`).
2. Regere a base uma vez dentro dela (`npm run capture`) e faça o commit.
3. A partir daí, o workflow `.github/workflows/design-check.yml` (na raiz do repositório, restrito a `design/**`) compara com tolerância de 0,2%.

## Entrega de um pacote (quando uma etapa é aprovada)

1. Atualizar status e versões no manifesto, nas specs e no `CHANGELOG.md`.
2. `npm run build && npm run capture && npm run check`.
3. Commit (só arquivos em `design/`), com a mensagem `design: <etapa> aprovada (vX.Y.Z)`, e tag `design-vX.Y.Z`.
4. O coordenador detecta a tag e roda o passo “Como o coordenador transforma telas em tarefas”.
