import { useId } from "react";

export function AmountField({ label, value, onChange, unit = "$", placeholder, invalid, hideLabel }: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  unit?: "$" | "%";
  placeholder?: string;
  invalid?: boolean;
  hideLabel?: boolean;
}) {
  const id = useId();
  return (
    <div className="grid min-w-0 content-start gap-1.5">
      <label htmlFor={id} className={hideLabel ? "sr-only" : "text-sm font-semibold leading-5"}>{label}</label>
      <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-sf-border bg-sf-surface px-3 focus-within:border-sf-olive focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-sf-olive">
        {unit === "$" && <span aria-hidden="true" className="text-sf-muted">$</span>}
        <input
          id={id}
          inputMode="decimal"
          autoComplete="off"
          value={value}
          placeholder={placeholder}
          aria-invalid={invalid}
          onChange={event => onChange(event.target.value)}
          onKeyDown={event => { if (event.key === "Enter") event.preventDefault(); }}
          className="min-h-11 w-full min-w-0 bg-transparent text-base tabular-nums outline-none placeholder:text-sf-muted"
        />
        {unit === "%" && <span aria-hidden="true" className="text-sf-muted">%</span>}
      </div>
    </div>
  );
}

/** Payment method name as the owner says it, with «(sin confirmar)» on provisional rates. */
export function paymentLabel(id: string, label: string, confirmed = true) {
  const name = id === "mercadopago-1" ? "Mercado Pago en 1 pago" : label;
  return confirmed ? name : `${name} (sin confirmar)`;
}
