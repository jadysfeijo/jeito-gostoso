-- Conservação recomendada do produto passa a ser opcional (decisão de 2026-12-14).
-- Onde cada item fica guardado é escolhido na entrada de estoque (local com tipo); o valor do produto,
-- quando informado, só serve para o aviso não bloqueante da regra M3-R09.
-- Idempotente: pode ser reaplicado. O CHECK existente já aceita NULL.
ALTER TABLE public.products ALTER COLUMN storage_type DROP NOT NULL;
