# Especificações de design — índice

Fonte funcional: *Briefing de design — Módulo 1*, v1.1 (04/12/2026). Fonte visual: o protótipo em `../prototypes/` e as PNGs em `../screens/`. Quando texto e referência discordarem, **a spec vence** e a divergência deve ser registrada como issue.

| Arquivo | Conteúdo |
|---|---|
| [`design-system/foundations.md`](../design-system/foundations.md) | Identidade, cores, tipografia, espaço, grid, ícones, layout do painel |
| [`design-system/components.md`](../design-system/components.md) | Catálogo de componentes, variantes, estados e seção [Terminal](../design-system/components.md#terminal) |
| [`design-system/responsive.md`](../design-system/responsive.md) | Breakpoints de viewport e de conteúdo, regras por componente |
| [`states.md`](states.md) | Estados simuláveis, parâmetros de URL, API `window.JG` e ações de captura |
| [`testids.md`](testids.md) | Catálogo de `data-testid`: o contrato entre design, implementação e QA |
| [`flows.md`](flows.md) | Fluxos F01–F06, passo a passo com test ids |
| [`open-questions.md`](open-questions.md) | Pendências técnicas e decisões em aberto (não implementar suposições) |
| `A02-…` a `A08-…` | Uma spec por tela (as referências visuais de cada uma ficam em `../screens/<id>/`) |
| [`fixtures.json`](fixtures.json) | Dados fictícios fixos e valores esperados nos testes |
| [`workflow.md`](workflow.md) · [`angular-handoff.md`](angular-handoff.md) | Ciclo de status e versões · guia para a implementação Angular |

## Estrutura de cada spec de tela

Todas seguem a mesma ordem para facilitar a leitura por agentes:

1. **Front matter** (`id`, `version`, `status`, `approved_at`, `route`, `references`). Precisa bater com `manifest.json`; `npm run validate` confere.
2. **Objetivo**
3. **Layout e componentes**: ordem visual, componente do catálogo e `data-testid`.
4. **Campos**: tipo, obrigatoriedade, validação e mensagens exatas.
5. **Ações**: gatilho → resultado, confirmações e feedback.
6. **Estados**: id do estado (o mesmo do manifesto e da referência) e como reproduzi-lo.
7. **Responsividade**
8. **Acessibilidade**
9. **Pendências técnicas**: ligadas a `open-questions.md`.
10. **Critérios de aceite**: ids estáveis `<tela>-AC<nn>`, verificáveis por teste automatizado.

## Convenções

- **Status:** `draft` (rascunho) → `in_review` (em revisão) → `approved` (aprovado). Só `approved` vira tarefa de implementação.
- **Versão por tela (semver):** *major* muda comportamento ou regra; *minor* adiciona estado, campo ou ação; *patch* ajusta texto ou visual sem mudar comportamento.
- **Textos de interface** entre aspas são exatos e devem ser usados literalmente (pt-BR).
- **Marcação “Pendência técnica”** (etiqueta roxa tracejada) e **“Só no protótipo”** existem apenas no protótipo e **não devem ser implementadas**.
