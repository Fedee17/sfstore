import { brand } from "@/lib/brand";
import { formatWebPrice, getWebTransferSubtotal, hasValidWebPrice } from "@/lib/web-transfer-pricing";
import type { Product } from "@/types/product";

type CheckoutWhatsAppItem = { name: string; quantity: number; transferPrice?: number | null };

function formatCurrency(value: number | null | undefined) {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return null;
  }

  return formatWebPrice(value);
}

export function buildWhatsAppUrl(message: string) {
  return `https://wa.me/549${brand.whatsapp}?text=${encodeURIComponent(message)}`;
}

export function buildProductWhatsAppMessage(product: Product) {
  const details=[product.variantOptions?Object.entries(product.variantOptions).map(([key,value])=>`${key}: ${value}`).join(' · '):'',product.sku?`SKU: ${product.sku}`:''].filter(Boolean).join(' · ');
  return [productWhatsAppMessage(product),details?`Variante: ${details}`:null].filter(Boolean).join('\n');
}

function productWhatsAppMessage(product: Product) {
  if (!hasValidWebPrice(product.price)) {
    return `Hola SFSTORE, quiero consultar el precio de ${product.name}. ¿Me lo confirmás?`;
  }
  if (product.kind === "combo") {
    return [`Hola SFSTORE, quiero consultar por ${product.name}.`, "¿Me confirmás la disponibilidad y la compatibilidad de este conector con mi equipo?"].join("\n");
  }
  const transferPrice = formatCurrency(product.transferPrice);
  const listPrice = formatCurrency(product.price);

  if (product.category === "perfumes") {
    if (transferPrice) {
      return [
        `Hola SFSTORE, quiero consultar por ${product.name}.`,
        `Lo vi en la web y me interesa el precio por transferencia de ${transferPrice}.`,
        listPrice ? `Precio lista: ${listPrice}.` : null,
        "¿Me ayudás a saber si va con mis gustos?",
      ]
        .filter(Boolean)
        .join("\n");
    }

    return [
      `Hola SFSTORE, quiero consultar por ${product.name}.`,
      listPrice ? `Lo vi en la web con precio lista de ${listPrice}.` : null,
      "¿Me ayudás a elegir si va con mis gustos?",
    ]
      .filter(Boolean)
      .join("\n");
  }

  if (product.category === "mates") {
    return [
      `Hola SFSTORE, quiero consultar por ${product.name}.`,
      "Lo vi en la web y me interesa para uso personal o regalo.",
      /\b(termo|botella)\b/i.test(product.name)
        ? "¿Me ayudás a combinarlo con mate, yerba o bombilla?"
        : "¿Me ayudás a combinarlo con termo, yerba o bombilla?",
    ].join("\n");
  }

  return [
    `Hola SFSTORE, quiero consultar por ${product.name}.`,
    "Lo vi en la web y quiero saber disponibilidad, precio y opciones para regalar.",
  ].join("\n");
}

export function buildProductWhatsAppUrl(product: Product) {
  return buildWhatsAppUrl(buildProductWhatsAppMessage(product));
}

/** The checkout sends the order by WhatsApp when the buyer pays by bank transfer (owner 10/12/2026) or while Mercado
 *  Pago is unavailable (owner 04/12/2026). Products at the cash price (whole pesos, like the cart), the delivery, the
 *  shipping fee when known, and the buyer's contact data. */
export function buildCheckoutWhatsAppUrl({ reason, items, fullName, phone, email, delivery, shippingFee }: {
  reason: "transferencia" | "mercadopago-no-disponible";
  items: CheckoutWhatsAppItem[];
  fullName: string;
  phone?: string;
  email?: string;
  delivery: { method: "pickup" | "shipping"; address?: string; city?: string; province?: string; postalCode?: string; carrier?: string };
  shippingFee: number | null;
}) {
  const products = getWebTransferSubtotal(items);
  return buildWhatsAppUrl([
    reason === "transferencia" ? "Hola SFSTORE, quiero hacer este pedido y pagarlo por transferencia:"
      : "Hola SFSTORE, quiero hacer este pedido (Mercado Pago no estaba disponible en la web):",
    ...items.map(item => `- ${item.quantity} x ${item.name} - ${formatWebPrice(getWebTransferSubtotal([item]))}`),
    delivery.method === "pickup" ? "Entrega: retiro en el local"
      : `Entrega: envío a ${delivery.address}, ${delivery.city}, ${delivery.province} (${delivery.postalCode}) por ${delivery.carrier}`,
    shippingFee !== null && delivery.method === "shipping" ? `Envío: ${shippingFee === 0 ? "gratis" : formatWebPrice(shippingFee)}` : null,
    `Total de contado: ${formatWebPrice(products + (delivery.method === "shipping" ? shippingFee ?? 0 : 0))}${delivery.method === "shipping" && shippingFee === null ? " más el envío" : ""}`,
    fullName.trim() ? `Nombre: ${fullName.trim()}` : null,
    phone?.trim() ? `Teléfono: ${phone.trim()}` : null,
    email?.trim() ? `Email: ${email.trim()}` : null,
  ].filter(Boolean).join("\n"));
}

/** The buyer confirms the showroom visit by sending it (owner request 30/12/2026). */
export function buildVisitWhatsAppUrl(visit: { label: string; name: string }) {
  return buildWhatsAppUrl(`Hola SFSTORE, reservé un turno para visitar el showroom.\nDía: ${visit.label}\nNombre: ${visit.name}`);
}

export const getWhatsAppLink = buildWhatsAppUrl;
export const getProductWhatsAppLink = buildProductWhatsAppUrl;
