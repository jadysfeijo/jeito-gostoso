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

## Genéricos

| testid | Elemento |
|---|---|
| `modal` | Diálogo (`role="dialog"`, título em `aria-labelledby`) |
| `modal.confirm` / `modal.cancel` | Botões do rodapé |
| `modal.error` | Erro de servidor dentro do modal |
| `toast` | Notificação (`data-type`: `ok`, `err`, `warn`, `info`) |
