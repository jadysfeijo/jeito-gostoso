---
id: A08
name: Terminal — cadastro, detalhe e revogação
version: 1.2.0
status: approved
approved_at: 2026-12-10
route: { page: trmDet, trm: "<key>" }
references: screens/A08/
briefing: "§6 A08, F04"
---

# A08 · Terminal: cadastro, detalhe e revogação

> **1.2.0 (aprovada em 10/12/2026):** **Local padrão** do terminal (decisão de 10/12/2026): campo opcional no cadastro e item nos Dados do detalhe, com “Definir”/“Alterar”. O resto é igual à 1.1.0 aprovada.

> **v1.1.0 (aprovada em 06/12/2026):** acrescenta a **ativação por QR Code** (PR-01) ao card do código e aos passos de ativação. A v1.0.0, sem QR, foi substituída.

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
   - “Código de ativação” / “Escaneie o QR Code com o dispositivo ou digite o código.” + badge “Exibido só agora”.
   - **QR Code** (`trm-detail.qr`): quadro branco com borda, QR de 168px, nível de correção M, sem margem extra, e a legenda “Aponte a câmera do terminal”. Contém **exatamente o mesmo código** da digitação manual, sem URL nem outros dados. Fica em `role="img"` com `aria-label` “QR Code com o código de ativação”. É gerado **no próprio navegador**, a partir da resposta da criação; nunca por serviço externo.
   - À direita do QR: “Ou digite o código” e o código (`trm-detail.code`) em 8 blocos de 8 caracteres (4 colunas; 2 colunas quando o conteúdo tem até 900px), mono, selecionável.
   - Alerta de atenção: “Use agora ou copie o código. Por segurança, depois que você sair desta página o QR Code e o código não aparecem de novo.”
   - “Copiar código” (`trm-detail.copy-code`): copia para a área de transferência com toast “Código copiado”; se falhar, toast de atenção “Não foi possível copiar” / “Selecione o código e copie manualmente.”
   - “Já anotei, ocultar código” (`trm-detail.ack-code`): oculta para sempre com toast “Código ocultado”.
   - **Proteção de saída:** qualquer navegação para fora com o código ainda visível abre o modal “Sair sem anotar o código?” / “O código de ativação deste terminal não será exibido de novo. Sem ele, o dispositivo não pode ser ativado.” com “Voltar ao código” · “Sair mesmo assim”.
4. Grade com 2 colunas:
   - **Ativação** (`trm-detail.activation`):
     - Aguardando: “Como ativar este terminal”, com 3 passos numerados: 1. abrir o **Jeito Gostoso Terminal** no navegador do dispositivo; 2. “Escaneie o QR Code mostrado acima com a câmera do dispositivo ou digite o código.” (com o código já ocultado: “Escaneie o QR Code ou digite o código de ativação gerado no cadastro.”); 3. tocar em **Ativar** (o status muda para Ativo). Quando o código já foi ocultado: “O código completo só aparece no momento do cadastro. Final do código: …<6 últimos>”.
     - Ativo: “Este terminal está liberado para uso. Os funcionários se identificam nele e confirmam operações com o próprio PIN.”
     - Revogado: “O acesso deste dispositivo foi encerrado. Ele não pode ser reativado.”
   - **Dados**: Nome, Status, Identificação. **Sem renomear** depois do cadastro (decisão OQ-11, 06/12).
5. A caixa “Só no protótipo / Simular ativação no dispositivo” (`proto.simulate-activation`) **não existe no produto**: a mudança para Ativo vem do dispositivo (T01).

## Local padrão (1.2.0)
- **Cadastro:** abaixo do nome, select opcional **“Local padrão”** (`trm-new.location`), com “Nenhum” e os locais ativos no formato “Freezer 1 · Congelado”. Dica: “Onde o terminal fica. A consulta por local começa por ele (Módulo 3).”
- **Detalhe:** em Dados, “Local padrão” (`trm-detail.location`) com o nome ou “Não definido” e o link **Definir/Alterar** (`trm-detail.change-location`), que abre o modal “Local padrão do terminal” (`trm-detail.location-dialog`, select `trm-detail.location-select`). Revogado ou sem permissão: só leitura.
- O local é escolhido entre os cadastrados em **Produtos › Categorias, marcas e locais** (A11). Desativar um local não altera os terminais que o usam (OQ-M2-03).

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
- O segredo de ativação completo, **em texto e em QR Code**, aparece **uma única vez**. Não guardar no front depois de ocultado, não pôr em URL nem em log, não gerar o QR por serviço de terceiros.
- O QR segue as mesmas regras de validade, sigilo e autorização do código manual (PR-01).
- A identificação exibida é sempre resumida (`trm_xxxx…yyy`).

## Pendências técnicas
OQ-07, OQ-08, OQ-09 (formato, validade, reemissão), OQ-10 (endereço do app), OQ-11 (exibir datas de uso; renomear já decidido: não). PR-01 (QR Code) **aprovada** em 06/12 e incorporada nesta versão.

## Critérios de aceite
- **A08-AC01** Depois de criar, `trm-detail.code` mostra 64 caracteres em 8 blocos e o status é “Aguardando ativação”.
- **A08-AC02** Depois de `trm-detail.ack-code`, o código não aparece mais, nem ao voltar ao detalhe.
- **A08-AC03** Navegar para fora com o código visível abre o modal de saída; “Voltar ao código” mantém o usuário na página.
- **A08-AC04** O botão de confirmar a revogação fica desabilitado até `revoke.ack` ser marcado.
- **A08-AC05** Terminal revogado não mostra `trm-detail.revoke` e mostra `trm-detail.revoked-alert`.
- **A08-AC06** Em 390px, o QR aparece centralizado acima do código, o código em 2 colunas, e o modal de revogação vira bottom sheet.
- **A08-AC07** O conteúdo decodificado de `trm-detail.qr` é igual ao texto de `trm-detail.code` sem espaços.
- **A08-AC08** Depois de `trm-detail.ack-code`, nem `trm-detail.qr` nem `trm-detail.code` existem na página.
- **A08-AC09** Nenhuma requisição de rede leva o código a outro domínio para gerar o QR.
- **A08-AC12** O cadastro aceita um local padrão opcional, entre os locais ativos (A11), com “Nenhum” como padrão.
- **A08-AC13** O detalhe mostra o local padrão (ou “Não definido”) e permite alterá-lo, exceto em terminal revogado ou sem permissão.
