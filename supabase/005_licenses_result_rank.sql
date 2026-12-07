-- License Lookup Demo: keep each license row's position in the adapter's result list.
-- Applied as migration "005_licenses_result_rank".
-- Why: search-page adapters (IN, NJ, FL, MA) put the up-to-5 records with full
-- details first. Without a position, the dashboard's sort scattered them.
-- The Router sets result_rank = 1 for the adapter's first record, 2 for the next, and so on.
-- Nullable, so rows saved before this change stay valid.

alter table public.licenses add column result_rank integer;

create index licenses_lookup_id_result_rank_idx on public.licenses (lookup_id, result_rank);
