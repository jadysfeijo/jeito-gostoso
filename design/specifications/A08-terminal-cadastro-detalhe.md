---
id: A08
name: Terminal — cadastro, detalhe e revogação
version: 1.0.0
status: in_review
approved_at: null
route: { page: trmDet, trm: "<key>" }
references: screens/A08/
briefing: "§6 A08, F04"
---

# A08 · Terminal: cadastro, detalhe e revogação · EM REVISÃO

> Não implementar até o status mudar para `approved`.

## Cadastro (modal “Novo terminal”)
| Item | Especificação |
|---|---|
| Texto | “Cadastre o dispositivo compartilhado. Depois de criar, você recebe o código para ativá-lo.” |
| Campo | “Nome do terminal *” (`trm-new.name`). Ajuda: “Use um nome que identifique o local, como “Balcão de produção”.” Vazio → “Informe o nome do terminal.” |
| Ações | “Cancelar” · “Criar terminal” |
| Sucesso | Abre o detalhe com o **código de ativação** e toast “Terminal criado” / “Agora ative o dispositivo com o código.” Status: Aguardando ativação |
| Falha | `modal.error`: “Não foi possível criar o terminal. Verifique a conexão e tente de novo.” |

## Detalhe: layout
1. “‹ Terminais”; cabeçalho com ícone 56px, h1 (`trm-detail.name`), badges (`trm-detail.badges`: status + identificação mono) e “Revogar terminal” (`dan-o`, `trm-detail.revoke`) quando não revogado.
2. Alerta revogado (`trm-detail.revoked-alert`): “Terminal revogado” / “Este dispositivo não pode mais ser usado. Para voltar a usá-lo, cadastre um novo terminal.” + “Novo terminal”.
3. **Card do código de ativação** (`trm-detail.code-card`), **só logo após o cadastro**:
   - “Código de ativação” / “Digite este código no dispositivo para ativá-lo.” + badge “Exibido só agora”.
   - Código (`trm-detail.code`) em 8 blocos de 8 caracteres (2 colunas no compacto), mono, selecionável.
   - Alerta de atenção: “Copie ou anote agora. Por segurança, depois que você sair desta página o código não aparece de novo.”
   - “Copiar código” (`trm-detail.copy-code`): copia para a área de transferência com toast “Código copiado”; se falhar, toast de atenção “Não foi possível copiar” / “Selecione o código e copie manualmente.”
   - “Já anotei, ocultar código” (`trm-detail.ack-code`): oculta para sempre com toast “Código ocultado”.
   - **Proteção de saída:** qualquer navegação para fora com o código ainda visível abre o modal “Sair sem anotar o código?” / “O código de ativação deste terminal não será exibido de novo. Sem ele, o dispositivo não pode ser ativado.” com “Voltar ao código” · “Sair mesmo assim”.
4. Grade com 2 colunas:
   - **Ativação** (`trm-detail.activation`):
     - Aguardando: “Como ativar este terminal”, com 3 passos numerados: 1. abrir o **Jeito Gostoso Terminal** no navegador do dispositivo; 2. digitar o código; 3. tocar em **Ativar** (o status muda para Ativo). Quando o código já foi ocultado: “O código completo só aparece no momento do cadastro. Final do código: …<6 últimos>”.
     - Ativo: “Este terminal está liberado para uso. Os funcionários se identificam nele e confirmam operações com o próprio PIN.”
     - Revogado: “O acesso deste dispositivo foi encerrado. Ele não pode ser reativado.”
   - **Dados**: Nome, Status, Identificação. Sem edição.
5. A caixa “Só no protótipo / Simular ativação no dispositivo” (`proto.simulate-activation`) **não existe no produto**: a mudança para Ativo vem do dispositivo (T01).

## Revogação
Modal (tom erro): “Revogar o terminal “<nome>”?” / “O dispositivo para de funcionar na hora e qualquer operação em andamento nele é interrompida. Esta ação não pode ser desfeita.” Checkbox obrigatório (`revoke.ack`): “Entendo que será preciso cadastrar um novo terminal para voltar a usar este dispositivo.” “Revogar terminal” (`dan`) fica desabilitado até marcar. Sucesso: toast “Terminal revogado” / “<nome> não tem mais acesso.” Falha: `modal.error` “Não foi possível revogar. O terminal continua ativo; tente de novo.” (`DELETE /admin/terminals/:id`)

## Estados
| Estado | Reproduzir |
|---|---|
| `new-modal` | ação `new-terminal` |
| `created-code` | ação `terminal-created` |
| `pending` | `trm=4` |
| `active` | `trm=1` |
| `revoked` | `trm=5` |
| `revoke-confirm` | ação `revoke-ack:1` |

## Segurança
- O segredo de ativação completo aparece **uma única vez**. Não guardar no front depois de ocultado, não pôr em URL nem em log.
- A identificação exibida é sempre resumida (`trm_xxxx…yyy`).

## Pendências técnicas
OQ-07, OQ-08, OQ-09 (formato, validade, reemissão), OQ-10 (endereço do app), OQ-11. Proposta PR-01 (QR code).

## Critérios de aceite
- **A08-AC01** Depois de criar, `trm-detail.code` mostra 64 caracteres em 8 blocos e o status é “Aguardando ativação”.
- **A08-AC02** Depois de `trm-detail.ack-code`, o código não aparece mais, nem ao voltar ao detalhe.
- **A08-AC03** Navegar para fora com o código visível abre o modal de saída; “Voltar ao código” mantém o usuário na página.
- **A08-AC04** O botão de confirmar a revogação fica desabilitado até `revoke.ack` ser marcado.
- **A08-AC05** Terminal revogado não mostra `trm-detail.revoke` e mostra `trm-detail.revoked-alert`.
- **A08-AC06** Em 390px, o código aparece em 2 colunas e o modal de revogação vira bottom sheet.
