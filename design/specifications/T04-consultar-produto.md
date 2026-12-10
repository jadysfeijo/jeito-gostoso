---
id: T04
name: Terminal — consultar produto pelo código
version: 1.0.0
status: in_review
approved_at: null
route: { view: terminal, screen: t04 }
references: screens/T04/
briefing: "docs/modules/module2-design-brief.md (T04); permissões e M2-R08 em docs/modules/module2-catalog-decisions.md"
---

# T04 · Terminal: consultar produto · EM REVISÃO

> Não implementar até o status mudar para `approved`.

## Objetivo
Ler o código de barras de uma embalagem e mostrar qual produto e qual apresentação ele identifica. **Sem PIN e sem identificação:** qualquer terminal ativo consulta. É a **tela inicial do terminal ativado** (decisão de 10/12/2026): “Começar a usar” (T01) leva para cá.

## Contrato existente (verificado em 10/12/2026, `docs/contracts/module2-catalog-api.md`)
`GET /terminal/catalog/lookup?code={code}` com a sessão do terminal:

| Resposta | Na interface |
|---|---|
| `200 {status:'found', product, presentation}` | Tela “Produto encontrado” |
| `200 {status:'not_found'}` (inclui código, apresentação ou produto inativos) | “Código não cadastrado — chame o gestor” |
| `400` (código vazio) | Não acontece: a tela não envia código vazio |
| `401` / `403` | Sessão do terminal inválida ou terminal revogado: tratados pelo shell do terminal (T01) |
| `503` / sem resposta | Mensagem de indisponível ou sem conexão; o código continua no campo |

## Entrada do código (componente Leitor de código, M2-R08)
- **Câmera** (`t04.camera`, botão primário de 76 px): abre o visor (`t04.camera-view`) em formato de código de barras. Estados: pedindo acesso, lendo, bloqueada (`t04.camera-denied`), indisponível (`t04.camera-unavailable`); nos dois últimos, “Digitar código” e “Tentar de novo”. Ao ler, consulta direto.
- **Leitor USB e digitação** (mesmo campo, `code-reader.input`, 64 px, fonte mono): o leitor USB digita e termina com Enter, que consulta. Tipo detectado ao lado (`code-reader.type`), editável.
- Antes de consultar, o aparelho confere o formato: dígito verificador errado → “Código inválido — O dígito verificador não confere. Leia o código de novo.”; tamanho errado para o tipo → “Código incompleto” com o texto do componente. Tipo **Outro** consulta como foi lido.
- “Consultar” (`t04.submit`) mostra “Consultando…” com spinner e desabilita tudo durante a chamada (uma chamada por envio).

## Resultado encontrado (`t04.found`)
Selo “Produto encontrado”, o código lido com o tipo (`t04.code`) e um cartão (`t04.result`):

| Campo | testid | Conteúdo |
|---|---|---|
| Produto | `t04.product-name` | Nome do produto (h1) |
| Apresentação | `t04.presentation` | Marca · descrição (“Vale Bom · Caixinha 200 g”) |
| Embalagem | `t04.kind` | Unitária ou Coletiva, com ícone |
| Marca | `t04.brand` | Nome da marca ou “Sem marca” |
| Conteúdo / Equivalência | `t04.quantity` | Unitária: conteúdo padrão (“200 g”; produto em `un`: “1 unidade”; sem conteúdo: “Não definido — a quantidade é informada na entrada”). Coletiva: “27 × 200 g = **5.400 g**” (`baseQuantity`); sem conteúdo na unitária: “27 × <unitária>” + “Sem conteúdo padrão: a quantidade é informada na entrada” (o nome da unitária não está no contrato, ver pendências; sem ele, “27 unidades”) |
| Armazenamento | `t04.storage` | Ícone + Seco / Refrigerado / Congelado |
| Estoque em | — | Gramas / Mililitros / Unidades |

Ação: “Ler outro código” (`t04.again`, volta ao campo vazio e focado).

## Não cadastrado (`t04.not-found`)
Título **“Código não cadastrado — chame o gestor”**, o código lido e o texto “Este código não está ligado a nenhum produto ativo. O gestor de estoque pode vincular agora, com PIN.” Ações: “Ler outro código” (primária) e **“Vincular código (gestor)”** (`t04.link`, abre a T05 com o código).

## Mensagens (`t04.message`, `data-kind`)
| kind | Título | Texto |
|---|---|---|
| `invalid` | Código inválido | O dígito verificador não confere. Leia o código de novo. |
| `length` | Código incompleto | “EAN-13 tem 13 números. Confira o código ou marque o tipo como Outro.” |
| `empty` | Leia ou digite um código | — |
| `unavailable` | Não foi possível consultar agora | O servidor não respondeu. Tente de novo em instantes. |
| `network` | Sem conexão com o servidor | Verifique a internet do dispositivo e tente de novo. (A barra superior mostra “Sem conexão”) |

Em `unavailable` e `network`, o código fica no campo e “Consultar” tenta de novo. Não há nova tentativa automática.

## Outras operações
Abaixo do campo: “Conferência de acesso (teste)” (`t04.reference-check`), que leva à T02/T03 do Módulo 1. A T02 ganhou “Voltar” para retornar aqui (T02 1.1.0).

## Estados (referências `screens/T04/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `ready` | `t04:ready` |
| `typing` | `t04:typing` |
| `invalid-code` | `t04:invalid-code` |
| `looking-up` | `t04:looking-up` |
| `camera-requesting` / `camera-scanning` / `camera-denied` / `camera-unavailable` | `t04:<estado>` |
| `found-unit` | `t04:found-unit` (Creme de leite · Vale Bom · Caixinha 200 g) |
| `found-pack` | `t04:found-pack` (Caixa com 27, 5.400 g) |
| `not-found` | `t04:not-found` |
| `lookup-error` | `t04:lookup-error` (503) |
| `offline` | `t04:offline` |

No protótipo, a consulta usa o mesmo catálogo do admin: códigos vinculados em A10 aparecem aqui. Simular: “Consulta de produto indisponível (503)”, “Sem conexão”, câmera indisponível ou negada.

## Responsividade
Celular prioritário: uma coluna, câmera primeiro, campo e tipo empilhados, botões de 64 a 76 px. Tablet e computador: coluna central de até 560 px, campo e tipo lado a lado; o leitor USB é a entrada natural nos computadores dos setores.

## Acessibilidade
Campo com rótulo visível; mensagens com `role="alert"` e ícone + texto; resultado com `role="status"`; foco vai para “Ler outro código” no resultado e para o título quando não cadastrado.

## Pendências técnicas
- **OQ-18:** sessão do terminal (ativação) é pré-requisito da consulta.
- O cartão usa o `LookupResult` existente. Para a coletiva, a conta “27 × 200 g” precisa do conteúdo da unitária, e a variante sem conteúdo usa o nome da unitária: nenhum dos dois está no contrato (só `baseQuantity`). Pedido de ajuste registrado na **OQ-M2-06**; sem ele, a tela mostra “27 unidades = 5.400 g”.

## Critérios de aceite
- **T04-AC01** Depois de ativado, o terminal abre na T04; “Começar a usar” da T01 leva para cá.
- **T04-AC02** Ler pelo leitor USB (texto + Enter) consulta sem tocar em nada.
- **T04-AC03** A câmera tem os estados pedindo, lendo, bloqueada e indisponível; bloqueada e indisponível oferecem digitação.
- **T04-AC04** EAN-8, EAN-13, UPC-A e GTIN-14 com dígito verificador errado não são enviados e mostram `data-kind="invalid"`; tipo Outro consulta como lido.
- **T04-AC05** Encontrado mostra produto, apresentação, marca, embalagem, conteúdo ou equivalência e armazenamento, com os testids da tabela.
- **T04-AC06** `not_found` mostra “Código não cadastrado — chame o gestor” e a ação `t04.link`, que abre a T05 com o mesmo código.
- **T04-AC07** 503 e falta de conexão mantêm o código no campo e não tentam de novo sozinhos.
- **T04-AC08** A consulta não pede PIN nem identificação e não grava nada no navegador.
- **T04-AC09** Em 390×844, câmera, campo e Consultar ficam visíveis sem rolar.
