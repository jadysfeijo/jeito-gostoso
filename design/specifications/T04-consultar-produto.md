---
id: T04
name: Terminal — consultar produto pelo código
version: 1.1.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t04 }
references: screens/T04/
briefing: "docs/modules/module2-design-brief.md (T04); permissões e M2-R08 em docs/modules/module2-catalog-decisions.md"
---

# T04 · Terminal: início e consultar produto · 1.1.0 APROVADO (14/12/2026)

> **1.1.0 (14/12/2026, Módulo 3), aprovado.** Só muda o que o Módulo 3 exige; busca, câmera, encontrado e não cadastrado continuam como na 1.0.0 aprovada.
> - **Menu** (`t04.home`): grupo **Consultar** com Buscar produto (`t04.opt-search`) e **Consultar por local de armazenamento** (`t04.opt-location` → T09; texto “Começa por Câmara fria, o local deste terminal”), e grupo **Movimentar estoque** com **Dar entrada** (`t04.opt-receipt` → T06), **Retirar do estoque** (`t04.opt-withdraw` → T07), **Transferir** (`t04.opt-transfer` → T08) e **Descarte e ajuste** (`t04.opt-correction` → T10, “Só gestor ou administrador”, ícone amarelo). Nada mais aparece como “Em breve”. Texto de apoio: “Consultas não pedem PIN. Movimentações são confirmadas com PIN no final.”
> - **Saldo real** no produto encontrado e na visão do produto (`t04.stock`, `data-total`): total na unidade-base, selo “Sem estoque” ou “Abaixo do mínimo” quando for o caso, e a lista por local (`t04.stock-locations`, `t04.stock-location`) com a quantidade e o número de embalagens. Falha da leitura do saldo: “Não foi possível carregar o saldo agora.” (`data-state="error"`), sem impedir a consulta do produto.
> - Novos estados: `product-package` (`t04:product-package`, Filé de frango em 3 locais) e `product-no-stock` (`t04:product-no-stock`).
> - **T04-AC13** O menu mostra as seis opções e cada uma abre a tela correspondente (T04 busca, T09, T06, T07, T08, T10).
> - **T04-AC14** O produto mostra o saldo total e o saldo por local, iguais aos da A12; sem saldo mostra 0 e “Sem estoque”.


> Design aprovado. Implementação bloqueada até OQ-18 (`blockedBy` no manifesto).

## Objetivo
Tela inicial do terminal ativado (decisão de 10/12/2026): um **menu** de tarefas. A primeira, **Buscar produto**, encontra um item pelo **nome ou pelo código de barras** para conferir o produto (e, a partir do Módulo 3, o saldo) ou, depois, dar saída. **Sem PIN e sem identificação:** qualquer terminal ativo consulta. “Começar a usar” (T01) leva para cá.

## Menu inicial (`t04.home`)
“O que você quer fazer?” · “Consultas não pedem PIN.” Opções em cartões de 96 px:

| Opção | testid | Situação |
|---|---|---|
| **Buscar produto** — “Pelo nome ou pelo código de barras” | `t04.opt-search` | Ativa |
| **Consultar por local de armazenamento** — “Veja o que tem no freezer, na câmara ou na prateleira, começando pelo local deste terminal” | `t04.opt-location` | **Em breve** (Módulo 3, decisão de 10/12/2026). Os locais e o local padrão do terminal já são cadastrados no admin (A11, A07/A08) |
| **Retirar do estoque** — “Dar saída de um item” | `t04.opt-withdraw` | **Em breve** (Módulo 3) |

“Em breve” fica visível, com selo, e não responde ao toque (`aria-disabled`). Abaixo: “Outras operações · Conferência de acesso (teste)” (`t04.reference-check`), que leva à T02/T03 do Módulo 1.

## Buscar produto (`t04.screen`)
“Início” (`t04.back`) volta ao menu. Um campo só, **“Nome ou código”** (`code-reader.input`, 64 px), com botão de câmera dentro (`t04.camera`):
- **Nome:** a partir de 2 letras, a lista aparece enquanto digita (`t04.results`, itens `t04.product`), usando `GET /terminal/catalog/search?q=` (todas as palavras, em qualquer ordem, sem acentos, só ativos). Enter com um único resultado abre o produto. Sem resultado: `t04.no-results`.
- **Código:** texto sem espaços e com algum número é tratado como código. Aparece “Parece um código (EAN-13). Tecle Enter ou toque em Consultar código.” e o botão “Consultar código” (`t04.submit`). O leitor USB digita e manda Enter, então consulta sozinho. O tipo é detectado pelo formato (componente Leitor de código, M2-R08); o dígito verificador é conferido antes de enviar.
- **Câmera:** visor de código de barras (`t04.camera-view`), com os estados pedindo, lendo, bloqueada (`t04.camera-denied`) e indisponível (`t04.camera-unavailable`); ao ler, consulta direto.

## Produto pelo nome (`t04.product-view`)
Cartão com nome, armazenamento, unidade do estoque e **Saldo em estoque** (`t04.stock`, “Disponível com o Módulo 3”); abaixo, **Embalagens** ativas (`t04.presentations`), com conteúdo ou equivalência. Ações: “Voltar à busca” e “Buscar outro” (`t04.again`). Listar embalagens no terminal depende da OQ-M2-06.

## Contrato existente (verificado em 10/12/2026, `docs/contracts/module2-catalog-api.md`)
`GET /terminal/catalog/lookup?code={code}` com a sessão do terminal:

| Resposta | Na interface |
|---|---|
| `200 {status:'found', product, presentation}` | Tela “Produto encontrado” |
| `200 {status:'not_found'}` (inclui código, apresentação ou produto inativos) | “Código não cadastrado — chame o gestor” |
| `400` (código vazio) | Não acontece: a tela não envia código vazio |
| `401` / `403` | Sessão do terminal inválida ou terminal revogado: tratados pelo shell do terminal (T01) |
| `503` / sem resposta | Mensagem de indisponível ou sem conexão; o código continua no campo |

Durante a consulta de código, o campo fica desabilitado com “Consultando o código…” (uma chamada por envio).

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
| Saldo em estoque | `t04.stock` | “Disponível com o Módulo 3” |

Ações: “Buscar outro” (`t04.again`, volta ao campo vazio e focado) e “Início” (`t04.home-link`).

## Não cadastrado (`t04.not-found`)
Título **“Código não cadastrado — chame o gestor”**, o código lido e o texto “Este código não está ligado a nenhum produto ativo. O gestor de estoque pode vincular agora, com PIN.” Ações: “Buscar outro” (primária) e **“Vincular código (gestor)”** (`t04.link`, abre a T05 com o código).

## Mensagens (`t04.message`, `data-kind`)
| kind | Título | Texto |
|---|---|---|
| `invalid` | Código inválido | O dígito verificador não confere. Leia o código de novo. |
| `length` | Código incompleto | “EAN-13 tem 13 números. Confira o código ou marque o tipo como Outro.” |
| `empty` | Leia ou digite um código | — |
| `unavailable` | Não foi possível consultar agora | O servidor não respondeu. Tente de novo em instantes. |
| `network` | Sem conexão com o servidor | Verifique a internet do dispositivo e tente de novo. (A barra superior mostra “Sem conexão”) |

Em `unavailable` e `network`, o código fica no campo e “Consultar” tenta de novo. Não há nova tentativa automática.

## Estados (referências `screens/T04/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `home` | `t04:home` (menu inicial) |
| `ready` | `t04:ready` (busca vazia) |
| `search-name` | `t04:search-name` (“creme”) |
| `search-name-empty` | `t04:search-name-empty` |
| `product` | `t04:product` (produto pelo nome) |
| `typing` | `t04:typing` (código digitado) |
| `invalid-code` | `t04:invalid-code` |
| `looking-up` | `t04:looking-up` |
| `camera-requesting` / `camera-scanning` / `camera-denied` / `camera-unavailable` | `t04:<estado>` |
| `found-unit` | `t04:found-unit` (Creme de leite · Vale Bom · Caixinha 200 g) |
| `found-pack` | `t04:found-pack` (Caixa com 27, 5.400 g) |
| `not-found` | `t04:not-found` |
| `lookup-error` | `t04:lookup-error` (503) |
| `offline` | `t04:offline` |

No protótipo, a consulta usa o mesmo catálogo do admin: códigos vinculados em A10 aparecem aqui. Simular: “Consulta de produto indisponível (503)”, “Sem conexão”, câmera indisponível ou negada. Na barra do protótipo, **“Ir para”** pula direto para T01, T04 (menu, busca, não cadastrado), T05 ou T02.

## Responsividade
Celular prioritário: uma coluna, cartões do menu de 96 px, campo de 64 px com a câmera dentro. Tablet e computador: coluna central de até 560 px (640 px no produto); o leitor USB é a entrada natural nos computadores dos setores.

## Acessibilidade
Campo com rótulo visível; mensagens com `role="alert"` e ícone + texto; resultado com `role="status"`; foco vai para “Ler outro código” no resultado e para o título quando não cadastrado.

## Pendências técnicas
- **OQ-18:** sessão do terminal (ativação) é pré-requisito da consulta.
- Consulta por local, saldo em estoque e saída: Módulo 3 (OQ-M2-07 decidida: locais em A11 e local padrão do terminal em A07/A08).
- O cartão usa o `LookupResult` existente. Para a coletiva, a conta “27 × 200 g” precisa do conteúdo da unitária, e a variante sem conteúdo usa o nome da unitária: nenhum dos dois está no contrato (só `baseQuantity`). Pedido de ajuste registrado na **OQ-M2-06**; sem ele, a tela mostra “27 unidades = 5.400 g”.

## Critérios de aceite
- **T04-AC01** Depois de ativado, o terminal abre na T04; “Começar a usar” da T01 leva para cá.
- **T04-AC02** Ler pelo leitor USB (texto + Enter) consulta sem tocar em nada.
- **T04-AC10** O menu inicial mostra Buscar produto (ativo), Consultar por local de armazenamento e Retirar do estoque (“Em breve”, sem ação).
- **T04-AC11** Digitar 2 letras ou mais lista os produtos ativos pelo nome; tocar num resultado abre o produto com as embalagens ativas e o saldo indicado como “Disponível com o Módulo 3”.
- **T04-AC12** Texto sem espaços e com números é tratado como código: Enter ou “Consultar código” fazem a consulta por código.
- **T04-AC03** A câmera tem os estados pedindo, lendo, bloqueada e indisponível; bloqueada e indisponível oferecem digitação.
- **T04-AC04** EAN-8, EAN-13, UPC-A e GTIN-14 com dígito verificador errado não são enviados e mostram `data-kind="invalid"`; tipo Outro consulta como lido.
- **T04-AC05** Encontrado mostra produto, apresentação, marca, embalagem, conteúdo ou equivalência e armazenamento, com os testids da tabela.
- **T04-AC06** `not_found` mostra “Código não cadastrado — chame o gestor” e a ação `t04.link`, que abre a T05 com o mesmo código.
- **T04-AC07** 503 e falta de conexão mantêm o código no campo e não tentam de novo sozinhos.
- **T04-AC08** A consulta não pede PIN nem identificação e não grava nada no navegador.
- **T04-AC09** Em 390×844, o menu inteiro e, na busca, o campo com a câmera ficam visíveis sem rolar.
