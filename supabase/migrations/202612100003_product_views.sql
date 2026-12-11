-- «Los más elegidos» from the most visited perfumes (owner decision 10/12/2026).
-- No personal data: no visitor, request, device or address is stored; the store marks each product once per tab in
-- sessionStorage and the server adds 1 to the day's total (lib/catalog/purchase-funnel-client.ts). Additive only.
-- Bounded: a product stops counting at 100.000 a day and rows older than 60 days are removed on write.
-- Rollback: drop function public.most_viewed_products(integer, integer, integer); drop function public.record_product_view(uuid); drop table public.product_views_daily;
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.product_views_daily (
  day date not null,
  product_id uuid not null,
  views integer not null default 1 check (views > 0),
  primary key (day, product_id)
);
alter table public.product_views_daily enable row level security;
revoke all on public.product_views_daily from public, anon, authenticated, service_role;
grant select on public.product_views_daily to service_role;

-- The id is a product or a family publication; anything else is ignored.
create function public.record_product_view(p_product_id uuid) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_day date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if not exists (select 1 from public.products where id = p_product_id)
     and not exists (select 1 from public.product_families where id = p_product_id) then
    return;
  end if;
  insert into public.product_views_daily(day, product_id) values (v_day, p_product_id)
  on conflict (day, product_id) do update set views = public.product_views_daily.views + 1
  where public.product_views_daily.views < 100000;
  delete from public.product_views_daily where day < v_day - 60;
end $$;
revoke all on function public.record_product_view(uuid) from public, anon, authenticated;
grant execute on function public.record_product_view(uuid) to service_role;

create function public.most_viewed_products(p_days integer, p_min integer, p_limit integer)
returns table (product_id uuid, views bigint) language sql stable security definer
set search_path = pg_catalog, public as $$
  select v.product_id, sum(v.views) as views
  from public.product_views_daily v
  where v.day > (now() at time zone 'America/Argentina/Buenos_Aires')::date - least(greatest(p_days, 1), 60)
  group by v.product_id
  having sum(views) >= p_min
  order by sum(v.views) desc, v.product_id
  limit least(greatest(p_limit, 1), 100)
$$;
revoke all on function public.most_viewed_products(integer, integer, integer) from public, anon, authenticated;
grant execute on function public.most_viewed_products(integer, integer, integer) to service_role;
commit;
