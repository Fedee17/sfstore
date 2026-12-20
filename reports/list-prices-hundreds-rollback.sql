-- Rollback of supabase/migrations/202612190001_list_prices_hundreds.sql for products outside families.
-- Gives back the last list price recorded before it, only where nobody changed the price afterwards. The cash price stays.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';
update public.products p set price = e.old_value::numeric, cash_price_approved_at = clock_timestamp()
from (select distinct on (product_id) product_id, old_value, new_value from public.product_change_events
      where field = 'price' order by product_id, id desc) e
where e.product_id = p.id and p.family_id is null and p.price = e.new_value::numeric
  and p.price = ceil(e.old_value::numeric / 100) * 100 and mod(e.old_value::numeric, 100) <> 0
  and p.transfer_price <= e.old_value::numeric;
commit;
