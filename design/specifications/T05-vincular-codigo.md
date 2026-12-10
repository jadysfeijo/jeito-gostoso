---
id: T05
name: Terminal — vincular código novo (gestor, com PIN)
version: 1.0.0
status: approved
approved_at: 2026-12-10
route: { view: terminal, screen: t05 }
references: screens/T05/
briefing: "docs/modules/module2-design-brief.md (T05); permissões em docs/modules/module2-catalog-decisions.md"
---

# T05 · Terminal: vincular código novo · APROVADO (10/12/2026)

> Design aprovado. Implementação bloqueada até OQ-M2-06 e OQ-18 (`blockedBy` no manifesto). OQ-20 resolvida em 10/12/2026.

## Objetivo
Quando a T04 lê um código não cadastrado, o **gestor de estoque ou administrador** liga esse código a uma apresentação **já existente**, no próprio terminal, confirmando com PIN. Produto e apresentação novos continuam sendo cadastrados só pelo administrador (A10).

## Quem pode
Funcionário com papel `stock_manager` ou `administrator` (permissões do Módulo 2). Qualquer outro recebe a **mesma recusa genérica da T03** (“PIN não confirmado…”), sem dizer que falta o papel.

## Fluxo
```
T04 não cadastrado ─ Vincular código (gestor) ─► 1 Produto ─► 2 Apresentação ─► 3 Revisão
   ─ Continuar para o PIN ─► T02 “Quem vai autorizar?” ─► T03 PIN
        ├─ ok ─────────► Código vinculado ─► Consultar este código (T04 encontrado) | Ler outro código
        ├─ denied ─────► mensagem da T03, PIN limpo (Cancelar volta à Revisão)
        ├─ denied + o código já está vinculado (consulta) ─► Este código acabou de ser vinculado ─► Consultar este código | Ler outro código
        └─ rede / 503 ─► mensagens da T03
```
Cabeçalho das etapas 1–3 (`t05.step`, `data-step`): “Voltar” (`t05.back`, uma etapa para trás; da etapa 1 volta à T04), “Passo N de 3 · Produto/Apresentação/Revisão” e o código lido (`t05.code`).

### 1 Produto (`t05.screen` `data-state="search"`)
“Para qual produto é este código?” Busca por nome (`t05.search`), com o contrato existente `GET /terminal/catalog/search?q=`: cada palavra precisa estar no nome, em qualquer ordem, sem diferenciar acentos; só produtos ativos. Antes de digitar: dica (`t05.search-hint`). Resultados (`t05.results`, itens `t05.product`): nome, unidade, armazenamento e forma de identificação. Sem resultado (`t05.no-results`): “Nenhum produto ativo com “…”. Confira o nome ou peça ao administrador para cadastrar o produto.” Sem conexão: `t05.error`.

### 2 Apresentação (`data-state="presentation"`)
“Qual embalagem?” Lista as apresentações **ativas** (`t05.presentation`, `data-kind`): unitárias e, abaixo, as coletivas de cada uma, com conteúdo ou equivalência e “N códigos já vinculados” ou “Sem código de barras”. Sem apresentações: `t05.no-presentations` (“Peça ao administrador para cadastrar a marca e o tamanho.”).

### 3 Revisão (`data-state="review"`)
“Confira o vínculo” com Código, Produto e Apresentação (`t05.summary`). Se a apresentação já tem códigos: aviso `t05.has-codes` (“O novo código é adicionado; os outros continuam valendo.”). Ações: “Continuar para o PIN” (`t05.continue`) e “Trocar apresentação” (`t05.change`). Nota: “Só gestor de estoque ou administrador pode confirmar.”

### Identificação e PIN (reuso de T02 e T03)
- **T02 em modo vínculo:** título “Quem vai autorizar?”, texto “Só gestor de estoque ou administrador pode vincular código…”, barra “Vai autorizar”. Lista os funcionários ativos com algum papel de terminal (Operador, Gestor de estoque, Administrador); quem não tem PIN continua bloqueado como na T02. “Voltar” (`t02.back`) retorna à Revisão.
- **T03 em modo vínculo:** cartão da operação com ícone de código de barras, “Vincular código de barras” e “<código> → <produto> · <apresentação>” (`t03.operation`, `data-operation-type="jg_catalog_link_barcode"`). Regras do PIN idênticas à T03. Cancelar volta à Revisão.

### Contrato (verificado em 10/12/2026, `docs/contracts/module2-catalog-terminal-operations.md`)
- Ao tocar em “Continuar para o PIN”, a tela prepara a operação: `POST /terminal/operations/prepare` com o tipo `jg_catalog_link_barcode` e o comando `{kind:'catalog_link_barcode', v:1, code, symbology, presentationId}`. A T03 confirma com `POST /terminal/operations/confirm {operationId, employeeId, pin}`.
- A resposta de recusa é sempre neutra (`{ok:false, reason:'denied'}`), inclusive quando outro vínculo do mesmo código aconteceu depois do preparo. Por isso, **depois de um `denied`**, a tela consulta o código (`GET /terminal/catalog/lookup`): se ele já estiver vinculado, mostra o **conflito** com o dono atual; senão, mostra a recusa da T03 e permite digitar o PIN de novo.

### Fim
| Estado | testid | Texto |
|---|---|---|
| Sucesso | `t05.success` | “Código vinculado” · “Agora identifica **Creme de leite · Dona Clara · Caixinha 200 g**. Autorizado por **Patrícia Gomes**.” |
| Conflito | `t05.conflict` | “Este código acabou de ser vinculado” · “Enquanto você fazia o vínculo, ele foi ligado a **<produto · apresentação>** (`t05.conflict-owner`). Nada foi alterado agora.” |

Ações nos dois: “Consultar este código” (`t05.check`, abre a T04 já consultando) e “Ler outro código” (`t05.done`).

## Estados (referências `screens/T05/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `search` / `search-results` / `search-empty` / `search-offline` | `t05:<estado>` |
| `presentation` | `t05:presentation` |
| `review` / `review-has-codes` | `t05:<estado>` |
| `identify` | `t05:identify` |
| `pin` / `confirming` / `denied` / `offline` | `t05:<estado>` (denied: operadora Marta Lima) |
| `conflict` / `success` | `t05:<estado>` |

No protótipo: PIN `1234`; Patrícia Gomes (Gestor de estoque) e Ana Ribeiro (Administradora) conseguem; operadores recebem a recusa. Simular “Código vinculado nesse meio tempo” gera o conflito.

## Responsividade
Celular prioritário: listas de uma coluna com itens de 76 px; resumo da revisão empilhado. Tablet e computador: coluna central; a T02 mantém sua grade.

## Pendências técnicas
- **OQ-M2-06 (bloqueante, reduzida em 10/12/2026):** preparo e confirmação já existem (`jg_catalog_link_barcode`). Falta **listar as apresentações ativas de um produto para o terminal** (com a contagem de códigos), usada na etapa 2. Opcional: conteúdo e nome da unitária no `LookupResult` de coletivas (T04).
- **Identificação no modo vínculo:** `GET /terminal/employees` (OQ-20, resolvida) lista só quem tem papel `operator`. Quem tem só `stock_manager` ou `administrator` precisa aparecer na lista da T05: incluído na **OQ-M2-06**.
- **OQ-18:** sessão do terminal.

## Critérios de aceite
- **T05-AC01** “Vincular código (gestor)” na T04 abre a T05 com o código e o tipo lidos.
- **T05-AC02** A busca considera só produtos ativos, exige todas as palavras em qualquer ordem e ignora acentos.
- **T05-AC03** A etapa 2 lista só apresentações ativas, com coletivas abaixo da unitária e a contagem de códigos de cada uma.
- **T05-AC04** A revisão mostra código, produto e apresentação, e avisa quando a apresentação já tem códigos.
- **T05-AC05** A identificação lista quem pode usar o terminal; a seleção não autoriza nada.
- **T05-AC06** O PIN segue todas as regras da T03 (uma chamada por toque, PIN limpo, nada no navegador).
- **T05-AC07** Funcionário sem papel de gestor ou administrador recebe a mesma recusa genérica da T03.
- **T05-AC08** Sucesso mostra a apresentação vinculada e quem autorizou; “Consultar este código” encontra o produto na T04.
- **T05-AC09** Depois de um `denied`, a tela consulta o código; se ele já estiver vinculado, mostra o conflito com o dono atual e não altera nada; senão, mostra a recusa da T03.
- **T05-AC10** “Voltar” recua uma etapa; da etapa 1 volta ao “não cadastrado” da T04.
