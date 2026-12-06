---
id: A06
name: PIN do funcionário
version: 2.0.0
status: approved
approved_at: 2026-12-06
route: { page: funcDet, emp: "<id>", modal: pin }
references: screens/A06/
briefing: "§6 A06, F02"
---

# A06 · PIN do funcionário

> **v2.0.0 (06/12/2026):** o PIN passa a ter **exatamente 4 dígitos** (decisão de produto OQ-06). Na v1.0.0 eram aceitos de 4 a 6.

## Card PIN (no detalhe A04, `emp-detail.pin-card`)
- Cabeçalho “PIN” + badge “PIN configurado” ou “Sem PIN”.
- Texto: com PIN, “Já existe um PIN configurado. Por segurança, ele nunca é exibido; você pode substituí-lo.”; sem PIN, “Sem PIN, este funcionário não consegue confirmar operações no terminal.”
- Botão de largura total (`emp-detail.pin-action`): “Configurar PIN” (primário) ou “Substituir PIN” (secundário).
- **O valor do PIN salvo nunca é exibido nem enviado ao front.** Só existe o status (`GET /admin/employees/:id/pin`).

## Modal Configurar / Substituir PIN
| Item | Especificação |
|---|---|
| Título | “Configurar PIN de <nome>” ou “Substituir PIN de <nome>” |
| Texto | Configurar: “O PIN confirma operações sensíveis no terminal.” Substituir: “O PIN atual deixa de valer assim que o novo for salvo.” |
| Campos | “Novo PIN *” (`pin.new`) e “Confirmar PIN *” (`pin.confirm`): `type=password`, `inputmode=numeric`, `autocomplete=new-password`, `maxlength=4`, fonte mono, botão olho para mostrar/ocultar |
| Entrada | Aceita só dígitos e no máximo 4 (outros caracteres e excedentes são descartados ao digitar) |
| Validação (ao enviar) | Novo vazio → “Informe o novo PIN.” · diferente de 4 dígitos → “O PIN precisa ter 4 números.” · Confirmar vazio → “Confirme o PIN.” · diferentes → “Os PINs não conferem. Digite o mesmo PIN nos dois campos.” O foco vai para o primeiro campo com erro |
| Ajuda | “4 números.” / “Digite o mesmo PIN.” |
| Ações | “Cancelar” · “Salvar PIN” |
| Sucesso | Fecha; o badge vira “PIN configurado”; toast “PIN configurado” (ou “PIN substituído”) / “<nome> já pode confirmar operações no terminal.” Se inativo: “<nome> está inativo e só poderá usar o PIN depois de reativado.” |
| Falha | **Limpa os dois campos** e mostra `modal.error`: “Não foi possível salvar o PIN. Nada foi alterado; digite-o de novo.” O foco volta para “Novo PIN” |

## Estados
| Estado | Reproduzir |
|---|---|
| `configure` | ação `pin:3` |
| `replace` | ação `pin:2` |
| `mismatch` | ação `pin-mismatch:3` |

## Segurança
- O PIN nunca fica visível de forma permanente; o “mostrar” é uma escolha do usuário e vale só para o campo.
- Não guardar o PIN em estado global nem em log; limpar os campos quando o modal fechar.

## Pendências técnicas
OQ-06: tamanho **decidido em 06/12: exatamente 4 dígitos numéricos**. Tentativas, bloqueio e redefinição seguem pendentes: o backend deve ser verificado e adequado antes de liberar o fluxo.

## Critérios de aceite
- **A06-AC01** Os campos `pin.new` e `pin.confirm` são `type=password` e `inputmode=numeric`.
- **A06-AC02** Digitar “12a4” em `pin.new` resulta em “124”.
- **A06-AC03** “123” mostra o erro de tamanho; “1234” e “1235” mostram o erro de confirmação; nada é gravado.
- **A06-AC04** Com sucesso, o badge do cabeçalho e o do card passam a “PIN configurado” e o botão vira “Substituir PIN”.
- **A06-AC05** Com falha, os dois campos ficam vazios e `modal.error` aparece.
- **A06-AC06** Nenhuma tela ou resposta mostra o PIN salvo.
- **A06-AC07** Os campos não aceitam mais de 4 dígitos: digitar “123456” resulta em “1234”.
