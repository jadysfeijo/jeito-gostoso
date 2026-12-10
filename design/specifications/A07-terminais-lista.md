---
id: A07
name: Terminais — listagem
version: 1.1.0
status: approved
approved_at: 2026-12-10
route: { page: terminais }
references: screens/A07/
briefing: "§6 A07, F04"
---

# A07 · Terminais: listagem

> **1.1.0 (aprovada em 10/12/2026):** nova coluna **Local padrão** (`trm-list.location`; “Não definido” quando vazio) e, nos cards do celular, um selo com o local. O resto é igual à 1.0.0 aprovada.

## Layout
1. Cabeçalho: “Terminais” / “Dispositivos compartilhados usados na cozinha e no estoque.” + “Novo terminal” (`trm-list.new`).
2. `state.read-only` sem permissão: “Seu perfil não permite cadastrar ou revogar terminais.”
3. Filtros: “Buscar” (`trm-list.search`, placeholder “Nome do terminal”) e “Status” (`trm-list.filter-status`: Todos · Ativos · Aguardando ativação · Revogados).
4. `trm-list.count`: “N terminais” ou “N resultados de T” + “Limpar filtros”.
5. Tabela (`trm-list.table`): **Nome** (ícone de tablet + botão-link; ícone cinza se revogado), **Status** (badge), **Identificação** (mono, ex.: `trm_8f2a…c41`) e ⋯.
6. **Ordenação fixa:** Aguardando ativação → Ativos → Revogados; dentro de cada grupo, por nome. O que precisa de ação aparece primeiro.
7. Sem paginação nesta versão (volume esperado pequeno).

## Menu ⋯
| Item | testid | Quando |
|---|---|---|
| Ver detalhes | `row-menu.details` | sempre |
| Instruções de ativação | `row-menu.activation` | aguardando ativação |
| Revogar (vermelho) | `row-menu.revoke` | não revogado; desabilitado sem permissão |

## Estados
| Estado | Reproduzir | Comportamento |
|---|---|---|
| `default` | `page=terminais` | 5 terminais |
| `filtered-pending` | `tst=pendente` | 1 resultado |
| `no-results` | `tq=zzz` | “Nenhum terminal encontrado” + Limpar filtros |
| `empty` | `sim=empty` | `trm-list.empty`: “Nenhum terminal cadastrado” / “Cadastre o tablet ou computador que fica na cozinha. Você recebe um código para ativá-lo no próprio dispositivo.” |
| `loading` | `sim=loadingPage` | Skeleton |
| `row-menu` | ação `trm-row-menu:4` | Menu da Câmara fria |
| (erro) | `sim=listError` | “Não foi possível carregar os terminais” |

## Responsividade
≤ 720px de conteúdo: cards (`trm-list.card`) com ícone, nome e ⋯; status e identificação abaixo. ≤ 520px: filtros em uma coluna.

## Pendências técnicas
OQ-07 (listagem e detalhe não expostos na API), OQ-08 (status Aguardando ativação).

## Critérios de aceite
- **A07-AC01** Com os fixtures, a primeira linha é “Câmara fria” (`data-status="pendente"`) e a última é “Tablet antigo” (`revogado`).
- **A07-AC02** O filtro “Aguardando ativação” mostra só terminais pendentes.
- **A07-AC03** Terminal revogado não tem “Revogar” no menu ⋯.
- **A07-AC04** Em 390px não há tabela visível e todos os terminais aparecem como cards.
- **A07-AC10** A tabela mostra o local padrão de cada terminal, ou “Não definido”; no celular, o card mostra o local como selo.
