---
id: T03
name: Terminal — confirmação de operação por PIN
version: 1.0.0
status: approved
approved_at: 2026-12-07
route: { view: terminal, screen: t03 }
references: screens/T03/
briefing: "§6 T03, F05; OQ-06 (PIN de 4 dígitos)"
---

# T03 · Terminal: confirmação de operação por PIN · APROVADO (07/12/2026)

> Design aprovado. Implementação bloqueada até OQ-18, OQ-19 e OQ-21 (OQ-20 resolvida em 10/12/2026) (`blockedBy` no manifesto).

## Objetivo
Autorizar **uma** operação já preparada com o PIN pessoal do funcionário escolhido na T02. O backend valida o PIN e executa a operação numa transação única.

## Contrato existente (verificado em 07/12/2026) · sem alteração nesta etapa
`POST terminal/operations/confirm` com `Authorization: Bearer <sessão do terminal>` e corpo `{ operationId, employeeId, pin }`:

| Resposta | Significado para a UI |
|---|---|
| `{ ok: true, operationId }` | Operação autorizada e executada (uso único, na mesma transação do RPC `jg_execute_reference_check`) |
| `{ ok: false, reason: 'denied' }` | **Não autorizado.** Reúne PIN incorreto, falta do perfil Operador, tentativa não admitida (`jg_admit_pin_attempt`) e operação inválida, de outro terminal ou sessão, ou já consumida. **A UI não distingue esses casos** |
| `{ ok: false, reason: 'unavailable' }` | Falha do servidor. Nada foi autorizado |
| Sem resposta (rede) | Detectado no cliente. Nada foi autorizado |

O backend hoje valida PIN de **6** dígitos (`/^[0-9]{6}$/`); a decisão de produto é **4** (OQ-06). Até resolver a **OQ-19**, esta tela não funciona contra o backend atual.

## Regras obrigatórias
1. O **PIN tem exatamente 4 dígitos numéricos**. “Confirmar” só habilita com 4; o teclado trava no 4º dígito.
2. O PIN **nunca fica visível**: só pontos (preenchidos/vazios). Não vai para nenhum `input` visível, atributo, log, URL nem armazenamento do navegador. Fica só em memória e é **apagado assim que é enviado**, além de apagado ao cancelar ou sair.
3. **Funcionário sem PIN não chega à T03**: a T02 bloqueia. Se o PIN for removido no meio do caminho, o backend responde `denied`.
4. **Não autorizado (`denied`)**: o PIN é limpo, os pontos tremem e aparece “PIN não confirmado” / “Digite o PIN de novo. Se continuar, fale com o administrador.” A tela **não** afirma que o PIN está errado, **não** mostra contador de tentativas e **não** anuncia bloqueio (regras não definidas, OQ-06 e OQ-22).
5. **Sem tentativas automáticas.** Cada envio exige um toque em “Confirmar” (ou Enter). Nada é reenviado depois de erro, de falha de rede ou ao reconectar.
6. **Confirmação vinculada à operação.** O `operationId` exibido é o enviado. Uma confirmação nunca vale para outra operação: concluída ou cancelada, volta à T02 sem seleção, e qualquer nova operação pede PIN de novo.
7. A autorização é **sempre** do backend. A UI nunca decide se o PIN está certo.

## Layout e componentes
Reusa de T-COMPONENTS o painel `.pinbox`, os pontos `.dots` e o teclado `.pad` (teclas de 64px).

| Região | Conteúdo | testid |
|---|---|---|
| Título | “Confirmar com PIN” | `t03.screen` (`data-state`: `idle`, `confirming`, `denied`, `unavailable`, `network`) |
| Operação | Cartão com ícone de escudo: “Operação” / **<nome>** / <descrição>. O `data-operation-id` carrega o id enviado | `t03.operation`, `t03.operation-name` |
| Funcionário | Cartão com avatar: “Funcionário” / **<nome>** | `t03.employee` (`data-id`) |
| Aviso | “O PIN é pessoal. Não deixe outra pessoa digitá-lo por você.” (oculto no celular, por espaço) | — |
| Painel do PIN | “Digite seu PIN de 4 dígitos”; 4 pontos de 22px com `role="img"` e `aria-label` “PIN: N de 4 dígitos digitados”; mensagem; teclado 1–9, 0 e apagar | `t03.pin-dots` (`data-filled`), `t03.message` (`data-kind`), `t03.key` (`data-key`), `t03.backspace` |
| Ações | “Cancelar” (secundário) e “Confirmar” (primário), 64px, na proporção 1 : 1,4 | `t03.cancel`, `t03.confirm` |
| Sucesso | Tela cheia: ✓ em círculo verde de 104px, “Operação confirmada”, “**<operação>** autorizada por **<nome>**.”, botão “Concluir” | `t03.success`, `t03.done` |

**Corrigir:** a tecla apagar (`t03.backspace`) remove o último dígito e fica desabilitada sem dígitos. **Cancelar** descarta o PIN e volta à T02 sem seleção.

### Mensagens (`t03.message`, `data-kind`)
| kind | Título | Texto |
|---|---|---|
| `denied` | PIN não confirmado | Digite o PIN de novo. Se continuar, fale com o administrador. |
| `unavailable` | Não foi possível confirmar agora | O servidor não respondeu. Nada foi autorizado. Tente de novo em instantes. |
| `network` | Sem conexão com o servidor | Nada foi autorizado. Verifique a internet do dispositivo e tente de novo. (A barra superior mostra “Sem conexão”) |

Em todos os casos o PIN é limpo e o foco vai para a mensagem.

## Estados (referências `screens/T03/<estado>--{desktop,tablet,mobile}.png`)
| Estado | Reproduzir | Comportamento |
|---|---|---|
| `default` | `t03:default` | Sem dígitos; Confirmar e apagar desabilitados |
| `typing` | `t03:typing` | 2 dígitos |
| `ready` | `t03:ready` | 4 dígitos; teclas numéricas travadas; Confirmar habilitado |
| `confirming` | `t03:confirming` | “Confirmando…” com spinner, `aria-busy`, tudo travado; 4 pontos cheios como retorno visual (o PIN já saiu da memória) |
| `denied` | `t03:denied` | Mensagem `denied`, pontos vazios |
| `unavailable` | `t03:unavailable` | Mensagem `unavailable` |
| `offline` | `t03:offline` | Mensagem `network` e “Sem conexão” na barra |
| `success` | `t03:success` | Tela de operação confirmada |

No protótipo: o PIN `1234` confirma (todos os funcionários com PIN), qualquer outro dá `denied`; o “Simular” tem “Confirmação indisponível (503)” e “Sem conexão”. A operação de exemplo vem de `specifications/fixtures.json → demo.terminalOperation`.

## Navegação
```
T02 ─ Continuar ─► T03 ─ 4 dígitos + Confirmar ─► Confirmando ─┬─► Operação confirmada ─ Concluir ─► T02 (sem seleção)
                    │                                          └─► mensagem (PIN limpo) ─► digitar de novo
                    └─ Cancelar ─► T02 (sem seleção)
```

## Responsividade
| Viewport | Layout |
|---|---|
| Desktop (≥ 1024) | Duas colunas (contexto à esquerda, painel do PIN de até 420px à direita), título de 36px |
| Tablet (640–1023) | Duas colunas (painel de 320–380px) |
| Mobile (< 640) | Uma coluna: operação e funcionário compactos (sem descrição nem aviso), depois o painel do PIN. Teclado e ações cabem em 390×844 sem rolar |

## Teclado físico e acessibilidade
- Teclado físico (computadores): dígitos `0–9` digitam, `Backspace` corrige e `Enter` confirma com 4 dígitos. Nenhum campo de texto é necessário.
- Teclas do teclado na tela são `<button>` com o dígito como nome acessível; apagar tem `aria-label` “Apagar último dígito”; foco visível de 3px.
- Os pontos anunciam o progresso (“PIN: 2 de 4 dígitos digitados”) sem revelar valores; mensagens em região `aria-live="assertive"` com `role="alert"`.
- Status nunca só por cor: ícone + título + texto.

## Pendências técnicas
- **OQ-19 (bloqueante):** o backend exige 6 dígitos; a decisão é 4.
- **OQ-21:** catálogo, preparo, nome e descrição de exibição da operação. Hoje só existe `jg_reference_check`; o rótulo “Conferência de acesso” é provisório.
- **OQ-22:** granularidade da resposta `denied` (por exemplo, operação expirada ou já usada, ou tentativas esgotadas), para orientar melhor sem expor dados sensíveis. Até lá, mensagem única.
- **OQ-06:** tentativas, bloqueio e redefinição do PIN.
- **OQ-18:** sessão do terminal (herdada). OQ-20 resolvida em 10/12/2026.

## Critérios de aceite
- **T03-AC01** A tela mostra o nome da operação (`t03.operation-name`) e o funcionário escolhido na T02 (`t03.employee` com o mesmo `data-id`).
- **T03-AC02** `t03.confirm` fica desabilitado até 4 dígitos; com 4, as teclas numéricas ficam desabilitadas e um 5º dígito é ignorado.
- **T03-AC03** Nenhum dígito do PIN aparece no DOM (texto, `value` ou atributo); só `t03.pin-dots` com `data-filled`.
- **T03-AC04** `t03.backspace` remove o último dígito e fica desabilitado sem dígitos.
- **T03-AC05** Os dígitos do teclado físico, `Backspace` e `Enter` funcionam como o teclado da tela.
- **T03-AC06** Confirmar envia **uma** requisição `POST terminal/operations/confirm` com `operationId` igual a `t03.operation[data-operation-id]` e `employeeId` igual a `t03.employee[data-id]`.
- **T03-AC07** Resposta `denied` mostra `t03.message` `data-kind="denied"`, zera `data-filled` e **não** envia nova requisição sem novo toque em Confirmar.
- **T03-AC08** `unavailable` e falha de rede mostram a mensagem correspondente, com o PIN limpo e sem nova tentativa automática.
- **T03-AC09** Resposta `ok` mostra `t03.success`; `t03.done` volta à T02 com `t02.continue` desabilitado.
- **T03-AC10** `t03.cancel` volta à T02 sem seleção e sem enviar nada.
- **T03-AC11** Depois de concluir, uma nova operação exige nova seleção na T02 e novo PIN.
- **T03-AC12** Nenhum PIN fica em `localStorage`, `sessionStorage`, IndexedDB, cookies ou URL, em nenhum momento.
- **T03-AC13** A tela não mostra contador de tentativas nem mensagem de bloqueio.
- **T03-AC14** Em 390×844, teclado, Cancelar e Confirmar ficam visíveis sem rolar, com teclas de 64px.
