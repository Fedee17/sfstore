import styles from "./product-detail.module.css";

export type PerfumeNoteChip = { label: string; asset: string };

/** Perfume note chips, one line: only the chips that fit are shown (perfume page and «Los más elegidos» cards). */
export function PerfumeNoteChips({ notes }: { notes: readonly PerfumeNoteChip[] }) {
  return <ul aria-label="Notas olfativas destacadas" className="flex h-8 min-w-0 flex-wrap content-start gap-x-1 gap-y-2 overflow-clip">
    {notes.map(({ label, asset }) => <li key={label} className={`${styles.note} inline-flex h-7 shrink-0 items-center gap-0.5 whitespace-nowrap rounded-full border border-[var(--boutique-border,#e2d6c6)] px-1 text-[0.6875rem] font-medium text-[var(--boutique-olive,#444f25)]`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/perfume-notes/${asset}.webp`} alt="" width={24} height={24} decoding="async" className="size-3.5 shrink-0 rounded-md object-contain mix-blend-multiply" />
      <span className="[overflow-wrap:anywhere]">{label}</span>
    </li>)}
  </ul>;
}
