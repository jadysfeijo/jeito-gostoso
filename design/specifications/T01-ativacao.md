---
id: T01
name: Terminal — ativação do dispositivo
version: 1.0.1
status: approved
approved_at: 2026-12-10
route: { view: terminal, screen: start }
references: screens/T01/
briefing: "§6 T01, F04; PR-01 (QR Code); A08 v1.1.0"
---

# T01 · Terminal: ativação do dispositivo

> **1.0.1 (aprovada em 10/12/2026):** só a navegação muda: “Começar a usar” leva à **T04 Consultar produto**, a nova tela inicial do terminal ativado (antes levava à T02). Telas e textos iguais à 1.0.0 aprovada.

> **Design aprovado em 07/12/2026.** A implementação depende de um contrato de ativação que **ainda não existe** no backend (OQ-18, bloqueante): o coordenador deve abrir primeiro a tarefa de alinhamento da OQ-18 e só depois as de implementação e QA desta tela.

## Objetivo
Vincular um dispositivo compartilhado (computador, tablet ou celular) a um terminal cadastrado na A08, lendo o **QR Code** pela câmera ou **digitando o código**. Depois disso, o dispositivo fica autenticado como aquele terminal e segue para a identificação do funcionário (T02).

## Contratos existentes (verificados em 07/12/2026)

| Tema | O que existe | Consequência para a T01 |
|---|---|---|
| Cadastro do terminal | `POST /admin/terminals` `{name}` → `{terminalId}` (RPC `jg_admin_create_terminal`) | **Não devolve código de ativação.** O código mostrado na A08 ainda não tem origem no backend |
| Autenticação do terminal | Sessão **anônima** do Supabase vinculada ao terminal pela RPC `jg_terminal_id`; `GET terminal/me` → `{terminalId, sessionId}` ou 401/503 | O terminal ativado usa a **própria** sessão (nunca o JWT de um administrador) |
| Ativação (código → vínculo da sessão ao terminal) | **Não encontrado** em `backend/src`, nem em `docs/migration` | **OQ-18.** Nada de endpoint inventado: a spec define só a experiência e os resultados que a UI precisa distinguir |
| Revogação | `DELETE /admin/terminals/:id` | Sessão revogada → `terminal/me` responde 401 → o dispositivo volta à T01 |

**Resultados que a UI precisa receber do mecanismo de ativação (a definir em OQ-18):** sucesso (com o nome do terminal), código não reconhecido, código expirado, serviço indisponível; além da falha de rede, detectada no próprio cliente. Se o backend não puder diferenciar “não reconhecido” de “expirado”, use só “não reconhecido”, e a tela de expirado deixa de existir.

## Regras
1. O QR Code contém **exatamente** o mesmo código da digitação manual (A08 v1.1.0). A leitura envia o código pelo mesmo caminho da digitação.
2. Na digitação, espaços, hífens e quebras de linha são ignorados, e as letras viram minúsculas. **Validação no cliente:** vazio → “Digite o código de ativação.”; tamanho diferente de 64 → “O código tem 64 caracteres. Faltam N.” ou “Há N a mais.” Os 64 caracteres seguem o formato **previsto** na A08 (OQ-09); se o formato mudar, só essa validação muda. Formato, validade e conteúdo **são decididos pelo backend**.
3. **Sem tentativa automática.** Depois de um erro, nada é reenviado sem nova ação da pessoa (“Tentar de novo”, nova leitura ou novo envio).
4. A câmera só é acionada quando a pessoa toca em “Ler QR Code”. A UI explica o pedido de permissão antes de o navegador perguntar.
5. A T01 **não define** validade, reemissão nem reutilização do código (OQ-09). Os textos de erro só dizem o que aconteceu e orientam a procurar o administrador.
6. Ativado, o dispositivo continua ativado entre aberturas do navegador até ser revogado na A08. A persistência da sessão anônima é responsabilidade da implementação (OQ-18). **Nenhum PIN e nenhum dado de funcionário é guardado no dispositivo.**
7. Um dispositivo já ativado abre direto na T02. Sessão inválida ou revogada (`terminal/me` 401) → T01, sem mensagem técnica.

## Layout e componentes
Tema escuro do terminal (`tokens.terminal`, escopo `.term`), texto base de 18px, ações principais com **64px** de altura (`.tbtn`), uma tarefa por tela, sem menus.

| Região | Conteúdo | testid |
|---|---|---|
| Barra superior (fixa) | Símbolo + “Jeito Gostoso / Terminal não ativado”, ou “Terminal / <nome>” depois de ativar; à direita, o status da conexão: ponto + “Online” (verde) ou “Sem conexão” (âmbar) | `term.topbar`, `term.name`, `term.connection` (`data-online`) |
| Conteúdo | Coluna centralizada: até 560px (câmera até 640px), título de 32–36px | `term.app` (`data-screen`) |

Componentes: `.tbtn` (p/s), `.tico`, `.talert`, visor da câmera, campo de código (`.tinput` mono 20px). Ícones Lucide: `camera`, `camera-off`, `keyboard`, `lock`, `clock`, `wifi-off`, `check`, `refresh-cw`. O teclado numérico e os cartões de funcionário de T-COMPONENTS não são usados aqui.

## Telas e estados

| Tela (`data-screen`) | Conteúdo | testids |
|---|---|---|
| **Início** (`start`) | Ícone; “Ativar este terminal”; “Este dispositivo ainda não está ativado. Use o QR Code ou o código que aparece no painel do administrador, em **Terminais**, logo após cadastrar o terminal.” Botões “Ler QR Code” (primário) e “Digitar código”. Rodapé: “Precisa de ajuda? Fale com o administrador do restaurante.” | `t01.start`, `t01.scan`, `t01.type-code` |
| **Câmera: aguardando permissão** | “Ler QR Code” / “Permita o uso da câmera quando o navegador pedir.” O visor mostra o spinner e “Aguardando a câmera…” | `t01.camera` (`data-state="requesting"`), `t01.viewfinder` |
| **Câmera: lendo** | “Aponte a câmera para o QR Code exibido no painel do administrador.” Visor 4:3 (1:1 no celular) com a moldura de 4 cantos verdes e a linha de varredura (parada com `prefers-reduced-motion`), e o texto “Procurando QR Code…”. Botões “Digitar código” e “Voltar”, lado a lado (empilhados no celular). A leitura válida segue direto para “Ativando” | `t01.camera` (`data-state="scanning"`) |
| **Câmera indisponível** | Ícone `camera-off` âmbar; “Câmera indisponível” / “Não encontramos uma câmera disponível neste dispositivo, ou o navegador não permite usá-la aqui. Digite o código para continuar.” Botões “Digitar código” (primário) e “Tentar de novo” | `t01.camera-unavailable`, `t01.camera-retry` |
| **Permissão negada** | Ícone `lock` âmbar; “Acesso à câmera bloqueado” / “Para ler o QR Code, libere a câmera nas configurações do navegador para este endereço. Você também pode digitar o código.” Mesmos botões | `t01.camera-denied` |
| **Digitar código** (`manual`) | “Digitar código de ativação” / “Digite o código exibido no painel do administrador. Espaços e hífens são ignorados.” Campo multilinha (3 linhas, mono 20px, `autocomplete/autocapitalize/autocorrect=off`, `spellcheck=false`), contador “N de 64” ao vivo (`aria-live`) e ajuda “Letras e números.” Botões “Ativar terminal” (primário, também com Enter) e “Ler QR Code”; link “Voltar” | `t01.manual`, `t01.code`, `t01.code-count`, `t01.activate`, `t01.back` |
| **Ativando** (`activating`) | Spinner de 56px; “Ativando terminal…” / “Aguarde alguns segundos. Não feche esta página.” Sem botões; `aria-busy` | `t01.activating` |
| **Erro na digitação** | A tela de digitação com o alerta no topo; o código é **mantido** para correção | `t01.alert` (`data-kind`) |
| **Erro na leitura do QR** (`error`) | Tela própria com ícone, título e texto do erro. Não reconhecido ou expirado: “Ler outro QR Code” + “Digitar código”. Rede ou 503: “Tentar de novo” (reenvia o mesmo código) + “Digitar código”. Link “Voltar ao início” | `t01.error` (`data-kind`), `t01.retry` |
| **Ativado** (`done`) | Ícone ✓ em círculo verde de 104px; “Terminal ativado” / “Este dispositivo agora é o terminal **<nome>**. Ele continua ativado mesmo depois de fechar o navegador, até ser revogado no painel.” Botão “Começar a usar →” → T02. A barra superior já mostra o nome | `t01.done`, `t01.done-name`, `t01.continue` |

### Mensagens de erro (`data-kind`)
| kind | Título | Texto |
|---|---|---|
| `invalid` | Código não reconhecido | Confira se o código está completo e correto. Se continuar, peça ajuda ao administrador. |
| `expired` | Código expirado | Este código não pode mais ser usado. Peça ao administrador um novo código de ativação. |
| `network` | Sem conexão com o servidor | Verifique a internet do dispositivo e tente de novo. (A barra superior mostra “Sem conexão”) |
| `unavailable` | Ativação indisponível no momento | O servidor não conseguiu concluir a ativação. Tente de novo em instantes. |

### Referências (`screens/T01/<estado>--{desktop,tablet,mobile}.png`)
`start`, `camera-requesting`, `camera-scanning`, `camera-unavailable`, `camera-denied`, `manual`, `manual-filled`, `manual-incomplete`, `activating`, `manual-invalid`, `manual-network-error` (com `tsim=offline`), `qr-invalid`, `qr-expired`, `unavailable`, `done`. Reprodução: `JG.apply({view:'terminal'})` + `JG.run('t01:<estado>')`. Veja `specifications/states.md`.

## Navegação
```
Início ─ Ler QR Code ─► Câmera ─(permissão)─► Lendo ─(QR lido)─► Ativando ─► Ativado ─► T02
  │                       ├─ indisponível / negada ─► Digitar código
  └─ Digitar código ─► Digitar ─(Ativar)─► Ativando ─┬─► Ativado
                                                    ├─ erro (digitação) ─► Digitar + alerta (código mantido)
                                                    └─ erro (QR) ─► Tela de erro ─► Ler de novo | Digitar | Tentar de novo
```

## Responsividade
| Viewport | Regras |
|---|---|
| Desktop (≥ 1024) | Coluna centralizada vertical e horizontalmente; título de 36px |
| Tablet (640–1023) | Igual, título de 32px; pensado para o aparelho apoiado no balcão |
| Mobile (< 640) | Conteúdo alinhado ao topo; título de 27px; visor 1:1; botões “Digitar código”/“Voltar” da câmera empilhados; campo com fonte de 18px |

Mouse e teclado: todos os botões são `<button>` focáveis, com contorno de foco de 3px verde; Enter no campo de código envia; a ordem de tabulação segue a ordem visual.

## Acessibilidade
- Cada troca de tela move o foco para o `<h1>` (ou para o campo, na digitação).
- Erros com `role="alert"`; “Ativado” com `role="status"`; “Ativando” com `aria-busy` e texto para leitor de tela.
- O visor da câmera é `role="img"`, com `aria-label` descrevendo o estado.
- O campo de código tem `aria-describedby` apontando para o erro e o contador, e `aria-invalid` quando há erro.
- Contraste do tema do terminal ≥ 7:1 nos textos principais; status nunca indicado só pela cor (ponto + texto).

## Pendências técnicas
- **OQ-18 (bloqueante):** não existe mecanismo de ativação (código → sessão anônima vinculada ao terminal), nem geração de código no `POST /admin/terminals`. Define também como a sessão persiste no dispositivo.
- **OQ-09:** formato, validade e reemissão do código.
- **OQ-10:** endereço do app do terminal (o que o administrador abre no dispositivo).

## Critérios de aceite
- **T01-AC01** Dispositivo não ativado abre em `t01.start`, com `term.name` ausente e “Terminal não ativado” na barra.
- **T01-AC02** `t01.scan` pede a câmera só depois do toque e mostra `t01.camera` com `data-state="requesting"` até a permissão.
- **T01-AC03** Sem câmera → `t01.camera-unavailable`; permissão negada → `t01.camera-denied`. As duas oferecem `t01.type-code`.
- **T01-AC04** Um QR lido envia o mesmo valor que a digitação manual do mesmo código (A08-AC07) e passa por `t01.activating`.
- **T01-AC05** Em `t01.code`, “4d11 02be” e “4D1102BE” são tratados como o mesmo código; `t01.code-count` conta só letras e números.
- **T01-AC06** Envio vazio ou com tamanho diferente de 64 mostra o erro no campo, com `aria-invalid="true"`, e não chama o backend.
- **T01-AC07** Código não reconhecido na digitação mostra `t01.alert` `data-kind="invalid"` e **mantém** o código no campo.
- **T01-AC08** Erro vindo do QR mostra `t01.error` com o `data-kind` correspondente; nada é reenviado sem ação da pessoa.
- **T01-AC09** Sem rede, aparece `data-kind="network"` e `term.connection` fica `data-online="false"`; “Tentar de novo” reenvia o mesmo código.
- **T01-AC10** Com sucesso, aparece `t01.done` com o nome do terminal em `t01.done-name` e em `term.name`; `t01.continue` leva à T02.
- **T01-AC11** Depois de ativado, recarregar a página abre a T02, sem passar pela T01.
- **T01-AC12** Terminal revogado na A08 (`terminal/me` 401) volta para `t01.start`.
- **T01-AC13** Nenhum PIN, código de ativação ou dado de funcionário fica em `localStorage`, `sessionStorage`, IndexedDB ou URL depois da ativação.
- **T01-AC14** Em 390px, todas as ações têm pelo menos 64px de altura e nenhuma exige rolagem horizontal.
