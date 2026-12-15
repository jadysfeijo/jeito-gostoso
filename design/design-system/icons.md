---
id: DS-ICONS
name: Ícones
version: 1.1.0
status: approved
approved_at: 2026-12-14
---

# Ícones · pacote para o frontend

**Gerado, não edite à mão.** Fonte única: o objeto `I` de `prototypes/js/icons.js`. `npm run build` gera os arquivos e `npm run check` falha se estiverem desatualizados.

| Arquivo | Uso |
|---|---|
| `design-system/icons/<nome>.svg` | Um SVG por ícone (24×24), pronto para importar ou servir como asset |
| `design-system/icons/icons.json` | Índice: `svg` (atributos comuns), `sizes` (tamanhos de uso) e `icons.<nome>.{file, body}` |
| `design-system/icons/LICENSE` | ISC (geometria estilo Lucide) |

## Regras de desenho
- Grade 24×24, `fill="none"`, `stroke="currentColor"`, `stroke-width="2"`, pontas e junções arredondadas.
- A cor vem do texto (`currentColor`): nunca pintar o SVG por dentro.
- Tamanhos: 16 (dentro de texto e chips), 18 (botões do admin), 20 (padrão), 24 (terminal), 34 (ícone de destaque do terminal).
- **Decorativo** (ao lado de um texto): `aria-hidden="true"`. **Único conteúdo de um botão:** o botão leva `aria-label`; o SVG continua `aria-hidden`.
- Ícone nunca é a única forma de transmitir status: sempre com texto.

## Uso no Angular (sugestão)
Um componente `jg-icon` que lê `icons.json` e desenha o SVG inline (para herdar a cor):

```html
<jg-icon name="barcode" [size]="24" />
```

```ts
// jg-icon: <svg [attr.width]="size" [attr.height]="size" viewBox="0 0 24 24" fill="none" stroke="currentColor"
//   stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" [innerHTML]="body"></svg>
// body = DomSanitizer.bypassSecurityTrustHtml(icons[name].body) — conteúdo estático e versionado, nunca vindo do usuário.
```

## Nomes
Os nomes são os mesmos do protótipo (ex.: `cameraOff` → arquivo `camera-off.svg`). Alguns são curtos: `cl`/`cr`/`cd` = chevron esquerda/direita/baixo, `ok` = check em círculo, `xc` = x em círculo, `del` = apagar (teclado), `snow` = congelado, `thermo` = refrigerado, `box` = seco/unitária, `layers` = coletiva.


> **1.1.0 (14/12/2026, Módulo 3), aprovado:** novo ícone `download` (Baixar PDF da etiqueta, T11).
