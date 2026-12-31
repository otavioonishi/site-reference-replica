import { describe, expect, it } from "vitest";
import QRCode from "qrcode";
import { buildTicketsPdf } from "@/lib/ticket-pdf";
import { buildOrderItems, deriveTicketDelivery } from "@/lib/ticket-delivery";

const hash = "a".repeat(64);
const orderId = "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa";

describe("PDF dos ingressos", () => {
  it("gera um PDF com QR dos ingressos, voucher de abadá e comprovante", async () => {
    const items = buildOrderItems(
      { "passaporte-vip": 1, "sabado-vip": 2, "loja-combo": 1 },
      { "passaporte-vip": ["M"], "loja-combo": ["GG"] },
    );
    const delivery = await deriveTicketDelivery(hash, orderId, items);
    const tickets = await Promise.all(
      delivery.tickets.map(async (ticket) => ({
        ...ticket,
        qrCode: await QRCode.toDataURL(`BG:${ticket.code}`, {
          margin: 1,
          width: 180,
          errorCorrectionLevel: "M",
        }),
      })),
    );
    const blob = await buildTicketsPdf({ tickets, receiptItems: delivery.receiptItems });
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(1000);
    const text = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => reject(reader.error);
      reader.readAsText(blob);
    });
    expect(text.startsWith("%PDF-")).toBe(true);
    expect(text.trimEnd().endsWith("%%EOF")).toBe(true);
  });

  it("gera um PDF mesmo quando o pedido só tem item sem QR", async () => {
    const delivery = await deriveTicketDelivery(hash, orderId, buildOrderItems({ "loja-copo": 1 }));
    const blob = await buildTicketsPdf({ tickets: [], receiptItems: delivery.receiptItems });
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(500);
  });
});
