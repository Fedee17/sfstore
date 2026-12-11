import styles from "./product-card.module.css";

/** Characteristic chips of the Mates-section cards, one line: only the chips that fit are shown, like the perfume notes. */
export function MateFeatureChips({ features }: { features: readonly string[] }) {
  return <ul aria-label="Características" className="flex h-8 min-w-0 flex-wrap content-start gap-x-1 gap-y-2 overflow-clip">
    {features.map(feature => <li key={feature} className={`${styles.feature} inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full px-2.5 text-[0.6875rem] font-semibold`}>{feature}</li>)}
  </ul>;
}
