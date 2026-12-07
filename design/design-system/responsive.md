# Responsividade

Há dois níveis de breakpoint, e eles medem coisas diferentes.

## 1. Viewport → comportamento do shell

| Faixa | Nome | Menu | Cabeçalho | Modais |
|---|---|---|---|---|
| ≥ 1024px | desktop (`d`) | Lateral fixo de 256px, recolhível para trilho de 76px (botão “Recolher menu”) | Breadcrumb + usuário com nome e papel | Centralizado |
| 640–1023px | tablet (`t`) | Trilho de 76px com tooltips; botão ☰ no cabeçalho abre a **gaveta** com o menu completo | Breadcrumb + usuário | Centralizado |
| < 640px | mobile (`m`) | Sem menu lateral; ☰ abre a gaveta (até 288px, 86% da largura) | ☰ + símbolo e “Jeito Gostoso” + avatar (sem breadcrumb, sem nome) | **Bottom sheet** |

- A gaveta fecha com Esc, clique no fundo ou navegação, e o foco vai para o primeiro item ao abrir.
- No trilho, os itens mostram tooltip com o nome; os badges “Em breve” ficam ocultos.

## 2. Área de conteúdo → layout das páginas (container query em `.content`)

As páginas respondem à **largura da área de conteúdo**, não à janela. Por isso o comportamento é o mesmo com o menu aberto ou recolhido. Em Angular: `container-type: inline-size` no wrapper do `<router-outlet>`.

| Largura do conteúdo | Regras |
|---|---|
| ≤ 1023px | Padding da página 24px |
| ≤ 900px | Pares lado a lado empilham: Pendências/Terminais (A02) e Permissões/[PIN + Dados] (A04–A06, A08). Barra de filtros: busca ocupa uma linha inteira, filtros abaixo |
| ≤ 760px | Atalhos do painel (Funcionários/Terminais) empilham |
| ≤ 720px | Tabelas viram lista de cards |
| ≤ 640px | Padding 16px, títulos com 22px, botão principal do cabeçalho com largura total, ações dos atalhos e do detalhe com largura total, botão das pendências alinhado sob o texto, código de ativação em 2 colunas, texto “Concedido/Não concedido” das linhas de papel oculto (o interruptor continua indicando) |
| ≤ 520px | Filtros em 2 colunas; o último ocupa a linha toda. Filtros de terminais em 1 coluna |

## Referências

As capturas estão em `screens/<tela>/<estado>--desktop.png` (1440×900) e `--mobile.png` (390×844), geradas no modo captura (sem a barra do protótipo, viewport do tamanho da janela).
