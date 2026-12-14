# Fluxos

O status de cada fluxo está em `manifest.json → flows`. Os passos usam os `data-testid` de `testids.md` e podem virar testes E2E diretamente.

## F01 · Entrada do admin, sessão e perfil · aprovado

Spec: `specifications/A01-login.md`. Contratos: Supabase Auth (cliente) + `GET admin/me`.

1. Sem sessão, qualquer rota do painel abre o login (`auth.screen`) e guarda o destino.
2. `auth.email` + `auth.password` → `auth.submit` (“Entrando…”).
   - Inválidas → `auth.alert` `invalid`, senha limpa.
   - Sem rede → `auth.alert` `network`.
   - `admin/me` 503 → `auth.alert` `unavailable`.
   - `admin/me` 403 → `state.access-denied` → “Sair e entrar com outra conta” → login vazio.
   - `admin/me` 200 → “Acesso liberado” → destino guardado ou A02.
3. Sessão expirada durante o uso → modal “Sua sessão expirou” → login com `auth.alert` `expired` e e-mail preenchido → depois de entrar, volta à página anterior.
4. Sair (`shell.logout` ou `shell.user-menu.logout`) → login com `auth.alert` `loggedOut`. Sem confirmação.
5. Recuperação de senha (decisão OQ-13): `auth.forgot-link` → `auth.forgot-email` → `auth.forgot-submit` → `auth.forgot-sent` (mensagem neutra) → link do e-mail → `auth.new-password` + `auth.confirm-password` → `auth.reset-submit` → `auth.reset-done` → `auth.go-to-login` → login com `auth.alert` `resetDone`. Link inválido ou expirado → `auth.reset-invalid` → `auth.request-new-link`.

## F02 · Criar funcionário → perfil → PIN · aprovado

1. A03 → `emp-list.new` (ou “Novo funcionário” no atalho do painel) abre o `modal`.
2. Enviar vazio → erro “Informe o nome do funcionário.” no campo `emp-new.name`; o modal continua aberto.
3. Informar o nome → `modal.confirm` (“Criar funcionário”) → botão carregando → o modal fecha → **detalhe A04** do novo funcionário, com `emp-detail.checklist` (Cadastro ✓, Perfil atribuído ○, PIN configurado ○) e toast “Funcionário criado”.
4. Ligar `emp-detail.role.operator` → “Salvando…” → “Concedido” e toast “Perfil concedido”. O checklist marca “Perfil atribuído”.
5. `emp-detail.pin-action` → modal de PIN → `pin.new` + `pin.confirm` iguais, com 4 dígitos, → “Salvar PIN” → toast “PIN configurado”. O badge vira “PIN configurado”.
6. Checklist completo → alerta verde “Cadastro completo” com o botão “Voltar à lista”.
7. Na lista, o novo funcionário aparece com Ativo, Operador e PIN configurado.

Falhas: em `saveFail`, a criação e o PIN mostram `modal.error` sem fechar o modal; o papel volta ao valor anterior, com erro na linha e toast de erro.

## F03 · Desativar e reativar · aprovado

1. Detalhe → `emp-detail.deactivate`, ou lista → `emp-list.row-actions` → `row-menu.deactivate`.
2. `modal` “Desativar <nome>?” → `modal.confirm` (“Desativar funcionário”) → toast “Funcionário desativado”; o status passa a Inativo e aparece `emp-detail.inactive-alert`.
3. `emp-detail.reactivate` (ou `row-menu.reactivate`) → sem confirmação → botão carregando → status Ativo e toast “Funcionário reativado”.

## F04 · Cadastrar terminal → código → ativação → revogação · aprovado (10/12/2026)

1. A07 → `trm-list.new` → `modal` → `trm-new.name` (obrigatório: “Informe o nome do terminal.”) → “Criar terminal”.
2. O detalhe A08 abre com `trm-detail.code-card`: **QR Code** (`trm-detail.qr`) e código de 64 caracteres em 8 blocos (mesmo conteúdo), “Copiar código” e “Já anotei, ocultar código”. Status: Aguardando ativação.
3. Sair da página sem ocultar o código → `modal` “Sair sem anotar o código?” (“Voltar ao código” / “Sair mesmo assim”).
4. Depois de ocultado, o código e o QR **nunca** são exibidos de novo; o detalhe mostra só os últimos 6 caracteres.
5. **No dispositivo (T01, aprovada):** `t01.start` → `t01.scan` (câmera, leitura do QR) ou `t01.type-code` (`t01.code` → `t01.activate`) → `t01.activating` → `t01.done` (nome do terminal) → `t01.continue` → T02. Erros: `t01.alert` (na digitação, código mantido) ou `t01.error` (na leitura), com `data-kind` `invalid`, `expired`, `network` ou `unavailable`; sem nova tentativa automática. Na A08, o status passa a Ativo. *Mecanismo de ativação no backend: OQ-18.*
6. Revogar: `trm-detail.revoke` ou `row-menu.revoke` → `modal` com `revoke.ack` obrigatório → “Revogar terminal” → status Revogado e `trm-detail.revoked-alert`. Não há reativação. O dispositivo revogado volta para `t01.start`.

## F05 · Operador se identifica e confirma por PIN · aprovado (10/12/2026)

1. Terminal ativado abre na **T02** (`t02.screen`), sem login administrativo.
2. Toque no nome (`t02.employee`) → selecionado (`aria-pressed="true"`, `t02.selected-name`). Sem PIN → `t02.notice`, sem seleção. A seleção **não autoriza** nada.
3. `t02.continue` → **T03** (`t03.screen`, aprovada): mostra a operação (`t03.operation`) e quem autoriza (`t03.employee`); 4 dígitos no teclado → `t03.confirm` envia **uma** chamada `POST terminal/operations/confirm`. `ok` → `t03.success`; `denied`, `unavailable` ou rede → `t03.message` com PIN limpo.
4. Regras já definidas: identificação sem e-mail ou senha; PIN de **4 dígitos** (backend exige 6, OQ-19); sem PIN não autoriza; PIN incorreto limpa o campo; **nenhuma nova tentativa automática**; a confirmação vale só para aquela operação.
5. Cancelada ou concluída → volta à T02 sem seleção.

## F08 · Consultar produto e vincular código novo (terminal) · aprovado (10/12/2026)

1. Terminal ativado abre no **menu da T04** (`t04.home`) → Buscar produto (`t04.opt-search`). Nome (lista enquanto digita, `t04.product` → `t04.product-view`) ou código: câmera (`t04.camera`), leitor USB ou digitação + Enter.
2. Encontrado → `t04.found` com produto, apresentação, conteúdo ou equivalência e armazenamento. “Ler outro código” (`t04.again`).
3. Não cadastrado → `t04.not-found` (“Código não cadastrado — chame o gestor”) → `t04.link` → **T05**.
4. T05: produto (`t05.search` → `t05.product`) → apresentação (`t05.presentation`) → revisão (`t05.continue`).
5. **T02** em modo vínculo (“Quem vai autorizar?”) → **T03** com a operação “Vincular código de barras”.
6. Gestor ou administrador com PIN certo → `t05.success` → `t05.check` mostra o produto na T04. Outro funcionário → recusa genérica da T03. Recusa neutra com o código já vinculado (consulta após `denied`) → `t05.conflict`.

## F09 · Movimentar estoque no terminal · em revisão (14/12/2026)
```
T04 menu ─ Dar entrada ─► T06 lista ─ itens (código, nome) ─► Revisar ─► T02 ─► T03 PIN ─► Entrada registrada ─► T11 etiquetas
T04 menu ─ Retirar ─► T07 destino ─► lista (código, QR JG) ─► Revisar ─► T02 ─► T03 ─► Retirada registrada
T04 menu ─ Transferir ─► T08 local de destino ─► lista ─► Revisar ─► T02 ─► T03 ─► Transferência registrada
T04 menu ─ Descarte e ajuste ─► T10 tipo e motivo ─► lista ─► Revisar ─► T02 “Quem vai autorizar?” ─► T03 (só gestor/admin)
T04 menu ─ Consultar por local ─► T09 (local do terminal) ─► embalagem ─► Reimprimir ─► T11
```
Uma operação = vários itens = um PIN. Saldo insuficiente avisa e não bloqueia; embalagem fora de estoque é recusada; tipo de local diferente só avisa.

## F10 · Acompanhar o estoque no painel · em revisão (14/12/2026)
```
Menu Estoque (A12) ─ resumo / filtros ─► detalhe do produto ─ Ver todas ─► Movimentações (A13) ─► detalhe da movimentação
Produtos (A09) ─ Abaixo do mínimo ─► produto (A10) ─ card Estoque ─► A12 / A13
Categorias, marcas e locais (A11) ─ Destinos de retirada ─► aparecem na T07
```

## F06 · Responsividade · aprovado

Ver `design-system/responsive.md`. Para verificar no mobile (390px): `shell.menu-toggle` abre a gaveta; `emp-list.cards` no lugar de `emp-list.table`; modais em bottom sheet; nenhuma ação do desktop pode faltar.

## F07 · Cadastrar produto, apresentações e códigos (admin) · aprovado (10/12/2026)

1. `nav.produtos` → **A09** (`prod-list.table`). Se não houver categorias, “Categorias e marcas” (`prod-list.refs`) → **A11** para cadastrá-las (`cat-refs.category-input` → Enter).
2. `prod-list.new` → **A10** cadastro: nome, categoria, unidade-base, identificação (`prod-form.mode-bulk` ou `prod-form.mode-package`), armazenamento e estoque mínimo opcional. **Sem código.** `prod-form.save` → detalhe com `prod-detail.created`.
3. `pres.new` (ou o botão do estado vazio) → unitária: marca opcional, descrição, conteúdo padrão opcional. Produto `bulk` sem código mostra `pres.no-code-warning`.
4. `pres.new` → coletiva: contém uma unitária, quantidade ≥ 2; a equivalência aparece (`pres.equivalence`).
5. `code.add` → Leitor de código (USB, câmera ou digitação) → `code.save` ou Enter. Inválido ou duplicado: `code-reader.message`. Válido: `code.item` e o aviso some.
6. Apresentação já usada (`pres.locked`): editar mostra `pres.locked-alert`; “Desativar e criar nova” (`pres.replace`).
7. Tudo é desativado, nunca apagado (`prod-detail.deactivate`, `pres.deactivate`, `code.deactivate`, `cat-refs.*-toggle`). Desativar o produto leva junto apresentações e códigos; desativar apresentação, categoria ou marca não altera o que já está registrado. Produto e apresentação reativam (`prod-detail.reactivate`, `pres.reactivate`).
