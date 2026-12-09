# Contratos técnicos do Módulo 1 — design 0.15.0

Auditoria somente leitura em homologação em 07/12/2026. Sete tabelas públicas com RLS; 23 RPCs jg_ sem EXECUTE para anon. Migrations jg_001, 002, 003, 004, 006, 007, 008. Evidência estrutural não equivale a homologação funcional.

## Regras comuns
Rotas abaixo refletem controllers NestJS atuais sem prefixo global; não alterar prefixo unilateralmente. JWT admin não anônimo + jg_is_admin; JWT terminal anônimo + jg_terminal_id. 401 sem identidade, 403 sem autorização, 503 indisponibilidade; erros de domínio conforme contrato. Não expor segredos, hashes ou dados administrativos; service key somente servidor. Preservar RLS e grants; testar RPC direta e não apenas HTTP. Migrations versionadas, testes em homologação, nenhuma alteração em produção. Decisões de produto pendentes não são implicitamente aprovadas. Critérios originais do backlog continuam obrigatórios.

## API-EMP-LIST

`GET /admin/employees` exige `Authorization: Bearer <JWT>` de uma identidade administrativa não anônima. Retorna 200 com `{items:[{id,displayName,active,roles,hasPin}]}` e `Cache-Control: no-store`. A coleção inclui funcionários ativos e inativos e pode estar vazia. `roles` contém os papéis cumulativos (`administrator`, `stock_manager`, `operator`) ou um array vazio. `hasPin` indica a existência de uma credencial e é o único dado de PIN retornado.

OQ-01 usa a coleção completa. O cliente combina busca por trecho do nome sem distinguir caixa ou acentos, status, papel e presença de PIN. A ordenação por nome usa a localidade `pt-BR`, com A–Z como padrão. A paginação tem oito itens e volta à primeira página ao alterar ou limpar filtros.

O backend invoca `jg_admin_list_employees` com o JWT do solicitante. A função usa os grants e RLS do solicitante para funcionários e papéis. A consulta privilegiada de existência de PIN é restrita a administradores e retorna um booleano. A revisão independente deve conferir as duas RPCs em `backend/sql/admin-list-employees.sql`, os grants e políticas existentes e a execução da RPC de credencial pelo proprietário da função auxiliar. Em um ambiente autorizado, validar acesso direto como anônimo, autenticado não administrador e administrador, além de uma coleção vazia e registros com múltiplos papéis.

O cliente obtém o token via provedor Angular `ADMIN_ACCESS_TOKEN` e usa uma rota de API na mesma origem. A configuração padrão ainda depende da integração da sessão administrativa para fornecer esse token. A configuração de fixtures exercita os controles com dados sintéticos.

## API-EMP-DETAIL

`GET /admin/employees/:id` exige `Authorization: Bearer <JWT>` de uma identidade administrativa não anônima. Retorna 200 com `{id,displayName,active,roles,hasPin}` e `Cache-Control: no-store`, inclusive para funcionários inativos. Após a autorização, UUID inválido retorna 400 e funcionário inexistente retorna 404.

O backend chama `jg_admin_get_employee` com o JWT do solicitante. A RPC em `backend/sql/admin-get-employee.sql` consulta pelo UUID sob RLS e depende de `jg_admin_employee_has_pin`, definida em `backend/sql/admin-list-employees.sql`. A revisão independente deve conferir os grants, a execução sob RLS e o acesso direto à RPC como anônimo, autenticado não administrador e administrador.

Pela OQ-02, a edição de nome permanece desabilitada até decisão explícita. O cadastro continua aceitando apenas o nome, conforme a OQ-03.

## SEC-PIN

PIN string de exatamente quatro dígitos ASCII, preservando zeros iniciais; confirmação igual. Manter PBKDF2 600000, salt, pepper servidor, ticket atômico, versionamento e revogação. PINs antigos exigem redefinição administrativa, nunca truncamento. Testar 5 falhas/15 min, teto de 10 tentativas, bloqueios 15–240 min, concorrência e escopos funcionário/terminal/origem; origem confiável ou fallback conservador, nunca confiar em cabeçalho arbitrário. Não reduzir proteção.

Cadastro e confirmação aceitam quatro dígitos ASCII. O cadastro exige `confirmation` idêntica e retorna somente o resultado e, em caso de sucesso, a versão da credencial. O status continua indicando a existência da credencial, inclusive para registros antigos. Para voltar a confirmar com um PIN antigo, um administrador deve substituí-lo no fluxo de PIN do funcionário.

A confirmação mantém a admissão e o registro de falhas nas RPCs existentes. Os escopos de funcionário e terminal usam UUIDs em minúsculas. Toda confirmação usa o mesmo escopo conservador de origem, sem ler cabeçalhos de encaminhamento. Os testes locais exercitam a integração do serviço com RPCs simuladas. A validação efetiva das janelas, do teto e do escalonamento de bloqueios concorrentes depende de testar as RPCs em um banco isolado com as funções instaladas.

## API-TERM-LIST

`GET /admin/terminals` retorna `200` com `{"items":[{"id":"<uuid>","name":"<nome>","status":"<estado>"}]}`. O estado é `revoked` quando `revoked_at` está preenchido, `active` quando `active` é verdadeiro e `awaiting_activation` nos demais casos. Cada item contém apenas os três campos do exemplo, sem código de ativação, hash ou identidade Auth.

A busca opcional `search` filtra por trecho literal do nome, ignora caixa e descarta espaços nas extremidades do termo. O filtro opcional `status` aceita `awaiting_activation`, `active` e `revoked`. A omissão do filtro inclui todos os estados. A API combina os filtros e retorna `{"items":[]}` quando não há correspondência. A ordenação segue A07, com aguardando ativação primeiro, depois ativos e revogados, por nome em cada grupo e com desempate por UUID. A listagem é entregue sem paginação nesta versão.

A rota exige JWT de administrador e consulta a RPC `jg_admin_list_terminals` sob o JWT do solicitante, com a política RLS de `public.terminals`. JWT ausente ou inválido retorna `401`. Usuário autenticado sem autorização administrativa retorna `403`. Filtro inválido retorna `400` após autorização.

## API-TERM-DETAIL

`GET /admin/terminals/:id` retorna `200` com `{"id":"<uuid>","name":"<nome>","status":"<estado>"}`. O estado segue as mesmas regras da listagem. O detalhe é somente leitura e contém apenas esses três campos. O código de ativação é exibido exclusivamente no fluxo de cadastro A08.

A rota exige JWT de administrador e consulta a RPC `jg_admin_get_terminal` sob o JWT do solicitante, com a política RLS de `public.terminals`. JWT ausente ou inválido retorna `401` e usuário autenticado sem autorização administrativa retorna `403`. Após autorização, UUID inválido retorna `400` e terminal ausente retorna `404`.

## API-TERM-ACTIVATION

- **API-TERM-ACTIVATION-AC01** O administrador recebe o código completo exclusivamente na resposta que conclui o cadastro. Listagem e detalhe retornam os metadados do terminal. A tela A08 apresenta o código e o QR somente no fluxo imediatamente após o cadastro.
- **API-TERM-ACTIVATION-AC02** A08 gera o QR no navegador a partir do mesmo valor hexadecimal usado na digitação manual, sem URL, metadados ou chamadas a serviços de QR. Espaços e separadores da exibição manual ficam fora do QR.
- **API-TERM-ACTIVATION-AC03** A08 mantém o código e o QR em memória enquanto o cartão está visível e descarta ambos ao ocultar o cartão ou sair do detalhe. O cliente deve excluir o código de URLs, histórico de navegação, armazenamento persistente, logs e telemetria.
- **API-TERM-ACTIVATION-AC04** `POST /admin/terminals` recebe `{name}` e responde `201` com `{terminalId, activationCode, expiresAt}` e `Cache-Control: no-store`. A RPC `jg_admin_create_terminal_with_code` reaproveita as funções internas de cadastro e emissão na mesma transação. O segredo tem 64 caracteres hexadecimais minúsculos. A persistência do convite guarda o SHA-256 e a expiração, exatamente 15 minutos após a emissão. As RPCs internas não estão disponíveis aos papéis do PostgREST. A emissão bloqueia o terminal e rejeita convites anteriores, inclusive consumidos ou expirados. Se perder o código, revogue o terminal e cadastre outro. Uma falha de emissão reverte o terminal, o convite e a auditoria. Cadastros distintos podem ocorrer simultaneamente.

Os testes de integração dos critérios AC02 e AC03 verificam o contrato HTTP do código hexadecimal, a diretiva `Cache-Control: no-store` na emissão e a ausência do código nas consultas posteriores e na auditoria. A geração e a leitura do QR, o descarte ao ocultar o cartão ou sair do detalhe e a ausência do código em URLs, histórico, armazenamento persistente, logs e telemetria ainda exigem evidência de navegador na tarefa A08.

## API-TERM-SESSION

- `POST /admin/terminals` retorna `201` com `{terminalId,activationCode,expiresAt}` e `Cache-Control: no-store`. O administrador recebe o código uma vez, na criação atômica do terminal e do convite. O banco guarda o hash SHA-256 e o prazo de 15 minutos. A leitura administrativa omite o código. Se o código se perder, revogue o terminal e faça um novo cadastro.
- O QR deve codificar o mesmo valor mostrado para digitação manual, sem enviá-lo a um serviço de geração de QR. Ambos os fluxos enviam `POST /terminal/activate {code}` com a sessão anônima do Supabase obtida pelo dispositivo. O código tem 64 caracteres hexadecimais. A API aceita maiúsculas e minúsculas e retorna `200` com `{terminalId,name}` e `Cache-Control: no-store`. A RPC `jg_activate_terminal` consome o convite e registra o identificador da sessão em uma transação.
- `GET /terminal/me` retorna `200` com `{terminalId,sessionId}` e `Cache-Control: no-store`. A RPC `jg_terminal_id` exige a identidade anônima, a sessão original do Auth, o vínculo ativo e a ausência de revogação do terminal ou da sessão. Outro login da mesma identidade não herda o vínculo.
- `400` indica formato inválido. `401` indica JWT inválido, sessão inválida ou, em `/terminal/me`, vínculo inexistente ou revogado. `409` indica código indisponível, incluindo desconhecido, expirado, consumido ou revogado. A API usa a mesma resposta nesses casos para evitar que um `410` revele quais convites existiram. `503` indica indisponibilidade do Auth ou do banco. As respostas de erro omitem códigos, tokens e detalhes do banco.
- Para retomar após reiniciar, o dispositivo deve persistir somente a sessão anônima do Supabase em armazenamento restrito ao terminal. O mesmo identificador de sessão deve ser preservado na renovação do token. O código, o QR e o JWT administrativo ficam fora desse armazenamento. Em caso de rejeição definitiva da sessão, o dispositivo deve limpar a sessão local. A implementação da interface, da leitura do QR e do armazenamento no dispositivo está fora dos caminhos autorizados para esta entrega.

## API-TERM-EMPLOYEES

`GET /terminal/employees` retorna `200` e `Cache-Control: no-store` com `{items:[{id,displayName,hasPin}]}`. A lista inclui funcionários ativos com papel `operator`, inclusive quem também tiver outro papel. A ordenação usa o nome em pt-BR e o ID para desempate. `hasPin` indica a existência de uma credencial na versão atual do funcionário.

A RPC `jg_employee_picker` valida a sessão vinculada ao terminal antes de consultar os funcionários, usando o JWT do dispositivo. Uma sessão inválida ou revogada recebe `401`. Indisponibilidade do Auth ou do banco recebe `503`. A resposta contém somente os campos do contrato. A proposta em `backend/sql/terminal-employees.sql` usa a collation ICU `pt-BR-x-icu` do PostgreSQL.

## API-TERM-OPERATIONS

O catálogo do Módulo 1 (OQ-21) contém apenas `jg_reference_check`, com nome **Verificação de referência** e descrição **Verificação técnica da autorização do terminal, sem alteração de estoque.**

- `GET /terminal/operations` retorna `200` com `{items:[{type,name,description}]}`.
- `POST /terminal/operations/prepare` recebe `{type,idempotencyKey}`, com chave UUID, e retorna `200` com `{operationId}`. A criação registra a operação em `prepared` para o terminal e a sessão autenticados e grava um evento `operation_prepared` na mesma transação. O servidor monta o comando fixo `{kind:'reference_check',v:1}`.
- A chave é única por terminal. Repetições e chamadas concorrentes retornam o ID existente apenas se sessão, tipo e comando coincidirem. O replay preserva o estado atual e o evento de auditoria original. Divergências retornam `409`.
- Ambos os endpoints exigem sessão ativa de terminal e enviam `Cache-Control: no-store`. Sessão inválida ou revogada recebe `401`. Tipo ou chave inválidos no preparo recebem `400`. Indisponibilidade do Auth ou do banco recebe `503`.
- A RPC `jg_prepare_operation` valida o vínculo ativo do JWT com o terminal, a sessão e o comando exato. A proteção está em `backend/sql/terminal-operations.sql`, para aplicação após o baseline do Módulo 1.

## SEC-TERM-CONFIRM

POST /terminal/operations/confirm {operationId,employeeId,pin} → {ok:true,operationId} ou {ok:false,reason:'denied'|'unavailable'}; preservar resposta neutra e RPC transacional, revalidar papel, credencial, sessão, hash, versão e estado prepared. Testar PIN 4 dígitos, revogação, concorrência, replay, falha de DB e ausência de logs sensíveis. Não repetir escrita de resultado incerto.

A confirmação mantém uma recusa única para PIN inválido, ausência de autorização,
bloqueio de tentativas, terminal ou sessão inválidos e operação incompatível ou
já confirmada. Uma disputa concorrente pela mesma operação também resulta em
`denied` para a chamada que perdeu. Falhas de infraestrutura ou de resultado
incerto retornam `unavailable`. O servidor executa a RPC de confirmação uma só
vez por chamada. Uma resposta `unavailable` não comprova que a transação falhou.

A RPC confere o hash e a versão do comando preparado e bloqueia os registros
da operação, do funcionário, da credencial, do papel e do terminal/sessão
durante a execução. Consumo da autorização, resultado e auditoria são gravados
na mesma transação. As respostas HTTP 200 usam `Cache-Control: no-store`.

## Evidências e limites
RPCs existentes: jg_activate_terminal, jg_admin_create_terminal_enrollment, jg_employee_picker, jg_prepare_operation, jg_admin_revoke_terminal_session, jg_admit_pin_attempt, jg_record_pin_failure, jg_execute_reference_check. A emissão de convites ocorre apenas no cadastro do terminal. Os testes de integração são condições de aceite, não resultados já obtidos. OQ-14 a OQ-17 de autenticação administrativa continuam sujeitos a verificação específica. Dispatch global permanece desabilitado até homologação do coordenador.
