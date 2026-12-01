-- Rollback of supabase/migrations/202611300001_checkout_shipping_rates_admin.sql. Removes only the three functions;
-- delivery_options and the checkout_audit entries ('shipping_rates_updated') are kept as they are.
begin;
drop function if exists public.update_checkout_shipping_rates(uuid,text,jsonb,text);
drop function if exists public.get_checkout_shipping_rates_admin();
drop function if exists public.checkout_delivery_version(uuid,text,jsonb);
commit;
