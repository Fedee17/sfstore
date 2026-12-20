import type { ReactNode } from "react";

/** Photo button for the first choice of each way. */
export function PhotoTile({ label, image, onClick, product = false }: { label: string; image: string | null; onClick: () => void; product?: boolean }) {
  return <button type="button" onClick={onClick} className={`group relative isolate aspect-[16/10] overflow-hidden rounded-[17px] text-left text-[.9375rem] font-[650] shadow-sf-lift focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive lg:rounded-[20px] lg:text-[1.0625rem] ${product ? "border border-sf-border bg-sf-surface text-sf-heading" : "bg-sf-night text-sf-on-deep"}`}>
    {image ? (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={image} alt="" loading="lazy" className={`absolute inset-0 -z-20 size-full transition-transform duration-300 group-hover:scale-[1.04] motion-reduce:transition-none ${product ? "object-contain px-4 pt-3 pb-11" : "object-cover"}`} />
    ) : null}
    {product ? null : <span aria-hidden="true" className="absolute inset-0 -z-10 bg-linear-to-t from-sf-night/85 to-sf-night/10 to-68%" />}
    <span className="absolute inset-x-3.5 bottom-3 leading-tight lg:inset-x-[18px] lg:bottom-4">{label}</span>
  </button>;
}

export const tileGrid = "grid grid-cols-2 gap-2.5 lg:gap-3.5";

/** A second level that stays closed until it is needed. */
export function More({ title, hint, className = "", children }: { title: string; hint?: string; className?: string; children: ReactNode }) {
  return <details className={"border-t border-sf-border " + className}>
    <summary className="flex min-h-12 cursor-pointer items-center gap-2 font-semibold text-sf-olive select-none focus-visible:outline-2 focus-visible:outline-sf-olive">
      <span className="max-w-full shrink-0">{title}</span>{hint ? <span className="min-w-0 truncate font-normal text-sf-muted">{hint}</span> : null}
    </summary>
    <div className="pb-4">{children}</div>
  </details>;
}
