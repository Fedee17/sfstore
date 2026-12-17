import type { CSSProperties } from "react";

/** One burst: rays from the center and a ring of sparks (mockup approved 17/12). */
function burstPaths(ray: string, tip: string) {
  return Array.from({ length: 16 }, (_, k) => {
    const angle = (k * Math.PI) / 8, inner = 10, outer = k % 2 ? 34 : 42;
    const point = (radius: number) => [(Math.cos(angle) * radius).toFixed(1), (Math.sin(angle) * radius).toFixed(1)];
    const [x1, y1] = point(inner), [x2, y2] = point(outer), [cx, cy] = point(outer + 5);
    return <g key={k}><path d={`M${x1} ${y1}L${x2} ${y2}`} stroke={k % 2 ? tip : ray} strokeWidth={2} /><circle cx={cx} cy={cy} r={1.8} fill={ray} /></g>;
  });
}

// [left %, top %, size px, ray color, tip color]; the «wide» ones stay off phones.
const bursts = [
  [8, 30, 90, "#d4a64a", "#f3e2b8"], [16, 66, 60, "#c9ccd6", "#ffffff"], [80, 28, 100, "#f3e2b8", "#d4a64a"],
  [92, 64, 64, "#e8c873", "#c9ccd6"], [72, 40, 48, "#c9ccd6", "#d4a64a"],
] as const;

/** Gold and silver fireworks of the New Year footer band (app/anio-nuevo.css), at fixed spots. */
export function NewYearFireworks() {
  return bursts.map(([left, top, size, ray, tip], index) => (
    <svg key={index} aria-hidden="true" viewBox="-50 -50 100 100" fill="none" strokeLinecap="round"
      className={index === 1 || index === 4 ? "ny-firework ny-firework-wide" : "ny-firework"}
      style={{ insetInlineStart: `${left}%`, insetBlockStart: `${top}%`, inlineSize: size, blockSize: size, margin: `${-size / 2}px 0 0 ${-size / 2}px`, animationDelay: `${-index * 0.72}s` } as CSSProperties}>
      {burstPaths(ray, tip)}
    </svg>
  ));
}
