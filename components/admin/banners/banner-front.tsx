"use client";

import Link from "next/link";
import { useState } from "react";
import { adminUi } from "@/components/admin/admin-ui";
import { BannerScene } from "@/components/admin/banners/banner-scene";
import { bannerChangeDates, bannerDay, frontGap } from "@/lib/admin/home-banner-view";
import { visibleBanners, type HomeBannerRow } from "@/lib/catalog/home-banners";

const count = (value: number) => `${value} ${value === 1 ? "banner" : "banners"}`;

/** The front as the store shows it, today or on any future date where it changes; one dot per banner, in its real order. */
export function BannerFront({ rows, now }: { rows: HomeBannerRow[]; now: string }) {
  const today = new Date(now);
  const dates = bannerChangeDates(rows, today);
  const [at, setAt] = useState<string | null>(null);
  const [picked, setPicked] = useState(0);
  const moment = at && dates.includes(at) ? at : null;
  const front = visibleBanners(rows, moment ? new Date(moment) : today);
  const index = Math.min(picked, Math.max(0, front.length - 1)), banner = front[index];
  const gap = frontGap(rows, today);

  return <section aria-labelledby="banners-front">
    <div className="mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 id="banners-front" aria-live="polite" className={adminUi.subtitle}>
        {moment ? `Desde ${bannerDay(moment, today)}: ${count(front.length)}` : front.length ? `Hoy en la portada: ${count(front.length)}` : "Hoy en la portada"}
      </h2>
      {dates.length ? <div role="group" aria-label="Ver la portada en otra fecha" className="flex flex-wrap gap-2">
        {[null, ...dates].map(date => <button key={date ?? "hoy"} type="button" aria-pressed={date === moment} onClick={() => { setAt(date); setPicked(0); }} className={adminUi.chip}>
          {date ? bannerDay(date, today) : "Hoy"}
        </button>)}
      </div> : null}
    </div>
    {gap ? <p className={adminUi.note + " mt-3"}>{gap.kind === "now" ? "Ahora no hay banners visibles: la portada se muestra sin banner." : `Desde ${bannerDay(gap.at, today)} la portada queda sin banner.`}</p> : null}
    {banner ? <div className="mt-4">
      <BannerScene view="auto" desktop={banner.image_desktop_url} mobile={banner.image_mobile_url} position={banner.desktop_position} alt={banner.image_alt}
        title={banner.title} subtitle={banner.subtitle} button={banner.cta_label} />
      <div className="mt-1 flex items-center justify-between gap-3">
        <div className="-ml-2.5 flex">{front.length > 1 ? front.map((item, position) =>
          <button key={item.id} type="button" aria-label={`Ver banner ${position + 1}: ${item.title}`} aria-current={position === index ? "true" : undefined} onClick={() => setPicked(position)}
            className="grid size-11 place-items-center rounded-xl focus-visible:outline-2 focus-visible:outline-sf-olive">
            <span aria-hidden="true" className={"h-2.5 rounded-full transition-all motion-reduce:transition-none " + (position === index ? "w-8 bg-sf-olive" : "w-2.5 bg-sf-border")} />
          </button>) : null}</div>
        <Link href={`/admin/configuracion/banners/${banner.id}`} className={adminUi.link}>Editar este banner</Link>
      </div>
    </div> : moment ? <p className={adminUi.empty + " mt-4"}>Ese día la portada se muestra sin banner.</p> : null}
  </section>;
}
