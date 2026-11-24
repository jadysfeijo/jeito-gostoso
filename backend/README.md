# Jeito Gostoso API (NestJS)

Primeira entrega da migração do **Screenshot Match**. A autenticação verifica o token de usuário diretamente no Supabase Auth; não utiliza service-role key e não aceita identidade informada pelo cliente.

## Execução

```sh
cd backend
npm install
npm run build
npm test
npm run start:dev
```

Configure `SUPABASE_URL` e `SUPABASE_ANON_KEY` via ambiente. Nunca comite credenciais.

- `GET /api/v1/health`: liveness.
- `GET /api/v1/auth/me`: exige `Authorization: Bearer <token>`; valida no Supabase Auth.

**Limite atual:** esta é a base inicial, não a migração completa. Autorização de administrador, PIN, terminais e transações atômicas ainda precisam ser migrados e testados antes de expor operações protegidas. Nenhuma rota de escrita foi criada.
