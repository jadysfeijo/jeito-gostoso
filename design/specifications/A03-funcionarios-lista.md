---
id: A03
name: Funcionários — listagem
version: 1.0.0
status: approved
approved_at: 2026-12-04
route: { page: funcionarios }
references: screens/A03/
briefing: "§6 A03, F03"
---

# A03 · Funcionários — listagem

## Objetivo
Consultar e administrar as pessoas autorizadas a operar o sistema.

## Layout e componentes

1. Cabeçalho: h1 “Funcionários”, texto “Pessoas autorizadas a operar o sistema.” e botão primário “Novo funcionário” (`emp-list.new`, ícone user-plus).
2. Alerta “Somente consulta” (`state.read-only`), só sem permissão.
3. Barra de filtros (`role="search"`):

| Campo | testid | Tipo | Opções |
|---|---|---|---|
| Buscar | `emp-list.search` | search, placeholder “Nome do funcionário” | Filtra a cada tecla; sem diferenciar acento nem maiúsculas; contém |
| Status | `emp-list.filter-status` | select | Todos · Ativos · Inativos |
| Perfil | `emp-list.filter-role` | select | Todos · Administrador · Gestor de estoque · Operador · Sem perfil |
| PIN | `emp-list.filter-pin` | select | Todos · Configurado · Sem PIN |

4. Barra de resultado: `emp-list.count`, que mostra “N funcionários” sem filtro ou “N resultados de T” com filtro, e “Limpar filtros” (`emp-list.clear-filters`) quando há filtro.
5. Tabela (`emp-list.table`), ou cards no mobile (`emp-list.cards`):

| Coluna | Conteúdo |
|---|---|
| Nome (ordenável A↔Z, padrão A→Z, `pt-BR`) | Avatar com iniciais; nome como botão-link para o detalhe; badge “Você” no usuário logado |
| Status | Badge Ativo / Inativo |
| Perfis | Um badge por papel, ou “Sem perfil” tracejado |
| PIN | “PIN configurado” / “Sem PIN” |
| (Ações) | Botão ⋯ `emp-list.row-actions` |

6. Paginação (`emp-list.pagination`): 8 por página. Mudar busca ou filtro volta para a página 1.

## Menu de ações da linha (⋯)
| Item | testid | Ação |
|---|---|---|
| Ver detalhes | `row-menu.details` | Abre A04 |
| Gerenciar perfis | `row-menu.permissions` | Abre A04 rolado até Permissões |
| Configurar PIN / Substituir PIN | `row-menu.pin` | Abre o modal de PIN (A06) sem sair da lista |
| Desativar (vermelho) | `row-menu.deactivate` | Confirmação (ver A04) |
| Reativar | `row-menu.reactivate` | Reativa direto (ver A04) |

Sem permissão, só “Ver detalhes” fica habilitado.

## Estados
| Estado | Reproduzir | Comportamento |
|---|---|---|
| `default` | `page=funcionarios` | Página 1 de 2 |
| `page-2` | `filters.pg=2` | “Mostrando 9–12 de 12” |
| `filtered-no-pin` | `st=ativos&pin=sem` | “3 resultados de 12” + Limpar filtros |
| `no-results` | `q=zzz` | `emp-list.no-results`: “Nenhum funcionário encontrado” / “Nada corresponde a “zzz” com os filtros atuais.” + “Limpar filtros” |
| `empty` | `sim=empty` | `emp-list.empty`: “Nenhum funcionário cadastrado” / “Cadastre quem vai operar o sistema. Depois você atribui perfis e configura o PIN.” + botão primário. Sem barra de filtros |
| `loading` | `sim=loadingPage` | Skeleton de 6 linhas |
| `load-error` | `sim=listError` | “Não foi possível carregar os funcionários” + Tentar de novo |
| `no-permission` | `sim=noPerm` | `state.read-only` “Seu perfil não permite alterar funcionários. Fale com um administrador.”; “Novo funcionário” desabilitado |
| `row-menu` | ação `emp-row-menu:3` | Menu aberto |

## Responsividade
Conteúdo ≤ 900px: busca numa linha, 3 filtros abaixo. ≤ 720px: tabela vira cards (avatar + nome + ⋯ em cima; badges de status, PIN e perfis embaixo). ≤ 640px: “Novo funcionário” com largura total. ≤ 520px: filtros em 2 colunas.

## Acessibilidade
Contador com `aria-live="polite"`; ⋯ com `aria-label` “Ações para <nome>”, `aria-haspopup="menu"` e `aria-expanded`; o menu recebe o foco no primeiro item e Esc devolve ao botão.

## Pendências técnicas
OQ-01: listagem, filtros e paginação dependem de API a confirmar. O design assume filtros combináveis.

## Critérios de aceite
- **A03-AC01** Com os fixtures, `emp-list.count` mostra “12 funcionários” e a página 1 tem 8 `emp-list.row`, em ordem alfabética.
- **A03-AC02** Buscar “sonia” encontra “Sônia Matos”.
- **A03-AC03** Filtros combinam com E; “Limpar filtros” zera busca e filtros e volta à página 1.
- **A03-AC04** Perfil = “Sem perfil” lista só funcionários sem nenhum papel.
- **A03-AC05** Em 390px não há `emp-list.table` visível; `emp-list.cards` mostra as mesmas pessoas da página, com o botão ⋯.
- **A03-AC06** O menu ⋯ mostra “Configurar PIN” para quem não tem PIN e “Substituir PIN” para quem tem; “Desativar” para ativos e “Reativar” para inativos.
- **A03-AC07** Sem permissão, `emp-list.new` está desabilitado e o menu ⋯ só tem “Ver detalhes” habilitado.
- **A03-AC08** Linhas de inativos mostram o nome em `--text-2`.
