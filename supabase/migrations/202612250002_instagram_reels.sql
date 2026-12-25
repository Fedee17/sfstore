-- «Mirá antes de elegir» (owner request 25/12/2026): the store shows the reels of its own Instagram account.
-- instagram_connection holds the one read-only access token; instagram_reels, what the owner decides about each reel
-- (its products, or hiding it). Videos and covers are never stored: they are read from Instagram. Server only
-- (service_role). Additive. Rollback: reports/instagram-reels-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.instagram_connection (
  singleton boolean primary key default true check (singleton),
  account_id text not null check (account_id ~ '^[0-9]{1,30}$'),
  username text not null check (length(username) between 1 and 60),
  access_token text not null check (length(access_token) between 50 and 1000),
  connected_at timestamptz not null default now(),
  refreshed_at timestamptz,
  expires_at timestamptz not null
);
alter table public.instagram_connection enable row level security;
revoke all on public.instagram_connection from public, anon, authenticated;
grant select, insert, update, delete on public.instagram_connection to service_role;

create table public.instagram_reels (
  media_id text primary key check (media_id ~ '^[0-9]{1,30}$'),
  product_ids uuid[] not null default '{}' check (cardinality(product_ids) <= 6),
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.instagram_reels enable row level security;
revoke all on public.instagram_reels from public, anon, authenticated;
grant select, insert, update on public.instagram_reels to service_role;
commit;
