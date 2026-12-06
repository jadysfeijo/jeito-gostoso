---
id: A04
name: Funcionário — cadastro e detalhe
version: 1.0.1
status: approved
approved_at: 2026-12-04
route: { page: funcDet, emp: "<id>" }
references: screens/A04/
briefing: "§6 A04, F02, F03"
---

# A04 · Funcionário: cadastro e detalhe

## Decisão de UX
Cadastro em **modal** (só o nome é necessário). Ao salvar, o sistema abre o **detalhe** numa página única com Permissões, PIN e Dados, e mostra um checklist do que falta. Assim o fluxo F02 acontece todo num lugar, sem abas.

## Cadastro (modal “Novo funcionário”)
| Item | Especificação |
|---|---|
| Título / texto | “Novo funcionário” / “Só o nome é necessário agora. Perfis e PIN vêm na tela seguinte.” |
| Campo | “Nome *” (`emp-new.name`), texto. Ajuda: “Como vai aparecer no terminal.” **Único campo do cadastro** (decisão OQ-03, 06/12): não acrescentar outros, obrigatórios ou opcionais, sem nova aprovação |
| Validação | Ao enviar: depois de remover espaços das pontas e espaços repetidos, não pode ficar vazio → “Informe o nome do funcionário.” |
| Ações | “Cancelar” · “Criar funcionário” (primário). Enter envia |
| Sucesso | Fecha, abre o detalhe do novo funcionário com o checklist e toast “Funcionário criado” / “<nome> foi cadastrado.” |
| Falha | `modal.error`: “Não foi possível criar o funcionário. Verifique a conexão e tente de novo.” O modal continua aberto com o nome digitado |
| Duplicidade | Não tratada: regra não definida no backend |

## Detalhe: layout
1. Link “‹ Funcionários” (volta à lista).
2. Cabeçalho: avatar 56px, h1 com o nome (`emp-detail.name`) e badges (`emp-detail.badges`: status, PIN e “Você” quando for o próprio usuário). À direita: “Desativar” (`dan-o`, `emp-detail.deactivate`) ou “Reativar” (`sec`, `emp-detail.reactivate`).
3. Alertas, quando houver:
   - **Checklist pós-cadastro** (`emp-detail.checklist`), só logo após criar e enquanto estiver nesta página: “Funcionário criado. Faltam dois passos” com ✓ Cadastro, ○ Perfil atribuído, ○ PIN configurado (marca em tempo real). Completo: alerta verde “Cadastro completo” + “Voltar à lista”.
   - **Inativo** (`emp-detail.inactive-alert`): “Funcionário inativo” / “Não consegue operar os terminais até ser reativado.”
   - **Somente consulta** (`state.read-only`): “Seu perfil não permite alterar este funcionário.”
4. Grade em 2 colunas: **Permissões** (A05) à esquerda; à direita **PIN** (A06) e **Dados**.
5. Card **Dados**: Nome, Status, Identificador (`emp_0003`, mono). Botão “Editar nome” **desabilitado** (`emp-detail.edit-name`) até existir endpoint.

## Desativar / reativar (F03)
| | Especificação |
|---|---|
| Desativar | Modal (ícone user-x, tom atenção): “Desativar <nome>?” / “Essa pessoa deixa de operar os terminais na hora. Dá para reativar quando quiser.” (na própria conta: “Esta é a sua conta. Ela deixa de operar os terminais na hora. Dá para reativar depois.”). Botões “Cancelar” · “Desativar funcionário” (`dan`) |
| Sucesso | Toast “Funcionário desativado” / “<nome> agora está inativo.” |
| Falha | `modal.error`: “Não foi possível desativar. Verifique a conexão e tente de novo.” |
| Reativar | **Sem confirmação** (ação reversível e não destrutiva). Botão em carregando → toast “Funcionário reativado” / “<nome> pode voltar a operar os terminais.” Falha: toast de erro “Não foi possível reativar” / “<nome> continua inativo. Tente de novo.” |

## Estados
| Estado | Reproduzir |
|---|---|
| `new-modal` | ação `new-employee` |
| `new-invalid` | ação `new-employee-invalid` |
| `created` | ação `employee-created` |
| `detail` | `page=funcDet&emp=3` |
| `detail-inactive` | `emp=11` |
| `detail-no-permission` | `emp=3&sim=noPerm` |
| `deactivate-confirm` | ação `deactivate:3` |
| (carregando / erro) | `sim=loadingPage` / `sim=listError`: skeleton / “Não foi possível carregar o funcionário” |

## Responsividade
Conteúdo ≤ 900px: uma coluna, na ordem Permissões → PIN → Dados. ≤ 640px: o botão Desativar/Reativar ocupa a largura toda, abaixo do nome. Modal vira bottom sheet abaixo de 640px de viewport.

## Pendências técnicas
OQ-02 (editar nome), OQ-04 (status inicial **Ativo**). OQ-03 resolvida em 06/12: cadastro só com nome.

## Critérios de aceite
- **A04-AC01** Enviar o cadastro vazio mostra a mensagem de erro, com `aria-invalid="true"` em `emp-new.name`, e não cria registro.
- **A04-AC02** Criar com sucesso navega ao detalhe com `emp-detail.checklist` e o novo nome em `emp-detail.name`.
- **A04-AC03** Conceder um papel e configurar o PIN atualiza o checklist até “Cadastro completo”, sem recarregar a página.
- **A04-AC04** Desativar exige confirmação; reativar não exige.
- **A04-AC05** Depois de desativar, `emp-detail.inactive-alert` aparece e o badge mostra “Inativo”.
- **A04-AC06** Com falha de servidor, o modal mostra `modal.error`, continua aberto e o estado não muda.
- **A04-AC07** `emp-detail.edit-name` está desabilitado.
- **A04-AC08** O checklist some ao sair do detalhe e não volta ao reabrir o mesmo funcionário.
