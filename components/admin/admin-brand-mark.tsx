// The storefront header's approved circular mark, at admin size. Decorative: the «SFSTORE» text beside it names the link.
export function AdminBrandMark() {
  return (
    <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center overflow-hidden rounded-full ring-1 ring-sf-border">
      <img src="/logo-sfstore-header.webp" alt="" width={40} height={40} className="size-full scale-[1.08] object-cover" />
    </span>
  );
}
