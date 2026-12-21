"use server";

import { revalidateAfterWrite } from "@/lib/catalog/public-catalog-revalidation";
import { redirect } from "next/navigation";

import { requireAdminActionSession } from "@/lib/admin-session";
import {
  cancelPurchaseDraft,
  confirmPurchase,
  createPurchaseProduct,
  savePurchaseDraft,
} from "@/services/purchases";
import type { PurchaseProduct } from "@/services/purchases";
import { createOrReuseSupplier, type Supplier } from "@/services/suppliers";

export type CreatePurchaseProductActionResult = {
  status: "idle" | "created" | "existing" | "error";
  message: string;
  product?: PurchaseProduct;
};

export type CreatePurchaseSupplierActionResult = {
  status: "created" | "existing" | "error";
  message: string;
  supplier?: Pick<Supplier, "id" | "name" | "is_active">;
};

export type SavePurchaseDraftActionState = {
  status: "idle" | "error";
  message: string;
};

export type ConfirmPurchaseActionState = {
  status: "idle" | "success" | "error";
  message: string;
  /** Confirm only: it was already confirmed, nothing was added twice. */
  already?: boolean;
};

function readPurchaseLines(formData: FormData) {
  const productIds = formData.getAll("productId").map(String);
  const quantities = formData.getAll("quantity").map(String);
  const unitCosts = formData.getAll("unitPurchaseCost").map(String);

  if (
    productIds.length !== quantities.length ||
    productIds.length !== unitCosts.length
  ) {
    throw new Error("Las lineas de la compra estan incompletas.");
  }

  return productIds.map((productId, index) => ({
    productId,
    quantity: Number(quantities[index]),
    unitPurchaseCost: unitCosts[index],
  }));
}

export async function createSupplierAction(input: { name: string; notes: string }): Promise<CreatePurchaseSupplierActionResult> {
  await requireAdminActionSession();

  try {
    const result = await createOrReuseSupplier({ name: input.name, notes: input.notes });
    const { id, name, is_active } = result.supplier;

    revalidateAfterWrite("proveedor", ["/admin/compras/nueva", "/admin/proveedores"]);

    return {
      status: result.created ? "created" : "existing",
      message: result.created
        ? "Proveedor creado y elegido."
        : is_active
          ? "Ese proveedor ya existía y se reutilizó: quedó elegido."
          : "Ese proveedor ya existe y está inactivo. Activalo en Proveedores para comprarle.",
      supplier: { id, name, is_active },
    };
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "No se pudo crear el proveedor.",
    };
  }
}

export async function createPurchaseProductAction(input: {
  name: string;
  categoryId: string;
  sku?: string;
  purchaseId?: string;
}): Promise<CreatePurchaseProductActionResult> {
  await requireAdminActionSession();

  try {
    const result = await createPurchaseProduct(input);

    revalidateAfterWrite("producto de compra", ["/admin/productos", "/admin/consulta", "/admin/compras/nueva", ...(input.purchaseId ? [`/admin/compras/${input.purchaseId}/editar`] : [])]);

    return {
      status: result.created ? "created" : "existing",
      message: result.created
        ? "Producto creado como borrador y agregado a la compra. Completa su ficha antes de publicarlo."
        : "Ya existe un producto con ese nombre. Podés agregarlo a la compra.",
      product: result.product,
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "No se pudo crear el producto.",
    };
  }
}

export async function savePurchaseDraftAction(
  _previousState: SavePurchaseDraftActionState,
  formData: FormData,
): Promise<SavePurchaseDraftActionState> {
  const user = await requireAdminActionSession();
  const purchaseId = String(formData.get("purchaseId") ?? "").trim();
  let savedId: string;

  // Server refusals (a product archived meanwhile, an inactive supplier) come back to the same window, keeping what was loaded.
  try {
    savedId = await savePurchaseDraft({
      purchaseId: purchaseId || undefined,
      supplierId: String(formData.get("supplierId") ?? ""),
      purchaseDate: String(formData.get("purchaseDate") ?? ""),
      shippingCost: String(formData.get("shippingCost") ?? "0"),
      notes: String(formData.get("notes") ?? ""),
      createdBy: user.id,
      lines: readPurchaseLines(formData),
    });
  } catch (error) {
    return {
      status: "error",
      message: error instanceof Error ? error.message : "No se pudo guardar el borrador.",
    };
  }

  revalidateAfterWrite("compra", ["/admin/compras", `/admin/compras/${savedId}`]);
  redirect(`/admin/compras/${savedId}?aviso=guardado`);
}

export async function cancelPurchaseDraftAction(
  _previousState: ConfirmPurchaseActionState,
  formData: FormData,
): Promise<ConfirmPurchaseActionState> {
  await requireAdminActionSession();
  const purchaseId = String(formData.get("purchaseId") ?? "").trim();

  if (!purchaseId) {
    return { status: "error", message: "Falta el identificador de la compra." };
  }

  try {
    await cancelPurchaseDraft(purchaseId);
  } catch (error) {
    return { status: "error", message: error instanceof Error ? error.message : "No se pudo cancelar el borrador." };
  }
  revalidateAfterWrite("compra", ["/admin/compras", `/admin/compras/${purchaseId}`]);
  redirect(`/admin/compras/${purchaseId}`);
}

export async function confirmPurchaseAction(
  _previousState: ConfirmPurchaseActionState,
  formData: FormData,
): Promise<ConfirmPurchaseActionState> {
  try {
    const user = await requireAdminActionSession();
    const purchaseId = String(formData.get("purchaseId") ?? "").trim();

    if (!purchaseId) {
      throw new Error("Falta el ID de la compra.");
    }

    const result = await confirmPurchase(purchaseId, user.id);

    // Confirming a purchase adds stock: the cart's cached stock check must not wait for its TTL.
    revalidateAfterWrite("confirmación de compra", ["/admin/compras", `/admin/compras/${purchaseId}`, "/admin/productos", "/admin/consulta"], { publicCatalog: true });

    return {
      status: "success",
      already: result.status === "already_confirmed",
      message:
        result.status === "already_confirmed"
          ? "La compra ya estaba confirmada; no se duplicaron stock ni movimientos."
          : "Compra confirmada. El stock y los costos vigentes fueron actualizados.",
    };
  } catch (error) {
    return {
      status: "error",
      message:
        error instanceof Error
          ? error.message
          : "No se pudo confirmar la compra.",
    };
  }
}
