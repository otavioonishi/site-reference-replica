import { z } from "zod";
import QRCode from "qrcode";
import { deriveTicketCodes } from "./ticket-delivery";
import { accessHash } from "./order-access.server";
import type { PaymentAccess } from "./payment-selection";

const quantitiesSchema = z.record(z.string(), z.number().int().nonnegative());

export async function getOrderTickets(data: PaymentAccess) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const order = await supabaseAdmin
    .from("ticket_orders")
    .select("access_hash, quantities, status, dev_mode")
    .eq("id", data.orderId)
    .eq("access_hash", hash)
    .maybeSingle();
  if (order.error || !order.data) throw new Error("Pedido não encontrado ou acesso inválido.");
  if (order.data.status !== "PAID" || order.data.dev_mode !== false) {
    throw new Error("Os ingressos são liberados após a confirmação do pagamento.");
  }
  const quantities = quantitiesSchema.parse(order.data.quantities);
  const tickets = await deriveTicketCodes(hash, data.orderId, quantities);
  return Promise.all(tickets.map(async ticket => ({
    ...ticket,
    qrCode: await QRCode.toDataURL(`BG:${ticket.code}`, { margin: 1, width: 180, errorCorrectionLevel: "M" }),
  })));
}
