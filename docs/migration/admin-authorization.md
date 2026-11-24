# Administrative authorization parity

Screenshot Match `src/lib/admin-pin.server.ts` requires authenticated non-anonymous Supabase user and `jg_is_admin` RPC returning strict `true` under caller's JWT. NestJS `/api/v1/admin/me` preserves that gate; no service-role key is used. Missing/malformed JWT => 401; anonymous or non-admin => 403; unavailable RPC => 503. The admin endpoint does not expose employee PIN or other sensitive records.

Next: migrate PIN service with atomic database ticket RPC and verify real Supabase RLS/grants before enabling writes. Unit tests alone do not verify production DB authorization.
