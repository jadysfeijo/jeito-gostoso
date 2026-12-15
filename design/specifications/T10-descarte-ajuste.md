---
id: T10
name: Terminal — descarte e ajuste (gestor)
version: 1.0.0
status: approved
approved_at: 2026-12-14
route: { view: terminal, screen: t10 }
references: screens/T10/
briefing: "docs/modules/module3-design-brief.md (T10); regras M3-R11, R14, R17"
---

# T10 · Terminal: descarte e ajuste · APROVADO (14/12/2026)

## Objetivo
Registrar perdas e correções de saldo. **Só gestor de estoque ou administrador confirma**, com PIN (M3-R14). Qualquer outro funcionário recebe a **mesma recusa genérica da T03/T05** (“PIN não confirmado…”), sem dizer que falta o papel.

## Fluxo
```
T04 menu ─ Descarte e ajuste ─► O que vai registrar? (Descarte | Ajuste negativo | Ajuste positivo)
   ├─ Descarte ─► Motivo (Vencido | Estragado | Avaria | Outro) + observação
   └─ Ajuste ─► Motivo do ajuste (texto obrigatório)
 ─ Continuar ─► Lista de itens (código de barras ou QR JG) ─► Revisão ─► T02 “Quem vai autorizar?” ─► T03
   ├─ gestor ou admin com PIN certo ─► Correção registrada
   └─ qualquer outro ─► recusa genérica da T03
```

### Início (`t10.start`)
“Descarte e ajuste” · “Só gestor de estoque ou administrador confirma, com PIN.”
- Tipo (`t10.mode-discard`, `t10.mode-adjust-out`, `t10.mode-adjust-in`): **Descarte** (“Vencido, estragado ou com avaria”), **Ajuste negativo (−)** (“Saiu sem registro”), **Ajuste positivo (+)** (“Apareceu sem registro (código de barras)”).
- Descarte: motivo (`t10.reason-expired`, `t10.reason-spoiled`, `t10.reason-damaged`, `t10.reason-other`); sem motivo: `t10.error-reason` “Escolha o motivo do descarte.” Observação (`t10.note`) opcional, **obrigatória em “Outro”** (`t10.error-note` “Descreva o motivo na observação.”, OQ-M3-04).
- Ajuste: “Motivo do ajuste *” obrigatório (`t10.error-note` “Informe o motivo do ajuste.”).
- **Continuar** (`t10.continue`). O motivo vale para a operação inteira (modelo `stock_movements.reason`, OQ-M3-05).

### Lista de itens (`t10.screen`)
Contexto no topo (`op.context`): “Descarte · Vencido” ou “Ajuste negativo (−) · Contagem do freezer”, com **Trocar**.
- Descarte e ajuste negativo: BULK por código + quantidade + local, com o mesmo aviso de saldo insuficiente da T07 (“a baixa … será registrada, o saldo ficará em zero…”, M3-R11); PACKAGE pelo QR, embalagem inteira; embalagem fora de estoque é recusada com situação e data.
- Ajuste positivo: só BULK por código de barras (cria ou soma lote, com validade opcional). QR JG mostra `op.message` `data-kind="pkg-adjust-in"` “Embalagem não entra por ajuste — Ajuste positivo vale só para itens com código de barras. Embalagem sem registro entra pela Entrada de mercadorias.” (M3-R14).

### Revisão, PIN e sucesso
Revisão `t10.review` (“Revise o descarte” / “Revise o ajuste”) com “Só gestor de estoque ou administrador pode confirmar.” T02 “Quem vai autorizar?” com o texto “Só gestor de estoque ou administrador pode confirmar…” e barra “Vai autorizar”. T03 “Descarte” ou “Ajuste de estoque” (`data-operation-type="jg_stock_correction"`). Sucesso `t10.success` “Correção registrada”.

## Estados (referências `screens/T10/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir |
|---|---|
| `start` / `discard-reason` / `discard-other-invalid` | `t10:<estado>` |
| `adjust-in` / `list` / `package-out` / `review` | `t10:<estado>` |
| `identify` / `pin` / `denied` / `success` | `t10:<estado>` (denied: operadora Marta Lima; success: Patrícia Gomes) |

## Critérios de aceite
- **T10-AC01** “Continuar” só habilita depois de escolher o tipo; descarte sem motivo mostra `t10.error-reason`.
- **T10-AC02** Descarte “Outro” exige observação; ajuste exige motivo.
- **T10-AC03** O motivo escolhido aparece no topo da lista, na revisão e no histórico (A13).
- **T10-AC04** Ajuste positivo recusa QR JG com `pkg-adjust-in`.
- **T10-AC05** Descarte e ajuste negativo de BULK com saldo insuficiente avisam e não bloqueiam.
- **T10-AC06** Embalagem fora de estoque é recusada com situação e data.
- **T10-AC07** A T02 mostra “Quem vai autorizar?”; a seleção não autoriza nada.
- **T10-AC08** PIN certo de quem não é gestor de estoque nem administrador recebe exatamente a recusa genérica da T03 (`t03.message` `data-kind="denied"`); nada é registrado.
- **T10-AC09** Gestor de estoque ou administrador com PIN certo registra a correção e vê `t10.success`.

## Pendências
OQ-M3-01 (gestor e administrador precisam aparecer na identificação), OQ-M3-04, OQ-M3-05, OQ-18.
