import Link from "next/link";
import type { TrailStep } from "@/lib/catalog/product-trail";

const linkClass = "inline-flex min-h-11 shrink-0 items-center rounded-full px-1.5 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-[var(--boutique-focus,#637134)]";

function Chevron() {
  return <svg aria-hidden="true" className="size-3 shrink-0 text-[var(--boutique-title-line,#7a8a48)]" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="m9 5 7 7-7 7" />
  </svg>;
}

/**
 * One-line trail in a pill: home, the sections above and the current page, which is cut first when it does not fit.
 * Season themes hang a garland under the header: there the trail starts lower.
 */
export function Breadcrumbs({ label, steps, current }: { label: string; steps: readonly TrailStep[]; current: string }) {
  return (
    <nav aria-label={label} className="mb-3 flex min-w-0 md:mb-4 [html[data-season]_&]:mt-5">
      <ol className="flex min-w-0 items-center gap-0.5 rounded-full border border-[var(--boutique-border,#e2d6c6)] bg-[var(--boutique-surface,#fffdf8)] pe-4 ps-2 text-[0.8125rem] font-semibold text-[var(--boutique-olive,#444f25)] shadow-[var(--boutique-shadow,none)] md:text-sm">
        <li className="flex shrink-0 items-center">
          <Link href="/" prefetch={false} aria-label="Inicio" className={linkClass}>
            {/* Heroicons home (MIT, public/icons/HEROICONS-LICENSE.txt). */}
            <svg aria-hidden="true" className="size-4.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="m2.25 12 8.954-8.955c.44-.439 1.152-.439 1.591 0L21.75 12M4.5 9.75v10.125c0 .621.504 1.125 1.125 1.125H9.75v-4.875c0-.621.504-1.125 1.125-1.125h2.25c.621 0 1.125.504 1.125 1.125V21h4.125c.621 0 1.125-.504 1.125-1.125V9.75M8.25 21h8.25" />
            </svg>
          </Link>
        </li>
        {steps.map((step) => (
          <li key={step.href} className="flex shrink-0 items-center gap-0.5">
            <Chevron />
            <Link href={step.href} prefetch={false} className={linkClass}>{step.label}</Link>
          </li>
        ))}
        <li className="flex min-w-0 items-center gap-0.5">
          <Chevron />
          <span aria-current="page" className="min-w-0 truncate px-1.5 font-medium text-[var(--boutique-muted,#45576A)]">{current}</span>
        </li>
      </ol>
    </nav>
  );
}
