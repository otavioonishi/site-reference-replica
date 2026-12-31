import { z } from "zod";
import { ABADA_SIZES, allTickets, MAX_QUANTITY_PER_TICKET, ticketTotal } from "./ticket-selection";

export const paymentAccessSchema = z.object({ orderId: z.uuid(), accessToken: z.uuid() }).strict();

export const paymentSelectionSchema = paymentAccessSchema
  .extend({
    quantities: z.record(z.string(), z.number().int().nonnegative()),
    abadaSizes: z
      .record(z.string(), z.array(z.enum(ABADA_SIZES)).max(MAX_QUANTITY_PER_TICKET))
      .optional()
      .default({}),
  })
  .superRefine((values, ctx) => {
    const ids = new Set(allTickets.map((ticket) => ticket.id));
    for (const [id, quantity] of Object.entries(values.quantities)) {
      if (!ids.has(id)) {
        ctx.addIssue({ code: "custom", message: "Ingresso inválido", path: [id] });
      } else if (quantity > MAX_QUANTITY_PER_TICKET) {
        ctx.addIssue({
          code: "custom",
          message: `Quantidade máxima de ${MAX_QUANTITY_PER_TICKET} por ingresso`,
          path: ["quantities", id],
        });
      }
    }
    const total = ticketTotal(values.quantities);
    if (!Number.isSafeInteger(total) || total <= 0 || total > 2147483647) {
      ctx.addIssue({ code: "custom", message: "Selecione ingressos válidos" });
    }
    const abadaTickets = allTickets.filter((ticket) => ticket.abada);
    for (const id of Object.keys(values.abadaSizes)) {
      if (!abadaTickets.some((ticket) => ticket.id === id)) {
        ctx.addIssue({
          code: "custom",
          message: "Tamanho de abadá inválido",
          path: ["abadaSizes", id],
        });
      }
    }
    for (const ticket of abadaTickets) {
      const quantity = Math.max(0, Math.floor(values.quantities[ticket.id] ?? 0));
      const sizes = values.abadaSizes[ticket.id] ?? [];
      if (sizes.length !== quantity) {
        ctx.addIssue({
          code: "custom",
          message:
            quantity > 0
              ? `Escolha o tamanho de cada abadá (${ticket.name}${ticket.suffix})`
              : "Tamanho de abadá inválido",
          path: ["abadaSizes", ticket.id],
        });
      }
    }
  });

export type PaymentSelection = z.infer<typeof paymentSelectionSchema>;
export type PaymentAccess = z.infer<typeof paymentAccessSchema>;

export function isValidCpf(value: string) {
  if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  for (const digits of [9, 10]) {
    let sum = 0;
    for (let index = 0; index < digits; index++) sum += Number(value[index]) * (digits + 1 - index);
    const remainder = (sum * 10) % 11;
    if ((remainder === 10 ? 0 : remainder) !== Number(value[digits])) return false;
  }
  return true;
}

export const payerSchema = z.object({
  payerName: z.string().trim().min(3, "Informe o nome completo do pagador").max(120),
  payerDocument: z
    .string()
    .transform((value) => value.replace(/\D/g, ""))
    .refine(isValidCpf, "Informe um CPF válido"),
});

export const misticPaymentSelectionSchema = paymentSelectionSchema.extend(payerSchema.shape);
export type MisticPaymentSelection = z.infer<typeof misticPaymentSelectionSchema>;

export function misticAmountCents(reais: number) {
  return Math.round(reais * 100);
}

/** A consulta pode devolver o ID interno da MisticPay ou o transactionId que enviamos na criação. */
export function matchesMisticTransaction(
  returnedTransactionId: string,
  providerId: string | null | undefined,
  orderId: string,
) {
  return (
    returnedTransactionId === orderId ||
    (Boolean(providerId) && returnedTransactionId === providerId)
  );
}

const FAILED_MISTIC_STATES = new Set([
  "FALHA",
  "CANCELADO",
  "CANCELADA",
  "EXPIRADO",
  "EXPIRADA",
  "EXPIRED",
  "VENCIDO",
  "VENCIDA",
  "DEVOLVIDO",
  "DEVOLVIDO_PARCIAL",
]);

export function normalizeMisticState(state: string) {
  return state.trim().toUpperCase();
}

export function misticOrderStatus(state: string): "PAID" | "FAILED" | "PENDING" {
  const normalized = normalizeMisticState(state);
  if (normalized === "COMPLETO") return "PAID";
  if (FAILED_MISTIC_STATES.has(normalized)) return "FAILED";
  return "PENDING";
}

export function verifiedMisticPayment(
  payment: { state: string; amountCents: number },
  total: number,
) {
  return normalizeMisticState(payment.state) === "COMPLETO" && payment.amountCents === total;
}

export function misticPaymentStatus(
  state: string,
  amountCents: number,
  total: number,
): { paid: boolean; status: "PAID" | "REVIEW" | "FAILED" | "PENDING" } {
  const normalized = normalizeMisticState(state);
  if (verifiedMisticPayment({ state: normalized, amountCents }, total)) {
    return { paid: true, status: "PAID" };
  }
  if (normalized === "COMPLETO") return { paid: false, status: "REVIEW" };
  return { paid: false, status: misticOrderStatus(normalized) };
}

export type StoredPaymentStatus = "PAID" | "REVIEW" | "FAILED" | "PENDING";

/** Um pedido já pago nunca regride de status (nem perde os ingressos por oscilação do provedor). */
export function nextOrderStatus(
  current: string | null | undefined,
  next: StoredPaymentStatus,
): StoredPaymentStatus | null {
  if (current === "PAID") return null;
  return next;
}

export function paymentItems(quantities: Record<string, number>) {
  return allTickets
    .filter((ticket) => (quantities[ticket.id] ?? 0) > 0)
    .map((ticket) => ({
      ticket,
      quantity: quantities[ticket.id] ?? 0,
      unitPrice: ticket.price + ticket.fee,
      externalId: `gorila-2027-${ticket.id}-${ticket.price + ticket.fee}`,
    }));
}

export function paymentInstallments(quantities: Record<string, number>) {
  return Math.max(
    1,
    Math.min(
      12,
      Math.floor(ticketTotal(quantities) / 1000),
      ...paymentItems(quantities).map((item) => item.ticket.installments ?? 12),
    ),
  );
}

export function verifiedPayment(
  payment: { status: string; amount: number; paidAmount: number | null; devMode: boolean },
  total: number,
) {
  return (
    payment.devMode &&
    payment.status === "PAID" &&
    payment.amount === total &&
    payment.paidAmount === total
  );
}

export function verifiedTransparentPayment(
  payment: { status: string; amount: number; devMode: boolean },
  total: number,
) {
  return payment.devMode && payment.status === "PAID" && payment.amount === total;
}

export function safePaymentUrl(value: string) {
  const url = new URL(value);
  if (
    url.protocol !== "https:" ||
    url.hostname !== "app.abacatepay.com" ||
    !url.pathname.startsWith("/pay/") ||
    url.username ||
    url.password
  )
    throw new Error("Endereço de pagamento inválido");
  return url.href;
}
