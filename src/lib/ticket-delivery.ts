import { z } from "zod";
import { ABADA_SIZES, allTickets, type AbadaSize } from "./ticket-selection";

export type OrderItemSnapshot = {
  ticketId: string;
  name: string;
  suffix: string;
  price: number;
  fee: number;
  abada: boolean;
  copo: boolean;
  quantity: number;
  abadaSizes?: AbadaSize[] | undefined;
};

export type IssuedTicket = {
  code: string;
  ticketId: string;
  kind: "entry" | "abada";
  name: string;
  suffix: string;
  index: number;
  abadaSize?: AbadaSize;
};

export type ReceiptItem = {
  ticketId: string;
  name: string;
  suffix: string;
  quantity: number;
};

export type TicketDelivery = {
  tickets: IssuedTicket[];
  receiptItems: ReceiptItem[];
};

const abadaSizeSchema = z.enum(ABADA_SIZES);

const orderItemSnapshotSchema = z.object({
  ticketId: z.string().min(1),
  name: z.string().min(1),
  suffix: z.string(),
  price: z.number().int().nonnegative(),
  fee: z.number().int().nonnegative(),
  abada: z.boolean(),
  copo: z.boolean(),
  quantity: z.number().int().positive(),
  abadaSizes: z.array(abadaSizeSchema).max(200).optional(),
});

const storedOrderSelectionSchema = z.object({
  version: z.literal(2),
  quantities: z.record(z.string(), z.number().int().nonnegative()),
  items: z.array(orderItemSnapshotSchema).max(200),
});

/** Retrato do pedido: guarda nomes, preços e tamanhos escolhidos para a entrega não depender do catálogo atual. */
export function buildOrderItems(
  quantities: Record<string, number>,
  abadaSizes: Record<string, readonly AbadaSize[]> = {},
): OrderItemSnapshot[] {
  const items: OrderItemSnapshot[] = [];
  for (const ticket of allTickets) {
    const quantity = Math.max(0, Math.floor(quantities[ticket.id] ?? 0));
    if (quantity === 0) continue;
    const sizes = abadaSizes[ticket.id];
    items.push({
      ticketId: ticket.id,
      name: ticket.name,
      suffix: ticket.suffix,
      price: ticket.price,
      fee: ticket.fee,
      abada: ticket.abada,
      copo: Boolean(ticket.copo),
      quantity,
      ...(ticket.abada && sizes ? { abadaSizes: [...sizes].slice(0, quantity) } : {}),
    });
  }
  return items;
}

export function packOrderSelection(quantities: Record<string, number>, items: OrderItemSnapshot[]) {
  return { version: 2 as const, quantities, items };
}

function validateItems(items: OrderItemSnapshot[], totalCents: number, requireSizes: boolean) {
  const total = items.reduce((sum, item) => sum + (item.price + item.fee) * item.quantity, 0);
  if (!Number.isSafeInteger(total) || total !== totalCents) {
    throw new Error("Os ingressos deste pedido não conferem com o valor pago.");
  }
  for (const item of items) {
    if (item.abada) {
      if (requireSizes && item.abadaSizes?.length !== item.quantity) {
        throw new Error("Os tamanhos de abadá deste pedido estão incompletos.");
      }
      if (item.abadaSizes && item.abadaSizes.length !== item.quantity) {
        throw new Error("Os tamanhos de abadá deste pedido estão incompletos.");
      }
    } else if (item.abadaSizes?.length) {
      throw new Error("Os itens deste pedido estão inconsistentes.");
    }
  }
  return items;
}

/** Lê o pedido gravado (formato atual com retrato dos itens ou o formato antigo só com quantidades). */
export function parseStoredOrder(raw: unknown, totalCents: number): OrderItemSnapshot[] {
  if (raw && typeof raw === "object" && !Array.isArray(raw) && "items" in raw && "version" in raw) {
    const parsed = storedOrderSelectionSchema.safeParse(raw);
    if (!parsed.success) throw new Error("Os itens deste pedido estão inválidos.");
    const items = validateItems(parsed.data.items, totalCents, true);
    for (const [ticketId, quantity] of Object.entries(parsed.data.quantities)) {
      const item = items.find((candidate) => candidate.ticketId === ticketId);
      if (Math.max(0, Math.floor(quantity)) !== (item?.quantity ?? 0)) {
        throw new Error("Os itens deste pedido não conferem com a seleção.");
      }
    }
    for (const item of items) {
      if (parsed.data.quantities[item.ticketId] !== item.quantity) {
        throw new Error("Os itens deste pedido não conferem com a seleção.");
      }
    }
    return items;
  }
  const legacy = z.record(z.string(), z.number().int().nonnegative()).safeParse(raw);
  if (!legacy.success) throw new Error("Os itens deste pedido estão inválidos.");
  return validateItems(buildOrderItems(legacy.data), totalCents, false);
}

async function ticketCode(domain: string, ...parts: (string | number)[]) {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode([domain, ...parts].join(":")),
  );
  const hex = Array.from(new Uint8Array(digest).slice(0, 8), (byte) =>
    byte.toString(16).padStart(2, "0"),
  )
    .join("")
    .toUpperCase();
  return `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`;
}

/**
 * Gera a entrega a partir do retrato do pedido: um QR de entrada por ingresso,
 * um voucher com tamanho por abadá e os itens sem QR (copo) no comprovante.
 */
export async function deriveTicketDelivery(
  accessHash: string,
  orderId: string,
  items: OrderItemSnapshot[],
): Promise<TicketDelivery> {
  const tickets: IssuedTicket[] = [];
  const receiptItems: ReceiptItem[] = [];
  for (const item of items) {
    const quantity = Math.max(0, Math.floor(item.quantity));
    if (quantity === 0) continue;
    const isStore = item.ticketId.startsWith("loja-");
    if (!isStore) {
      for (let index = 1; index <= quantity; index++) {
        tickets.push({
          code: await ticketCode("ticket", accessHash, orderId, item.ticketId, index),
          ticketId: item.ticketId,
          kind: "entry",
          name: item.name,
          suffix: item.suffix,
          index,
        });
      }
    }
    if (item.abada) {
      for (let index = 1; index <= quantity; index++) {
        const abadaSize = item.abadaSizes?.[index - 1];
        tickets.push({
          code: await ticketCode("abada", accessHash, orderId, item.ticketId, index),
          ticketId: item.ticketId,
          kind: "abada",
          name: item.name,
          suffix: item.suffix,
          index,
          ...(abadaSize ? { abadaSize } : {}),
        });
      }
    }
    if (isStore && !item.abada) {
      receiptItems.push({
        ticketId: item.ticketId,
        name: item.name,
        suffix: item.suffix,
        quantity,
      });
    }
    if (item.copo && item.abada) {
      receiptItems.push({
        ticketId: `${item.ticketId}:copo`,
        name: "Loja",
        suffix: " - Copo (incluído no combo)",
        quantity,
      });
    }
  }
  return { tickets, receiptItems };
}
