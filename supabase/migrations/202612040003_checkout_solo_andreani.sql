-- Owner decision (04/12/2026): the store ships only with Andreani. Correo Argentino and Via Cargo leave the checkout,
-- the manual quotations and the shipping costs screen. Historical orders and quotations keep their carrier: the column
-- checks stay as they are and only the functions that accept new data are narrowed.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

-- Fail closed: an open quotation with another carrier could no longer be approved or accepted.
do $guard$
declare open_quotes integer; open_orders integer;
begin
  select count(*) into open_quotes from public.checkout_shipping_quote_requests
   where coalesce(quoted_carrier, request#>>'{shipping,carrier}', '') <> 'Andreani'
     and (status = 'requested' or (status = 'resolved' and accepted_order_id is null and (valid_until is null or valid_until > clock_timestamp())));
  if open_quotes > 0 then
    raise exception 'CHECKOUT_SOLO_ANDREANI_OPEN_QUOTES: % cotizaciones abiertas con otro transporte; resolvelas o cancelalas antes', open_quotes;
  end if;
  -- Paid web orders not delivered yet keep their carrier, but the buyer's receipt stops linking to its tracking page.
  select count(*) into open_orders from public.orders o
   where o.channel = 'web' and o.payment_status = 'paid' and o.shipping_method = 'shipping'
     and coalesce(o.shipping_carrier, '') not in ('', 'Andreani')
     and not exists (select 1 from public.checkout_order_shipments s where s.order_id = o.id and s.delivered_at is not null);
  if open_orders > 0 then raise notice 'CHECKOUT_SOLO_ANDREANI: % pedidos pagos sin entregar con otro transporte pierden el link de seguimiento', open_orders; end if;
end;
$guard$;

-- Shipping costs: the options of other carriers are removed and recorded whole in the audit, so they can be restored.
do $cleanup$
declare cfg record; kept jsonb;
begin
  for cfg in select id, delivery_options from public.checkout_configuration
    where exists (select 1 from jsonb_array_elements(delivery_options) value where value->>'method' = 'shipping' and coalesce(value->>'carrier', '') <> 'Andreani')
    for update
  loop
    select coalesce(jsonb_agg(value order by position), '[]'::jsonb) into kept
      from jsonb_array_elements(cfg.delivery_options) with ordinality as option(value, position)
     where value->>'method' is distinct from 'shipping' or value->>'carrier' = 'Andreani';
    update public.checkout_configuration set delivery_options = kept where id = cfg.id;
    insert into public.checkout_audit(event, details) values ('shipping_carriers_removed', jsonb_build_object(
      'configurationId', cfg.id, 'reason', 'Owner decision 04/12/2026: only Andreani', 'before', cfg.delivery_options, 'after', kept));
  end loop;
end;
$cleanup$;

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CHECKOUT_SOLO_ANDREANI_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.get_checkout_shipping_quote(uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$coalesce(option->>'carrier','') not in ('Correo Argentino','Andreani','Via Cargo')$a$,
    $a$coalesce(option->>'carrier','') <> 'Andreani'$a$);
  execute definition;

  definition := pg_get_functiondef('public.request_checkout_shipping_quote(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$or coalesce(length(btrim(p_request#>>'{shipping,address}')),0) not between 1 and 300$a$,
    $a$or coalesce(length(btrim(p_request#>>'{shipping,address}')),0) not between 1 and 300
  or p_request#>>'{shipping,carrier}' is distinct from 'Andreani'$a$);
  execute definition;

  definition := pg_get_functiondef('public.approve_checkout_shipping_quote(uuid,uuid,numeric)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$quote.request#>>'{shipping,carrier}' not in ('Correo Argentino','Andreani','Via Cargo')$a$,
    $a$quote.request#>>'{shipping,carrier}' is distinct from 'Andreani'$a$);
  execute definition;

  definition := pg_get_functiondef('public.update_checkout_shipping_rates(uuid,text,jsonb,text)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$jsonb_array_length(p_shipping_options)>3$a$,
    $a$jsonb_array_length(p_shipping_options)>1$a$);
  definition := pg_temp.patch_once(definition,
    $a$coalesce(option->>'carrier','') not in ('Correo Argentino','Andreani','Via Cargo')$a$,
    $a$coalesce(option->>'carrier','') <> 'Andreani'$a$);
  execute definition;
end;
$migration$;

-- Fail closed: no function that accepts new shipping data still names the other carriers, and no option is left.
do $verify$
begin
  if exists (select 1 from unnest(array[
      'public.get_checkout_shipping_quote(uuid,jsonb)', 'public.request_checkout_shipping_quote(uuid,uuid,jsonb)',
      'public.approve_checkout_shipping_quote(uuid,uuid,numeric)', 'public.update_checkout_shipping_rates(uuid,text,jsonb,text)']) fn
    where position('Via Cargo' in pg_get_functiondef(fn::regprocedure)) > 0 or position('Correo Argentino' in pg_get_functiondef(fn::regprocedure)) > 0)
    or position($a$p_request#>>'{shipping,carrier}' is distinct from 'Andreani'$a$ in pg_get_functiondef('public.request_checkout_shipping_quote(uuid,uuid,jsonb)'::regprocedure)) = 0
    or exists (select 1 from public.checkout_configuration, jsonb_array_elements(delivery_options) value
      where value->>'method' = 'shipping' and coalesce(value->>'carrier', '') <> 'Andreani')
  then raise exception 'CHECKOUT_SOLO_ANDREANI_NOT_APPLIED'; end if;
end;
$verify$;
commit;
