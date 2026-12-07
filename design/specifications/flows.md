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

## F04 · Cadastrar terminal → código → ativação → revogação · em revisão

1. A07 → `trm-list.new` → `modal` → `trm-new.name` (obrigatório: “Informe o nome do terminal.”) → “Criar terminal”.
2. O detalhe A08 abre com `trm-detail.code-card`: **QR Code** (`trm-detail.qr`) e código de 64 caracteres em 8 blocos (mesmo conteúdo), “Copiar código” e “Já anotei, ocultar código”. Status: Aguardando ativação.
3. Sair da página sem ocultar o código → `modal` “Sair sem anotar o código?” (“Voltar ao código” / “Sair mesmo assim”).
4. Depois de ocultado, o código e o QR **nunca** são exibidos de novo; o detalhe mostra só os últimos 6 caracteres.
5. **No dispositivo (T01, em revisão):** `t01.start` → `t01.scan` (câmera, leitura do QR) ou `t01.type-code` (`t01.code` → `t01.activate`) → `t01.activating` → `t01.done` (nome do terminal) → `t01.continue` → T02. Erros: `t01.alert` (na digitação, código mantido) ou `t01.error` (na leitura), com `data-kind` `invalid`, `expired`, `network` ou `unavailable`; sem nova tentativa automática. Na A08, o status passa a Ativo. *Mecanismo de ativação no backend: OQ-18.*
6. Revogar: `trm-detail.revoke` ou `row-menu.revoke` → `modal` com `revoke.ack` obrigatório → “Revogar terminal” → status Revogado e `trm-detail.revoked-alert`. Não há reativação. O dispositivo revogado volta para `t01.start`.

## F05 · Operador se identifica e confirma por PIN · em revisão

1. Terminal ativado abre na **T02** (`t02.screen`), sem login administrativo.
2. Toque no nome (`t02.employee`) → selecionado (`aria-pressed="true"`, `t02.selected-name`). Sem PIN → `t02.notice`, sem seleção. A seleção **não autoriza** nada.
3. `t02.continue` → **T03** (`t03.screen`, em revisão): mostra a operação (`t03.operation`) e quem autoriza (`t03.employee`); 4 dígitos no teclado → `t03.confirm` envia **uma** chamada `POST terminal/operations/confirm`. `ok` → `t03.success`; `denied`, `unavailable` ou rede → `t03.message` com PIN limpo.
4. Regras já definidas: identificação sem e-mail ou senha; PIN de **4 dígitos** (backend exige 6, OQ-19); sem PIN não autoriza; PIN incorreto limpa o campo; **nenhuma nova tentativa automática**; a confirmação vale só para aquela operação.
5. Cancelada ou concluída → volta à T02 sem seleção.

## F06 · Responsividade · aprovado

Ver `design-system/responsive.md`. Para verificar no mobile (390px): `shell.menu-toggle` abre a gaveta; `emp-list.cards` no lugar de `emp-list.table`; modais em bottom sheet; nenhuma ação do desktop pode faltar.
