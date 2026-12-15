---
id: T11
name: Terminal — etiqueta mínima 60×40 mm
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t11 }
references: screens/T11/
briefing: "docs/modules/module3-design-brief.md (T11); regras M3-R04, R07"
---

# T11 · Terminal: etiqueta mínima 60 × 40 mm · APROVADO (14/12/2026)

## Objetivo
Imprimir a etiqueta das embalagens PACKAGE: **em lote** logo depois da entrada (T06) e **reimpressão** a partir da embalagem (T09). Sem PIN.

## Conteúdo da etiqueta (`t11.label`, `data-code`)
Tamanho físico 60 × 40 mm, fundo branco, texto preto, sem cor.
- **QR Code** (`t11.qr`) com o código JG, 18 × 18 mm, à esquerda.
- À direita: **nome do produto** (`t11.label-name`, até 2 linhas), **quantidade** em destaque (`t11.label-quantity`, “1.980 g”), “Entrada 12/12/2026”, **“Val. 25/01/2027”** em negrito (“Val. —” sem validade), “Local · primeiro nome de quem recebeu”.
- Rodapé de largura total: **código JG** em fonte mono grande (`t11.label-code`, “JG-000124”), legível sem leitor.

## Tela (`t11.screen`, `data-state`: `ready` | `printing` | `sent`)
- “Voltar” (`t11.back`): volta ao sucesso da T06 ou à embalagem da T09.
- Título “Imprimir 3 etiquetas” / “Imprimir etiqueta” e o texto “Etiqueta 60 × 40 mm. Cole na embalagem; o QR é lido na retirada, na transferência e no descarte.”
- Prévia (`t11.preview`) em escala 2× no computador e no tablet; no celular, um pouco menor.
- **Imprimir** (`t11.print`): abre a impressão do navegador com `@page 60mm 40mm` e uma etiqueta por página. Enquanto abre: “Abrindo impressão…”. Depois: `t11.sent` “Enviado para impressão — Se a etiqueta não sair, confira a impressora e toque em Imprimir de novo.” e o botão vira **Imprimir de novo**.
- **Baixar PDF** (`t11.pdf`): o mesmo conteúdo em PDF (uma página por etiqueta).
- Ajuda: “A impressão usa a janela do navegador. Escolha a impressora de etiquetas e o tamanho 60 × 40 mm.”

## Estados (referências `screens/T11/<estado>--{desktop,tablet,mobile}.png`)
`single` (reimpressão), `batch` (3 etiquetas), `printing`, `sent` → `t11:<estado>`.

## Critérios de aceite
- **T11-AC01** Depois de uma entrada com embalagens, “Imprimir N etiquetas” abre a T11 com uma etiqueta por código gerado, na ordem da entrada.
- **T11-AC02** Cada etiqueta traz nome, quantidade, data de entrada, validade, local, responsável, código JG e o QR com o mesmo código.
- **T11-AC03** O QR decodifica exatamente o texto do código (ex.: `JG-000124`).
- **T11-AC04** A impressão usa página de 60 × 40 mm, uma etiqueta por página, sem margens.
- **T11-AC05** “Reimprimir etiqueta” na T09 abre a T11 com uma etiqueta da embalagem escolhida.
- **T11-AC06** Depois de imprimir, a tela mostra `t11.sent` e permite imprimir de novo.

## Pendências
OQ-M3-11 (onde a etiqueta e o PDF são gerados, impressoras suportadas).
