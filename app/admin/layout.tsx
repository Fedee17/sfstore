export const dynamic = "force-dynamic";

// The admin is designed in light colors only (owner request 02/12/2026: unreadable with the device in dark mode).
// The marker keeps the light palette and native controls on every admin page; see app/globals.css.
export default function AdminLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <div data-admin-theme="light" className="contents">{children}</div>;
}
