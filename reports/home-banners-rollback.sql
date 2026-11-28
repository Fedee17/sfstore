-- Rollback of supabase/migrations/202611290009_home_banners.sql. Roll back the application first (the home falls back
-- to its built-in banners while the table is missing). Uploaded images under product-images/banners/ are not removed.
begin;
set local lock_timeout = '3s';
drop table if exists public.home_banners;
commit;
