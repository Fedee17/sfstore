-- Purchase funnel: count the orders the checkout sends by WhatsApp (owner request 11/12/2026). A transfer, or an order
-- while Mercado Pago is unavailable, opens WhatsApp and creates no web order, so the funnel showed it as lost.
-- Only widens the allowed steps of public.purchase_funnel_daily (202611290008_purchase_funnel.sql); no data is written.
-- Apply before the application: the store sends the new step only after this check accepts it.
-- Rollback: roll back the application, delete the 'whatsapp' rows, then restore the three-step check.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '30s';

do $migration$
declare v_constraint text;
begin
  select conname into strict v_constraint from pg_constraint
  where conrelid = 'public.purchase_funnel_daily'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%step%';
  execute format('alter table public.purchase_funnel_daily drop constraint %I', v_constraint);
end;
$migration$;

alter table public.purchase_funnel_daily add constraint purchase_funnel_daily_step_check
  check (step in ('product', 'cart', 'checkout', 'whatsapp'));
commit;
