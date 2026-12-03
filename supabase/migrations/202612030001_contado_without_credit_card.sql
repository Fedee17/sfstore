-- Owner rule (03/12/2026): credit cards are only for installments. A Mercado Pago charge at the cash price (one
-- payment) is accepted with account money or debit (prepaid cards arrive as debit); a credit card in one payment no
-- longer confirms the order: it goes to the review queue like any other mismatch. Charges already confirmed are kept.
begin;
set local lock_timeout = '5s';
set local statement_timeout = '30s';

create or replace function pg_temp.patch_once(source text, anchor text, replacement text) returns text language plpgsql as $$
begin
  if source is null or position(anchor in source) = 0
    or (length(source) - length(replace(source, anchor, ''))) <> length(anchor) then
    raise exception 'CONTADO_WITHOUT_CREDIT_BASE_CONTRACT_CHANGED: %', left(anchor, 80);
  end if;
  return replace(source, anchor, replacement);
end $$;

do $migration$
declare definition text;
begin
  definition := pg_get_functiondef('public.confirm_checkout_mercadopago_payment(text,text,numeric,integer,text,text)'::regprocedure);
  definition := pg_temp.patch_once(definition,
    $a$p_method not in ('account_money','debit_card','credit_card')$a$,
    $a$p_method not in ('account_money','debit_card')$a$);
  execute definition;
end;
$migration$;

-- Fail closed: the confirmation no longer lists credit cards for the cash price.
do $verify$
begin
  if position($a$p_method not in ('account_money','debit_card'))$a$ in
      pg_get_functiondef('public.confirm_checkout_mercadopago_payment(text,text,numeric,integer,text,text)'::regprocedure)) = 0 then
    raise exception 'CONTADO_WITHOUT_CREDIT_NOT_APPLIED';
  end if;
end;
$verify$;
commit;
