---
id: DS-FOUNDATIONS
name: Fundamentos do Design System
version: 1.2.1
status: approved
approved_at: 2026-12-04
references: screens/DS-FOUNDATIONS/
---

# Fundamentos

Valores exatos em `design-system/tokens.json` (fonte única). Este documento explica **quando** usar cada um.

## Identidade

- Nome exibido: **Jeito Gostoso**, com subtítulo **Estoque** (admin: “Estoque · Admin”).
- Símbolo: tigela com sinal de conferido e vapor, num quadrado de 40×40 com raio 10. SVG em `prototypes/js/brand.js` (`mark()`). Variações: fundo claro (basil.600 com branco) e fundo escuro (terminal.primary com terminal.bg).
- É uma identidade própria do software, **confirmada como definitiva em 06/12/2026** (decisão OQ-12). Tokens e componentes aprovados se mantêm.
- Princípios: claro antes de bonito; poucos passos; estado sempre visível (ícone e texto junto com a cor); admin calmo, terminal direto.

## Cores

| Uso | Token |
|---|---|
| Ação principal, seleção, link | `color.semantic.primary` (`--primary`) com hover `--primary-h` |
| Fundo da aplicação | `--bg` |
| Cards, tabelas, modais | `--surface` |
| Menu lateral, cabeçalho de tabela, áreas secundárias | `--surface-2` |
| Texto principal / secundário / legenda | `--text` / `--text-2` / `--text-3` (`--text-3` só sobre `--surface`) |
| Estados | `--ok`, `--warn`, `--err`, `--info`, sempre com `-bg` e `-bd` |
| “Em breve” | `color.saffron` (badge `b-soon`) |

- O açafrão é acento raro: só no badge “Em breve”. Não usar em botões.
- O vermelho (`--err`) só aparece em ações destrutivas (Desativar, Revogar) e em erros.
- Contraste mínimo 4,5:1 para texto. Todas as combinações de texto dos tokens passam AA.

## Tipografia

Plus Jakarta Sans (400–800) para a interface; JetBrains Mono 500 para identificadores (`trm_8f2a…c41`, `emp_0003`, nomes técnicos de papéis, código de ativação). Fontes locais, licença OFL, em `prototypes/assets/fonts`. Escala em `tokens.typography`:

| Estilo | Uso |
|---|---|
| h1 24/32 bold | Título da página (22px quando a área de conteúdo tem até 640px) |
| h2 18/26 bold | Título de card de atalho e de modal |
| h3 16/24 semibold | Título de card |
| body 15/24 | Texto corrido |
| body-sm 14 | Descrições em cards e listas |
| small 13 | Ajuda de campo, mensagens de erro, contadores |
| caption 12,5 semibold | Badges, cabeçalho de tabela (mínimo absoluto 12px) |

## Espaço e grid

- Base de 4px (`space.1`–`space.10`).
- Área de conteúdo com no máximo 1200px. Padding: 32px desktop, 24px até 1023px, 16px até 640px.
- Espaçamento entre blocos da página: 20px (16px no compacto).
- Card: padding 20px (corpo) e 16×20 (cabeçalho); atalhos usam 20×24.
- Raios: 6 (badge de papel, controles pequenos), 8 (botões, campos), 12 (cards), 16 (modais), pílula (badges de status).

## Ícones

Traço de 2px, cantos arredondados, 16/20/24px, geometria do Lucide (licença ISC). No Angular, usar `lucide-angular` com os nomes equivalentes:

| Protótipo | Lucide | | Protótipo | Lucide |
|---|---|---|---|---|
| layout | layout-dashboard | | key | key-round |
| users | users | | shield | shield |
| tablet | tablet | | lock | lock |
| package | package | | wifiOff | wifi-off |
| archive | archive | | refresh | refresh-cw |
| calendar | calendar-clock | | userPlus / userX | user-plus / user-x |
| chart | chart-column | | more | ellipsis-vertical |
| alert | triangle-alert | | xc / ok | circle-x / circle-check |
| info | info | | panel / panelOpen | panel-left-close / panel-left-open |

Ícones só decorativos levam `aria-hidden="true"`; botões só com ícone levam `aria-label`.

## Layout do painel (A02)

Ordem fixa das regiões, de cima para baixo:

1. Cabeçalho da página (título, saudação, selo “Dados fictícios” só no protótipo).
2. **Indicadores: região reservada, hoje não renderizada.** Destinada a estoque, validade e movimentações quando esses módulos existirem com fonte de dados real. Terá de 1 a 4 cards da mesma altura. Não implementar agora.
3. Atalhos: Funcionários | Terminais.
4. Pendências de configuração | Status dos terminais.

Cards de uma mesma linha se alinham pelo topo (`align-items: start`) e não esticam para preencher espaço.
