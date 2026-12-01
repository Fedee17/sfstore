-- Shipping costs edited from Pedidos web > Costos de envío (owner request 30/11/2026). Until now they were changed by
-- hand in public.checkout_configuration.delivery_options. Additive only: three functions, no table, no data change.
-- * checkout_delivery_version: hash of the enabled row (id, approved_revision, delivery_options). The screen reads it
--   with the options and sends it back; a save is refused when the row changed meanwhile (optimistic concurrency),
--   including manual edits in the SQL Editor.
-- * get_checkout_shipping_rates_admin: options and version, read only.
-- * update_checkout_shipping_rates: locks the enabled row, checks the version, validates the carriers exactly as
--   get_checkout_shipping_quote reads them, keeps every non-shipping option (store pickup) unchanged, writes the
--   row and one checkout_audit entry ('shipping_rates_updated', actor = administrator) in the same transaction.
-- approved_revision is not changed: buyer quote keys already hash the whole carrier option and the rate, so a price
-- change invalidates exactly the affected quotes; the other carriers' quotes stay valid. The audit records each change.
-- Same boundary as the other checkout RPCs: security invoker, executable only by service_role (the server verifies the
-- administrator with getUser + allowlist before calling). Rollback: reports/checkout-shipping-rates-admin-rollback.sql.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create function public.checkout_delivery_version(p_id uuid,p_revision text,p_options jsonb)
returns text language sql immutable set search_path=pg_catalog,public as $$
 select encode(sha256(convert_to(p_id::text||':'||p_revision||':'||p_options::text,'UTF8')),'hex')
$$;

create function public.get_checkout_shipping_rates_admin()
returns jsonb language plpgsql stable security invoker set search_path=pg_catalog,public as $$
declare cfg public.checkout_configuration%rowtype;
begin
 select * into cfg from public.checkout_configuration where enabled;
 if not found then raise exception 'CHECKOUT_NOT_CONFIGURED'; end if;
 return jsonb_build_object('version',public.checkout_delivery_version(cfg.id,cfg.approved_revision,cfg.delivery_options),'deliveryOptions',cfg.delivery_options);
end $$;

create function public.update_checkout_shipping_rates(p_admin_id uuid,p_expected_version text,p_shipping_options jsonb,p_summary text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog,public as $$
declare cfg public.checkout_configuration%rowtype; option jsonb; rate jsonb; kept jsonb; next_options jsonb; next_version text;
begin
 if p_admin_id is null or p_expected_version is null or coalesce(length(btrim(p_summary)),0) not between 1 and 500 then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
 select * into cfg from public.checkout_configuration where enabled for update;
 if not found then raise exception 'CHECKOUT_NOT_CONFIGURED'; end if;
 if public.checkout_delivery_version(cfg.id,cfg.approved_revision,cfg.delivery_options)<>p_expected_version then raise exception 'CHECKOUT_SHIPPING_RATES_CONFLICT'; end if;
 -- Legacy shipping options (fee + allowedDestinations) cannot be represented by the screen: never overwrite them.
 if exists(select 1 from jsonb_array_elements(cfg.delivery_options) value where value->>'method'='shipping' and jsonb_typeof(value->'destinationRates') is distinct from 'array')
 then raise exception 'CHECKOUT_SHIPPING_RATES_UNSUPPORTED'; end if;
 if jsonb_typeof(p_shipping_options) is distinct from 'array' or jsonb_array_length(p_shipping_options)>3
  or (select count(distinct value->>'carrier') from jsonb_array_elements(p_shipping_options))<>jsonb_array_length(p_shipping_options)
 then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
 for option in select value from jsonb_array_elements(p_shipping_options) loop
  if jsonb_typeof(option) is distinct from 'object' or (option-array['method','enabled','carrier','country','destinationRates'])<>'{}'::jsonb
   or option->>'method' is distinct from 'shipping' or jsonb_typeof(option->'enabled') is distinct from 'boolean' or option->>'country' is distinct from 'AR'
   or coalesce(option->>'carrier','') not in ('Correo Argentino','Andreani','Via Cargo')
   or jsonb_typeof(option->'destinationRates') is distinct from 'array' or jsonb_array_length(option->'destinationRates')>500
  then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
  for rate in select value from jsonb_array_elements(option->'destinationRates') loop
   if jsonb_typeof(rate) is distinct from 'object' or (rate-array['province','city','postalCode','fee','enabled','validUntil'])<>'{}'::jsonb
    or not coalesce(rate->>'province'=any(array['Buenos Aires','Ciudad Autónoma de Buenos Aires','Catamarca','Chaco','Chubut','Córdoba','Corrientes','Entre Ríos','Formosa','Jujuy','La Pampa','La Rioja','Mendoza','Misiones','Neuquén','Río Negro','Salta','San Juan','San Luis','Santa Cruz','Santa Fe','Santiago del Estero','Tierra del Fuego','Tucumán']),false)
    or (rate ? 'city' and (jsonb_typeof(rate->'city') is distinct from 'string' or rate->>'city'<>btrim(rate->>'city') or length(rate->>'city') not between 1 and 300))
    or (rate ? 'postalCode' and (jsonb_typeof(rate->'postalCode') is distinct from 'string' or rate->>'postalCode'<>btrim(rate->>'postalCode') or length(rate->>'postalCode') not between 1 and 300))
    or jsonb_typeof(rate->'fee') is distinct from 'number' or (rate->>'fee')::numeric<0 or (rate->>'fee')::numeric>9999999 or (rate->>'fee')::numeric<>round((rate->>'fee')::numeric,2)
    or jsonb_typeof(rate->'enabled') is distinct from 'boolean'
    or (rate ? 'validUntil' and jsonb_typeof(rate->'validUntil') is distinct from 'string')
   then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
   if rate ? 'validUntil' then
    begin
     -- An active rate needs a future validity; a disabled one may keep its past date.
     if rate->'enabled'='true'::jsonb and (rate->>'validUntil')::timestamptz<=clock_timestamp() then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
    exception when invalid_datetime_format or datetime_field_overflow then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID';
    end;
   end if;
  end loop;
  -- Same identity as get_checkout_shipping_quote: province, city without case/outer spaces, postal code without spaces.
  if (select count(distinct jsonb_build_array(value->>'province',lower(btrim(coalesce(value->>'city',''))),upper(replace(btrim(coalesce(value->>'postalCode','')),' ',''))))
      from jsonb_array_elements(option->'destinationRates'))<>jsonb_array_length(option->'destinationRates')
  then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
 end loop;
 select coalesce(jsonb_agg(value order by ordinality),'[]'::jsonb) into kept
  from jsonb_array_elements(cfg.delivery_options) with ordinality where value->>'method' is distinct from 'shipping';
 next_options:=kept||p_shipping_options;
 if jsonb_array_length(next_options)=0 then raise exception 'CHECKOUT_SHIPPING_RATES_INVALID'; end if;
 update public.checkout_configuration set delivery_options=next_options where id=cfg.id;
 next_version:=public.checkout_delivery_version(cfg.id,cfg.approved_revision,next_options);
 insert into public.checkout_audit(actor_id,event,details) values(p_admin_id,'shipping_rates_updated',jsonb_build_object(
  'configurationId',cfg.id,'summary',btrim(p_summary),'previousVersion',p_expected_version,'version',next_version,
  'before',(select coalesce(jsonb_agg(value),'[]'::jsonb) from jsonb_array_elements(cfg.delivery_options) value where value->>'method'='shipping'),
  'after',p_shipping_options));
 return jsonb_build_object('version',next_version);
end $$;

revoke all on function public.checkout_delivery_version(uuid,text,jsonb),public.get_checkout_shipping_rates_admin(),public.update_checkout_shipping_rates(uuid,text,jsonb,text) from public,anon,authenticated;
grant execute on function public.checkout_delivery_version(uuid,text,jsonb),public.get_checkout_shipping_rates_admin(),public.update_checkout_shipping_rates(uuid,text,jsonb,text) to service_role;
commit;
