// Shared admin look (owner approval 19/12/2026). One place for the pieces every new window repeats.
const focus = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sf-olive";
const button = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold transition-[background-color,border-color,transform] active:scale-[.98] disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none " + focus;

export const adminUi = {
  screen: "mx-auto max-w-[1000px] px-4 pt-5 pb-16 sm:px-8 lg:pt-9",
  title: "text-[1.75rem] leading-tight font-bold tracking-[-.035em] text-balance lg:text-[2.125rem]",
  subtitle: "text-xl font-semibold tracking-tight",
  primary: button + " bg-linear-to-b from-sf-button to-sf-button-deep text-sf-surface hover:to-sf-button",
  secondary: button + " border border-sf-border bg-sf-surface text-sf-heading hover:border-sf-olive/50",
  link: "inline-flex min-h-11 items-center font-semibold text-sf-olive underline decoration-sf-olive/30 underline-offset-4 hover:decoration-sf-olive " + focus,
  field: "min-h-11 w-full min-w-0 rounded-xl border border-sf-border bg-sf-surface px-3 text-base font-normal focus:border-sf-olive " + focus,
  list: "overflow-hidden rounded-[18px] border border-sf-border bg-sf-surface shadow-sf-lift",
  thumb: "grid size-[46px] shrink-0 place-items-center overflow-hidden rounded-[13px] border border-sf-border bg-sf-surface text-sf-bronze lg:size-[52px]",
  tag: "inline-flex shrink-0 items-center rounded-full px-2.5 py-0.5 text-[.8125rem] font-semibold",
  chip: "inline-flex min-h-11 items-center gap-1.5 rounded-full border border-sf-border bg-sf-surface px-4 text-sm font-semibold text-sf-heading transition-colors hover:border-sf-olive/50 aria-pressed:border-sf-olive aria-pressed:bg-sf-olive-soft aria-pressed:text-sf-deep motion-reduce:transition-none " + focus,
  choice: "min-h-[54px] rounded-xl border border-sf-border bg-sf-surface px-3.5 py-2 text-[.9375rem] leading-tight font-semibold text-sf-heading transition-[background-color,border-color,transform] hover:border-sf-olive/50 active:scale-[.98] aria-pressed:border-sf-olive aria-pressed:bg-sf-olive-soft aria-pressed:text-sf-deep motion-reduce:transition-none " + focus,
  choiceSoft: "min-h-[54px] rounded-xl border border-dashed border-sf-border px-3.5 py-2 text-[.9375rem] leading-tight font-semibold text-sf-muted transition-colors hover:border-sf-olive/50 hover:text-sf-heading motion-reduce:transition-none " + focus,
  note: "rounded-2xl bg-sf-warning-soft px-4 py-3 font-medium text-sf-warning",
  empty: "rounded-[18px] border border-sf-border bg-sf-surface px-5 py-9 text-center text-sf-muted",
  panel: "m-0 ml-auto h-dvh max-h-none w-full max-w-[460px] overflow-y-auto bg-sf-canvas p-5 text-sf-heading backdrop:bg-sf-night/40 sm:rounded-l-3xl sm:p-7",
} as const;
