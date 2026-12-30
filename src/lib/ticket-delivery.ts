import { allTickets } from "./ticket-selection";

export type IssuedTicket = {
  code: string;
  ticketId: string;
  name: string;
  suffix: string;
  index: number;
};

/** Deriva um código único e imprevisível por unidade comprada a partir da capability do pedido. */
export async function deriveTicketCodes(
  accessHash: string,
  orderId: string,
  quantities: Record<string, number>,
): Promise<IssuedTicket[]> {
  const issued: IssuedTicket[] = [];
  for (const ticket of allTickets) {
    const count = Math.max(0, Math.floor(quantities[ticket.id] ?? 0));
    for (let index = 1; index <= count; index++) {
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(`ticket:${accessHash}:${orderId}:${ticket.id}:${index}`),
      );
      const hex = Array.from(new Uint8Array(digest).slice(0, 8), byte => byte.toString(16).padStart(2, "0"))
        .join("")
        .toUpperCase();
      issued.push({
        code: `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`,
        ticketId: ticket.id,
        name: ticket.name,
        suffix: ticket.suffix,
        index,
      });
    }
  }
  return issued;
}
