-- Read only: what supabase/migrations/202612220002_web_sale_costs_backfill.sql would do, line by line. Writes nothing.
-- Same scope as the migration: web orders, not historical imports, without a cost policy yet.
-- «se carga el costo de hoy»: the line has no cost and gets the product's current cost.
-- «ya tenía el costo de la venta»: the checkout copied the cost that day; it is kept and starts to count.
-- «sigue sin costo»: the product has no cost (or 0) today; load it in Productos and run this again before migrating.
-- «costo guardado en 0»: kept as it is; Informes keeps it as unknown.
select o.order_number as pedido,
  (o.created_at at time zone 'America/Argentina/Buenos_Aires')::date as fecha,
  o.status as estado, o.payment_status as pago,
  coalesce(i.product_name, p.name) as producto, i.quantity as cantidad, i.subtotal,
  i.unit_cost_snapshot as costo_guardado, p.cost as costo_actual_del_producto,
  case when i.unit_cost_snapshot is null and p.cost > 0 then p.cost end as costo_que_se_carga,
  case when i.unit_cost_snapshot is null and p.cost > 0 then 'se carga el costo de hoy'
    when i.unit_cost_snapshot is null then 'sigue sin costo: el producto no tiene costo'
    when i.unit_cost_snapshot = 0 then 'costo guardado en 0'
    else 'ya tenía el costo de la venta' end as que_pasa
from public.orders o
join public.order_items i on i.order_id = o.id
left join public.products p on p.id = i.product_id
where o.channel = 'web' and not o.historical_import and o.metadata->>'cost_snapshot_policy' is null
order by
  case when i.unit_cost_snapshot is null and not coalesce(p.cost > 0, false) then 0 else 1 end,
  o.created_at desc, i.product_name;
