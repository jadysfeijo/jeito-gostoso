# Fluxos

O status de cada fluxo está em `manifest.json → flows`. Os passos usam os `data-testid` de `testids.md` e podem virar testes E2E diretamente.

## F01 · Entrada do admin, sessão e perfil · em revisão

A01 (login) ainda não foi desenhado. O que já está definido:

1. Durante a verificação de sessão aparece `state.session-loading`.
2. Usuário autenticado **sem** perfil Administrador → `state.access-denied`, com o e-mail da conta e “Sair e entrar com outra conta”.
3. Usuário autorizado → A02 com `nav.painel` em `aria-current="page"`.
4. Sessão expirada durante o uso → modal “Sua sessão expirou”, que não fecha com Esc nem com o fundo, e cuja única ação é “Entrar novamente”.
5. Sair (`shell.logout` ou `shell.user-menu.logout`) → login. Sem confirmação.
6. A01 terá **recuperação de senha por e-mail** (decisão OQ-13, 06/12). Fluxo a desenhar e testar; não presumir que já existe no backend.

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
2. Abre o detalhe A08 com `trm-detail.code-card`: **QR Code** (`trm-detail.qr`) e código de 64 caracteres em 8 blocos (o mesmo conteúdo), “Copiar código” e “Já anotei, ocultar código”. Status: Aguardando ativação. *(QR em revisão: A08 v1.1.0.)*
3. Tentar sair da página sem ocultar o código → `modal` “Sair sem anotar o código?” (“Voltar ao código” / “Sair mesmo assim”).
4. Depois de ocultado, o código e o QR **nunca** são exibidos de novo: o detalhe mostra só os últimos 6 caracteres.
5. Ativação no dispositivo (T01, ainda não desenhada), lendo o QR pela câmera ou digitando o código → status Ativo. No protótipo isso é simulado por `proto.simulate-activation`.
6. Revogar: `trm-detail.revoke` ou `row-menu.revoke` → `modal` com `revoke.ack` obrigatório → “Revogar terminal” → status Revogado e `trm-detail.revoked-alert`. Não há reativação.

## F05 · Operador confirma operação por PIN · rascunho

Será especificado com T02/T03. Regras já definidas: identificação sem login por e-mail; PIN de **4 dígitos**; funcionário sem PIN bloqueado; após PIN incorreto o campo é limpo e **não há nova tentativa automática**.

## F06 · Responsividade · aprovado

Ver `design-system/responsive.md`. Para verificar no mobile (390px): `shell.menu-toggle` abre a gaveta; `emp-list.cards` no lugar de `emp-list.table`; modais em bottom sheet; nenhuma ação do desktop pode faltar.
