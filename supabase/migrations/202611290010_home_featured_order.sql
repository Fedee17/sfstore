-- Manual order of the home featured products (owner decision 28/11/2026). One row holds the ordered product ids; the
-- products themselves keep deciding what is featured. Only the server (service_role) reads and writes it; the store
-- reads it through a cached server read and keeps the previous order rule while the row is missing. Additive only.
-- Rollback: reports/home-featured-order-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.home_featured_order (
  singleton boolean primary key default true check (singleton),
  product_ids uuid[] not null default '{}' check (cardinality(product_ids) <= 200),
  updated_at timestamptz not null default now()
);
alter table public.home_featured_order enable row level security;
revoke all on public.home_featured_order from public, anon, authenticated;
grant select, insert, update on public.home_featured_order to service_role;
commit;
