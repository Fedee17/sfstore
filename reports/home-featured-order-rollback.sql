-- Rollback of supabase/migrations/202611290010_home_featured_order.sql. Roll back the application first (the home
-- falls back to its previous order while the table is missing).
begin;
set local lock_timeout = '3s';
drop table if exists public.home_featured_order;
commit;
