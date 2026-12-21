import { getWhatsAppUrl } from "../orders/workflow.ts";
import { SUPPLIER_EMAIL, SUPPLIER_WEB_PROTOCOLS } from "./validation.ts";

/**
 * Links built only from saved text that passes a strict check: a number, an email or a web address. When the text
 * cannot become a safe link, the window shows it as text.
 */
export type ContactAction = { label: string; href: string; external?: boolean };

export function telHref(text: string | null | undefined) {
  const cleaned = String(text ?? "").trim().replace(/[\s().-]/g, "");
  return /^\+?\d{6,15}$/.test(cleaned) ? `tel:${cleaned}` : null;
}

export function mailtoHref(text: string | null | undefined) {
  const email = String(text ?? "").trim().toLowerCase();
  if (!SUPPLIER_EMAIL.test(email)) return null;
  return "mailto:" + email.split("@").map(encodeURIComponent).join("@");
}

export function websiteHref(text: string | null | undefined) {
  try {
    const url = new URL(String(text ?? "").trim());
    return SUPPLIER_WEB_PROTOCOLS.includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
}

type ContactInput = { contact_name: string | null; whatsapp: string | null; phone: string | null; email: string | null };

/** How to reach a supplier: the number to read, the buttons, the quickest one for the list and why WhatsApp cannot open. */
export function supplierContact(supplier: ContactInput) {
  const whatsapp = getWhatsAppUrl(supplier.whatsapp);
  const call = telHref(supplier.phone) ?? telHref(supplier.whatsapp);
  const mail = mailtoHref(supplier.email);
  const actions: ContactAction[] = [];
  if (whatsapp) actions.push({ label: "Escribir por WhatsApp", href: whatsapp, external: true });
  if (call) actions.push({ label: "Llamar", href: call });
  if (mail) actions.push({ label: "Email", href: mail });
  const quick = whatsapp ? { label: "WhatsApp", href: whatsapp, external: true } : call ? { label: "Llamar", href: call } : mail ? { label: "Email", href: mail } : null;
  return {
    number: supplier.whatsapp?.trim() || supplier.phone?.trim() || supplier.email?.trim() || null,
    actions,
    quick: quick as ContactAction | null,
    warning: supplier.whatsapp?.trim() && !whatsapp ? "WhatsApp no abre este número: falta el código de área." : null,
  };
}
