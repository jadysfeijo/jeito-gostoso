# Catálogo de `data-testid`

Contrato entre design, implementação e QA. A implementação Angular **deve** expor os mesmos `data-testid` nos elementos equivalentes, para que os testes automatizados rodem igual no protótipo e no produto. `npm run validate` garante que todo id citado nas specs existe no protótipo.

Convenção: `<área>.<elemento>`, em minúsculas e com hífen. Atributos auxiliares (`data-id`, `data-key`, `data-kind`, `data-count`, `data-value`, `data-status`, `data-type`) carregam o valor que o teste precisa verificar.

## Login e recuperação (A01)

| testid | Elemento |
|---|---|
| `auth.screen` | Tela de autenticação (`data-view`: `login`, `forgot`, `sent`, `reset`, `invalid`, `done`) |
| `auth.alert` | Alerta do login (`data-kind`: `invalid`, `network`, `unavailable`, `expired`, `loggedOut`, `resetDone`) |
| `auth.email` / `auth.password` / `auth.password-toggle` | Campos do login e mostrar/ocultar |
| `auth.forgot-link` / `auth.submit` | Esqueci minha senha / Entrar |
| `auth.back-to-login` | Voltar para o login |
| `auth.forgot-email` / `auth.forgot-submit` / `auth.forgot-alert` | Recuperar senha |
| `auth.forgot-sent` / `auth.resend` | Confirmação neutra / Enviar de novo |
| `auth.new-password` / `auth.confirm-password` (+ `-toggle`) / `auth.reset-submit` / `auth.reset-alert` | Criar nova senha |
| `auth.reset-invalid` / `auth.request-new-link` | Link inválido ou expirado |
| `auth.reset-done` / `auth.go-to-login` | Senha alterada |
| `proto.box` `proto.fill-admin` `proto.open-reset-link` `proto.open-expired-link` | **Só no protótipo.** Não implementar |

## Shell (A02)

| testid | Elemento |
|---|---|
| `shell.sidebar` | Menu lateral (ausente abaixo de 640px, exceto dentro da gaveta) |
| `nav.<key>` | Item de menu. `key`: `painel`, `funcionarios`, `terminais`. Item atual tem `aria-current="page"` |
| `shell.collapse` | Recolher/expandir menu (só desktop) |
| `shell.logout` | Sair, no rodapé do menu |
| `shell.header` | Cabeçalho |
| `shell.menu-toggle` | Botão ☰ (tablet e mobile) |
| `shell.breadcrumb` | Trilha de navegação (oculta abaixo de 640px) |
| `shell.user-menu` | Botão do usuário (`aria-expanded`) |
| `shell.user-menu.logout` | “Sair” no menu do usuário |
| `shell.offline-banner` | Banner sem conexão |
| `state.session-loading` | Tela “Verificando sua sessão…” |
| `state.access-denied` | Tela “Acesso não autorizado” |
| `state.loading` | Skeleton de conteúdo |
| `state.load-error` | Erro de carregamento com “Tentar de novo” |
| `state.read-only` | Alerta “Somente consulta” |

## Painel (A02)

| testid | Elemento |
|---|---|
| `dash.card-employees` | Atalho Funcionários |
| `dash.card-terminals` | Atalho Terminais |
| `dash.pending` | Card Pendências de configuração |
| `dash.pending-total` | Badge com o total de ocorrências (`data-value` = número) |
| `dash.pending-item` | Linha de pendência. `data-kind`: `employee-without-pin`, `employee-without-role`, `terminal-pending-activation`; `data-count` = ocorrências |
| `dash.pending-action` | Botão da linha de pendência |
| `dash.first-steps` | Card Primeiros passos (sem cadastros) |
| `dash.terminal-status` | Card Status dos terminais |

## Funcionários (A03–A06)

| testid | Elemento |
|---|---|
| `emp-list.new` | Botão Novo funcionário (cabeçalho) |
| `emp-list.search` | Busca |
| `emp-list.filter-status` / `emp-list.filter-role` / `emp-list.filter-pin` | Filtros |
| `emp-list.count` | Contador (“12 funcionários” ou “3 resultados de 12”) |
| `emp-list.clear-filters` | Limpar filtros |
| `emp-list.table` / `emp-list.row` | Tabela / linha (`data-id`) |
| `emp-list.cards` / `emp-list.card` | Lista em cards no mobile / card (`data-id`) |
| `emp-list.row-actions` | Botão ⋯ |
| `emp-list.pagination` | Paginação |
| `emp-list.empty` / `emp-list.no-results` | Nenhum cadastro / nenhum resultado |
| `row-menu.details` `row-menu.permissions` `row-menu.pin` `row-menu.deactivate` `row-menu.reactivate` | Itens do menu ⋯ |
| `emp-new.name` | Campo Nome no modal Novo funcionário |
| `emp-detail.name` / `emp-detail.badges` | Nome (h1) / badges de status e PIN |
| `emp-detail.checklist` | Checklist pós-cadastro |
| `emp-detail.inactive-alert` | Alerta de funcionário inativo |
| `emp-detail.deactivate` / `emp-detail.reactivate` | Ações de status |
| `emp-detail.permissions` | Card Permissões |
| `emp-detail.role.<key>` | Interruptor do papel (`administrator`, `stock_manager`, `operator`) |
| `emp-detail.pin-card` / `emp-detail.pin-action` | Card PIN / Configurar ou Substituir PIN |
| `emp-detail.edit-name` | Editar nome (desabilitado: depende de endpoint) |
| `pin.new` / `pin.confirm` | Campos do modal de PIN |

## Terminais (A07–A08)

| testid | Elemento |
|---|---|
| `trm-list.new` `trm-list.search` `trm-list.filter-status` `trm-list.count` | Cabeçalho e filtros |
| `trm-list.table` / `trm-list.row` | Tabela / linha (`data-key`, `data-status`: `ativo`, `pendente`, `revogado`) |
| `trm-list.cards` / `trm-list.card` | Versão mobile |
| `trm-list.row-actions` | Botão ⋯ |
| `trm-list.empty` | Nenhum terminal |
| `row-menu.details` `row-menu.activation` `row-menu.revoke` | Itens do menu ⋯ |
| `trm-new.name` | Campo Nome do terminal |
| `trm-detail.name` / `trm-detail.badges` | Nome / status e identificação |
| `trm-detail.code-card` / `trm-detail.code` | Card e texto do código de ativação (só logo após o cadastro) |
| `trm-detail.qr` | QR Code com o mesmo código (só logo após o cadastro) |
| `trm-detail.copy-code` / `trm-detail.ack-code` | Copiar / “Já anotei, ocultar código” |
| `trm-detail.activation` | Card “Como ativar este terminal” |
| `trm-detail.revoke` | Revogar terminal |
| `trm-detail.revoked-alert` | Alerta de terminal revogado |
| `revoke.ack` | Checkbox “Entendo que…” |
| `proto.simulate-activation` | **Só no protótipo.** Não implementar |

## Terminal · T01 Ativação

| testid | Elemento |
|---|---|
| `term.app` | Raiz do app do terminal (`data-screen`: `start`, `camera`, `manual`, `activating`, `error`, `done`) |
| `term.topbar` / `term.name` / `term.connection` | Barra superior / nome do terminal ativado / status da conexão (`data-online`) |
| `t01.start` `t01.scan` `t01.type-code` `t01.back` | Início e navegação |
| `t01.camera` (`data-state`: `requesting`, `scanning`) / `t01.viewfinder` | Leitura do QR Code |
| `t01.camera-unavailable` / `t01.camera-denied` / `t01.camera-retry` | Câmera indisponível / permissão negada / tentar de novo |
| `t01.manual` `t01.code` `t01.code-count` `t01.activate` | Digitação do código |
| `t01.activating` | Ativando |
| `t01.alert` / `t01.error` (`data-kind`) / `t01.retry` | Erro na digitação / tela de erro da leitura / tentar de novo |
| `t01.done` `t01.done-name` `t01.continue` | Ativado → T02 |
| `proto.scan-valid` `proto.scan-invalid` `proto.scan-expired` `proto.fill-valid` `proto.fill-invalid` `proto.fill-expired` `proto.reset-terminal` | **Só no protótipo.** Não implementar |

## Terminal · T02 Identificação

| testid | Elemento |
|---|---|
| `t02.screen` | Tela (`data-state`: `ok`, `loading`, `error`, `network`, `empty`) |
| `t02.search` / `t02.clear-search` | Busca / limpar busca |
| `t02.list` / `t02.employee` | Grade / cartão (`data-id`, `data-pin`, `aria-pressed`, `aria-disabled` sem PIN) |
| `t02.notice` | Aviso de funcionário sem PIN (`data-id`) |
| `t02.no-results` / `t02.empty` | Busca sem resultado / nenhum elegível |
| `t02.loading` / `t02.error` (`data-kind`) / `t02.retry` | Carregando / erro / tentar de novo |
| `t02.selected-bar` / `t02.selected-name` / `t02.continue` | Barra inferior / quem vai operar / Continuar |

## Terminal · T03 Confirmação por PIN

| testid | Elemento |
|---|---|
| `t03.screen` | Tela (`data-state`: `idle`, `confirming`, `denied`, `unavailable`, `network`) |
| `t03.operation` / `t03.operation-name` | Cartão da operação (`data-operation-id`) / nome exibido |
| `t03.employee` | Funcionário que autoriza (`data-id`) |
| `t03.pin-dots` | Pontos do PIN (`data-filled` 0–4; nunca o valor) |
| `t03.key` / `t03.backspace` | Tecla numérica (`data-key`) / apagar último dígito |
| `t03.message` | Mensagem de resultado (`data-kind`: `denied`, `unavailable`, `network`) |
| `t03.cancel` / `t03.confirm` | Cancelar (volta à T02) / Confirmar (envio único) |
| `t03.success` / `t03.done` | Operação confirmada / Concluir (volta à T02) |


## Terminal · T02 (1.1.0) e T03 em modo vínculo

| testid | Elemento |
|---|---|
| `t02.back` | Voltar (T04 ou revisão da T05) |
| `t03.operation` com `data-operation-type="jg_barcode_link"` | Operação de vínculo na T03 |

## Terminal · T04 Consultar produto

| testid | Elemento |
|---|---|
| `t04.home` / `t04.opt-search` / `t04.opt-location` / `t04.opt-withdraw` | Menu inicial (local e retirada: “Em breve”) |
| `t04.screen` / `t04.back` | Busca (`data-state`: `ready`, `results`, `looking`, `invalid`, `length`, `empty`, `unavailable`, `network`) / Início |
| `t04.results` / `t04.product` / `t04.no-results` | Resultados pelo nome |
| `t04.product-view` / `t04.presentations` / `t04.presentation-item` / `t04.stock` / `t04.home-link` | Produto pelo nome / embalagens / saldo (Módulo 3) / Início |
| `proto.terminal-go` / `proto.lookup-name` | **Só no protótipo**: atalho “Ir para” e exemplo de nome |
| `t04.camera` / `t04.camera-view` / `t04.viewfinder` / `t04.camera-cancel` | Câmera |
| `t04.camera-denied` / `t04.camera-unavailable` / `t04.type-code` / `t04.camera-retry` | Câmera bloqueada ou indisponível |
| `code-reader` `code-reader.input` | Campo “Nome ou código” (Leitor de código no tema do terminal; tipo detectado em `data-sym`) |
| `t04.submit` / `t04.message` (`data-kind`) | Consultar / mensagem |
| `t04.found` / `t04.result` / `t04.code` | Resultado |
| `t04.product-name` `t04.presentation` `t04.kind` `t04.brand` `t04.quantity` `t04.storage` | Campos do resultado |
| `t04.not-found` / `t04.link` / `t04.again` | Não cadastrado / vincular (gestor) / ler outro |
| `t04.reference-check` | Conferência de acesso (teste) → T02 |
| `proto.lookup-unit` `proto.lookup-pack` `proto.lookup-new` `proto.lookup-invalid` `proto.read-unit` `proto.read-pack` `proto.read-new` | **Só no protótipo** |

## Terminal · T05 Vincular código

| testid | Elemento |
|---|---|
| `t05.screen` (`data-state`: `search`, `presentation`, `review`) / `t05.back` / `t05.step` / `t05.code` | Etapas |
| `t05.search` `t05.clear-search` `t05.search-hint` `t05.results` `t05.product` `t05.no-results` `t05.error` | Busca de produto |
| `t05.presentations` `t05.presentation` (`data-kind`) `t05.no-presentations` | Apresentação |
| `t05.summary` `t05.summary-product` `t05.summary-presentation` `t05.has-codes` `t05.continue` `t05.change` | Revisão |
| `t05.success` / `t05.conflict` / `t05.conflict-owner` / `t05.check` / `t05.done` | Fim |

## Leitor de código (DS)

| testid | Elemento |
|---|---|
| `code-reader` | Componente (`data-sym`: tipo detectado ou escolhido) |
| `code-reader.input` / `code-reader.camera` / `code-reader.type` | Campo / botão da câmera / tipo |
| `code-reader.message` | Mensagem (`data-kind`: `empty`, `length`, `digit`, `dup`, `fail`, `ok`, `other`) |
| `code-reader.camera-dialog` | Visor da câmera (admin) |
| `proto.camera-read` | **Só no protótipo.** Simula a leitura |

## Produtos (A09)

| testid | Elemento |
|---|---|
| `nav.produtos` | Item do menu (A02 1.2.0) |
| `prod-list.new` / `prod-list.refs` | Novo produto / Categorias e marcas |
| `prod-list.search` `prod-list.filter-category` `prod-list.filter-mode` `prod-list.filter-storage` `prod-list.filter-status` | Filtros |
| `prod-list.count` / `prod-list.clear-filters` | Contagem / limpar filtros |
| `prod-list.table` / `prod-list.row` · `prod-list.cards` / `prod-list.card` | Tabela e cards (`data-id`) |
| `prod-list.pagination` / `prod-list.empty` / `prod-list.no-results` | Paginação / vazio / sem resultado |

## Produto (A10)

| testid | Elemento |
|---|---|
| `prod-form` / `prod-form.errors` / `prod-form.error` / `prod-form.save` | Formulário / resumo de erros / falha ao salvar / salvar |
| `prod-form.name` `prod-form.category` `prod-form.min-stock` `prod-form.min-unit` | Campos |
| `prod-form.unit-g` `prod-form.unit-ml` `prod-form.unit-un` | Unidade-base |
| `prod-form.mode-bulk` `prod-form.mode-package` | Identificação |
| `prod-form.storage-dry` `prod-form.storage-refrigerated` `prod-form.storage-frozen` | Armazenamento |
| `prod-detail.name` / `prod-detail.badges` / `prod-detail.data` / `prod-detail.mode-help` | Detalhe |
| `prod-detail.created` / `prod-detail.inactive-alert` / `prod-detail.edit` / `prod-detail.deactivate` | Alertas e ações |
| `prod-detail.reactivate` / `pres.reactivate` / `pres.inactive-item` | Reativar produto / reativar apresentação / item inativo |
| `prod-form.unit-change-note` / `prod-form.mode-locked` | Edição: aviso de troca de unidade / identificação travada |
| `prod-form.conversion` `prod-form.conversion-from` `prod-form.conversion-to` `prod-form.conversion-preview` `prod-form.conversion-error` | Conversão ao trocar a unidade com estoque |
| `pres.orphans` | Bloco “Coletivas de unitárias inativas” |
| `prod-detail.cascade` | Aviso na confirmação: apresentações e códigos que serão desativados junto |
| `pres.section` / `pres.new` / `pres.empty` / `pres.inactive` | Seção de apresentações |
| `pres.item` (`data-id`, `data-kind`: `unit`, `pack`) / `pres.name` / `pres.equivalence` / `pres.locked` | Apresentação |
| `pres.edit` / `pres.deactivate` / `pres.deactivate-dialog` | Ações |
| `pres.form` `pres.form-kind-unit` `pres.form-kind-pack` `pres.form-brand` `pres.form-description` `pres.form-content` `pres.form-contains` `pres.form-quantity` `pres.form-pack-description` `pres.form-equivalence` | Modal de apresentação |
| `pres.locked-alert` / `pres.replace` | Conversão travada / Desativar e criar nova |
| `pres.codes` / `pres.no-code-warning` | Códigos da apresentação / aviso “Sem código de barras” |
| `code.item` (`data-code`) / `code.add` / `code.form` / `code.save` / `code.cancel` / `code.deactivate` / `code.duplicate-owner` | Códigos |

## Categorias, marcas e locais (A11)

| testid | Elemento |
|---|---|
| `cat-refs.categories` / `cat-refs.brands` | Cards |
| `cat-refs.category-input` `cat-refs.category-add` · `cat-refs.brand-input` `cat-refs.brand-add` | Adicionar |
| `cat-refs.category` / `cat-refs.brand` | Linha (`data-id`) |
| `cat-refs.category-rename` `cat-refs.category-rename-input` `cat-refs.category-rename-save` · `cat-refs.brand-rename` `cat-refs.brand-rename-input` `cat-refs.brand-rename-save` | Renomear |
| `cat-refs.category-toggle` / `cat-refs.brand-toggle` | Desativar / Reativar |
| `cat-refs.category-error` / `cat-refs.brand-error` / `cat-refs.empty` | Erros / lista vazia |
| `cat-refs.locations` `cat-refs.location-input` `cat-refs.location-type` `cat-refs.location-add` `cat-refs.location` `cat-refs.location-rename` `cat-refs.location-rename-input` `cat-refs.location-rename-type` `cat-refs.location-rename-save` `cat-refs.location-toggle` `cat-refs.location-error` | Locais de armazenamento (1.1.0) |
| `trm-list.location` / `trm-new.location` / `trm-detail.location` / `trm-detail.change-location` / `trm-detail.location-dialog` / `trm-detail.location-select` | Local padrão do terminal (A07 1.1.0, A08 1.2.0) |

## Estoque no terminal (Módulo 3: T04 1.1.0, T06–T11)

| testid | Elemento |
|---|---|
| `t04.opt-receipt` / `t04.opt-withdraw` / `t04.opt-transfer` / `t04.opt-correction` / `t04.opt-location` | Opções do menu (T04 1.1.0) |
| `t04.stock` (`data-total`, `data-state`) / `t04.stock-locations` / `t04.stock-location` (`data-id`) | Saldo real no produto |
| `t06.screen` / `t07.screen` / `t08.screen` / `t10.screen` (`data-state`: `empty`, `list`; `data-op`) | Lista de itens da operação |
| `t06.review` / `t07.review` / `t08.review` / `t10.review` | Revisão |
| `t06.success` / `t07.success` / `t08.success` / `t10.success` | Sucesso |
| `op.back` / `op.camera` / `op.results` / `op.result` / `op.no-results` / `op.empty` | Lista: voltar, câmera, busca por nome (T06) e vazio |
| `op.message` (`data-kind`: `unknown`, `invalid`, `pkg-out`, `pkg-unknown`, `pkg-dup`, `pkg-here`, `pkg-receipt`, `pkg-adjust-in`, `package-name`, `network`, `unavailable`, `added`) | Mensagem do campo de leitura |
| `op.context` / `op.change-context` | Destino (T07), local de destino (T08) ou motivo (T10) no topo |
| `op.bottom` / `op.go-review` | Barra inferior e “Revisar” |
| `op.item` (`data-type`: `bulk`, `newpkg`) / `op.item-name` / `op.item-cancel` / `op.item-add` | Formulário do item |
| `op.qty-minus` / `op.qty` / `op.qty-plus` / `op.equivalence` / `op.error-qty` | Quantidade contada e equivalência |
| `op.expiry` / `op.location` / `op.error-location` / `op.location-warning` / `op.shortfall` | Validade, local, aviso de tipo e saldo insuficiente |
| `op.value` / `op.error-value` / `op.presentation` | Valor da compra e apresentação (PACKAGE) |
| `op.package-row` / `op.package-qty` / `op.package-expiry` / `op.package-remove` / `op.package-add` / `op.error-package-qty` | Embalagens novas (PACKAGE) |
| `op.review-shortfall` / `op.review-labels` / `op.confirm` / `op.add-more` | Revisão |
| `op.success-shortfall` / `op.again` / `op.home` | Sucesso |
| `t06.choose` / `t06.presentation` / `t06.no-content` / `t06.no-content-back` / `t06.codes` / `t06.print-labels` | Entrada: escolher embalagem, sem conteúdo, códigos gerados |
| `t07.destination` / `t07.destination-option` / `t07.no-destinations` | Retirada: destino |
| `t08.destination` / `t08.location-option` | Transferência: local de destino |
| `t10.start` / `t10.mode-discard` / `t10.mode-adjust-out` / `t10.mode-adjust-in` | Descarte e ajuste: tipo |
| `t10.reason-expired` / `t10.reason-spoiled` / `t10.reason-damaged` / `t10.reason-other` / `t10.note` / `t10.error-reason` / `t10.error-note` / `t10.continue` | Motivo |
| `t09.screen` (`data-state`) / `t09.back` / `t09.location` / `t09.change-location` / `t09.search` / `t09.clear-search` / `t09.count` | Consultar por local |
| `t09.list` / `t09.product` / `t09.product-total` / `t09.lot` / `t09.package` (`data-code`) | Conteúdo do local |
| `t09.empty` / `t09.no-results` / `t09.loading` / `t09.error` / `t09.retry` | Estados |
| `t09.pick` / `t09.location-option` | Escolher local |
| `t09.package-view` / `t09.package-name` / `t09.package-code` / `t09.package-quantity` / `t09.reprint` / `t09.package-back` | Embalagem |
| `t11.screen` (`data-state`: `ready`, `printing`, `sent`) / `t11.back` / `t11.preview` / `t11.print` / `t11.pdf` / `t11.sent` | Etiquetas |
| `t11.label` (`data-code`) / `t11.qr` / `t11.label-name` / `t11.label-quantity` / `t11.label-code` | Etiqueta 60 × 40 mm |
| `t03.operation` (`data-operation-type`: `jg_stock_receipt`, `jg_stock_withdrawal`, `jg_stock_transfer`, `jg_stock_correction`) | Cartão da operação na T03 |

## Lista de itens da operação (DS-COMPONENTS 1.3.0)

| testid | Elemento |
|---|---|
| `oplist` | Lista |
| `oplist.item` (`data-id`, `data-type`: `bulk`, `newpkg`, `pkg`) / `oplist.name` / `oplist.quantity` / `oplist.base` | Linha |
| `oplist.warning` (`data-kind`: `shortfall`, `location-type`) / `oplist.remove` | Aviso e remover |
| `ds.oplist` | Exemplo na página do Design System |

## Estoque e movimentações no painel (A12, A13; A09 1.1.0, A10 1.2.0, A11 1.2.0)

| testid | Elemento |
|---|---|
| `nav.estoque` / `nav.movimentacoes` | Menu lateral (A02 1.3.0) |
| `stock-list.movements` / `stock-list.summary` / `stock-list.summary-low` / `stock-list.summary-none` | A12: cabeçalho e resumo |
| `stock-list.search` / `stock-list.filter-category` / `stock-list.filter-location` / `stock-list.filter-storage` / `stock-list.filter-situation` / `stock-list.clear-filters` / `stock-list.count` | A12: filtros |
| `stock-list.table` / `stock-list.row` (`data-id`, `data-sit`: `ok`, `low`, `none`) / `stock-list.total` / `stock-list.cards` / `stock-list.card` / `stock-list.pagination` | A12: lista |
| `stock-list.empty` / `stock-list.no-results` | A12: vazio e sem resultados |
| `stock-detail.name` / `stock-detail.product` / `stock-detail.low` / `stock-detail.none` / `stock-detail.total` | A12: detalhe |
| `stock-detail.locations` / `stock-detail.location` / `stock-detail.lot` / `stock-detail.package` / `stock-detail.empty` | A12: onde está |
| `stock-detail.movements` / `stock-detail.movement` / `stock-detail.all-movements` | A12: últimas movimentações |
| `mov-list.stock` / `mov-list.filter-period` / `mov-list.filter-kind` / `mov-list.filter-product` / `mov-list.filter-location` / `mov-list.filter-employee` / `mov-list.filter-destination` / `mov-list.filter-divergence` / `mov-list.clear-filters` / `mov-list.count` | A13: filtros |
| `mov-list.table` / `mov-list.row` (`data-id`, `data-kind`, `data-divergence`) / `mov-list.cards` / `mov-list.card` / `mov-list.pagination` / `mov-list.empty` / `mov-list.no-results` | A13: lista |
| `mov.divergence` / `mov.detail` / `mov.item` / `mov.item-applied` / `mov.item-shortfall` | A13: selo e detalhe |
| `prod-list.stock` / `prod-list.filter-low` | A09 1.1.0 |
| `prod-detail.stock` / `prod-detail.stock-total` / `prod-detail.stock-location` / `prod-detail.stock-open` / `prod-detail.stock-movements` | A10 1.2.0 |
| `cat-refs.destinations` `cat-refs.destination-input` `cat-refs.destination-add` `cat-refs.destination` `cat-refs.destination-rename` `cat-refs.destination-rename-input` `cat-refs.destination-rename-save` `cat-refs.destination-toggle` `cat-refs.destination-error` | A11 1.2.0: destinos de retirada |

## Genéricos

| testid | Elemento |
|---|---|
| `modal` | Diálogo (`role="dialog"`, título em `aria-labelledby`) |
| `modal.confirm` / `modal.cancel` | Botões do rodapé |
| `modal.error` | Erro de servidor dentro do modal |
| `toast` | Notificação (`data-type`: `ok`, `err`, `warn`, `info`) |
