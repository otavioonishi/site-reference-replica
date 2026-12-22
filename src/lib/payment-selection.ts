import { z } from "zod";
import { allTickets, ticketTotal } from "./ticket-selection";

export const paymentAccessSchema = z.object({ orderId: z.uuid(), accessToken: z.uuid() });
export const paymentSelectionSchema = paymentAccessSchema.extend({
  quantities: z.record(z.string(), z.number().int().nonnegative()).superRefine((values, ctx) => {
    const ids = new Set(allTickets.map(ticket => ticket.id));
    for (const id of Object.keys(values)) {
      if (!ids.has(id)) ctx.addIssue({ code: "custom", message: "Ingresso inválido", path: [id] });
    }
    const total = ticketTotal(values);
    if (!Number.isSafeInteger(total) || total <= 0 || total > 2147483647) {
      ctx.addIssue({ code: "custom", message: "Selecione ingressos válidos" });
    }
  }),
});
export type PaymentSelection = z.infer<typeof paymentSelectionSchema>;
export type PaymentAccess = z.infer<typeof paymentAccessSchema>;

export function paymentItems(quantities: Record<string, number>) {
  return allTickets.filter(ticket => (quantities[ticket.id] ?? 0) > 0).map(ticket => ({
    ticket,
    quantity: quantities[ticket.id] ?? 0,
    unitPrice: ticket.price + ticket.fee,
    externalId: `gorila-2027-${ticket.id}-${ticket.price + ticket.fee}`,
  }));
}

export function paymentInstallments(quantities: Record<string, number>) {
  return Math.max(1, Math.min(12, Math.floor(ticketTotal(quantities) / 1000), ...paymentItems(quantities).map(item => item.ticket.installments ?? 12)));
}

export function verifiedPayment(payment: { status: string; amount: number; paidAmount: number | null; devMode: boolean }, total: number) {
  return payment.devMode && payment.status === "PAID" && payment.amount === total && payment.paidAmount === total;
}

export function verifiedTransparentPayment(payment: { status: string; amount: number; devMode: boolean }, total: number) {
  return payment.devMode && payment.status === "PAID" && payment.amount === total;
}

export function safePaymentUrl(value: string) {
  const url = new URL(value);
  if (url.protocol !== "https:" || url.hostname !== "app.abacatepay.com" || !url.pathname.startsWith("/pay/") || url.username || url.password) throw new Error("Endereço de pagamento inválido");
  return url.href;
}