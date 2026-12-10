---
id: T02
name: Terminal — identificação do funcionário
version: 1.1.0
status: approved
approved_at: 2026-12-10
route: { view: terminal, screen: t02 }
references: screens/T02/
briefing: "§6 T02, F05; T01 aprovado"
---

# T02 · Terminal: identificação do funcionário

> **1.1.0 (aprovada em 10/12/2026):**
> - “Voltar” (`t02.back`) acima do título: retorna à T04 (ou, no modo vínculo, à revisão da T05). A T02 deixa de ser a tela inicial; entra-se por “Conferência de acesso (teste)” na T04.
> - **Modo vínculo** (T05): título “Quem vai autorizar?”, texto “Só gestor de estoque ou administrador pode vincular código. O PIN será pedido na próxima etapa.”, barra “Vai autorizar” e lista com os funcionários ativos com papel Operador, Gestor de estoque ou Administrador. A autorização continua no backend.
> - O resto é igual à 1.0.0 aprovada.

> **Design aprovado em 07/12/2026.** A OQ-20 foi resolvida em 10/12/2026 (`GET /terminal/employees`). A implementação dependia da **OQ-20** (lista de funcionários para o terminal) e da sessão do terminal (**OQ-18**). Abra primeiro as tarefas de alinhamento.

## Objetivo
Tela principal do terminal já ativado: o funcionário escolhe **quem vai operar** com um toque, sem e-mail nem senha, e segue para a operação. **Escolher um nome não autoriza nada.** A autorização só acontece na T03, com o PIN validado pelo backend.

## Contratos existentes (verificados em 07/12/2026)

| Tema | O que existe | Consequência |
|---|---|---|
| Sessão do terminal | Sessão anônima do Supabase + `GET terminal/me` → `{terminalId, sessionId}` | A T02 roda com a sessão do terminal, sem login administrativo |
| Lista de funcionários para o terminal | `GET /terminal/employees` → `{items:[{id,displayName,hasPin}]}`, ativos com papel `operator` (resolvida em 10/12/2026) | **OQ-20.** O design assume uma lista com, por funcionário, só `id`, nome de exibição e “tem PIN” (sim/não) |
| Quem pode autorizar | `terminal-confirmation.service`: exige perfil `operator` e PIN válido | A lista mostra **só funcionários ativos com perfil Operador** |
| Operação a autorizar | `POST terminal/operations/confirm` exige `operationId` de uma operação **já preparada** (`operation_requests.state = 'prepared'`, hoje só `jg_reference_check`), do mesmo terminal e sessão | Não há endpoint que prepare a operação nem catálogo de operações (**OQ-21**). A T02 segue para a T03 com a operação recebida do fluxo que a iniciou |

## Regras
1. **Quem aparece:** funcionários **ativos** com perfil **Operador**, em ordem alfabética (pt-BR). Inativos, quem não tem perfil Operador e administradores sem esse perfil **nunca aparecem** no terminal, nem na busca. A lista não expõe outros dados (e-mail, papéis, status).
2. **Sem PIN:** o funcionário aparece esmaecido (`aria-disabled`), com “Sem PIN”. Um toque mostra o aviso “<nome> ainda não tem PIN” / “Sem PIN não é possível confirmar operações. Fale com o administrador.” e não seleciona ninguém.
3. **Seleção:** um toque seleciona (borda verde, ✓ e “Selecionado”, `aria-pressed="true"`); tocar no mesmo nome desfaz; tocar em outro troca. Só uma pessoa por vez.
4. **Continuar** fica desabilitado até haver seleção. A barra inferior mostra “Vai operar <nome>”.
5. **A seleção não autoriza.** Não grava nada no backend, não abre sessão do funcionário e não fica em armazenamento local. Ao voltar da T03 (cancelada ou concluída), a seleção é desfeita.
6. **Busca:** aparece quando há **mais de 6** funcionários elegíveis. Filtra pelo nome, sem diferenciar acento nem maiúsculas, a cada tecla. A seleção atual continua na barra inferior mesmo que o nome saia do filtro.
7. O terminal **não pede login administrativo** em nenhuma etapa.

## Layout e componentes
| Região | Conteúdo | testid |
|---|---|---|
| Barra superior | “Terminal / <nome do terminal>” e status da conexão (T01) | `term.topbar`, `term.name`, `term.connection` |
| Cabeçalho | “Quem vai operar?” / “Toque no seu nome. O PIN será pedido na próxima etapa.” | `t02.screen` (`data-state`) |
| Busca | Campo de 60px com lupa, placeholder “Buscar pelo nome” e botão limpar (48×48, `aria-label` “Limpar busca”) | `t02.search`, `t02.clear-search` |
| Aviso | Alerta âmbar com cadeado para o caso sem PIN | `t02.notice` (`data-id`) |
| Grade | Cartões de funcionário (`<button>`, mínimo de 132px de altura): avatar de 52px com iniciais, nome em 18px, linha de estado (“Selecionado” / “Sem PIN”) e ✓ no canto quando selecionado | `t02.list`, `t02.employee` (`data-id`, `data-pin`, `aria-pressed`) |
| Barra inferior (fixa) | Esquerda: avatar e “Vai operar <nome>”, ou “Nenhum funcionário selecionado”. Direita: “Continuar →” (primário, 64px) | `t02.selected-bar`, `t02.selected-name`, `t02.continue` |

Componentes: tema e tokens do terminal; o **cartão de funcionário** de T-COMPONENTS (`.emp`), evoluído para `.temp` (ganhou o ✓ e o “Selecionado”); `.tbtn`; `.talert`. Nenhum componente novo fora do terminal.

## Estados
| Estado (referência) | Reproduzir | Comportamento |
|---|---|---|
| `default` | `t02:default` | Grade completa, nenhuma seleção, Continuar desabilitado |
| `selected` | `t02:selected` | Marta Lima selecionada |
| `no-pin-notice` | `t02:no-pin-notice` | Aviso para Juliana Prado (sem PIN) |
| `search` | `t02:search` | Busca “ma” com seleção mantida |
| `search-empty` | `t02:search-empty` | `t02.no-results`: “Ninguém encontrado com “Joana”.” / “Se você não aparece na lista, peça ao administrador para verificar seu cadastro.” + “Limpar busca” |
| `loading` | `t02:loading` | 8 cartões esqueleto; `aria-busy`; sem barra inferior |
| `load-error` | `t02:load-error` | `t02.error` `data-kind="unavailable"`: “Não foi possível carregar os funcionários” / “Tente de novo em instantes. Se continuar, avise o administrador.” + `t02.retry` |
| `offline` | `t02:offline` | `t02.error` `data-kind="network"`: “Sem conexão com o servidor” / “Verifique a internet do dispositivo e tente de novo.”; a barra superior mostra “Sem conexão” |
| `empty` | `t02:empty` | `t02.empty`: “Nenhum funcionário disponível” / “Ainda não há funcionários ativos com perfil Operador para este terminal. Peça ao administrador para cadastrar ou ativar quem vai operar.” |

Referências em `screens/T02/<estado>--{desktop,tablet,mobile}.png`. Na visão Terminal do protótipo, o seletor “Simular” tem: Carregando funcionários, Erro ao carregar funcionários, Nenhum funcionário disponível e Sem conexão.

## Navegação
```
T01 (Ativado) ─ Começar a usar ─► T02 ─ toque no nome ─► selecionado ─ Continuar ─► T03 (PIN)
                                   ▲                                              │
                                   └──────── Cancelar / concluída (seleção desfeita) ┘
Dispositivo já ativado abre direto na T02. Sessão revogada → T01.
```

## Responsividade
| Viewport | Grade | Barra inferior |
|---|---|---|
| Desktop (≥ 1024) | 4 colunas, conteúdo até 1040px | Linha única: pessoa à esquerda, “Continuar” (mínimo de 260px) à direita |
| Tablet (640–1023) | 3 colunas | Linha única |
| Mobile (< 640) | 2 colunas, cartões de 120px | Empilhada: pessoa em cima, “Continuar” com largura total |

Mouse e teclado: os cartões são botões na ordem da grade (Tab percorre; Enter/Espaço seleciona); a busca é o primeiro campo focável; o foco fica no cartão tocado depois de selecionar.

## Acessibilidade
- Cartões com `aria-pressed`; os sem PIN usam `aria-disabled="true"` com `aria-describedby` para “Sem PIN” (continuam focáveis, para quem usa leitor de tela descobrir o motivo).
- A grade é um `role="group"` com rótulo “Funcionários”; a busca tem rótulo acessível; a barra inferior anuncia a seleção (`aria-live="polite"`).
- O aviso de sem PIN e os erros usam `role="alert"`; o carregamento tem `aria-busy` e texto “Carregando funcionários…”.
- O estado nunca depende só da cor: há ✓ + texto “Selecionado” e cadeado + “Sem PIN”.

## Privacidade e segurança
- O terminal recebe só o necessário: id, nome de exibição e “tem PIN”. Nunca hash, PIN, e-mail ou papéis.
- Nada da seleção vai para `localStorage`, `sessionStorage`, IndexedDB ou URL.

## Pendências técnicas
- **OQ-20 (resolvida em 10/12/2026, `GET /terminal/employees`):** endpoint/RPC para o terminal listar os funcionários elegíveis (ativos + Operador + flag de PIN), autenticado pela sessão do terminal.
- **OQ-21:** como a operação a autorizar é escolhida e preparada (`operation_requests` em `prepared`) e qual o catálogo de operações do Módulo 1. Hoje só existe `jg_reference_check`.
- **OQ-18:** sessão do terminal (herdada da T01).

## Critérios de aceite
- **T02-AC01** Terminal ativado abre em `t02.screen`, sem pedir e-mail nem senha.
- **T02-AC02** Com os fixtures, `t02.employee` lista exatamente Carlos Menezes, Diego Ferreira, Fernanda Rocha, Juliana Prado, Lucas Barbosa, Marta Lima e Rafael Souza (ativos + Operador), em ordem alfabética.
- **T02-AC03** Funcionários inativos (Thiago Nunes, Sônia Matos) e sem perfil Operador (Ana Ribeiro, Patrícia Gomes, Bruno Alves) não aparecem, nem pela busca.
- **T02-AC04** `t02.continue` fica desabilitado sem seleção; selecionar Marta Lima habilita e mostra “Marta Lima” em `t02.selected-name`.
- **T02-AC05** Tocar em quem não tem PIN (`data-pin="false"`) mostra `t02.notice` com o nome e não seleciona ninguém.
- **T02-AC06** Tocar de novo no funcionário selecionado desfaz a seleção; tocar em outro troca.
- **T02-AC07** A busca “fer” mostra só Diego Ferreira e Fernanda Rocha; “sonia” mostra `t02.no-results`.
- **T02-AC08** Com 6 ou menos elegíveis, `t02.search` não aparece.
- **T02-AC09** Falha ao carregar mostra `t02.error` com `t02.retry`; sem rede, `data-kind="network"` e `term.connection` `data-online="false"`.
- **T02-AC10** Sem elegíveis, aparece `t02.empty` e nenhuma barra inferior.
- **T02-AC11** Selecionar alguém não faz nenhuma requisição de autorização e não grava nada em armazenamento local.
- **T02-AC12** `t02.continue` leva à T03 com o funcionário selecionado; ao voltar cancelado ou concluído, nenhuma seleção permanece.
- **T02-AC13** Em 390px, a grade tem 2 colunas, os cartões têm pelo menos 120px de altura e “Continuar” ocupa a largura toda.
