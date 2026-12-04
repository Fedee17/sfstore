-- Rollback of 202612040003_checkout_solo_andreani.sql: the functions accept the three carriers again and the shipping
-- costs get back the options recorded by the migration. Use only if the owner goes back to Correo Argentino / Via Cargo.
-- It fails if the shipping costs changed after the migration: then restore the carriers by hand from the audit row.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CHECKOUT_SOLO_ANDREANI_ROLLBACK_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $rollback$
declare definition text; removal record;
begin
  for removal in select details from public.checkout_audit where event = 'shipping_carriers_removed' order by id desc loop
    update public.checkout_configuration set delivery_options = removal.details->'before'
     where id = (removal.details->>'configurationId')::uuid and delivery_options = removal.details->'after';
    if not found then raise exception 'CHECKOUT_SOLO_ANDREANI_ROLLBACK_RATES_CHANGED: %', removal.details->>'configurationId'; end if;
  end loop;

  definition := pg_get_functiondef('public.get_checkout_shipping_quote(uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition, $a$coalesce(option->>'carrier','') <> 'Andreani'$a$,
    $a$coalesce(option->>'carrier','') not in ('Correo Argentino','Andreani','Via Cargo')$a$);
  execute definition;

  definition := pg_get_functiondef('public.request_checkout_shipping_quote(uuid,uuid,jsonb)'::regprocedure);
  definition := pg_temp.patch_once(definition, $a$
  or p_request#>>'{shipping,carrier}' is distinct from 'Andreani'$a$, '');
  execute definition;

  definition := pg_get_functiondef('public.approve_checkout_shipping_quote(uuid,uuid,numeric)'::regprocedure);
  definition := pg_temp.patch_once(definition, $a$quote.request#>>'{shipping,carrier}' is distinct from 'Andreani'$a$,
    $a$quote.request#>>'{shipping,carrier}' not in ('Correo Argentino','Andreani','Via Cargo')$a$);
  execute definition;

  definition := pg_get_functiondef('public.update_checkout_shipping_rates(uuid,text,jsonb,text)'::regprocedure);
  definition := pg_temp.patch_once(definition, $a$jsonb_array_length(p_shipping_options)>1$a$, $a$jsonb_array_length(p_shipping_options)>3$a$);
  definition := pg_temp.patch_once(definition, $a$coalesce(option->>'carrier','') <> 'Andreani'$a$,
    $a$coalesce(option->>'carrier','') not in ('Correo Argentino','Andreani','Via Cargo')$a$);
  execute definition;

  insert into public.checkout_audit(event, details) values ('shipping_carriers_restored', jsonb_build_object('reason', 'Rollback of 202612040003'));
end;
$rollback$;
commit;
