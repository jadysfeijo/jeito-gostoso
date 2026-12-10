# Guia de handoff para Angular

O protótipo é HTML/CSS/JS sem framework, feito para ser lido. **Não copie o JavaScript dele para o Angular.** Use-o como referência de comportamento. CSS e tokens podem ser reaproveitados quase direto.

## O que reaproveitar

| Do protótipo | No Angular |
|---|---|
| `design-system/tokens.json` | Gerar `_tokens.scss` ou CSS custom properties no build (ex.: Style Dictionary). As variáveis de `prototypes/styles/tokens.css` podem ser usadas como estão |
| `prototypes/styles/components.css` | Base para os estilos de cada componente `jg-*` (encapsular por componente) |
| `prototypes/styles/app.css` | Shell, grids de página e container queries |
| `prototypes/assets/fonts` | Mesmos arquivos (OFL), servidos pelo app |
| `specifications/fixtures.json` | Mocks de testes e Storybook |
| `data-testid` | Mesmos valores, nos elementos equivalentes |

## O que NÃO implementar

- A barra do protótipo, o seletor de viewport e o seletor “Simular”.
- Etiquetas roxas “Pendência técnica” e a caixa “Só no protótipo / Simular ativação”.
- O selo “Dados fictícios” do painel.
- A latência simulada (850ms) e o gerador de código com semente.
- A demonstração de teclado do terminal com o PIN fixo `1234`.

## Mapa sugerido de componentes

| Componente | Responsabilidade | Spec |
|---|---|---|
| `jg-shell` | Layout: sidebar + topbar + `<router-outlet>` com `container-type: inline-size` | A02 |
| `jg-sidebar`, `jg-topbar`, `jg-user-menu`, `jg-drawer` | Navegação | A02, design-system/responsive.md |
| `jg-button`, `jg-field`, `jg-select`, `jg-checkbox`, `jg-switch`, `jg-badge`, `jg-card` | Básicos | components.md |
| `jg-table` + `jg-list-card` + `jg-row-menu` + `jg-pagination` | Listas com alternância tabela/cards | components.md, A03, A07 |
| `jg-dialog` (CDK Dialog) + `jg-confirm-dialog` | Modais e bottom sheet | components.md |
| `jg-toast` (serviço) | Notificações, no máximo 2 | components.md |
| `jg-empty-state`, `jg-skeleton`, `jg-alert`, `jg-offline-banner` | Feedback | components.md |
| `DashboardPage`, `EmployeesListPage`, `EmployeeDetailPage`, `TerminalsListPage`, `TerminalDetailPage` | Telas | A02–A08 |
| `RoleSwitchRow`, `PinDialog`, `NewEmployeeDialog`, `NewTerminalDialog`, `ActivationCodeCard`, `RevokeTerminalDialog` | Partes de tela | A04–A08 |

## Rotas sugeridas

| Protótipo (`page`) | Rota Angular |
|---|---|
| (A01) login | `/login` (`?next=/admin/...`, só rotas internas) |
| (A01) recuperar senha | `/login/recuperar` |
| (A01) nova senha (URL de retorno do e-mail do Supabase) | `/login/nova-senha` |
| (T01–T03) app do terminal | `/terminal` (rota própria, fora do shell administrativo, sem login de administrador) |
| `painel` | `/admin` |
| `funcionarios` | `/admin/funcionarios` (filtros em query params: `?status=ativos&pin=sem`) |
| `funcDet` | `/admin/funcionarios/:id` (`#permissoes` para a âncora de Permissões) |
| `terminais` | `/admin/terminais?status=pendente` |
| `trmDet` | `/admin/terminais/:id` |

Os filtros vindos do painel (A02-AC04) devem chegar por query params, para o link ser compartilhável.

## Endpoints citados no briefing

| Ação | Endpoint | Telas |
|---|---|---|
| Entrar / sair / recuperar senha | **Supabase Auth no cliente** (sem endpoint NestJS) | A01 |
| Verificar perfil admin | `GET admin/me` → 200 / 401 / 403 / 503 (prefixo: OQ-14) | A01, guard de todas as rotas |
| Criar funcionário | `POST /admin/employees` | A04 |
| Ativar/desativar | `PATCH /admin/employees/:id/active` | A03, A04 |
| Conceder/revogar papel | `PATCH /admin/employees/:id/role` | A05 |
| Status/configurar PIN | `GET/POST /admin/employees/:id/pin` | A06 |
| Criar/revogar terminal | `POST /admin/terminals` · `DELETE /admin/terminals/:id` | A08 |
| Confirmar operação com PIN | `POST /terminal/operations/confirm` | T03 |
| Listar funcionários/terminais, editar nome, ativação | **não identificados** (OQ-01, OQ-02, OQ-07, OQ-09) | A03, A04, A07, A08 |

## Pontos de atenção

- **Container queries:** os breakpoints de conteúdo (900/760/720/640/520) medem a área `.content`, não a janela.
- **Foco e teclado:** modal com foco preso e devolvido ao gatilho; Esc fecha menus, gaveta e modais (menos a sessão expirada e durante envio).
- **Segurança:** o PIN nunca vem do backend; o código de ativação só existe na resposta da criação e não deve ser guardado em estado persistente.
- **QR Code (A08 v1.1.0):** gerar no cliente com biblioteca local (o protótipo usa `qrcode-generator`, MIT), nível de correção M, conteúdo igual ao código. Nunca usar API externa de QR. A leitura no terminal (T01) será especificada com a tela; considerar `BarcodeDetector` com fallback para uma biblioteca local de leitura.
- **PIN:** exatamente 4 dígitos (A06 v2.0.0). Atenção: o backend atual exige 6 (OQ-19).
- **Terminal (T01):** câmera via `getUserMedia` só depois do toque em “Ler QR Code”; leitura com `BarcodeDetector` e fallback local (nunca serviço externo). Sessão do terminal = sessão anônima do Supabase vinculada ao terminal (`GET terminal/me`); mecanismo de ativação pendente (OQ-18). Nada de PIN ou dado de funcionário em armazenamento local.
- **Terminal (T03):** PIN só em memória (sinal ou campo do componente), nunca em `FormControl` persistido, storage, log ou URL; apagado no envio, no cancelamento e ao sair. Um toque em Confirmar = uma requisição; sem retry automático (nem por interceptor HTTP). A tela trata só `ok`, `denied`, `unavailable` e erro de rede.
- **Terminal (T02):** lista de `GET /terminal/employees` (OQ-20 resolvida), com só `id`, nome e “tem PIN”; a seleção vive em memória e é descartada ao concluir ou cancelar a operação.
- **Textos:** copie os textos das specs literalmente. Eles fazem parte dos critérios de aceite.

## Módulo 2 · Catálogo (A09–A11, em revisão)

- **Regras:** `docs/modules/module2-catalog-decisions.md` (M2-R01…R13). Não inventar regra fora dali; dúvidas viram `OQ-M2-xx`.
- **Inteiros sempre:** quantidades na unidade-base, sem arredondar (`LIB-UNITS`). Os campos aceitam só dígitos e recusam vírgula e ponto.
- **Leitor de código:** componente único (`jg-code-reader`) para leitor USB, câmera e digitação; Enter envia; detecção de tipo e dígito verificador GS1 no cliente só para orientar; a unicidade (M2-R07) é do servidor, que deve devolver o produto e a apresentação donos do código para a mensagem de duplicado.
- **Conversão travada:** usar `conversion_locked_at` vindo da API para desabilitar campos; nunca inferir no cliente.
- **Rotas sugeridas:** `/admin/produtos`, `/admin/produtos/novo`, `/admin/produtos/:id`, `/admin/produtos/:id/editar`, `/admin/produtos/categorias-e-marcas`.
- **Nada é apagado:** só existem ações de desativar (e reativar em A11).

## Módulo 2 · Terminal (T04, T05, em revisão)

- **Tela inicial do terminal ativado: T04.** Consulta sem PIN (`GET /terminal/catalog/lookup`). Conferir o dígito verificador no aparelho antes de chamar; nunca enviar código vazio.
- **Leitor USB:** o campo fica focado na T04; o leitor digita e manda Enter. Câmera: usar uma lib de leitura de código de barras (EAN/UPC/GTIN e Code 128 para “Outro”) com o mesmo fluxo de permissão da T01.
- **T05 reusa T02 e T03** com um contexto de operação (`jg_barcode_link`): mesma regra de PIN só em memória, uma chamada por toque, sem retry automático. Recusa por papel é a mesma `denied` genérica.
- **Conflito:** tratar a resposta de conflito do vínculo (OQ-M2-06) como estado próprio, sem tentar de novo.

## Locais de armazenamento (A11 1.1.0, A07 1.1.0, A08 1.2.0, em revisão)

- Modelo sugerido (não existe no backend): `storage_locations(id, name, storage_type ['dry','refrigerated','frozen'], active, …)`, nome único entre ativos sem diferenciar caixa e acentos; `terminals.default_location_id null`. Nada é apagado.
- A consulta por local no terminal é do Módulo 3; no Módulo 2 só existem o cadastro e o local padrão do terminal.

## Ícones
- Use `design/design-system/icons/` (SVG por ícone) ou `icons.json` (índice com o conteúdo de cada SVG). Não copie SVGs do protótipo nem troque por outra biblioteca: os desenhos e nomes são os do design. Regras em `design/design-system/icons.md`.
