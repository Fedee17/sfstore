"use client";

import { useEffect } from "react";
import { christmasPhase } from "@/lib/seasonal/christmas";
import { newYearPhase } from "@/lib/seasonal/new-year";

/** A product that does not exist is rendered whole in the browser, where the season scripts of the layout do not run:
 * this marks <html> the same way, so that page and the ones visited after it keep the season look. */
export function SeasonMark() {
  useEffect(() => {
    const { dataset } = document.documentElement;
    if (dataset.season) return;
    const now = new Date(), christmas = christmasPhase(now), newYear = newYearPhase(now);
    if (christmas) { dataset.season = "navidad"; dataset.xmasPhase = christmas; }
    else if (newYear) { dataset.season = "anio-nuevo"; dataset.nyPhase = newYear; }
  }, []);
  return null;
}
