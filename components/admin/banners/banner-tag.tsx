import { adminUi } from "@/components/admin/admin-ui";
import type { bannerStatusTag } from "@/lib/admin/home-banner-view";

export type BannerTagValue = NonNullable<ReturnType<typeof bannerStatusTag>>;
const tones: Record<BannerTagValue["tone"], string> = { olive: "bg-sf-olive-soft text-sf-deep", warning: "bg-sf-warning-soft text-sf-warning", danger: "bg-sf-danger-soft text-sf-danger" };

/** The tags of a banner, in the list, the panel and the editor. */
export function BannerTags({ list, className = "" }: { list: BannerTagValue[]; className?: string }) {
  return list.length ? <span className={"flex shrink-0 flex-wrap gap-1.5 " + className}>{list.map(tag => <span key={tag.text} className={`${adminUi.tag} ${tones[tag.tone]}`}>{tag.text}</span>)}</span> : null;
}
