import {
  cleanSupplierName,
  normalizeSupplierName,
} from "../purchases/supplier.ts";

/** One rule for each: saving checks them, and the supplier window only links what passes them. */
export const SUPPLIER_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const SUPPLIER_WEB_PROTOCOLS = ["http:", "https:"];

export type SupplierFormInput = {
  name: string;
  contactName?: string;
  phone?: string;
  email?: string;
  whatsapp?: string;
  website?: string;
  address?: string;
  notes?: string;
  isActive?: boolean;
};

function optionalText(value: string | undefined) {
  return value?.trim() || null;
}

export function validateSupplierInput(input: SupplierFormInput) {
  const name = cleanSupplierName(input.name);
  const normalizedName = normalizeSupplierName(input.name);
  const email = optionalText(input.email)?.toLowerCase() ?? null;
  const website = optionalText(input.website);

  if (!name || !normalizedName) {
    throw new Error("El nombre del proveedor es requerido.");
  }

  if (email && !SUPPLIER_EMAIL.test(email)) {
    throw new Error("El email del proveedor no es valido.");
  }

  if (website) {
    try {
      const url = new URL(website);
      if (!SUPPLIER_WEB_PROTOCOLS.includes(url.protocol)) {
        throw new Error();
      }
    } catch {
      throw new Error("El sitio web debe ser una URL valida.");
    }
  }

  return {
    name,
    normalized_name: normalizedName,
    contact_name: optionalText(input.contactName),
    phone: optionalText(input.phone),
    email,
    whatsapp: optionalText(input.whatsapp),
    website,
    address: optionalText(input.address),
    notes: optionalText(input.notes),
    ...(input.isActive === undefined ? {} : { is_active: input.isActive }),
  };
}
