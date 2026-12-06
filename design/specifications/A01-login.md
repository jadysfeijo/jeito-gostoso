---
id: A01
name: Login administrativo e recuperação de senha
version: 1.0.0
status: in_review
approved_at: null
route: { auth: false, view: login }
references: screens/A01/
briefing: "§6 A01, F01; decisão OQ-13 (recuperação por e-mail)"
---

# A01 · Login administrativo e recuperação de senha · EM REVISÃO

> Não implementar até o status mudar para `approved`.

## Objetivo
Autenticar administradores com e-mail e senha, liberar o painel (A02) só para quem tem perfil de Administrador e permitir recuperar a senha por e-mail sem revelar se uma conta existe.

## Contratos existentes (verificados no repositório em 06/12/2026)

| Etapa | Contrato real | Observação |
|---|---|---|
| Entrar | **Supabase Auth no cliente**, e-mail + senha | Não existe endpoint de login no NestJS. Não criar um |
| Verificar perfil | `GET admin/me` com `Authorization: Bearer <JWT do Supabase>` (`backend/src/auth/admin.controller.ts`) | `200 {id}`: administrador (RPC `jg_is_admin` = `true`). `401`: token ausente, malformado ou inválido. `403`: usuário anônimo ou sem perfil admin. `503`: autenticação não configurada ou RPC indisponível |
| Identidade | `GET auth/me` → `{id, isAnonymous}` | Não é necessário para o login |
| Recuperar senha | **Supabase Auth**: envio do e-mail de recuperação e, na sessão de recuperação aberta pelo link, atualização da senha | Sem endpoint no NestJS. Configurações em OQ-15 a OQ-17 |
| Sair | Supabase Auth (encerrar sessão no cliente) | — |

O caminho exato da API tem prefixo a confirmar (OQ-14): a documentação cita `/api/v1/admin/me`, mas `backend/src/main.ts` não define `/api/v1`.

## Regras de autenticação

1. **Credenciais inválidas** (erro do Supabase): alerta “E-mail ou senha incorretos.” / “Confira os dados e tente de novo.” **Nunca** dizer qual dos dois está errado. A senha é apagada e o foco vai para ela; o e-mail é mantido.
2. **Autenticou, mas `admin/me` = 403** → tela **Acesso não autorizado** (`state.access-denied`, já aprovada em A02) com o e-mail da conta. “Sair e entrar com outra conta” encerra a sessão do Supabase e volta ao login vazio.
3. **`admin/me` = 503** → alerta “Não foi possível verificar seu acesso agora.” / “Tente de novo em instantes. Se continuar, avise o responsável pelo sistema.” A sessão Supabase não deve ser considerada válida para o painel.
4. **Falha de rede** (sem resposta do Supabase ou da API) → alerta “Não foi possível conectar.” / “Verifique sua internet e tente de novo. Seus dados não foram enviados.” E-mail e senha são mantidos.
5. **Sucesso** (`200`) → botão “Acesso liberado” (verde, ícone ✓) por um instante → redireciona para o destino guardado (`next`) ou para **A02**. Toast “Olá, <primeiro nome>” / “Você entrou no painel.”
6. **Proteção de rotas:** toda rota administrativa exige sessão Supabase válida **e** `admin/me` = 200. Sem sessão → login com o destino guardado (`next`); após entrar, volta a ele. Só aceitar destinos internos do painel (nunca URL externa).
7. **Sessão expirada** durante o uso (refresh falhou ou API devolveu 401) → modal “Sua sessão expirou” (A02, aprovado) → “Entrar novamente” → login com alerta informativo “Sua sessão expirou.” / “Entre novamente para continuar de onde parou.”, e-mail preenchido e retorno à página onde a pessoa estava.
8. **Sair** (menu lateral ou menu do usuário) → encerra a sessão → login com “Você saiu da sua conta.”, campos vazios.
9. **Muitas tentativas** (limite do Supabase, HTTP 429): alerta “Muitas tentativas. Aguarde alguns minutos e tente de novo.” Limites e bloqueio estão em OQ-17. Não há estado simulado no protótipo.

## Layout

| Viewport | Estrutura |
|---|---|
| Desktop (≥ 1024px) | Duas colunas (44/56). À esquerda, o **painel da marca**: fundo `basil.700`, símbolo + “Jeito Gostoso / Estoque · Admin” no topo e, embaixo, o título “Cozinha organizada, estoque sob controle.” (40px, 800) com o texto de apoio e a ilustração de prateleiras a 14% de opacidade, a mesma da página do Design System. À direita, o formulário centralizado, com até 400px |
| Tablet (640–1023) | Sem painel da marca; símbolo + nome centralizados acima de um **cartão** (até 460px, borda, raio 16, padding 32) |
| Mobile (< 640) | Símbolo + nome alinhados à esquerda no topo; formulário em coluna sem cartão, alinhado ao topo; padding 28×20 |

- O painel da marca é decorativo (`aria-hidden`); o `<h1>` fica no formulário.
- Campos com 44px de altura e fonte de 16px (evita o zoom automático no iOS). Botões principais `lg` (48px) com largura total.
- Componentes: `.field`, `.inp`, `.btn` (`pri`, `sec`, `link`), `.alert` e `.ico-tile`, todos de `design-system/components.md`. Nenhum componente novo. Ícone `mail` (Lucide `mail`) acrescentado ao conjunto.

## Telas e campos

### Login (`auth.screen` com `data-view="login"`)
| Elemento | Especificação | testid |
|---|---|---|
| Título | “Entrar no painel” / “Use seu e-mail e senha de administrador.” | — |
| Alerta | Erros (regras 1, 3, 4, 9) e avisos (sessão expirada, saída, senha alterada), com `data-kind` = `invalid`, `unavailable`, `network`, `expired`, `loggedOut`, `resetDone` | `auth.alert` |
| E-mail | `type=email`, `inputmode=email`, `autocomplete=username`, placeholder “nome@empresa.com” | `auth.email` |
| Senha | `type=password`, `autocomplete=current-password`. Botão olho alterna para texto (`aria-pressed`, “Mostrar senha”/“Ocultar senha”) | `auth.password`, `auth.password-toggle` |
| Esqueci minha senha | Link à direita do rótulo “Senha”. Leva o e-mail já digitado para a recuperação | `auth.forgot-link` |
| Entrar | Primário `lg`, largura total. Enviando: spinner + “Entrando…”, campos desabilitados, `aria-busy`. Sucesso: “Acesso liberado” | `auth.submit` |
| Rodapé | “Acesso restrito a administradores. Funcionários usam os terminais da cozinha.” | — |

**Validação ao enviar:** e-mail vazio → “Informe seu e-mail.”; formato inválido → “Digite um e-mail válido, como nome@empresa.com.”; senha vazia → “Informe sua senha.” O foco vai para o primeiro campo com erro, e nada é enviado ao Supabase.

### Recuperar senha (`data-view="forgot"`)
- “‹ Voltar para o login” (`auth.back-to-login`); título “Recuperar senha” / “Informe o e-mail da sua conta de administrador. Enviaremos um link para você criar uma nova senha.”
- Campo E-mail (`auth.forgot-email`), com o e-mail do login já preenchido. Mesma validação do login.
- “Enviar link” (`auth.forgot-submit`); enviando: “Enviando…”.
- Falha de rede: alerta `network` (`auth.forgot-alert`), mantendo o e-mail.

### Verifique seu e-mail (`auth.forgot-sent`)
- Ícone `mail`, título “Verifique seu e-mail”, texto “Se existir uma conta de administrador com **<e-mail>**, enviamos um link para criar uma nova senha.” e “O link vale por tempo limitado e só pode ser usado uma vez. Não recebeu? Confira a caixa de spam ou envie de novo.”
- **Neutralidade:** a mesma tela aparece para e-mail cadastrado, não cadastrado ou sem perfil admin. A resposta nunca pode revelar a existência da conta, nem por texto, nem por tempo, nem por código de erro exibido.
- “Voltar para o login” (primário, `auth.back-to-login`) e “Enviar de novo” (`auth.resend`), que mostra o toast neutro “Pedido enviado” / “Se o e-mail estiver cadastrado, um novo link chega em instantes.”

### Criar nova senha (`data-view="reset"`), aberta pelo link do e-mail
| Campo | testid | Validação |
|---|---|---|
| Nova senha (`autocomplete=new-password`, mostrar/ocultar) | `auth.new-password` | Vazia → “Informe a nova senha.”; menos de 8 caracteres → “A senha precisa ter pelo menos 8 caracteres.” (mínimo **provisório**, OQ-15). Ajuda: “Mínimo de 8 caracteres.” |
| Confirmar nova senha (mostrar/ocultar independente) | `auth.confirm-password` | Vazia → “Confirme a nova senha.”; diferente → “As senhas não conferem. Digite a mesma senha nos dois campos.” |

“Salvar nova senha” (`auth.reset-submit`); salvando: “Salvando…”. Falha de rede: alerta `network` (`auth.reset-alert`), mantendo os campos. Sessão de recuperação expirada ao salvar → tela de link inválido.

### Link inválido ou expirado (`auth.reset-invalid`)
Ícone vermelho; “Link inválido ou expirado” / “Este link de recuperação já foi usado ou passou do prazo. Solicite um novo para criar sua senha.” Botões “Solicitar novo link” (`auth.request-new-link`, vai para Recuperar senha) e “Voltar para o login”.

### Senha alterada (`auth.reset-done`)
Ícone verde; “Senha alterada” / “Sua senha foi atualizada. Entre com a nova senha para acessar o painel.” Botão “Ir para o login” (`auth.go-to-login`). A sessão de recuperação é **encerrada**, e o login mostra o alerta `resetDone` (“Senha alterada.” / “Entre com a nova senha.”).

## Estados (referências em `screens/A01/`)
| Estado | Reproduzir |
|---|---|
| `default` (desktop, tablet, mobile) | `auth=false` |
| `invalid-fields` | ação `auth:invalid-fields` |
| `password-visible` | `auth:password-visible` |
| `authenticating` | `auth:authenticating` |
| `success` | `auth:success` |
| `wrong-credentials` | `auth:wrong-credentials` |
| `access-denied` | `sim=denied` (tela de A02) |
| `network-error` | `auth:network-error` |
| `unavailable` | `auth:unavailable` (503) |
| `session-expired` | `auth:session-expired` |
| `forgot` · `forgot-sending` · `forgot-network-error` · `forgot-sent` | `auth:<estado>` |
| `reset` · `reset-mismatch` · `reset-saving` · `reset-invalid-link` · `reset-done` · `login-after-reset` | `auth:<estado>` |

No protótipo interativo: “Simular → Sem sessão (tela de login)”. Contas fictícias em `specifications/fixtures.json → demo.login`: `ana.ribeiro@exemplo.com` entra; `bruno.alves@exemplo.com` recebe 403; senha `jeitogostoso`; qualquer outra combinação dá credenciais inválidas. “Simular → Sem conexão / Falha ao salvar” gera erro de rede; “Verificação de acesso indisponível” gera 503. A caixa “Só no protótipo” (dados de demonstração e simulação do link do e-mail) **não existe no produto**.

## Acessibilidade
- `<form>` com `novalidate` e validação própria; erros ligados por `aria-describedby` e `aria-invalid`; alertas de erro com `role="alert"`, avisos com `role="status"`.
- O botão mostrar/ocultar senha tem `aria-label` e `aria-pressed`; não muda o foco.
- Ordem de tabulação: e-mail → senha → mostrar senha → Esqueci minha senha → Entrar. Enter envia.
- Autocomplete correto para gerenciadores de senha (`username`, `current-password`, `new-password`).

## Segurança
- Nenhuma mensagem diferencia “e-mail não existe” de “senha errada”, nem “e-mail não cadastrado” na recuperação.
- Senhas nunca vão para log, URL ou armazenamento local; o campo de senha do login é limpo depois de erro ou saída.
- `next` só aceita rotas internas do painel (evita redirecionamento aberto).
- Depois de trocar a senha, encerrar a sessão de recuperação.

## Pendências técnicas
OQ-14 (prefixo da API), OQ-15 (política de senha), OQ-16 (link de recuperação: validade, URL de retorno, modelo de e-mail em pt-BR, intervalo de reenvio), OQ-17 (limite de tentativas e bloqueio no login).

## Critérios de aceite
- **A01-AC01** Enviar vazio mostra “Informe seu e-mail.” e “Informe sua senha.”, com `aria-invalid="true"` nos dois campos e nenhuma chamada ao Supabase.
- **A01-AC02** Credenciais inválidas mostram `auth.alert` `data-kind="invalid"`, mantêm o e-mail e esvaziam `auth.password`.
- **A01-AC03** `auth.password-toggle` alterna `auth.password` entre `password` e `text` e atualiza `aria-pressed`.
- **A01-AC04** Durante o envio, `auth.submit` fica desabilitado com `aria-busy="true"` e os campos ficam desabilitados.
- **A01-AC05** Com administrador válido, `GET admin/me` = 200 leva a A02 (`nav.painel` com `aria-current="page"`), ou ao `next` quando existir.
- **A01-AC06** `GET admin/me` = 403 mostra `state.access-denied` com o e-mail da conta, e o painel não é renderizado.
- **A01-AC07** `GET admin/me` = 503 mostra `auth.alert` `data-kind="unavailable"` e não libera o painel.
- **A01-AC08** Sem rede, aparece `auth.alert` `data-kind="network"`, com e-mail e senha mantidos.
- **A01-AC09** Acessar `/admin/funcionarios` sem sessão abre o login; depois de entrar, a pessoa volta para Funcionários.
- **A01-AC10** Depois do modal de sessão expirada, o login mostra `data-kind="expired"` com o e-mail preenchido e, ao entrar, volta para a página anterior.
- **A01-AC11** `auth.forgot-sent` mostra o **mesmo texto** para e-mail cadastrado e não cadastrado.
- **A01-AC12** Nova senha com menos de 8 caracteres, ou confirmação diferente, mostra o erro do campo e não envia.
- **A01-AC13** Link inválido ou expirado mostra `auth.reset-invalid`; “Solicitar novo link” abre a recuperação.
- **A01-AC14** Depois de salvar a nova senha, `auth.reset-done` → “Ir para o login” mostra `data-kind="resetDone"` e não há sessão ativa.
- **A01-AC15** Em 390px não aparece o painel da marca; em 1440px aparece, com o formulário à direita.
