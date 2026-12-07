# Contratos técnicos do Módulo 1 — design 0.15.0

Auditoria somente leitura em homologação em 07/12/2026. Sete tabelas públicas com RLS; 23 RPCs jg_ sem EXECUTE para anon. Migrations jg_001, 002, 003, 004, 006, 007, 008. Evidência estrutural não equivale a homologação funcional.

## Regras comuns
Rotas abaixo refletem controllers NestJS atuais sem prefixo global; não alterar prefixo unilateralmente. JWT admin não anônimo + jg_is_admin; JWT terminal anônimo + jg_terminal_id. 401 sem identidade, 403 sem autorização, 503 indisponibilidade; erros de domínio conforme contrato. Não expor segredos, hashes ou dados administrativos; service key somente servidor. Preservar RLS e grants; testar RPC direta e não apenas HTTP. Migrations versionadas, testes em homologação, nenhuma alteração em produção. Decisões de produto pendentes não são implicitamente aprovadas. Critérios originais do backlog continuam obrigatórios.

## API-EMP-LIST

GET /admin/employees → {items:[{id,displayName,active,roles,hasPin}]} usando JWT admin e RLS; sem hash ou PIN. Filtros, ordenação pt-BR e paginação de 8 itens no cliente conforme A03; testar vazio, papéis cumulativos e acesso negado.

## API-EMP-DETAIL

GET /admin/employees/:id → mesmos campos da lista; UUID inválido 400, inexistente 404 para admin autorizado. Manter edição de nome desabilitada; cadastro somente nome; não inventar campos.

## SEC-PIN

PIN string de exatamente quatro dígitos ASCII, preservando zeros iniciais; confirmação igual. Manter PBKDF2 600000, salt, pepper servidor, ticket atômico, versionamento e revogação. PINs antigos exigem redefinição administrativa, nunca truncamento. Testar 5 falhas/15 min, teto de 10 tentativas, bloqueios 15–240 min, concorrência e escopos funcionário/terminal/origem; origem confiável ou fallback conservador, nunca confiar em cabeçalho arbitrário. Não reduzir proteção.

## API-TERM-LIST

GET /admin/terminals → {items:[{id,name,status}]} status revoked se revoked_at, active se active, senão awaiting_activation. JWT admin e RLS; não retornar código, hash ou identidade auth; filtros e paginação conforme A07.

## API-TERM-DETAIL

GET /admin/terminals/:id → {id,name,status}; UUID inválido 400, ausente 404 após autorização; sem renomear, sem datas de uso não aprovadas, sem código.

## API-TERM-ACTIVATION

POST /admin/terminals {name} → {terminalId,activationCode,expiresAt}; criação e emissão atômicas, reaproveitar lógica RPC existente; 64 hex, 15 min, hash apenas, uma emissão por terminal, impedir reemissão inclusive via RPC direta; perda exige revogar e recadastrar. QR local equivalente; Cache-Control no-store; não logar/persistir código no cliente; testar falha parcial e concorrência.

## API-TERM-SESSION

POST /terminal/activate {code} com JWT anônimo verificado, código hexadecimal 64 caracteres; reutilizar jg_activate_terminal; retornar {terminalId,name}; GET /terminal/me valida vínculo e sessão via jg_terminal_id. Respostas seguras 400 inválido, 401 sessão inválida, 409 indisponível/reuso, 410 expirado quando distinguível sem vazamento, 503 indisponibilidade. Testar concorrência, revogação e persistência somente da sessão do dispositivo; nunca JWT admin.

## API-TERM-EMPLOYEES

GET /terminal/employees → {items:[{id,displayName,hasPin}]} somente ativos com papel operator; adaptar jg_employee_picker para verificar sessão e flag de credencial sem expor hash; ordenação pt-BR; testar revogação e exclusão de não operadores.

## API-TERM-OPERATIONS

GET /terminal/operations → {items:[{type,name,description}]} e POST /terminal/operations/prepare {type,idempotencyKey} → {operationId}; somente jg_reference_check técnico, sem efeito de estoque, comando fixo servidor {kind:'reference_check',v:1}; restringir RPC direta também. Reuso idempotente apenas mesma sessão e comando; conflito 409; testar corrida, replay e sessão cruzada.

## SEC-TERM-CONFIRM

POST /terminal/operations/confirm {operationId,employeeId,pin} → {ok:true,operationId} ou {ok:false,reason:'denied'|'unavailable'}; preservar resposta neutra e RPC transacional, revalidar papel, credencial, sessão, hash, versão e estado prepared. Testar PIN 4 dígitos, revogação, concorrência, replay, falha de DB e ausência de logs sensíveis. Não repetir escrita de resultado incerto.

## Evidências e limites
RPCs existentes: jg_activate_terminal, jg_admin_create_terminal_enrollment, jg_employee_picker, jg_prepare_operation, jg_admin_revoke_terminal_session, jg_admit_pin_attempt, jg_record_pin_failure, jg_execute_reference_check. A listagem atual do picker não filtra operator; enrollment permite reemissão; prepare aceita comandos genéricos e reuso sem checar sessão. Backend valida PIN de seis dígitos. Os testes de integração são condições de aceite, não resultados já obtidos. OQ-14 a OQ-17 de autenticação administrativa continuam sujeitos a verificação específica. Dispatch global permanece desabilitado até homologação do coordenador.
