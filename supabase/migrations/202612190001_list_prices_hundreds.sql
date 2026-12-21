-- Owner decision 19/12/2026: list prices go to the hundred, rounded up (118.666,67 → 118.700), as the dollar ones do
-- since 202612090003. The cash price of every product stays exactly the one charged today: it is stored as approved,
-- so it no longer depends on list × 0,75. Data only; products_change_history keeps the previous values.
-- Historical identities and charger combos (derived price) are not touched. Safe to run twice: the second run finds nothing.
-- Rollback: reports/list-prices-hundreds-rollback.sql.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $round$
declare v_before integer; v_wrong integer;
begin
  perform 1 from public.product_families order by id for update;
  perform 1 from public.products order by id for update;

  create temp table list_hundreds on commit drop as
  select p.id, p.family_id, p.list_price_override is null as inherits, ceil(p.price / 100) * 100 as list,
    public.commercial_cash_unit_price(p.price, p.transfer_price, p.cash_price_approved_at) as cash
  from public.products p
  where p.price > 0 and mod(p.price, 100) <> 0 and p.historical_identity is not true
    and not exists (select 1 from public.component_recipes r where r.presentation_product = p.id);
  select count(*) into v_before from list_hundreds;

  if exists (select 1 from list_hundreds l join public.products p on p.id = l.id
    where p.compare_at_price > p.price and p.compare_at_price <= l.list) then
    raise exception 'LIST_HUNDREDS_COMPARE_AT: hay un precio tachado que quedaría igual o menor que la lista';
  end if;

  -- A family's base price sets the list of the variants that inherit it.
  update public.product_families f set base_price = ceil(f.base_price / 100) * 100
  where mod(f.base_price, 100) <> 0
    and exists (select 1 from list_hundreds l where l.family_id = f.id and l.inherits);

  update public.products p set price = l.list,
    list_price_override = case when l.family_id is not null and not l.inherits then l.list else p.list_price_override end,
    transfer_price = l.cash, cash_price_approved_at = clock_timestamp()
  from list_hundreds l where p.id = l.id;

  select count(*) into v_wrong from list_hundreds l join public.products p on p.id = l.id
  where p.price <> l.list or mod(p.price, 100) <> 0
    or public.commercial_cash_unit_price(p.price, p.transfer_price, p.cash_price_approved_at) is distinct from l.cash;
  if v_wrong > 0 then raise exception 'LIST_HUNDREDS_MISMATCH: % de % productos', v_wrong, v_before; end if;
  raise notice 'Precios de lista redondeados: %', v_before;
end $round$;

commit;
