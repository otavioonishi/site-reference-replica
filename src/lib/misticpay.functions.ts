import { createServerFn } from "@tanstack/react-start";
import { misticPaymentSelectionSchema, paymentAccessSchema } from "./payment-selection";

export const createMisticPayment = createServerFn({ method: "POST" })
  .inputValidator(data => misticPaymentSelectionSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { createPayment } = await import("./misticpay.server");
      return { ok: true as const, payment: await createPayment(data) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error && !error.message.includes("[") ? error.message : "Não foi possível preparar o pagamento. Tente novamente." };
    }
  });

export const checkMisticPayment = createServerFn({ method: "POST" })
  .inputValidator(data => paymentAccessSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { checkPayment } = await import("./misticpay.server");
      return { ok: true as const, payment: await checkPayment(data) };
    } catch (error) {
      return { ok: false as const, error: error instanceof Error && !error.message.includes("[") ? error.message : "Não foi possível verificar este pedido. Tente novamente." };
    }
  });
