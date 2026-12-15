---
id: A02
name: Shell administrativo e Painel
version: 1.3.0
status: approved
approved_at: 2026-12-14
route: { page: painel }
references: screens/A02/
briefing: "§6 A02, F01, F06"
---

# A02 · Shell administrativo e Painel · 1.3.0 APROVADO (14/12/2026)

> **1.3.0 (14/12/2026, Módulo 3), aprovado:** só o menu lateral muda. “Estoque” sai de “Em breve” e entra como item ativo (`nav.estoque` → A12), seguido de **Movimentações** (`nav.movimentacoes` → A13). “Em breve” fica só com Validades e Relatórios. O Painel e o resto do shell continuam como na 1.2.0 aprovada.


> **1.2.0 (aprovada em 09/12/2026):** só o menu lateral muda: “Produtos” sai de “Em breve” e vira item ativo (Módulo 2). O Painel e o resto do shell continuam como na 1.1.0 aprovada.

## Objetivo
Dar navegação ao admin e mostrar o que precisa de atenção em acesso: funcionários e terminais. **Sem métricas inventadas**: todo número vem de contagem direta dos cadastros.

## Shell (comum a todas as telas do admin)

| Região | Conteúdo | testid |
|---|---|---|
| Menu lateral | Símbolo + “Jeito Gostoso” / “Estoque · Admin”; itens Painel, Funcionários, Terminais e **Produtos** (`nav.produtos`, ícone pacote; fica marcado também em A10 e A11); grupo “Em breve” com Estoque, Validades e Relatórios (desabilitados, `aria-disabled`, badge “Em breve”); rodapé com “Recolher menu” (só desktop) e “Sair” | `shell.sidebar`, `nav.<key>`, `shell.collapse`, `shell.logout` |
| Cabeçalho | ☰ (tablet/mobile); breadcrumb “Início › <página> [› <registro>]”, com os níveis intermediários clicáveis; usuário (avatar com iniciais, nome, papel) que abre um menu com nome, e-mail, badge “Administrador” e “Sair” | `shell.header`, `shell.menu-toggle`, `shell.breadcrumb`, `shell.user-menu` |
| Banner | Sem conexão (ver Estados) | `shell.offline-banner` |
| Conteúdo | Rola sozinho; cabeçalho e menu ficam fixos | — |

- O item atual do menu (inclusive nas páginas de detalhe) tem `aria-current="page"` e fundo `--g50`.
- Clicar num item “Em breve” não navega. No protótipo aparece um toast informativo, que é opcional na implementação.
- Os menus “Em breve” só aparecem se aprovados pelo produto. Estão aprovados para exibição nesta versão.

## Conteúdo do Painel (ordem)

1. **Cabeçalho da página:** h1 “Painel”; texto “<saudação>, <primeiro nome>. Gerencie quem acessa o sistema e os terminais do restaurante.”
2. **Indicadores:** região reservada, não renderizada (ver `design-system/foundations.md`).
3. **Atalhos** (2 colunas):
   - **Funcionários** (`dash.card-employees`): “Pessoas autorizadas a operar o sistema, com perfis e PIN.” Badges “N ativos” e “N inativos” (o de inativos só aparece se houver). Ações “Ver funcionários →” (sec) e “Novo funcionário” (ghost; primário quando não há cadastros).
   - **Terminais** (`dash.card-terminals`): “Dispositivos compartilhados usados na cozinha e no estoque.” Badges “N ativos” e “N revogados” (este só se houver). Ações “Ver terminais →” e “Novo terminal”.
4. **Pendências de configuração** (`dash.pending`) | **Status dos terminais** (`dash.terminal-status`).

### Pendências: regra de contagem
Cada linha conta **ocorrências** (pessoas ou terminais), não categorias. O badge do cabeçalho mostra a soma.

| `data-kind` | Inclui | Título | Ação |
|---|---|---|---|
| `employee-without-pin` | Funcionários **ativos** sem PIN | “Funcionário(s) ativo(s) sem PIN”; texto com até 3 primeiros nomes + “e mais N” | “Configurar PIN” → A03 filtrada (Status=Ativos, PIN=Sem PIN) |
| `employee-without-role` | Funcionários **ativos** sem nenhum papel | “Funcionário(s) ativo(s) sem perfil” | “Definir perfil” → A03 filtrada (Status=Ativos, Perfil=Sem perfil) |
| `terminal-pending-activation` | Terminais aguardando ativação | “Terminal(is) aguardando ativação”, com os nomes entre aspas | “Ver instruções” → detalhe A08 (um terminal) ou A07 filtrada (vários) |

- O ícone de cada linha mostra o número de ocorrências (amarelo para funcionários, azul para terminais).
- Badge do total: “N ocorrência(s)” (`dash.pending-total`, `data-value`).
- Com os fixtures: 3 + 1 + 1 = **5 ocorrências**.
- Sem pendências: estado vazio “Nada pendente”.
- Sem nenhum cadastro (funcionários e terminais): o card vira **Primeiros passos** (`dash.first-steps`), com três passos numerados.

### Status dos terminais
Lista de todos os terminais: nome (link para o detalhe), identificação em mono e badge de status. “Gerenciar” leva a A07.

## Estados

| Estado (referência) | Reproduzir | Comportamento |
|---|---|---|
| `default` | `page=painel` | Como acima |
| `loading` | `sim=loadingPage` | Skeleton com o mesmo layout (2 atalhos, 2 cards) |
| `load-error` | `sim=listError` | `state.load-error`: “Não foi possível carregar o painel” + “Tentar de novo” |
| `empty` | `sim=empty` | Atalhos sem badges, com “Nenhum … cadastrado ainda.” e ação primária; Primeiros passos |
| `offline` | `sim=offline` | Banner de atenção “**Sem conexão com o servidor.** As informações podem estar desatualizadas e as alterações não serão salvas.” + “Tentar de novo” |
| `session-loading` | `sim=loadingSession` | Tela cheia: símbolo + spinner + “Verificando sua sessão…” |
| `access-denied` | `sim=denied` | Card centralizado: “Acesso não autorizado”; “A conta <e-mail> entrou, mas não tem perfil de Administrador. Peça acesso a um administrador ou entre com outra conta.”; botão “Sair e entrar com outra conta” |
| `session-expired` | ação `session-expired` | Modal “Sua sessão expirou” / “Por segurança, entre novamente para continuar. O que não foi salvo pode se perder.” Única ação: “Entrar novamente”. Não fecha com Esc nem com o fundo |
| `nav-collapsed` | `collapsed=1` (desktop) | Trilho de 76px com tooltips |
| `nav-drawer` | ação `drawer` (mobile) | Gaveta com o menu completo |
| `user-menu` | ação `user-menu` | Menu do usuário aberto |

## Responsividade
Ver `design-system/responsive.md`: shell por viewport; atalhos empilham com conteúdo ≤ 760px; Pendências/Terminais empilham ≤ 900px.

## Acessibilidade
- O menu é um `<nav>`; itens desabilitados usam `aria-disabled="true"` (continuam focáveis, com tooltip no trilho).
- Botão do usuário com `aria-haspopup="menu"` e `aria-expanded`; Esc fecha e devolve o foco.
- Os números das pendências têm `aria-label` “N ocorrências”.

## Pendências técnicas
OQ-08 (status Aguardando ativação), OQ-12 (identidade).

## Critérios de aceite
- **A02-AC01** Com os fixtures, `dash.pending-total` tem `data-value="5"` e texto “5 ocorrências”.
- **A02-AC02** Existem 3 `dash.pending-item`, com `data-count` 3, 1 e 1, nesta ordem: `employee-without-pin`, `employee-without-role`, `terminal-pending-activation`.
- **A02-AC03** Funcionários **inativos** sem PIN não entram na contagem de `employee-without-pin`.
- **A02-AC04** O botão da pendência `employee-without-pin` abre A03 com `emp-list.filter-status`=ativos e `emp-list.filter-pin`=sem, e `emp-list.count` mostra “3 resultados de 12”.
- **A02-AC05** `dash.card-employees` mostra “10 ativos” e “2 inativos”; `dash.card-terminals` mostra “3 ativos” e “1 revogado”.
- **A02-AC06** Sem cadastros, aparece `dash.first-steps` e não aparece `dash.pending`.
- **A02-AC07** Em 390px, `shell.sidebar` não está visível, `shell.menu-toggle` abre a gaveta e Esc a fecha.
- **A02-AC08** Em desktop, `shell.collapse` alterna o menu entre 256px e 76px.
- **A02-AC09** Usuário sem perfil Administrador vê `state.access-denied` e nenhum `shell.sidebar`.
- **A02-AC10** O modal de sessão expirada não fecha com Esc nem com clique no fundo.
- **A02-AC11** Nenhum número exibido no painel deixa de vir de uma contagem dos dados.
