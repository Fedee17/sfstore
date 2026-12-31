import "server-only";
import { authorizeCheckoutBuyer } from "@/services/checkout-server";
import { isUuid } from "@/lib/checkout/contract";
import { getSupabaseAdminClient } from "@/lib/supabase/server";
import { getReceiptComboOffer } from "@/services/checkout-combo-offer";
import type { CheckoutShipment } from "@/lib/checkout/shipment";

export async function getBuyerCheckoutReceipt(orderId: string) {
  if (!isUuid(orderId)) return null;
  try {
    const buyerId = await authorizeCheckoutBuyer();
    if (!buyerId) return null;
    const client = getSupabaseAdminClient();
    const { data, error } = await client.from("checkout_operations")
      .select("result, state, expires_at").eq("order_id",orderId).eq("buyer_id",buyerId).maybeSingle();
    if (error || !data) return null;
    const { data: payment, error: paymentError } = await client.from("orders").select("payment_status,shipping_method,shipping_carrier,shipping_address,shipping_city,shipping_province,shipping_postal_code,shipping_cost,customers(full_name)").eq("id",orderId).maybeSingle();
    if (paymentError) return null;
    // The paid receipt thanks the buyer by the first word of the name typed at checkout.
    const customer = Array.isArray(payment?.customers) ? payment.customers[0] : payment?.customers;
    const first_name = String((customer as { full_name?: string } | null | undefined)?.full_name ?? "").trim().split(/\s+/)[0] || null;
    const report = await client.from("checkout_payment_reports").select("status,reported_at,operation_key,rejection_reason").eq("order_id",orderId).eq("buyer_id",buyerId).maybeSingle();
    if(report.error) return null;
    const lines=await client.from("order_items").select("id,product_id,product_slug,product_name,quantity,unit_price,subtotal,sku_snapshot,variant_options_snapshot,combo_group:combo_price_snapshot->>groupKey").eq("order_id",orderId).order("id");
    if(lines.error)return null;
    // Paid orders: «Seguí tu envío» (payment date and the shipment the store records) and the «Combinalo con» offer.
    const paid = payment?.payment_status === "paid" && data.state === "confirmed";
    let shipment: CheckoutShipment | null = null, paid_at: string | null = null;
    if (paid) {
      const [shipping, payments] = await Promise.all([
        client.from("checkout_order_shipments").select("tracking_code,dispatched_at,delivered_at").eq("order_id",orderId).maybeSingle(),
        client.from("order_payments").select("paid_at,created_at").eq("order_id",orderId).eq("status","approved").order("created_at").limit(1),
      ]);
      if (shipping.error || payments.error) return null;
      shipment = shipping.data;
      paid_at = payments.data?.[0] ? String(payments.data[0].paid_at ?? payments.data[0].created_at) : null;
    }
    const offer = paid ? await getReceiptComboOffer(orderId, buyerId, lines.data ?? []) : null;
    const destination = payment?.shipping_method === "shipping" && payment.shipping_address
      ? { address: `${payment.shipping_address}, ${payment.shipping_city}, ${payment.shipping_province} (${payment.shipping_postal_code})`, cost: Number(payment.shipping_cost ?? 0) } : null;
    return { destination, lines: lines.data ?? [], report: report.data as {status:string;reported_at:string|null;operation_key:string;rejection_reason:string|null}|null, payment_status: String(payment?.payment_status ?? "pending"), shipping_method: payment?.shipping_method === "pickup" ? "pickup" as const : payment?.shipping_method === "shipping" ? "shipping" as const : null, id: orderId, order_number: String(data.result.orderNumber), total: Number(data.result.total), payment_method: (data.result.paymentMethod === "cash" ? "cash" : data.result.paymentMethod === "mercadopago" ? "mercadopago" : "transfer") as "transfer" | "cash" | "mercadopago",
      price_mode: (data.result.priceMode === "financiado" ? "financiado" : "contado") as "contado" | "financiado",
      first_name, shipping_carrier: (payment?.shipping_carrier as string | null | undefined) ?? null, shipment, paid_at, offer, state: String(data.state), expiresAt: String(data.expires_at), expired: Date.parse(String(data.expires_at)) <= Date.now() };
  } catch { return null; }
}
