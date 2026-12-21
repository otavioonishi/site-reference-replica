import { createServerFn } from "@tanstack/react-start";
import { paymentAccessSchema, paymentSelectionSchema } from "./payment-selection";

export const createTicketPayment = createServerFn({ method: "POST" })
  .inputValidator(data => paymentSelectionSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { createPayment } = await import("./abacatepay.server");
      return { ok: true as const, payment: await createPayment(data) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error && !error.message.includes("[") ? error.message : "Não foi possível preparar o pagamento. Tente novamente." };
    }
  });

export const checkTicketPayment = createServerFn({ method: "POST" })
  .inputValidator(data => paymentAccessSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { checkPayment } = await import("./abacatepay.server");
      return { ok: true as const, payment: await checkPayment(data) };
    } catch {
      return { ok: false as const, error: "Não foi possível verificar este pedido. Tente novamente." };
    }
  });