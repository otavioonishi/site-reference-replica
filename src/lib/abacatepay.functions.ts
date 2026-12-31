import { createServerFn } from "@tanstack/react-start";
import { paymentAccessSchema, paymentSelectionSchema } from "./payment-selection";
import { publicErrorMessage } from "./public-error";

export const createTicketPayment = createServerFn({ method: "POST" })
  .inputValidator((data) => paymentSelectionSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { enforceRateLimit } = await import("./rate-limit.server");
      const limited = enforceRateLimit("createPayment");
      if (!limited.ok) return { ok: false as const, error: limited.error };
      const { createPayment } = await import("./abacatepay.server");
      return { ok: true as const, payment: await createPayment(data) };
    } catch (error) {
      return {
        ok: false as const,
        error: publicErrorMessage(error, "Não foi possível preparar o pagamento. Tente novamente."),
      };
    }
  });

export const checkTicketPayment = createServerFn({ method: "POST" })
  .inputValidator((data) => paymentAccessSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { enforceRateLimit } = await import("./rate-limit.server");
      const limited = enforceRateLimit("checkPayment");
      if (!limited.ok) return { ok: false as const, error: limited.error };
      const { checkPayment } = await import("./abacatepay.server");
      return { ok: true as const, payment: await checkPayment(data) };
    } catch (error) {
      return {
        ok: false as const,
        error: publicErrorMessage(
          error,
          "Não foi possível verificar este pedido. Tente novamente.",
        ),
      };
    }
  });
