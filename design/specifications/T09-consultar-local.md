---
id: T09
name: Terminal — consultar por local de armazenamento
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t09 }
references: screens/T09/
briefing: "docs/modules/module3-design-brief.md (T09); decisão OQ-M2-07 (local padrão do terminal)"
---

# T09 · Terminal: consultar por local · APROVADO (14/12/2026)

## Objetivo
Ver o que está guardado em um local (freezer, câmara, prateleira). **Sem PIN.** Começa pelo local padrão do terminal (OQ-M2-07).

## Fluxo
```
T04 menu ─ Consultar por local ─► Local padrão do terminal (lista) ─ Trocar local ─► Qual local? ─► lista
                                   └─ terminal sem local padrão ─► Qual local?
lista ─ toca numa embalagem JG ─► Embalagem ─ Reimprimir etiqueta ─► T11
```

### Lista (`t09.screen`, `data-state`: `ok` | `loading` | `error` | `network` | `empty`)
- “Início” (`t09.back`), título **Consultar por local** e o local atual (`t09.location`: nome, tipo, “local deste terminal”) com **Trocar local** (`t09.change-location`).
- Busca no local (`t09.search`, limpar `t09.clear-search`): por nome do produto ou código JG.
- Contagem (`t09.count`): “7 produtos”.
- Um cartão por produto (`t09.product`): nome, forma de identificação, total no local (`t09.product-total`). Abaixo:
  - lotes BULK (`t09.lot`): “Validade 20/01/2027 · 2.700 g”, “Sem validade”; vencidos com o selo **Vencido**;
  - embalagens PACKAGE (`t09.package`, `data-code`): código JG, validade e quantidade; tocar abre a embalagem.
  - Produto de tipo diferente do local mostra o tipo em amarelo ao lado da identificação.
- Sem nada no local (`t09.empty`): “Nada guardado em Câmara fria · Quando houver entrada ou transferência para este local, os itens aparecem aqui.”
- Busca sem resultado (`t09.no-results`): “Nada com “…” neste local.” + Limpar busca.
- Carregando (`t09.loading`), erro (`t09.error` `data-kind="unavailable"` “Não foi possível carregar o estoque”) e sem conexão (`data-kind="network"`), com **Tentar de novo** (`t09.retry`).

### Escolher local (`t09.pick`)
“Qual local?” com um botão por local ativo (`t09.location-option`). Sem local padrão: “Este terminal não tem local padrão. Escolha onde quer olhar.”

### Embalagem (`t09.package-view`)
Produto, apresentação, código (`t09.package-code`), quantidade (`t09.package-quantity`), validade, local, entrada e responsável. **Reimprimir etiqueta** (`t09.reprint`) abre a T11 com esta etiqueta. Voltar (`t09.package-back`).

## Estados (referências `screens/T09/<estado>--{desktop,tablet,mobile}.png`)
`default`, `other-location`, `pick`, `no-default`, `search`, `no-results`, `empty`, `loading`, `error`, `offline`, `package` → `t09:<estado>`.

## Contrato esperado
Leitura do estoque por local para o terminal (API-STOCK-TERMINAL-READS): lotes com quantidade e validade, embalagens em estoque com código, quantidade, validade, entrada e responsável.

## Critérios de aceite
- **T09-AC01** A consulta abre no local padrão do terminal; sem local padrão, abre a escolha de local.
- **T09-AC02** “Trocar local” lista só locais ativos e marca o local do terminal.
- **T09-AC03** Cada produto mostra o total no local, os lotes (com validade ou “Sem validade”) e as embalagens.
- **T09-AC04** Lotes e embalagens vencidos mostram o selo “Vencido”.
- **T09-AC05** A busca filtra por nome do produto ou código JG, sem diferenciar acentos.
- **T09-AC06** Local sem nada mostra `t09.empty`; busca sem resultado mostra `t09.no-results`.
- **T09-AC07** Erro e falta de conexão mostram `t09.error` com “Tentar de novo”.
- **T09-AC08** Tocar numa embalagem abre o detalhe; “Reimprimir etiqueta” abre a T11 com o mesmo código.
- **T09-AC09** Nenhuma ação da T09 pede PIN.

## Pendências
OQ-M3-02, OQ-M3-09, OQ-18.
