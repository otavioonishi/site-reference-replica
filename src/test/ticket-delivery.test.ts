import { describe, expect, it } from "vitest";
import {
  buildOrderItems,
  deriveTicketDelivery,
  packOrderSelection,
  parseStoredOrder,
} from "@/lib/ticket-delivery";
import { ticketTotal } from "@/lib/ticket-selection";

const hash = "a".repeat(64);
const orderId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";
const otherOrderId = "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";

describe("Entrega de ingressos", () => {
  it("gera um QR de entrada por ingresso e um voucher com tamanho por abadá", async () => {
    const items = buildOrderItems(
      { "passaporte-vip": 2, "sabado-vip": 1, "loja-combo": 1, "loja-copo": 1 },
      { "passaporte-vip": ["M", "G"], "loja-combo": ["GG"] },
    );
    const delivery = await deriveTicketDelivery(hash, orderId, items);
    const entries = delivery.tickets.filter((ticket) => ticket.kind === "entry");
    const vouchers = delivery.tickets.filter((ticket) => ticket.kind === "abada");
    expect(entries).toHaveLength(3);
    expect(vouchers).toHaveLength(3);
    expect(
      vouchers
        .filter((ticket) => ticket.ticketId === "passaporte-vip")
        .map((ticket) => ticket.abadaSize),
    ).toEqual(["M", "G"]);
    expect(vouchers.find((ticket) => ticket.ticketId === "loja-combo")?.abadaSize).toBe("GG");
    expect(
      delivery.tickets.every((ticket) => /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/.test(ticket.code)),
    ).toBe(true);
    expect(new Set(delivery.tickets.map((ticket) => ticket.code)).size).toBe(6);
    expect(delivery.receiptItems).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ ticketId: "loja-copo", quantity: 1 }),
        expect.objectContaining({ ticketId: "loja-combo:copo", quantity: 1 }),
      ]),
    );
    expect(delivery.receiptItems).toHaveLength(2);
  });

  it("mantém o copo apenas no comprovante, sem QR", async () => {
    const delivery = await deriveTicketDelivery(hash, orderId, buildOrderItems({ "loja-copo": 2 }));
    expect(delivery.tickets).toHaveLength(0);
    expect(delivery.receiptItems).toEqual([
      { ticketId: "loja-copo", name: "Loja", suffix: " - Copo", quantity: 2 },
    ]);
  });

  it("gera códigos determinísticos, diferentes por pedido, capability e tipo", async () => {
    const items = buildOrderItems({ "passaporte-vip": 1 }, { "passaporte-vip": ["M"] });
    const first = await deriveTicketDelivery(hash, orderId, items);
    const same = await deriveTicketDelivery(hash, orderId, items);
    const otherOrder = await deriveTicketDelivery(hash, otherOrderId, items);
    const otherAccess = await deriveTicketDelivery("b".repeat(64), orderId, items);
    expect(same.tickets.map((ticket) => ticket.code)).toEqual(
      first.tickets.map((ticket) => ticket.code),
    );
    expect(otherOrder.tickets[0]?.code).not.toBe(first.tickets[0]?.code);
    expect(otherAccess.tickets[0]?.code).not.toBe(first.tickets[0]?.code);
    expect(first.tickets[0]?.code).not.toBe(first.tickets[1]?.code);
  });

  it("não muda os códigos de entrada já emitidos", async () => {
    const delivery = await deriveTicketDelivery(
      hash,
      orderId,
      buildOrderItems({ "sabado-vip": 1 }),
    );
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`ticket:${hash}:${orderId}:sabado-vip:1`),
    );
    const hex = Array.from(new Uint8Array(digest).slice(0, 8), (byte) =>
      byte.toString(16).padStart(2, "0"),
    )
      .join("")
      .toUpperCase();
    expect(delivery.tickets[0]?.code).toBe(
      `${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}`,
    );
  });

  it("lê o pedido com retrato dos itens e tamanhos conferindo valor e quantidades", () => {
    const quantities = { "passaporte-vip": 2, "loja-combo": 1 };
    const items = buildOrderItems(quantities, {
      "passaporte-vip": ["P", "M"],
      "loja-combo": ["G"],
    });
    expect(
      parseStoredOrder(packOrderSelection(quantities, items), ticketTotal(quantities)),
    ).toEqual(items);
  });

  it("rejeita pedido com valor divergente, tamanhos incompletos ou quantidades divergentes", () => {
    const quantities = { "passaporte-vip": 1 };
    const items = buildOrderItems(quantities, { "passaporte-vip": ["M"] });
    expect(() => parseStoredOrder(packOrderSelection(quantities, items), 100)).toThrow(
      /valor pago/,
    );
    const missing = buildOrderItems(quantities, { "passaporte-vip": [] });
    expect(() =>
      parseStoredOrder(packOrderSelection(quantities, missing), ticketTotal(quantities)),
    ).toThrow(/tamanhos/);
    expect(() =>
      parseStoredOrder(
        packOrderSelection({ ...quantities, "passaporte-vip": 2 }, items),
        ticketTotal(quantities),
      ),
    ).toThrow(/seleção/);
  });

  it("aceita pedidos antigos gravados apenas com quantidades", () => {
    expect(parseStoredOrder({ "sabado-vip": 2 }, 15400)).toEqual([
      expect.objectContaining({ ticketId: "sabado-vip", quantity: 2 }),
    ]);
    expect(() => parseStoredOrder({ "sabado-vip": 2 }, 7700)).toThrow(/valor pago/);
  });

  it("ignora quantidades zeradas e desconhecidas", () => {
    expect(buildOrderItems({ falso: 5, "sabado-vip": 0 })).toEqual([]);
  });
});
