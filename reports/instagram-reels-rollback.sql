-- Rollback of supabase/migrations/202612250002_instagram_reels.sql. Roll back the application first (the home simply
-- does not show the section while the tables are missing). The Instagram token and the products of each reel are lost.
begin;
set local lock_timeout = '3s';
drop table if exists public.instagram_reels;
drop table if exists public.instagram_connection;
commit;
