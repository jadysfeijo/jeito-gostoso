# Pendências técnicas e decisões em aberto

Cada item abaixo aparece no protótipo como etiqueta roxa “Pendência técnica”. **Não implementar uma suposição para fechar estes pontos.** O coordenador deve abrir uma tarefa de alinhamento com o backend ou com o responsável de produto.

| ID | Tema | Onde aparece | O que o design assume hoje | Precisa de |
|---|---|---|---|---|
| OQ-01 | API de listagem de funcionários (campos, ordenação, filtros, paginação) | A03 | Lista com nome, status, papéis e PIN; filtros no cliente; 8 por página | Endpoint e contrato |
| OQ-02 | Edição do nome do funcionário | A04 | Botão “Editar nome” desabilitado | Endpoint |
| OQ-03 | Outros campos de cadastro do funcionário | A04 | Só nome | Definição de produto |
| OQ-04 | Status inicial do funcionário criado | A04 | Nasce **Ativo** | Confirmação no backend |
| OQ-05 | Funções de cada papel; papéis cumulativos ou exclusivos | A05 | Cumulativos, sem hierarquia (um interruptor por papel) | Regra de negócio |
| OQ-06 | Política do PIN: tamanho, tentativas, bloqueio, redefinição | A06, T03 | De 4 a 6 dígitos numéricos; sem bloqueio desenhado | Contrato do backend |
| OQ-07 | API de listagem e detalhe de terminais | A07, A08 | Nome, status e identificação resumida | Endpoint |
| OQ-08 | Status “Aguardando ativação” do terminal | A07, A08, A02 | Existe entre “criado” e “ativo” | Confirmação no backend |
| OQ-09 | Formato, validade e reemissão do código de ativação | A08, T01 | 64 caracteres hexadecimais, exibidos uma única vez, sem reemissão (se o código se perder, é preciso revogar e recadastrar) | Contrato HTTP |
| OQ-10 | Endereço do app do terminal | A08 | Texto genérico “Jeito Gostoso Terminal” | URL definitiva |
| OQ-11 | Edição de nome e datas de uso de terminal | A08 | Não exibidos | Decisão de produto |
| OQ-12 | Identidade visual: marca do restaurante ou do software | todas | Identidade própria; troca só por tokens e SVG | Decisão de produto |
| OQ-13 | Recuperação de senha no login | A01 | Fora do escopo até o fluxo existir | Decisão de produto |

### Novas pendências levantadas com a A01 (06/12/2026)

| ID | Tema | Onde aparece | O que o design assume hoje | Precisa de |
|---|---|---|---|---|
| OQ-14 | Prefixo da API: `docs/migration/admin-authorization.md` cita `/api/v1/admin/me`, mas `backend/src/main.ts` não define prefixo global | A01, todas as chamadas | Rotas `admin/me`, `auth/me` sem prefixo definido | Confirmação no backend |
| OQ-15 | Política de senha (mínimo, composição, senhas vazadas) no Supabase Auth | A01 (nova senha) | Mínimo provisório de 8 caracteres | Configuração do Supabase + decisão de segurança |
| OQ-16 | Link de recuperação: validade, URL de retorno (redirect) para a tela de nova senha, modelo de e-mail em pt-BR, intervalo de reenvio | A01 | “Tempo limitado”, uso único, reenvio livre com resposta neutra | Configuração do Supabase Auth |
| OQ-17 | Limite de tentativas de login, bloqueio e mensagem para HTTP 429 | A01 | Mensagem “Muitas tentativas. Aguarde alguns minutos e tente de novo.” | Definição técnica/segurança |

### Novas pendências levantadas com a T01 (07/12/2026)

| ID | Tema | Onde aparece | O que existe hoje no repositório | Precisa de |
|---|---|---|---|---|
| OQ-18 | **Mecanismo de ativação do terminal (bloqueante)** | T01, A08 | `POST /admin/terminals` devolve só `{terminalId}`, sem código. O terminal autentica com sessão anônima do Supabase + RPC `jg_terminal_id`, mas não há endpoint nem RPC que troque um código pela sessão vinculada | Contrato de ativação (geração e entrega do código ao admin, resgate no dispositivo, resultados: sucesso com nome, não reconhecido, expirado, 503) e persistência da sessão no dispositivo |
| OQ-19 | **Tamanho do PIN: backend exige 6 dígitos** | A06, T03 | `admin-pin.service.ts` e `terminal-confirmation.service.ts` validam `/^[0-9]{6}$/`; a decisão de 06/12 (OQ-06) fixou **4 dígitos** | Adequar o backend à decisão (ou rever a decisão) antes de implementar A06 v2.0.0 e T03 |

### Novas pendências levantadas com a T02 (07/12/2026)

| ID | Tema | Onde aparece | O que existe hoje | Precisa de |
|---|---|---|---|---|
| OQ-20 | Lista de funcionários para o terminal (**resolvida em 10/12/2026**) | T02 | `GET /terminal/employees` → `{items:[{id,displayName,hasPin}]}`, só funcionários ativos com papel `operator`, ordenados por nome (`docs/contracts/module1-api-security.md`) | — (para o vínculo da T05, ver OQ-M2-06) |
| OQ-21 | Escolha e preparo da operação a autorizar | T02, T03 | `confirm` exige uma `operation_requests` já em `prepared` do mesmo terminal e sessão; só existe o tipo `jg_reference_check`; não há endpoint que prepare | Catálogo de operações do Módulo 1, endpoint de preparo e texto de exibição de cada operação |
| OQ-22 | Granularidade da recusa na confirmação por PIN | T03 | `confirm` devolve só `denied` para PIN incorreto, falta de perfil, tentativa não admitida e operação inválida, de outro terminal ou já usada; a T03 mostra uma mensagem única, sem afirmar que o PIN está errado | Se o backend deve distinguir, sem expor dados sensíveis, operação expirada/já usada e tentativas esgotadas, e quais textos mostrar (depende da OQ-06) |
| OQ-M2-01 | Alterar unidade-base e modo de identificação depois do cadastro (**decidida**) | A10 | Na edição, os dois ficam travados (“Não muda depois do cadastro”) | Se podem mudar antes do primeiro uso, como M2-R09 faz com a conversão, ou nunca |
| OQ-M2-02 | Reativar produto, apresentação e código (**decidida**) | A10 | Sem ação de reativar para produto e apresentação; código desativado pode ser vinculado de novo (unicidade só entre ativos). Categorias e marcas reativam (A11) | Regra de reativação e conflito de nome único ao reativar |
| OQ-M2-03 | Efeitos da desativação em cascata (**decidida**) | A10, A11 | Confirmação avisa quando há coletiva formada pela unitária ou cadastros usando a categoria/marca, sem afirmar o que acontece com eles | O que ocorre com coletivas e códigos de uma apresentação desativada, com apresentações de um produto desativado (e com estoque, Módulo 3) e com produtos de uma categoria ou marca desativada |
| OQ-M2-04 | Descrição da apresentação (**decidida**) | A10 | Texto livre obrigatório (“Caixinha 200 g”, “Caixa com 27”); o nome exibido é marca · descrição | Se a descrição é obrigatória, gerada a partir de marca e conteúdo, ou única por produto |
| OQ-M2-05 | Troca da unidade-base depois do cadastro (**decidida**) | A10 | A edição permite trocar e avisa que muda a contagem do estoque; os números de conteúdo, coletiva e mínimo não são convertidos | Converter, bloquear quando já houver uso ou estoque, ou manter os números |
| OQ-M2-06 | **Endpoints do vínculo de código no terminal (bloqueante para T05; reduzida)** | T05, T04 | Preparo e confirmação já existem (`jg_catalog_link_barcode`); a recusa é neutra (`denied`) também em conflito, e a T05 identifica o conflito consultando o código. `GET /terminal/employees` lista só quem tem papel `operator` | Falta (1) listar as apresentações ativas de um produto para o terminal, com contagem de códigos; (2) na identificação da T05, listar também quem tem só `stock_manager` ou `administrator` (hoje ficam de fora e não conseguem autorizar); (3) opcional: conteúdo e nome da unitária no `LookupResult` de coletivas |
| OQ-M2-07 | Locais de armazenamento (freezer, câmara, prateleira) (**decidida**) | T04 | Não existem no modelo. O menu do terminal mostra “Ver o que tem em um local” como “Em breve” | Onde os locais são cadastrados, se o terminal tem um local padrão (ex.: o terminal “Câmara fria”) e em que módulo entram (provavelmente com o saldo, no Módulo 3) |
| OQ-M3-01 | **Quem aparece na identificação das operações de estoque (bloqueante para T06–T08 e T10)** | T06, T07, T08, T10 (T02) | Lista os funcionários ativos com papel Operador, Gestor de estoque ou Administrador; quem não tem PIN aparece bloqueado. O backend decide quem pode autorizar | `GET /terminal/employees` lista só `operator`, mas M3-R15 diz “qualquer funcionário ativo” e a T10 precisa de gestores e administradores. **Recomendação:** um endpoint (ou parâmetro) que liste todos os ativos com algum papel de terminal; decidir se funcionário ativo **sem papel** (ex.: Bruno Alves) pode confirmar entrada, retirada e transferência (recomendo que não) |
| OQ-M3-02 | Unidade exibida para saldo e quantidades | T04, T06–T10, A09, A10, A12, A13 | Sempre na unidade-base do produto (g, ml, un), com separador de milhar: “30.000 g” | **Recomendação:** manter a unidade-base no Módulo 3 (é o que o backend guarda) e, se quiserem, mostrar kg e L só na exibição num módulo futuro |
| OQ-M3-03 | Transferência para o próprio local | T08 | Item BULK com origem igual ao destino é recusado na tela (“Escolha outro local de origem”); embalagem que já está no destino não entra na lista (“A embalagem já está neste local”) | Confirmar se o backend também recusa. **Recomendação:** recusar nos dois lados, sem gerar movimentação |
| OQ-M3-04 | Observação do descarte | T10 | Opcional, obrigatória só no motivo “Outro”. O ajuste exige motivo em texto | M3-R14 lista “motivo + observação” sem dizer se a observação é sempre obrigatória. **Recomendação:** obrigatória só em “Outro” |
| OQ-M3-05 | Motivo por operação ou por item | T10, A13 | Um motivo e uma observação para a operação inteira (como `stock_movements.reason` e `note`) | **Recomendação:** manter por operação; para motivos diferentes, fazer dois descartes |
| OQ-M3-06 | Saldo insuficiente com vários itens do mesmo produto e local na mesma operação | T07, T08, T10 | A tela soma os itens já na lista: o segundo item vê o saldo que sobrou depois do primeiro | Confirmar que o motor aplica os itens na ordem enviada. **Recomendação:** aplicar na ordem da lista e registrar a diferença em cada item |
| OQ-M3-07 | Busca por nome na retirada, transferência e descarte | T07, T08, T10 | Só código de barras (BULK) e QR JG (PACKAGE), como em M3-R10 | Etiqueta rasgada ou código ilegível impede a saída. **Recomendação:** permitir buscar o produto pelo nome e escolher a embalagem numa lista do local (como na T09), registrando que foi escolhida manualmente |
| OQ-M3-08 | Entrada com validade vencida ou no passado | T06 | Aceita sem aviso | **Recomendação:** aceitar com aviso amarelo “Esta validade já passou”, sem bloquear |
| OQ-M3-09 | Terminal sem local padrão | T06–T09 | Na T09 abre a escolha de local; nos itens nada vem selecionado e é preciso escolher o local | **Recomendação:** manter; não pré-selecionar um local qualquer |
| OQ-M3-10 | Retirada que consome lote vencido | T07, T10 | M3-R03 consome primeiro a validade mais próxima, inclusive lotes vencidos, sem aviso | **Recomendação:** consumir como a regra manda e avisar na linha (“Inclui lote vencido em 20/12/2026”); descarte de vencidos continua pela T10 |
| OQ-M3-11 | Geração e impressão da etiqueta | T11, T06, T09 | Etiqueta montada no aparelho com os dados devolvidos pela entrada e impressa pela janela do navegador (`@page 60mm 40mm`); “Baixar PDF” gera o mesmo conteúdo | Confirmar se o PDF vem do backend, quais impressoras serão usadas e se o responsável sai com o primeiro nome. **Recomendação:** gerar no aparelho (funciona sem nova API) |
| OQ-M3-12 | Desativar local com estoque ou destino em uso | A11 | Destino: desativa e mantém o histórico. Local: comportamento do Módulo 2, sem olhar o saldo | **Recomendação:** recusar desativar local com saldo (“Transfira os itens antes”); destino pode ser desativado a qualquer momento |
| OQ-M3-13 | Situação de produto sem estoque mínimo | A12, A09, T04 | Saldo 0 = “Sem estoque”; sem mínimo e saldo > 0 = “Suficiente”; nunca “Abaixo do mínimo” | **Recomendação:** manter |
| OQ-M3-14 | Quem vê Estoque e Movimentações no painel | A12, A13 | Só o Administrador, como o resto do painel (Módulo 1) | **Recomendação:** manter no Módulo 3; acesso do Gestor de estoque ao painel fica para quando o painel tiver perfis |

## Decisões de produto aprovadas (06/12/2026)

- **OQ-03 — Cadastro de funcionários:** somente nome. Não acrescentar outros campos obrigatórios ou opcionais sem nova aprovação.
- **OQ-06 — PIN:** exatamente **4 dígitos numéricos**. Tentativas, bloqueio e redefinição permanecem pendentes de definição técnica/segurança; o backend deve ser verificado e adequado antes de liberar o fluxo.
- **OQ-11 — Terminais:** **não permitir renomear** depois do cadastro. A decisão sobre exibir datas de uso continua pendente.
- **OQ-12 — Identidade visual:** manter a identidade própria criada pelo Claude, incluindo tokens e componentes aprovados.
- **OQ-13 — Login:** incluir **recuperação de senha por e-mail**. O fluxo de implementação deve ser definido e testado, sem presumir que já existe.
- **PR-01 — Ativação por QR Code:** **aprovada**, mantendo também a digitação manual do código. QR Code deve transportar o mesmo código e seguir as mesmas regras de validade, sigilo e autorização do fluxo manual.

Essas decisões são a fonte de verdade para o coordenador. As linhas da tabela inicial registram hipóteses históricas do protótipo e **não prevalecem** sobre as decisões acima. Antes da implementação, atualizar as especificações e o manifesto quando necessário, preservando a aprovação visual das telas e submetendo alterações de fluxo à validação.

## Propostas fora do escopo do briefing (aguardando aprovação)

| ID | Proposta | Motivo |
|---|---|---|
| PR-01 | **APROVADA:** QR code com o código de ativação, lido pela câmera do terminal, além da entrada manual | Implementar com validação equivalente ao código manual |


## Decisões de produto do Módulo 2 (09/12/2026)

- **OQ-M2-03 (parte do produto):** ao **desativar um produto**, todos os dependentes também são desativados: as apresentações unitárias e coletivas e os códigos de barras delas. Os códigos desativados ficam livres para ser vinculados de novo (unicidade só entre ativos, M2-R07). Continua em aberto: coletivas e códigos de uma **apresentação** desativada, produto com estoque (Módulo 3) e categoria ou marca em uso.
- **OQ-M2-01:** a **unidade-base pode mudar** depois do cadastro; a **forma de identificação** (`BULK`/`PACKAGE`) **não**. Efeitos da troca de unidade: OQ-M2-05.
- **OQ-M2-02:** **reativação permitida** para produto e apresentação. Design: reativar o produto não reativa as apresentações (cada uma volta pelo próprio botão); conflito de nome ou de apresentação igual é recusado; códigos antigos não voltam sozinhos.
- **OQ-M2-04 (revista em 10/12/2026):** a apresentação **mantém a descrição**, livre e obrigatória. Nome exibido = marca · descrição. (Substitui a decisão de 09/12 que removia a descrição.)
- **OQ-M2-03 (resto, 10/12/2026):** desativar apresentação, categoria ou marca **não altera o que já está registrado**: coletivas formadas por uma unitária desativada continuam como estão, os códigos continuam registrados na apresentação desativada, os produtos de uma categoria ou marca desativada não mudam, e desativar um produto não altera estoque nem movimentações já registrados. A única cascata é a do produto (decisão de 09/12).
- **OQ-M2-05 (10/12/2026):** sem itens em estoque, a unidade-base muda direto. **Com itens em estoque, a troca exige um fator de conversão** (inteiros: A unidades antigas = B novas); saldo, estoque mínimo e conteúdo padrão das apresentações são convertidos, e valor que gere fração é recusado (M2-R01). Movimentações já registradas continuam na unidade original (OQ-M2-03).
- **Terminal (10/12/2026):** a tela inicial do terminal ativado passa a ser a **T04 Consultar produto**; a Conferência de acesso (teste do Módulo 1) fica como ação secundária.
- **Terminal (10/12/2026, revisão):** a T04 vira um menu: Buscar produto (nome ou código), Ver o que tem em um local e Retirar do estoque (os dois últimos “Em breve”). A consulta serve para conferir o estoque e, depois, dar saída.
- **OQ-M2-07 (10/12/2026):** locais de armazenamento são cadastrados pelo administrador **junto de Categorias e marcas** (A11), com tipo (seco, refrigerado, congelado). Cada terminal pode ter um **local padrão**, definido no **cadastro do terminal** (A07/A08). A **consulta por local** no terminal fica para o **Módulo 3**.
- **OQ-20 (10/12/2026):** resolvida pelo endpoint `GET /terminal/employees`. Bloqueio removido de T02, T03 e T05.
