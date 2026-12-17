import { describe, expect, it } from "vitest";
import { ticketTotal } from "@/lib/ticket-selection";

describe("Total dos ingressos", () => {
  it("começa zerado sem ingressos", () => { expect(ticketTotal({})).toBe(0); });
  it("inclui R$ 820,00 e taxa de R$ 82,00 no Passaporte Lounge", () => { expect(ticketTotal({ "passaporte-lounge": 1 })).toBe(90200); });
  it("inclui R$ 640,00 e taxa de R$ 64,00 no Passaporte Camarote", () => { expect(ticketTotal({ "passaporte-camarote": 1 })).toBe(70400); });
  it("inclui R$ 250,00 e taxa de R$ 25,00 no Passaporte Área Vip", () => { expect(ticketTotal({ "passaporte-vip": 1 })).toBe(27500); });
  it("inclui R$ 220,00 e taxa de R$ 22,00 no Lounge de sábado", () => { expect(ticketTotal({ "sabado-lounge": 1 })).toBe(24200); });
  it("inclui R$ 180,00 e taxa de R$ 18,00 no Camarote Open de sábado", () => { expect(ticketTotal({ "sabado-camarote": 1 })).toBe(19800); });
  it("inclui R$ 70,00 e taxa de R$ 7,00 na Área Vip de sábado", () => { expect(ticketTotal({ "sabado-vip": 1 })).toBe(7700); });
  it("inclui R$ 220,00 e taxa de R$ 22,00 no Lounge de domingo", () => { expect(ticketTotal({ "domingo-lounge": 1 })).toBe(24200); });
  it("inclui R$ 180,00 e taxa de R$ 18,00 no Camarote Open de domingo", () => { expect(ticketTotal({ "domingo-camarote": 1 })).toBe(19800); });
  it("inclui R$ 70,00 e taxa de R$ 7,00 na Área Vip de domingo", () => { expect(ticketTotal({ "domingo-vip": 1 })).toBe(7700); });
  it("soma sábado e domingo mantendo as quantidades por dia", () => { expect(ticketTotal({ "sabado-vip": 1, "domingo-vip": 2 })).toBe(23100); });
  it("soma quantidades de grupos diferentes", () => { expect(ticketTotal({ "passaporte-lounge": 2, "sabado-vip": 1 })).toBe(188100); });
  it("não permite quantidade negativa no total", () => { expect(ticketTotal({ "sabado-lounge": -1 })).toBe(0); });
});
