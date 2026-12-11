-- «Comportamiento» in Informes (owner request 11/12/2026). Apply after 202612110004_store_signals.sql.
-- public.store_signals_daily also keeps, as anonymous totals per day:
--   'campaign' / 'campaign_order': visits and orders per utm_campaign tag (a short slug, never the URL);
--   'cart_add': tabs that added an existing product or family publication to the cart;
--   'device_step': visits, funnel steps and orders split into 'movil' or 'compu' (the server keeps only that word);
--   'visit_hour': store visits by Argentine weekday (0 = Monday) and hour, written by this function, never by the caller.
-- Same bounds as before: 100.000 a row a day, rows older than 180 days removed on write, service_role only.
-- Additive only. Rollback (after rolling back the application): delete the new kinds and restore the previous check
-- and function from 202612110004_store_signals.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $migration$
declare v_constraint text;
begin
  select conname into strict v_constraint from pg_constraint
  where conrelid = 'public.store_signals_daily'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%';
  execute format('alter table public.store_signals_daily drop constraint %I', v_constraint);
end;
$migration$;

alter table public.store_signals_daily add constraint store_signals_daily_kind_check
  check (kind in ('inquiry', 'source', 'source_order', 'campaign', 'campaign_order', 'cart_add', 'device_step', 'visit_hour'));

create or replace function public.record_store_signal(p_kind text, p_key text) returns void language plpgsql security definer
set search_path = pg_catalog, public as $$
declare
  v_now timestamp := now() at time zone 'America/Argentina/Buenos_Aires';
  v_day date := v_now::date;
begin
  if p_kind in ('inquiry', 'cart_add') then
    if p_key is null or p_key !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' then return; end if;
    if not exists (select 1 from public.products where id = p_key::uuid)
       and not exists (select 1 from public.product_families where id = p_key::uuid) then
      return;
    end if;
  elsif p_kind in ('source', 'source_order') then
    if p_key is null or p_key not in ('instagram', 'facebook', 'google', 'whatsapp', 'tiktok', 'otros', 'directo') then return; end if;
  elsif p_kind in ('campaign', 'campaign_order') then
    if p_key is null or length(p_key) > 32 or p_key !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then return; end if;
  elsif p_kind = 'device_step' then
    if p_key is null or p_key !~ '^(movil|compu):(visita|product|cart|checkout|pedido)$' then return; end if;
  else
    return;
  end if;
  insert into public.store_signals_daily(day, kind, key) values (v_day, p_kind, p_key)
  on conflict (day, kind, key) do update set hits = public.store_signals_daily.hits + 1
  where public.store_signals_daily.hits < 100000;
  if p_kind = 'source' then
    insert into public.store_signals_daily(day, kind, key)
    values (v_day, 'visit_hour', (extract(isodow from v_now)::int - 1)::text || '-' || extract(hour from v_now)::int::text)
    on conflict (day, kind, key) do update set hits = public.store_signals_daily.hits + 1
    where public.store_signals_daily.hits < 100000;
  end if;
  delete from public.store_signals_daily where day < v_day - 180;
end $$;
revoke all on function public.record_store_signal(text, text) from public, anon, authenticated;
grant execute on function public.record_store_signal(text, text) to service_role;
commit;
