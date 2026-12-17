import type { CSSProperties } from "react";

/** Gold stars twinkling over the seasonal ribbons and footer bands (app/temporadas.css), at fixed spots. */
export function SeasonSparks({ count }: { count: number }) {
  return Array.from({ length: count }, (_, index) => (
    <span key={index} aria-hidden="true" className="season-spark" style={{
      insetInlineStart: `${4 + ((index * 37) % 92)}%`,
      insetBlockStart: `${10 + ((index * 53) % 75)}%`,
      animationDelay: `${-((index * 0.43) % 3).toFixed(2)}s`,
      "--spark-size": `${6 + (index % 3) * 3}px`,
    } as CSSProperties}>
      <svg viewBox="0 0 24 24"><path d="M12 0l2.2 9.8L24 12l-9.8 2.2L12 24l-2.2-9.8L0 12l9.8-2.2z" fill="#f3d58a" /></svg>
    </span>
  ));
}
