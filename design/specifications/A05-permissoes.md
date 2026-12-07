---
id: A05
name: Permissões do funcionário
version: 1.0.0
status: approved
approved_at: 2026-12-04
route: { page: funcDet, emp: "<id>", section: perm }
references: screens/A05/
briefing: "§6 A05, F02"
---

# A05 · Permissões do funcionário

Card dentro do detalhe A04 (`emp-detail.permissions`, âncora `#perm`).

## Layout
Cabeçalho: “Permissões” / “Conceda ou revogue cada perfil. A alteração é salva na hora.” Uma **linha de papel** por papel técnico, nesta ordem:

| Papel técnico | Rótulo | Descrição | testid |
|---|---|---|---|
| `administrator` | Administrador | Acesso ao painel administrativo. | `emp-detail.role.administrator` |
| `stock_manager` | Gestor de estoque | Gestão de estoque. | `emp-detail.role.stock_manager` |
| `operator` | Operador | Uso dos terminais compartilhados. | `emp-detail.role.operator` |

Cada linha mostra rótulo, nome técnico (mono), descrição, estado (“Concedido”, “Não concedido” ou “Salvando…”) e interruptor. Linha concedida tem fundo `--g50`.

## Comportamento
- Cada interruptor grava na hora (`PATCH /admin/employees/:id/role`), sem botão Salvar.
- Durante a gravação: interruptor desabilitado e girando, estado “Salvando…”, e já mostra o novo valor.
- Sucesso: toast “Perfil concedido” ou “Perfil revogado” com “<Papel> · <nome>”.
- Falha: volta ao valor anterior, mostra o erro “Não foi possível salvar. Tente de novo.” sob a descrição (ligado por `aria-describedby`) e toast de erro “Não foi possível salvar o perfil” / “Nada foi alterado. Tente de novo.” O foco volta ao interruptor.
- **Ação crítica:** **remover o perfil Administrador** pede confirmação antes de gravar:
  - De outra pessoa: “Remover o perfil de Administrador de <nome>?” / “Essa pessoa perde o acesso ao painel administrativo.”
  - Do próprio usuário: “Remover seu perfil de Administrador?” / “Você perde o acesso ao painel administrativo assim que a alteração for salva.”
  - Botões “Cancelar” · “Remover perfil” (`dan`). Cancelar mantém o interruptor ligado.
- Os papéis são **cumulativos e independentes**. Não há hierarquia nem exclusividade (OQ-05).
- Sem permissão: todos os interruptores desabilitados.

## Estados
| Estado | Reproduzir |
|---|---|
| `multiple-roles` | `emp=2` (Gestor de estoque + Operador) |
| `no-role` | `emp=5` |
| `revoke-admin-confirm` | ação `revoke-admin-role:1` |

## Responsividade
≤ 640px de conteúdo: o texto de estado (“Concedido”) fica oculto; o interruptor e o fundo da linha continuam indicando o estado.

## Acessibilidade
`role="switch"` com `aria-label` igual ao rótulo do papel; estado anunciado pelo próprio switch.

## Pendências técnicas
OQ-05: funções de cada papel e se os papéis acumulam.

## Critérios de aceite
- **A05-AC01** Ligar `emp-detail.role.operator` num funcionário sem papel deixa a linha “Concedido” e mostra o toast de sucesso.
- **A05-AC02** Com falha de servidor, o interruptor volta ao valor anterior e a mensagem de erro aparece na linha.
- **A05-AC03** Desligar `emp-detail.role.administrator` abre um `modal` de confirmação; cancelar mantém o papel.
- **A05-AC04** Dois ou mais papéis podem ficar ligados ao mesmo tempo.
- **A05-AC05** Enquanto grava, o interruptor está desabilitado.
