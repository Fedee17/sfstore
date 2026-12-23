-- Vaper Ignite V150 (owner decision 23/12/2026): from internal inventory to a normal product, hidden from the web.
-- Only its status and its commercial block change: stock, cost, %, prices, slug, sales and movements stay as they are.
-- Fails closed: anything other than the expected row aborts without writing.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $ignite$
declare
  v_before public.products%rowtype;
  v_after public.products%rowtype;
begin
  select * into v_before from public.products where slug = 'inventario-interno-ignite-v150' for update;
  if not found or v_before.historical_identity or v_before.web_visible or v_before.family_id is not null
    or v_before.status <> 'draft' or not v_before.commercial_blocked then
    raise exception 'IGNITE_ESTADO_INESPERADO: no se cambió nada';
  end if;
  if not (v_before.price > 0 and v_before.cost > 0) then
    raise exception 'IGNITE_SIN_PRECIO_O_COSTO: no se cambió nada';
  end if;

  update public.products set status = 'active', commercial_blocked = false where id = v_before.id;

  select * into v_after from public.products where id = v_before.id;
  if v_after.status <> 'active' or v_after.commercial_blocked or v_after.web_visible
    or (v_after.stock, v_after.price, v_after.slug) is distinct from (v_before.stock, v_before.price, v_before.slug)
    or v_after.transfer_price is distinct from v_before.transfer_price
    or v_after.cost is distinct from v_before.cost
    or v_after.markup_percent is distinct from v_before.markup_percent then
    raise exception 'IGNITE_POSTCHECK: no se cambió nada';
  end if;
end $ignite$;

commit;
