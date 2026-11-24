# Módulo 1 — contratos administrativos migrados

O banco **jeito-gostoso-homologacao** foi inspecionado em 2026-11-23; as funções `jg_is_admin`, `jg_admin_create_employee`, `jg_admin_set_employee_active`, `jg_admin_set_employee_role`, `jg_admin_create_terminal`, `jg_admin_revoke_terminal` existem com as assinaturas utilizadas. O NestJS verifica o JWT e `jg_is_admin` antes de chamar cada função administrativa com o JWT do próprio usuário; o banco continua responsável por validar permissões e transações.

Endpoints: `POST /admin/employees`, `PATCH /admin/employees/:id/active`, `PATCH /admin/employees/:id/role`, `POST /admin/terminals`, `DELETE /admin/terminals/:id` (sem prefixo global; conferir configuração de deployment). Cada escrita usa um UUID de correlação. Erros SQL não são expostos ao cliente.

**Pendente:** testar chamadas autenticadas de verdade contra homologação, verificar política de acesso e semântica das respostas SQL, implementar leitura/listagens e PIN. Nenhuma escrita de teste foi executada no banco.
