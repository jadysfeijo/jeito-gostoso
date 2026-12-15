---
id: A10
name: Produto — cadastro, detalhe, apresentações e códigos
version: 1.2.0
status: approved
approved_at: 2026-12-14
route: { page: prodDet, prod: <id> }
references: screens/A10/
briefing: "docs/modules/module2-design-brief.md (A10); regras M2-R01…R13 em docs/modules/module2-catalog-decisions.md"
---

# A10 · Produto: cadastro, detalhe, apresentações e códigos · 1.2.0 APROVADO (14/12/2026)

> **1.2.0 (14/12/2026, Módulo 3), aprovado.** O resto é igual à 1.1.0 aprovada.
> - Card **Estoque** no topo da coluna lateral (`prod-detail.stock`): selo da situação, saldo total (`prod-detail.stock-total`), mínimo, saldo por local (`prod-detail.stock-location`) e os atalhos **Ver no estoque** (`prod-detail.stock-open` → detalhe da A12) e **Movimentações** (`prod-detail.stock-movements` → A13 filtrada pelo produto).
> - O saldo usado na troca de unidade-base (OQ-M2-05) passa a ser o saldo real (lotes + embalagens em estoque). A conversão multiplica lotes e embalagens pelo fator.
> - A primeira movimentação de uma apresentação trava a conversão (M3-R16), mostrando o selo “Conversão travada” já existente.
> - Pendência técnica do card “Como é identificado” atualizada para “Etiqueta JG com QR: T11 (Módulo 3)”.
> - **A10-AC22** O card Estoque mostra o mesmo saldo da A12, por local, e os atalhos abrem a A12 e a A13 filtrada.


> **1.1.0 (09/12/2026), decisões de produto do mesmo dia:**
> - Desativar o produto desativa em cascata as apresentações e os códigos (OQ-M2-03, parte do produto).
> - A unidade-base pode mudar na edição; a forma de identificação não (OQ-M2-01).
> - Produto e apresentação podem ser reativados (OQ-M2-02).
> - A apresentação **mantém a descrição** livre e obrigatória (OQ-M2-04, 10/12/2026).
> - Desativar apresentação, categoria ou marca **não altera o que já está registrado** (OQ-M2-03, 10/12/2026).
>
> - Trocar a unidade com itens em estoque pede um fator de conversão; sem estoque, troca direto (OQ-M2-05, 10/12/2026).
>
> A 1.0.0 foi aprovada em 09/12/2026.

## Objetivo
Cadastrar o produto (o item consolidado no estoque), suas apresentações (marcas e tamanhos, unitárias e coletivas) e os códigos de barras de cada apresentação. **Nenhum código é exigido no cadastro** (M2-R05, M2-R06).

## Regras aplicadas (fonte: `docs/modules/module2-catalog-decisions.md`)
| Regra | Na interface |
|---|---|
| M2-R01 | Conteúdo, quantidade da coletiva e estoque mínimo aceitam só inteiros; vírgula ou ponto dão erro. Nada é arredondado |
| M2-R02 | Uma unidade-base por produto. Todas as apresentações “somam no mesmo estoque, em g/ml/un” |
| M2-R03 | Só dois níveis: unitária e coletiva. A coletiva contém N ≥ 2 de **uma** unitária ativa do mesmo produto; não existe coletiva de coletiva |
| M2-R04 | Conteúdo padrão opcional, explicado como pré-preenchimento. Produto em `un`: conteúdo fixo 1, campo desabilitado |
| M2-R05/R06 | Código opcional em qualquer apresentação; aviso discreto em produto `bulk` |
| M2-R07 | Código duplicado é recusado mostrando a qual produto e apresentação ele pertence |
| M2-R08 | Leitor de código (DS): leitor USB, câmera e digitação; dígito verificador só em EAN-8, EAN-13, UPC-A e GTIN-14 |
| M2-R09 | Com `conversion_locked_at`, os campos de conversão aparecem travados, com o caminho “Desativar e criar nova” |
| M2-R10 | Conservação recomendada, opcional: seco, refrigerado ou congelado. Onde o item fica é escolhido na entrada de estoque. Não existe campo “exige etiqueta” |
| M2-R11 | Estoque mínimo opcional, inteiro, com a unidade ao lado |
| M2-R13 | Nada é apagado: só “Desativar” |

## Cadastro e edição (`page=prodForm`, `prod-form`)
Página (não modal), em 5 blocos numerados:

| Bloco | Campos | testid | Validação |
|---|---|---|---|
| 1 Identificação | Nome* (placeholder “Creme de leite”, dica “Nome genérico, sem marca nem tamanho.”) · Categoria* (categorias ativas) | `prod-form.name`, `prod-form.category` | “Informe o nome do produto.” · “Já existe um produto ativo com esse nome.” (sem diferenciar maiúsculas e acentos) · “Escolha uma categoria.” |
| 2 Unidade-base* | Cartões de opção: Gramas (g), Mililitros (ml), Unidades (un), com exemplos | `prod-form.unit-g`, `-ml`, `-un` | “Escolha a unidade-base.” |
| 3 Como o produto é identificado no estoque?* | Dois cartões grandes, sem padrão marcado: **Código de barras da embalagem** (`BULK`) e **Etiqueta individual** (`PACKAGE`), cada um com explicação e exemplos (texto abaixo). Dica: “Se o produto nunca vai ter código de barras de fábrica, escolha Etiqueta individual.” | `prod-form.mode-bulk`, `prod-form.mode-package` | “Escolha como o produto é identificado.” |
| 4 Conservação recomendada (opcional) | Não informar · Seco · Refrigerado · Congelado (padrão: Não informar) | `prod-form.storage-dry`, `-refrigerated`, `-frozen` | — |
| 5 Estoque mínimo | Inteiro opcional, com a unidade escolhida ao lado (`prod-form.min-unit`) | `prod-form.min-stock` | “Use um número inteiro, sem vírgula nem ponto.” |

Textos do bloco 3 (a escolha mais importante, em linguagem simples):
- **Código de barras da embalagem:** “Para itens industrializados que já chegam com código de barras. Embalagens iguais têm o mesmo código, e o terminal reconhece o produto pela leitura.” Ex.: creme de leite, arroz, refrigerante.
- **Etiqueta individual:** “Para o que não tem código de fábrica ou é porcionado na cozinha. Cada embalagem ganha uma etiqueta com QR Code na entrada do estoque.” Ex.: carne porcionada, queijo em peça, hortifrúti.

Enviar valida tudo; com erro, aparece o resumo `prod-form.errors` (“Revise os N campos destacados”), os campos ficam com `aria-invalid` e o foco vai ao primeiro. Salvando: botão “Salvar produto” com spinner e blocos desabilitados (`aria-busy`). Falha: `prod-form.error` (“Não foi possível salvar o produto… Nada foi alterado.”), mantendo o que foi digitado. Sucesso: abre o detalhe com `prod-detail.created` (“Produto criado. Agora cadastre as apresentações…”).

**Edição** (“Editar dados”, `prod-detail.edit`): mesma página. A **unidade-base pode ser trocada**, com o aviso “Trocar a unidade muda como o estoque deste produto é contado.” (`prod-form.unit-change-note`). Regras da troca (**OQ-M2-05**, decidida em 10/12/2026):
  - **Sem itens em estoque:** a unidade muda direto. Aviso: “Sem itens em estoque: a unidade muda direto… O estoque mínimo e o conteúdo padrão das apresentações não são convertidos; revise-os depois de salvar.”
  - **Com itens em estoque:** aparece o bloco de conversão (`prod-form.conversion`): “Há 5.400 g em estoque. Informe a conversão.” com dois inteiros “[1] g = [ ] ml” (`prod-form.conversion-from`, `prod-form.conversion-to`) e a tabela Hoje → Depois (`prod-form.conversion-preview`) com saldo, mínimo e conteúdo de cada unitária (inclusive inativas). Salvar converte saldo, mínimo e conteúdos. Fator vazio: “Informe a conversão com números inteiros maiores que zero.” Valor que geraria fração (M2-R01) aparece em vermelho com “gera fração”, e o salvamento é recusado: “Com esse fator, algum valor ficaria com fração. Ajuste o fator ou os valores.” (`prod-form.conversion-error`).
  - As movimentações já registradas continuam na unidade em que foram feitas; as descrições das apresentações não mudam. Para `un`, o conteúdo das unitárias passa a 1. A **forma de identificação fica travada** (“A forma de identificação não muda depois do cadastro.”, `prod-form.mode-locked`).

## Detalhe (`page=prodDet`)
- Voltar a Produtos; alertas (`prod-detail.created`, `prod-detail.inactive-alert`, `state.read-only`).
- Cabeçalho: ícone, nome (`prod-detail.name`), badges situação + identificação + armazenamento (`prod-detail.badges`); ações “Editar dados” e “Desativar” (`prod-detail.deactivate`), só com permissão e produto ativo.
- Coluna principal: **Apresentações** (`pres.section`). Coluna lateral: Dados do produto (`prod-detail.data`) e “Como é identificado” (`prod-detail.mode-help`, com o código técnico `BULK`/`PACKAGE`).

### Apresentações
- Cada unitária (`pres.item`, `data-kind="unit"`): nome = marca · descrição (`pres.name`); linha “Unitária · Conteúdo padrão 200 g” ou “Sem conteúdo padrão: a quantidade é informada na entrada”; badge “Conversão travada” (`pres.locked`) quando usada; ações Editar (`pres.edit`) e Desativar (`pres.deactivate`).
- Coletivas aninhadas abaixo da unitária que contêm (`data-kind="pack"`), com a equivalência calculada (`pres.equivalence`): “27 × 200 g = 5.400 g”. Sem conteúdo padrão na unitária: “27 × Dona Clara · Peça (sem conteúdo padrão)”.
- Coletiva ativa cuja unitária foi desativada continua ativa e aparece no bloco “Coletivas de unitárias inativas” (`pres.orphans`), com a equivalência e “formada por … (inativa)”.
- Inativas ficam recolhidas em “N apresentações inativas” (`pres.inactive`, itens `pres.inactive-item`), cada uma com **Reativar** (`pres.reactivate`) enquanto o produto estiver ativo.
- Sem apresentações: `pres.empty` com “Nova apresentação”.

### Modal Nova/Editar apresentação (`pres.form`)
| Tipo | Campos | Regras |
|---|---|---|
| Unitária (`pres.form-kind-unit`) | Marca (opcional, “Sem marca”) `pres.form-brand` · Descrição* `pres.form-description` (“Caixinha 200 g”) · Conteúdo padrão `pres.form-content` com a unidade | Descrição: “Informe a descrição, como “Caixinha 200 g”.” Conteúdo: inteiro > 0 ou vazio. Em `un`: 1 fixo |
| Coletiva (`pres.form-kind-pack`) | Contém* (unitárias ativas) `pres.form-contains` · Quantidade de unidades* `pres.form-quantity` · Descrição* `pres.form-pack-description` (“Caixa com 27”) | Quantidade inteira ≥ 2. A opção fica desabilitada sem unitária ativa (“Cadastre uma unitária antes”) |

A equivalência aparece ao vivo (`pres.form-equivalence`). Na edição de apresentação com conversão travada (`pres.locked-alert`): “Conversão travada desde 03/12/2026…”; conteúdo, unitária contida e quantidade ficam desabilitados com cadeado; descrição e marca continuam editáveis; o botão “Desativar e criar nova” (`pres.replace`) abre a confirmação de desativação e, em seguida, o modal de nova apresentação já preenchido com tipo, marca e descrição.

### Reativação (OQ-M2-02, decidida)
- **Produto inativo:** “Reativar produto” (`prod-detail.reactivate`) no alerta de inativo, sem confirmação. As apresentações **continuam inativas** e voltam uma a uma pelo botão Reativar (proposta de design, a confirmar). Se já existir produto ativo com o mesmo nome: aviso “Não foi possível reativar — Já existe um produto ativo chamado “…”.”
- **Apresentação inativa:** “Reativar” (`pres.reactivate`). Os códigos que ela tinha continuam registrados nela; se algum deles já tiver sido vinculado a outra apresentação ativa, a reativação é recusada (“O código … agora pertence a …. Desative-o lá antes.”). Depois da cascata do produto, os códigos voltam desativados e são vinculados de novo se precisar.

### Códigos
- Por apresentação (`pres.codes`): chips `code.item` (código em mono + tipo) com “Desativar” (`code.deactivate`, com confirmação).
- Produto `bulk` sem código ativo na apresentação: aviso discreto `pres.no-code-warning` — “Sem código de barras — será preciso vincular antes de dar entrada”. Produto `package`: “Nenhum código (opcional com etiqueta individual)”.
- “Adicionar código” (`code.add`) abre na própria apresentação o **Leitor de código** (`code.form`, ver `design-system/components.md`) com “Cancelar” (`code.cancel`) e “Vincular código” (`code.save`). Enter também envia.
- Mensagens (`code-reader.message`, `data-kind`): `empty` “Leia ou digite o código.” · `length` “EAN-13 tem 13 números. Confira o código ou marque o tipo como Outro.” · `digit` “Dígito verificador inválido. Leia de novo ou confira a digitação.” · `dup` “Este código já pertence a **Leite condensado · Vale Bom · 395 g**. Abrir produto” (`code.duplicate-owner`) · `fail` “Não foi possível vincular. Verifique a conexão e tente de novo.”

### Desativações (confirmação, nada é apagado)
| O quê | Texto | testid |
|---|---|---|
| Produto | “Desativar “Creme de leite”? O produto deixa de aparecer para novas operações. Nada é apagado e o histórico continua.” **Desativa junto, em cascata, todas as apresentações ativas (unitárias e coletivas) e os códigos delas**; a confirmação informa quantas: “Também serão desativados: 3 apresentações e 2 códigos de barras. Os códigos ficam livres para ser vinculados a outra apresentação.” (`prod-detail.cascade`). O estoque e as movimentações já registrados não mudam (OQ-M2-03). | `modal` |
| Apresentação | “Ela deixa de aparecer para novas operações. Nada é apagado e o histórico continua.” Sem cascata (OQ-M2-03): se houver coletiva formada por ela, o aviso diz “A coletiva “Caixa com 27” é formada por ela. Ela continua como está: só a unitária é desativada, e os códigos dela continuam registrados nela.” | `pres.deactivate-dialog` |
| Código | “Ele deixa de identificar <apresentação>. Nada é apagado, e o código pode ser vinculado de novo depois.” | `modal` |

## Estados (referências `screens/A10/<estado>--{desktop,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `new` | `prod-new` |
| `new-invalid` | `prod-new-invalid` |
| `saving` | `prod-saving` |
| `save-error` | `prod-save-error` |
| `edit` | `prod-edit:1` |
| `created` | `prod-created` |
| `detail` | `page=prodDet&prod=1` (Creme de leite: unitária travada com coletiva, unitária sem código, uma inativa) |
| `detail-package` | `prod=4` (Queijo muçarela, etiqueta individual) |
| `detail-inactive` | `prod=15` (com “Reativar produto”) |
| `reactivate-conflict` | `prod-reactivate-conflict` |
| `unit-conversion` | `prod-unit-conversion` (Creme de leite, g → ml, 1 = 1) |
| `unit-conversion-fraction` | `prod-unit-conversion-fraction` (3 g = 2 ml) |
| `unit-change-free` | `prod-unit-change-free` (Cebola, sem estoque) |
| `orphan-pack` | `pres-orphan:1` (unitária desativada, coletiva continua) |
| `new-presentation` | `pres-new:1` |
| `new-pack` | `pres-new-pack:1` |
| `conversion-locked` | `pres-edit:1` |
| `add-code` | `code-add:3` |
| `duplicate-code` | `code-duplicate:3` |
| `invalid-check-digit` | `code-invalid:3` |
| `code-saving` | `code-saving:3` |
| `deactivate-confirm` | `prod-deactivate:1` |
| `presentation-deactivate` | `pres-deactivate:1` |
| `code-deactivate` | `code-deactivate:1` |
| `no-permission` | `prod=1&sim=noPerm` |
| `loading` / `load-error` | `prod=1&sim=loadingPage` / `listError` |

## Responsividade
Desktop: detalhe em duas colunas (apresentações 2/3, dados 1/3); formulário com nome e categoria lado a lado e cartões de opção em linha. Mobile: uma coluna; cartões de unidade e identificação empilhados; armazenamento em 3 colunas compactas; ações das apresentações em largura total; modais viram bottom sheet; o leitor de código põe o tipo abaixo do campo.

## Acessibilidade
Blocos do formulário em `fieldset`/`legend`; cartões de opção são `input type=radio` com rótulo completo; erros ligados por `aria-describedby`; foco no primeiro erro; campos travados com `disabled` e o motivo em texto; ícones sempre com texto.

## Pendências técnicas
- O saldo em estoque vem do Módulo 3 (`stockOnHand` nas fixtures é só demonstração).
- **OQ-M3-01** (do refinamento): uso de produtos `PACKAGE` antes dos Módulos 4 e 6.
- APIs `API-CAT-ADMIN-PRODUCTS`, `API-CAT-ADMIN-PRESENTATIONS` e `API-CAT-ADMIN-REFS` (backlog).

## Critérios de aceite
- **A10-AC01** “Novo produto” abre o cadastro sem nenhum campo de código; o produto é salvo sem código.
- **A10-AC02** Enviar vazio mostra `prod-form.errors` com 4 campos e foca o nome; nada é salvo. A conservação recomendada é opcional.
- **A10-AC03** Nome igual a outro produto ativo (sem diferenciar maiúsculas e acentos) é recusado.
- **A10-AC04** O bloco 3 não tem opção pré-marcada e explica as duas opções com exemplos.
- **A10-AC05** Estoque mínimo, conteúdo e quantidade recusam vírgula, ponto e negativos; a unidade ao lado acompanha a unidade-base.
- **A10-AC06** Na edição, a identificação fica travada; a unidade-base e os demais campos podem ser alterados e salvos.
- **A10-AC07** A unitária mostra marca · descrição e o conteúdo padrão; a descrição é obrigatória nas duas apresentações; produto em `un` grava conteúdo 1 e não permite editar.
- **A10-AC08** A coletiva exige uma unitária ativa do mesmo produto e quantidade inteira ≥ 2, e mostra a equivalência “N × conteúdo = total” com a unidade-base.
- **A10-AC09** Apresentação com `conversion_locked_at` abre com `pres.locked-alert` e campos de conversão desabilitados; “Desativar e criar nova” desativa após confirmação e abre a nova já preenchida.
- **A10-AC10** Produto `bulk` mostra `pres.no-code-warning` em cada apresentação ativa sem código ativo; o aviso some ao vincular um código. Produto `package` nunca mostra o aviso.
- **A10-AC11** O leitor aceita Enter, câmera e digitação; o tipo é detectado pelo formato e pode ser trocado.
- **A10-AC12** EAN-8, EAN-13, UPC-A e GTIN-14 com dígito verificador errado são recusados (`data-kind="digit"`); tipo Outro aceita qualquer sequência.
- **A10-AC13** Código já ativo em outra apresentação é recusado (`data-kind="dup"`) com o nome do produto e da apresentação e o link `code.duplicate-owner`.
- **A10-AC14** Desativar produto, apresentação ou código sempre pede confirmação e não apaga nada; o código desativado pode ser vinculado de novo.
- **A10-AC18** Produto inativo pode ser reativado (`prod-detail.reactivate`), exceto com conflito de nome; reativar o produto não reativa as apresentações.
- **A10-AC19** Apresentação inativa pode ser reativada (`pres.reactivate`) com o produto ativo; códigos que hoje pertençam a outra apresentação ativa impedem a reativação.
- **A10-AC20** Desativar uma unitária não altera as coletivas nem os códigos já registrados; coletivas ativas de unitária inativa aparecem em `pres.orphans`.
- **A10-AC21** Trocar a unidade-base de produto sem estoque salva direto. Com estoque, exige fator inteiro A = B, mostra a prévia e converte saldo, mínimo e conteúdos; qualquer valor que gere fração impede o salvamento.
- **A10-AC17** Desativar um produto desativa na mesma operação todas as apresentações ativas dele (unitárias e coletivas) e os códigos delas; a confirmação (`prod-detail.cascade`) mostra as quantidades antes de confirmar.
- **A10-AC15** Sem permissão, nenhuma ação de escrita aparece e `state.read-only` é exibido.
- **A10-AC16** Em 390 px, formulário, apresentações e leitor cabem sem rolagem horizontal.
