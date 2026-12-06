export function SupplierBadge({ active }: { active: boolean }) {
  return <span className={"rounded-full px-2.5 py-0.5 text-xs font-semibold " + (active ? "bg-sf-olive-soft text-sf-deep" : "bg-sf-canvas text-sf-muted ring-1 ring-sf-border")}>{active ? "Activo" : "Inactivo"}</span>;
}
