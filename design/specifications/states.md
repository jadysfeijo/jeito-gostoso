# Estados simulados, parâmetros e automação

O protótipo não tem backend. Os estados de sistema são simulados e podem ser reproduzidos de três formas: pelo seletor “Simular” da barra do protótipo, por parâmetros de URL ou pela API `window.JG`.

## Estados de sistema (`sim`)

| `sim` | Efeito | Telas |
|---|---|---|
| `normal` | Dados de `specifications/fixtures.json` | todas |
| `loggedOut` | Sem sessão: abre o login (A01) e guarda a página atual como destino | A01 |
| `authDown` | `admin/me` responde 503 ao entrar | A01 |
| `loadingSession` | Tela cheia “Verificando sua sessão…” (volta ao normal em 2,2s no modo interativo) | shell |
| `loadingPage` | Skeleton no conteúdo da página atual | A02, A03, A04, A07, A08, A09, A10, A11, A12, A13 |
| `listError` | Card “Não foi possível carregar …” com “Tentar de novo” (`state.load-error`) | A02, A03, A04, A07, A08, A09, A10, A11, A12, A13 |
| `empty` | Sem funcionários, terminais, produtos, categorias, marcas, destinos e movimentações. Cadastros feitos neste estado continuam nele | A02 (Primeiros passos), A03, A07, A09, A11, A12, A13 |
| `saveFail` | Toda gravação falha após a latência simulada (erro em modal, erro na linha de papel, toast de erro) | ações |
| `noPerm` | Alerta “Somente consulta” e ações de alteração desabilitadas | A03, A04–A06, A07, A08, A09–A11 |
| `offline` | Banner de conexão (`shell.offline-banner`); gravações e login falham com erro de rede | shell, A01 |
| `expired` | Modal “Sua sessão expirou”, que só fecha pela ação | shell |
| `denied` | Tela “Acesso não autorizado” (conta sem perfil Administrador) | shell |

Latência simulada de gravação: 850ms (só no protótipo).

## Terminal (visão `#terminal`)

| `tsim` (seletor “Simular” da visão Terminal) | Efeito |
|---|---|
| `normal` | Ativação conforme o código (`specifications/fixtures.json → demo.terminalActivation`) |
| `offline` | Barra mostra “Sem conexão”; ativação falha com `network` |
| `cameraUnavailable` | “Ler QR Code” leva a câmera indisponível |
| `cameraDenied` | “Ler QR Code” leva a permissão negada |
| `activationDown` | Ativação responde 503 (`unavailable`) |
| `loadingList` | T02: carregando funcionários |
| `listError` | T02: erro ao carregar (503) |
| `noEmployees` | T02: nenhum funcionário elegível |
| `lookupDown` | T04: consulta responde 503 |
| `linkConflict` | T05: código vinculado a outra apresentação enquanto o gestor confirmava |
| `confirmDown` | T03: confirmação responde `unavailable` (503) |

Códigos de demonstração: `validCode` ativa a **Câmara fria** (key 4), que passa a Ativa também na A08; `expiredCode` simula expirado; qualquer outro, não reconhecido. A câmera é simulada: na leitura, os botões “QR válido / inválido / expirado” representam o QR lido.

## Parâmetros de URL

Módulo 2: `page=produtos|prodDet|prodForm|catalogo`, `prod=<id>`, filtros de Produtos `pq`, `pcat`, `pmode`, `pstor`, `pst`. Em `JG.apply`: `prod` e `pfilters{q,cat,mode,stor,st,pg}`.


```
index.html?embed=1&view=app&page=funcDet&emp=3&sim=normal&action=pin:3
```

| Parâmetro | Valores |
|---|---|
| `embed=1` | Modo captura: sem barra do protótipo, viewport do tamanho da janela, sem animações e sem toasts (`toasts=1` reativa) |
| `view` | `app`, `terminal` ou `ds` (página do Design System) |
| `tsim` | Estado da visão Terminal (tabela acima) |
| `page` | `painel`, `funcionarios`, `funcDet`, `terminais`, `trmDet` |
| `auth` | `false` abre o login (A01). Via `JG.apply({auth:false})` |
| `emp` / `trm` | id do funcionário / key do terminal (ver fixtures) |
| `sim` | tabela acima |
| `deps`, `soon`, `collapsed` | `0`/`1`: marcações de pendência, menus “Em breve”, menu recolhido |
| `q`, `st`, `role`, `pin` | Filtros de Funcionários. `st`: `todos\|ativos\|inativos`; `role`: `todos\|administrator\|stock_manager\|operator\|sem`; `pin`: `todos\|com\|sem` |
| `kfilters`, `mfilters`, `pfilters.low` (só `JG.apply`) | Filtros da A12 (`q`, `cat`, `loc`, `stor`, `sit`: `todas\|ok\|low\|none`), da A13 (`per`: `1\|7\|30\|todos`, `kind`, `prod`, `loc`, `emp`, `dest`, `div`) e “Abaixo do mínimo” da A09 |
| `tq`, `tst` | Filtros de Terminais. `tst`: `todos\|ativo\|pendente\|revogado` |
| `action` | Uma ação da tabela abaixo |

## API `window.JG`

```js
await JG.apply({ page: 'funcionarios', filters: { st: 'ativos', pin: 'sem' } });
await JG.run('emp-row-menu:3');
await JG.ready();   // espera fontes e dois frames
```

| Ação (`JG.run`) | Resultado |
|---|---|
| `drawer` | Abre a gaveta de menu |
| `user-menu` | Abre o menu do usuário |
| `session-expired` | Abre o modal de sessão expirada |
| `emp-row-menu:<id>` | Rola até a linha e abre o menu ⋯ do funcionário |
| `trm-row-menu:<key>` | Idem, para terminal |
| `new-employee` | Abre o modal Novo funcionário |
| `new-employee-invalid` | Abre o modal e envia vazio (erro de nome) |
| `employee-created` | Cria “Joana Teixeira” e abre o detalhe com o checklist |
| `pin:<id>` | Abre Configurar/Substituir PIN |
| `pin-mismatch:<id>` | Abre o PIN, preenche 1234/1235 e envia (erro de confirmação) |
| `deactivate:<id>` | Abre a confirmação de desativação |
| `revoke-admin-role:<id>` | Abre o detalhe e tenta remover o perfil Administrador (confirmação) |
| `new-terminal` | Abre o modal Novo terminal |
| `terminal-created` | Cria “Freezer 2” e abre o detalhe com o código de ativação |
| `revoke:<key>` | Abre a confirmação de revogação |
| `revoke-ack:<key>` | Idem, com “Entendo que…” marcado |
| `t01:<estado>` | Estado da T01 (requer `view:terminal`): `start`, `camera-requesting`, `camera-scanning`, `camera-unavailable`, `camera-denied`, `manual`, `manual-filled`, `manual-incomplete`, `activating`, `manual-invalid`, `manual-network-error`, `qr-invalid`, `qr-expired`, `unavailable`, `done` |
| `t02:<estado>` | Estado da T02 (terminal já ativado): `default`, `selected`, `no-pin-notice`, `search`, `search-empty`, `loading`, `load-error`, `offline`, `empty` |
| `t04:<estado>` | T04: `home`, `ready`, `search-name`, `search-name-empty`, `product`, `product-package`, `product-no-stock`, `typing`, `invalid-code`, `looking-up`, `camera-requesting`, `camera-scanning`, `camera-denied`, `camera-unavailable`, `found-unit`, `found-pack`, `not-found`, `lookup-error`, `offline` |
| `t05:<estado>` | T05: `search`, `search-results`, `search-empty`, `search-offline`, `presentation`, `review`, `review-has-codes`, `identify`, `pin`, `confirming`, `denied`, `offline`, `conflict`, `success` |
| `t06:<estado>` | T06 Entrada: `empty`, `list`, `item-bulk`, `item-location-warning`, `item-package`, `item-package-invalid`, `choose-presentation`, `no-content`, `unknown-code`, `name-search`, `review`, `identify`, `pin`, `denied`, `offline`, `success` |
| `t07:<estado>` | T07 Retirada: `destination`, `empty`, `list`, `item-bulk`, `shortfall`, `package-out`, `review-shortfall`, `pin`, `denied`, `offline`, `success` |
| `t08:<estado>` | T08 Transferência: `destination`, `empty`, `list`, `item-bulk`, `location-warning`, `shortfall`, `package-here`, `review`, `pin`, `denied`, `success` |
| `t09:<estado>` | T09 Consultar por local: `default`, `other-location`, `pick`, `no-default`, `search`, `no-results`, `empty`, `loading`, `error`, `offline`, `package` |
| `t10:<estado>` | T10 Descarte e ajuste: `start`, `discard-reason`, `discard-other-invalid`, `adjust-in`, `list`, `package-out`, `review`, `identify`, `pin`, `denied`, `success` |
| `t11:<estado>` | T11 Etiquetas: `single`, `batch`, `printing`, `sent` |
| `t03:<estado>` | Estado da T03 (com a funcionária Marta Lima selecionada): `default`, `typing`, `ready`, `confirming`, `denied`, `unavailable`, `offline`, `success` |
| `prod-new` / `prod-new-invalid` / `prod-new-filled` / `prod-saving` / `prod-save-error` | A10: cadastro novo vazio, enviado vazio, preenchido (`demo.catalog.newProductName`), salvando, falha |
| `prod-edit:<id>` / `prod-created` / `prod-deactivate:<id>` / `prod-reactivate-conflict` / `prod-unit-conversion` / `prod-unit-conversion-fraction` / `prod-unit-change-free` | A10: editar dados, produto recém-criado, confirmação de desativação |
| `pres-new:<produto>` / `pres-new-pack:<produto>` / `pres-edit:<apresentação>` / `pres-deactivate:<apresentação>` / `pres-orphan:<unitária>` | A10: modais de apresentação (coletiva com 24 unidades; edição com conversão travada quando houver) |
| `code-add:<apresentação>` / `code-duplicate:<apresentação>` / `code-invalid:<apresentação>` / `code-saving:<apresentação>` / `code-deactivate:<código>` | A10: leitor aberto, código duplicado, dígito verificador inválido, vinculando, confirmação |
| `ref-add-duplicate` / `ref-rename:<marca>` / `cat-deactivate:<categoria>` / `loc-edit:<local>` / `loc-add-duplicate` / `loc-deactivate:<local>` | A11 |
| `trm-location:<terminal>` | A08: modal do local padrão |
| `dest-add-duplicate` / `dest-deactivate:<destino>` | A11 1.2.0: destino duplicado e confirmação de desativação |
| `stock-detail:<produto>` / `mov-detail:<movimentação>` | A12: detalhe do produto no estoque · A13: diálogo da movimentação |
| `auth:<estado>` | Estado de A01 (requer `auth:false`): `invalid-fields`, `password-visible`, `authenticating`, `success`, `wrong-credentials`, `network-error`, `unavailable`, `session-expired`, `logged-out`, `forgot`, `forgot-sending`, `forgot-network-error`, `forgot-sent`, `reset`, `reset-mismatch`, `reset-saving`, `reset-invalid-link`, `reset-done`, `login-after-reset` |

## Determinismo

- Os dados vêm de `specifications/fixtures.json`, e cada carregamento parte do zero.
- Os códigos de ativação usam um gerador com semente fixa (`fixtures.seed`): o primeiro terminal criado numa sessão sempre recebe o mesmo código.
- Fontes locais (sem Google Fonts), animações desligadas no modo captura e fuso/locale fixados pelo script de captura.
