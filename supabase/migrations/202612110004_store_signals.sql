-- More anonymous store data for Analítica (owner request 11/12/2026). Apply after 202612110003_funnel_whatsapp_step.sql.
-- 1. public.store_signals_daily: totals per day of arrival sources, orders per source and out-of-stock inquiries.
--    No personal data: no visitor, request, device, address or referring URL is stored; the store marks each signal
--    once per tab in sessionStorage and the server adds 1 to the day's total (lib/catalog/purchase-funnel-client.ts).
--    Bounded: a row stops counting at 100.000 a day and rows older than 180 days are removed on write.
-- 2. purchase_funnel_daily also accepts 'quote' (the checkout quoted the shipping).
-- 3. search_demand_daily also accepts 'found' (every store search is kept, not only the unmet ones).
-- Additive only. Rollback (after rolling back the application): drop function public.record_store_signal(text, text);
-- drop table public.store_signals_daily; delete the 'quote' and 'found' rows and restore both previous checks.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

create table public.store_signals_daily (
  day date not null,
  kind text not null check (kind in ('inquiry', 'source', 'source_order')),
  key text not null check (length(key) between 1 and 36),
  hits integer not null default 1 check (hits > 0),
  primary key (day, kind, key)
);
alter table public.store_signals_daily enable row level security;
revoke all on public.store_signals_daily from public, anon, authenticated, service_role;
grant select on public.store_signals_daily to service_role;

-- An inquiry names an existing product or family publication; a source is one of the fixed names. Anything else is ignored.
create function public.record_store_signal(p_kind text, p_key text) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_day date := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
begin
  if p_kind = 'inquiry' then
    if p_key is null or p_key !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return; end if;
    if not exists (select 1 from public.products where id = p_key::uuid)
       and not exists (select 1 from public.product_families where id = p_key::uuid) then
      return;
    end if;
  elsif p_kind in ('source', 'source_order') then
    if p_key is null or p_key not in ('instagram', 'facebook', 'google', 'whatsapp', 'tiktok', 'otros', 'directo') then return; end if;
  else
    return;
  end if;
  insert into public.store_signals_daily(day, kind, key) values (v_day, p_kind, p_key)
  on conflict (day, kind, key) do update set hits = public.store_signals_daily.hits + 1
  where public.store_signals_daily.hits < 100000;
  delete from public.store_signals_daily where day < v_day - 180;
end $$;
revoke all on function public.record_store_signal(text, text) from public, anon, authenticated;
grant execute on function public.record_store_signal(text, text) to service_role;

do $migration$
declare v_constraint text;
begin
  select conname into strict v_constraint from pg_constraint
  where conrelid = 'public.purchase_funnel_daily'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%step%';
  execute format('alter table public.purchase_funnel_daily drop constraint %I', v_constraint);
  select conname into strict v_constraint from pg_constraint
  where conrelid = 'public.search_demand_daily'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%outcome%';
  execute format('alter table public.search_demand_daily drop constraint %I', v_constraint);
end;
$migration$;

alter table public.purchase_funnel_daily add constraint purchase_funnel_daily_step_check
  check (step in ('product', 'cart', 'checkout', 'whatsapp', 'quote'));
alter table public.search_demand_daily add constraint search_demand_daily_outcome_check
  check (outcome in ('none', 'approximate', 'found'));
commit;
