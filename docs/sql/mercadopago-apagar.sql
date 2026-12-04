update public.checkout_payment_settings
set mercadopago_enabled = false,
    updated_at = clock_timestamp()
where id is true;

select mercadopago_enabled, mercadopago_installments_enabled, updated_at
from public.checkout_payment_settings
where id is true;
