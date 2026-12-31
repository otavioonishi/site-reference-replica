import { createServerFn } from "@tanstack/react-start";
import { paymentAccessSchema } from "./payment-selection";
import { publicErrorMessage } from "./public-error";

export const getOrderTickets = createServerFn({ method: "POST" })
  .inputValidator((data) => paymentAccessSchema.parse(data))
  .handler(async ({ data }) => {
    try {
      const { enforceRateLimit } = await import("./rate-limit.server");
      const limited = enforceRateLimit("orderTickets");
      if (!limited.ok) return { ok: false as const, error: limited.error };
      const { getOrderTickets: loadTickets } = await import("./ticket-delivery.server");
      const delivery = await loadTickets(data);
      return { ok: true as const, tickets: delivery.tickets, receiptItems: delivery.receiptItems };
    } catch (error) {
      return {
        ok: false as const,
        error: publicErrorMessage(
          error,
          "Não foi possível carregar os ingressos. Tente novamente.",
        ),
      };
    }
  });
