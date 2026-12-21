import type { CSSProperties, ReactNode } from "react";
import { BANNER_POSITIONS, type BannerPosition } from "@/lib/catalog/home-banners";
import styles from "./banner-scene.module.css";

export type BannerView = "pc" | "cel" | "auto";
export const bannerSceneStyles = styles;

/**
 * A home banner drawn with the store look. «pc» and «cel» force the computer or phone banner; «auto» switches like
 * the store does. Texts are plain by default; the editor passes its own fields and an overlay (the photo button).
 */
export function BannerScene({ view, desktop, mobile, position, alt, title, subtitle, button, overlay }: {
  view: BannerView; desktop: string | null; mobile?: string | null; position: BannerPosition; alt: string;
  title: ReactNode; subtitle: ReactNode; button: ReactNode; overlay?: ReactNode;
}) {
  const phone = mobile || desktop;
  const photo = (src: string, className: string) => (
    // Uploaded banners are served from storage as they are; the store shows them with a plain <img> too.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={alt} className={`${styles.photo} ${className}`} />
  );
  const images = view === "pc" ? (desktop ? photo(desktop, "") : null)
    : view === "cel" ? (phone ? photo(phone, "") : null)
      : mobile && desktop && mobile !== desktop ? <>{photo(desktop, styles.photoPc)}{photo(mobile, styles.photoCel)}</> : desktop ? photo(desktop, "") : null;
  return <div data-storefront-theme="boutique" className={`${styles.canvas} ${view === "pc" ? "" : styles[view]}`}>
    <div className={styles.frame}>
      <div className={styles.scene} style={{ "--banner-position": BANNER_POSITIONS[position] ?? BANNER_POSITIONS["far-right"] } as CSSProperties}>
        <div className={styles.media}>{images ?? <div className={styles.blank} />}</div>
        <div aria-hidden="true" className={styles.shade} />
        <div className={styles.copy}>
          <div className={styles.title}>{title}</div>
          <div className={styles.description}>{subtitle}</div>
          <span className={styles.cta}>{button}</span>
        </div>
        {overlay}
      </div>
    </div>
  </div>;
}
