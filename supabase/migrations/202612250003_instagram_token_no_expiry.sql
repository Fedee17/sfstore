-- New Meta apps only issue system user tokens (Instagram API with unified login): they are not renewed and Meta asks not
-- to assume a maximum length. The connection is still empty. Rollback: reports/instagram-reels-rollback.sql drops it.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
alter table public.instagram_connection drop column refreshed_at, drop column expires_at;
alter table public.instagram_connection drop constraint instagram_connection_access_token_check;
alter table public.instagram_connection add constraint instagram_connection_access_token_check check (length(access_token) between 50 and 4000);
commit;
