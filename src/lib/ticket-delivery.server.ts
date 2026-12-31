import QRCode from "qrcode";
import { deriveTicketDelivery, parseStoredOrder } from "./ticket-delivery";
import { accessHash } from "./order-access.server";
import type { PaymentAccess } from "./payment-selection";
import { publicError } from "./public-error";

export async function getOrderTickets(data: PaymentAccess) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const order = await supabaseAdmin
    .from("ticket_orders")
    .select("access_hash, quantities, total_cents, status, dev_mode")
    .eq("id", data.orderId)
    .eq("access_hash", hash)
    .maybeSingle();
  if (order.error || !order.data) throw publicError("Pedido não encontrado ou acesso inválido.");
  if (order.data.status !== "PAID" || order.data.dev_mode !== false) {
    throw publicError("Os ingressos são liberados após a confirmação do pagamento.");
  }
  const items = parseStoredOrder(order.data.quantities, order.data.total_cents);
  const delivery = await deriveTicketDelivery(hash, data.orderId, items);
  return {
    tickets: await Promise.all(
      delivery.tickets.map(async (ticket) => ({
        ...ticket,
        qrCode: await QRCode.toDataURL(`BG:${ticket.code}`, {
          margin: 1,
          width: 180,
          errorCorrectionLevel: "M",
        }),
      })),
    ),
    receiptItems: delivery.receiptItems,
  };
}
