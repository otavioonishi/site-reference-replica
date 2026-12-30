import { describe, expect, it } from "vitest";
import { deriveTicketCodes } from "@/lib/ticket-delivery";

const hash = "a".repeat(64);
const orderId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";

describe("Entrega de ingressos", () => {
  it("gera um código único por unidade comprada", async () => {
    const tickets = await deriveTicketCodes(hash, orderId, { "sabado-vip": 2, "loja-combo": 1 });
    expect(tickets).toHaveLength(3);
    expect(new Set(tickets.map(ticket => ticket.code)).size).toBe(3);
    expect(tickets.every(ticket => /^[0-9A-F]{4}(-[0-9A-F]{4}){3}$/.test(ticket.code))).toBe(true);
    expect(tickets.map(ticket => ticket.index)).toEqual([1, 2, 1]);
  });

  it("gera códigos determinísticos e diferentes para outro pedido ou capability", async () => {
    const first = await deriveTicketCodes(hash, orderId, { "sabado-vip": 1 });
    const same = await deriveTicketCodes(hash, orderId, { "sabado-vip": 1 });
    const otherOrder = await deriveTicketCodes(hash, "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb", { "sabado-vip": 1 });
    const otherAccess = await deriveTicketCodes("b".repeat(64), orderId, { "sabado-vip": 1 });
    expect(same[0]?.code).toBe(first[0]?.code);
    expect(otherOrder[0]?.code).not.toBe(first[0]?.code);
    expect(otherAccess[0]?.code).not.toBe(first[0]?.code);
  });

  it("ignora ingressos desconhecidos e quantidades não positivas", async () => {
    const tickets = await deriveTicketCodes(hash, orderId, { falso: 5, "sabado-vip": -1 });
    expect(tickets).toHaveLength(0);
  });
});
