import { createServerFn } from "@tanstack/react-start";
import { paymentAccessSchema } from "./payment-selection";

export const getOrderTickets = createServerFn({ method: "POST" })
  .inputValidator(data => paymentAccessSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { getOrderTickets: loadTickets } = await import("./ticket-delivery.server");
      return { ok: true as const, tickets: await loadTickets(data) };
    } catch (error) {
      return {
        ok: false as const,
        error: error instanceof Error && !error.message.includes("[")
          ? error.message
          : "Não foi possível carregar os ingressos. Tente novamente.",
      };
    }
  });
