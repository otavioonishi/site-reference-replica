import { describe, expect, it } from "vitest";
import { ticketTotal } from "@/lib/ticket-selection";

describe("Total dos passaportes", () => {
  it("começa zerado sem ingressos", () => { expect(ticketTotal({})).toBe(0); });
  it("inclui R$ 820,00 e taxa de R$ 82,00 no Lounge", () => { expect(ticketTotal({ lounge: 1 })).toBe(90200); });
  it("inclui R$ 640,00 e taxa de R$ 64,00 no Camarote", () => { expect(ticketTotal({ camarote: 1 })).toBe(70400); });
  it("inclui R$ 250,00 e taxa de R$ 25,00 na Área Vip", () => { expect(ticketTotal({ vip: 1 })).toBe(27500); });
  it("soma as quantidades selecionadas", () => { expect(ticketTotal({ lounge: 2, camarote: 1 })).toBe(250800); });
  it("não permite quantidade negativa no total", () => { expect(ticketTotal({ lounge: -1 })).toBe(0); });
});