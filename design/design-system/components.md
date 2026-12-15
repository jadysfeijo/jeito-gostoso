---
id: DS-COMPONENTS
name: Componentes reutilizáveis
version: 1.3.0
status: approved
approved_at: 2026-12-14
---

# Componentes

As classes CSS de referência estão em `prototypes/styles/components.css`. Os nomes Angular sugeridos (`jg-*`) são recomendação de handoff, não obrigação. As regras de comportamento valem para qualquer implementação.

## Botão (`.btn`) → `jg-button`

| Variante | Classe | Uso |
|---|---|---|
| Primário | `pri` | No máximo um por área. “Salvar”, “Criar…”, “Novo…” |
| Secundário | `sec` | Cancelar, ações de linha, “Ver …” |
| Fantasma | `ghost` | Ações terciárias e botões só com ícone (⋯) |
| Link | `link` | Navegação textual (“Gerenciar”, voltar) |
| Destrutivo | `dan` | **Só** como confirmação dentro de modal |
| Destrutivo contornado | `dan-o` | Gatilho de ação destrutiva fora de modal (Desativar, Revogar) |

- Tamanhos: `sm` 32px, padrão 40px, `lg` 48px; botão só com ícone usa `icon` (quadrado).
- Estados: padrão, hover, foco (anel `--ring`), desabilitado (opacidade 0,45, sem cursor) e carregando (`loading`: spinner no lugar do texto, largura mantida, clique bloqueado).
- Em bottom sheet mobile, os botões ocupam 100% da largura com 48px de altura e o primário fica por cima.

## Campo (`.field` + `.inp`) → `jg-field`

- O rótulo fica sempre visível acima do campo; obrigatório leva `*` vermelho com `aria-hidden` e `aria-required="true"` no input.
- Ajuda (`.hint`) abaixo do campo; em caso de erro, é substituída por `.errmsg` (ícone + texto vermelho) e o input recebe `aria-invalid="true"`. A mensagem fica ligada ao campo por `aria-describedby`.
- A validação roda ao enviar. O e-mail (A01) também valida ao sair do campo.
- Campo com ação (mostrar/ocultar senha ou PIN): botão de 36×32 dentro do campo, com `aria-label` alternando entre “Mostrar PIN” e “Ocultar PIN”.
- Busca: ícone de lupa à esquerda, `type="search"`.
- Select: nativo e estilizado, com seta própria.
- Desabilitado/somente leitura: fundo `--n50`, texto `--text-3`.
- Altura 40px, fonte 15px (16px nos inputs do terminal).

## Seleção → `jg-checkbox`, `jg-switch`

- Checkbox 20×20 com marca branca sobre a cor primária.
- Interruptor (`role="switch"`) 44×26. Estado “salvando” (`.sw.busy`): bolinha girando e input desabilitado.
- **Linha de papel** (`.role`): nome, nome técnico em mono, descrição, estado textual (“Concedido”, “Não concedido” ou “Salvando…”) e interruptor. Quando concedida, a linha fica com fundo `--g50` e borda `--g200`. Um erro aparece logo abaixo da descrição.

## Badge (`.badge`) → `jg-badge`

| Variante | Texto | Marca |
|---|---|---|
| `b-ok` | Ativo | ponto |
| `b-off` | Inativo | ponto |
| `b-info` | PIN configurado / Aguardando ativação | ícone chave / relógio |
| `b-warn` | Sem PIN / “N ocorrências” / “Exibido só agora” | ícone alerta |
| `b-err` | Revogado | ícone X |
| `b-soon` | Em breve | — |
| `b-role` | Administrador, Gestor de estoque, Operador, Você | retângulo neutro (raio 6) |
| `b-role.admin` | Administrador | fundo `--g50` |
| `b-role.nr` | Sem perfil | borda tracejada |

O estado nunca depende só da cor: há sempre texto e ícone ou ponto.

## Card (`.card`) → `jg-card`

- Cabeçalho (`.card-h`), corpo (`.card-b`) e rodapé (`.card-f`), todos opcionais.
- Variante interativa (`.int`): no hover, a borda passa para `--g300` e ganha sombra `md`.
- Card de atalho (`.short`): ícone 44px, título h2, descrição, e uma linha com badges à esquerda e ações à direita, que quebra quando falta espaço.

## Tabela (`.tbl`) → `jg-table` + `jg-list-card`

- Cabeçalho em `--surface-2`, linhas com 12×16 de padding e hover em `--n25`.
- Coluna ordenável: botão no cabeçalho com ícone ↕ e `aria-label` “Ordenar por nome, ordem crescente/decrescente”.
- Ações da linha: botão ⋯ (`aria-haspopup="menu"`) que abre o **menu de linha** (`.rmenu`, 232px). O menu se posiciona abaixo do botão e abre para cima quando não há espaço. Fecha com Esc (o foco volta ao botão), com clique fora ou com rolagem.
- Linha inativa ou revogada (`tr.off`): nome em `--text-2`.
- **Até 720px de largura de conteúdo, a tabela vira lista de cards** (`.mcard`) com as mesmas informações e o mesmo botão ⋯. Nenhuma ação se perde.

## Paginação (`.pg`) → `jg-pagination`

“Mostrando X–Y de Z” à esquerda; anterior, números e próximo à direita (36×36, página atual com fundo primário e `aria-current="page"`). Só aparece com mais de uma página. A página tem 8 itens.

## Feedback

- **Alerta inline** (`.alert` + `al-info|al-ok|al-warn|al-err`): ícone, título em negrito, texto e ações opcionais à direita.
- **Toast** (`.toast`): canto inferior direito (largura total menos 32px no mobile), fundo `--n900`, ícone colorido, título, mensagem e botão de fechar. Some em 4,5s (8s para erro). No máximo 2 visíveis; o mais antigo sai. Fica em região `role="status" aria-live="polite"`.
- **Skeleton** (`.sk`): blocos com brilho animado na forma do conteúdo final. Leitor de tela recebe “Carregando…”.
- **Estado vazio** (`.empty`): ícone 56px, título, texto e uma ação.
- **Erro de carregamento**: estado vazio com ícone vermelho, “O servidor não respondeu. Nenhum dado foi alterado.” e o botão “Tentar de novo”.
- **Banner de conexão** (`.banner`): faixa de atenção abaixo do cabeçalho com o botão “Tentar de novo”.

## Modal (`.modal`) → `jg-dialog`

- Até 480px de largura, raio 16, fundo escurecido a 48%.
- Estrutura: ícone em círculo (tom info, warn ou err), título h2, descrição, corpo opcional, área de erro de servidor e rodapé com Cancelar + ação.
- O botão de ação usa verbo específico (“Desativar funcionário”, “Revogar terminal”, “Salvar PIN”), nunca “OK”.
- Foco inicial no primeiro input do corpo ou, sem input, em Cancelar. Enter num input envia. Esc e clique fora fecham, **exceto** enquanto envia e no modal de sessão expirada.
- Ao enviar, o botão entra em “carregando” e os campos ficam desabilitados. Uma falha mostra alerta de erro dentro do modal, que continua aberto e mantém o que foi digitado (o PIN é apagado por segurança).
- **Confirmação com fricção** (revogar terminal): o checkbox “Entendo que…” precisa estar marcado para habilitar o botão destrutivo.
- **Abaixo de 640px de viewport o modal vira bottom sheet**: ocupa a largura toda, só os cantos de cima arredondados, e botões empilhados com o primário em cima.

## Navegação (shell) → `jg-shell`, `jg-sidebar`, `jg-topbar`

Detalhes em `specifications/A02-painel.md` e `design-system/responsive.md`.

## Leitor de código (`.creader`) → `jg-code-reader` · aprovado (1.2.0, 09/12/2026)

Componente novo do Módulo 2 (M2-R08), reutilizado em A10, T04, T05 e nos Módulos 3 a 7. Código de referência: `prototypes/js/code-reader.js`; demonstração na página do Design System, seção “Leitor de código”.

| Parte | Detalhe | testid |
|---|---|---|
| Campo | Ícone de código de barras, texto em mono 15px, placeholder “Leia ou digite o código”. `autocomplete`, `autocapitalize` e corretor desligados | `code-reader.input` |
| Câmera | Botão dentro do campo (`aria-label` “Ler com a câmera”). Abre um visor; ao ler, preenche o campo e envia | `code-reader.camera`, `code-reader.camera-dialog` |
| Tipo | Select ao lado (abaixo no mobile): EAN-8, EAN-13, UPC-A, GTIN-14, Outro. Vazio = EAN-13 | `code-reader.type` |
| Mensagem | Abaixo do campo, com ícone e texto (`data-kind`) | `code-reader.message` |

Comportamento:
- **Três entradas, um campo:** o leitor USB funciona como teclado e termina com Enter; Enter envia. Câmera e digitação usam o mesmo campo. A forma de entrada não é registrada.
- **Detecção de tipo:** só números com 8, 12, 13 ou 14 dígitos → EAN-8, UPC-A, EAN-13, GTIN-14; qualquer outra sequência → Outro. Se a pessoa escolher um tipo à mão, a detecção para até o campo ser recriado.
- **Validação ao enviar:** dígito verificador (GS1, módulo 10) só para EAN-8, EAN-13, UPC-A e GTIN-14. Tamanho errado: “EAN-13 tem 13 números. Confira o código ou marque o tipo como Outro.” Dígito errado: “Dígito verificador inválido. Leia de novo ou confira a digitação.” Outro: aceito como lido.
- `data-kind` da mensagem: `empty`, `length`, `digit`, `dup` (código já vinculado; a tela informa o dono), `fail` (falha de rede), `ok`, `other`.
- Erro: borda vermelha (`aria-invalid`) e mensagem ligada por `aria-describedby`.
- No terminal: mesmo comportamento, com alvos de 64px e tema escuro (a desenhar em T04).

---

<a id="terminal"></a>
## Terminal (componentes-base) · status: aprovado (10/12/2026)

Tema escuro (`tokens.terminal`, escopo `.term`) e alvos de 64px. As telas T01–T03 ainda não foram desenhadas; estes componentes aparecem na página do Design System, seção “Experiência do terminal”.

- **Barra do terminal:** nome do terminal e status “Online” (ponto e texto).
- **Cartão de funcionário** (`.emp`): botão com no mínimo 112px de altura, avatar, nome e status de PIN. Selecionado (`aria-pressed="true"`): borda `--t-pri`. Sem PIN: opacidade 0,6, `aria-disabled` e a mensagem “Este funcionário não tem PIN configurado.”
- **Indicador de PIN:** 4 pontos (PIN de exatamente 4 dígitos, decisão OQ-06). Após erro, borda vermelha e tremida de 0,35s.
- **Teclado numérico** (`.pad`): 3 colunas, teclas de 64px de altura, dígitos de 30px e tecla apagar com `aria-label="Apagar"`.
- **Botões do terminal** (`.tbtn`): 64px; primário verde com texto escuro.
- **Regras (T03):** depois de um PIN incorreto, o campo é limpo e a mensagem “PIN incorreto. Digite de novo.” aparece. **Nunca há nova tentativa automática.**


## Lista de itens da operação (Módulo 3, 1.3.0, aprovado)

Usada nas operações de estoque do terminal (T06 Entrada, T07 Retirada, T08 Transferência, T10 Descarte e ajuste), na revisão e no sucesso. Tema do terminal. Referência: `prototypes/js/screen-stock-ops.js` (`opItemsHTML`), CSS em `prototypes/styles/stock.css` (`.oplist`). Angular sugerido: `jg-operation-items`.

| Parte | testid | Regra |
|---|---|---|
| Lista | `oplist` | `<ul>` com `aria-label="Itens da operação"`; um item por linha |
| Linha | `oplist.item` (`data-id`, `data-type`: `bulk`, `newpkg`, `pkg`) | Ícone: caixa (unitária), camadas (coletiva), etiqueta (embalagem JG) |
| Produto | `oplist.name` | Nome do produto; abaixo, a apresentação (“Vale Bom · Caixinha 200 g”) ou o código JG em mono |
| Quantidade | `oplist.quantity` + `oplist.base` | Contagem com equivalência e total na unidade-base em negrito: “3 caixas × 27 = 81 un **16.200 g**”, “10 un × 200 g **2.000 g**”, “2 embalagens: 1.980 g · 2.040 g **4.020 g**”, “Embalagem inteira **1.240 g**” |
| Local e dados | — | Ícone de local + nome (“Estoque seco → Prateleira da cozinha” na transferência); validade e valor da compra quando houver |
| Avisos | `oplist.warning` (`data-kind`: `shortfall`, `location-type`) | Dentro da linha, não bloqueiam. Saldo insuficiente em amarelo: “Saldo insuficiente: há 9.000 ml. Será registrada a saída de 12.000 ml e o saldo ficará em zero.” Tipo de local em azul: “Creme de leite é seco; Freezer 1 é congelado.” |
| Remover | `oplist.remove` | Botão de 56 px com `aria-label="Remover <produto>"`. Ausente na lista do sucesso |

Regras: a quantidade sempre aparece na unidade-base do produto (OQ-M3-02); o saldo insuficiente é calculado somando os itens do mesmo produto e local já na lista (OQ-M3-06); lista vazia não é renderizada (a tela mostra o estado vazio dela).
