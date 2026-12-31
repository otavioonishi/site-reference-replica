import { describe, expect, it } from "vitest";
import { abadaQuantity, ticketGroups, ticketTotal } from "@/lib/ticket-selection";

describe("Total dos ingressos", () => {
  it("inclui preço e taxa do Lounge de segunda", () => { expect(ticketTotal({ "segunda-lounge": 1 })).toBe(24200); });
  it("inclui preço e taxa do Camarote de segunda", () => { expect(ticketTotal({ "segunda-camarote": 1 })).toBe(19800); });
  it("inclui preço e taxa da Área Vip de segunda", () => { expect(ticketTotal({ "segunda-vip": 1 })).toBe(7700); });
  it("soma as três modalidades de segunda com taxas", () => { expect(ticketTotal({ "segunda-lounge": 1, "segunda-camarote": 1, "segunda-vip": 1 })).toBe(51700); });
  it("mantém quantidades de segunda e terça separadas", () => { expect(ticketTotal({ "segunda-vip": 2, "terca-vip": 1 })).toBe(23100); });
  it("inclui preço e taxa do Lounge de terça", () => { expect(ticketTotal({ "terca-lounge": 1 })).toBe(24200); });
  it("inclui preço e taxa do Camarote de terça", () => { expect(ticketTotal({ "terca-camarote": 1 })).toBe(19800); });
  it("inclui preço e taxa da Área Vip de terça", () => { expect(ticketTotal({ "terca-vip": 1 })).toBe(7700); });
  it("soma as três modalidades de terça com taxas", () => { expect(ticketTotal({ "terca-lounge": 1, "terca-camarote": 1, "terca-vip": 1 })).toBe(51700); });
  it("começa zerado sem ingressos", () => { expect(ticketTotal({})).toBe(0); });
  it("inclui R$ 20,00 e taxa de R$ 2,00 no Abadá", () => { expect(ticketTotal({ "loja-abada": 1 })).toBe(2200); });
  it("inclui R$ 20,00 e taxa de R$ 2,00 no Copo", () => { expect(ticketTotal({ "loja-copo": 1 })).toBe(2200); });
  it("inclui R$ 35,00 e taxa de R$ 3,50 no Combo", () => { expect(ticketTotal({ "loja-combo": 1 })).toBe(3850); });
  it("soma quantidades da Loja com ingressos", () => { expect(ticketTotal({ "loja-abada": 2, "loja-copo": 1, "loja-combo": 1, "sabado-vip": 1 })).toBe(18150); });
  it("mantém 5 parcelas para Abadá e Copo e 11 para Combo", () => { expect(ticketGroups.loja.map(ticket => ticket.installments)).toEqual([5, 5, 11]); });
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
  it("conta um abadá por passaporte, abadá avulso e combo", () => {
    expect(abadaQuantity({ "passaporte-lounge": 1, "passaporte-vip": 2, "sabado-vip": 3, "loja-abada": 1, "loja-copo": 2, "loja-combo": 1 })).toBe(5);
    expect(abadaQuantity({ "sabado-vip": 2, "loja-copo": 1 })).toBe(0);
  });
});
