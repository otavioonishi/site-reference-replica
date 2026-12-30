import { describe, expect, it } from "vitest";
import { paymentSelectionSchema, misticPaymentSelectionSchema, paymentItems, paymentInstallments, verifiedPayment, verifiedTransparentPayment, misticAmountCents, verifiedMisticPayment, safePaymentUrl } from "@/lib/payment-selection";

const access = { orderId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa", accessToken: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb" };
describe("Pagamento de ingressos", () => {
  it("envia o preço de sábado com a taxa confirmada", () => { expect(paymentItems({ "sabado-vip": 2 })[0]?.unitPrice).toBe(7700); });
  it("envia o preço do combo com a taxa confirmada", () => { expect(paymentItems({ "loja-combo": 1 })[0]?.unitPrice).toBe(3850); });
  it("não aceita ingressos desconhecidos", () => { expect(paymentSelectionSchema.safeParse({ ...access, quantities: { falso: 1 } }).success).toBe(false); });
  it("não aceita seleção vazia", () => { expect(paymentSelectionSchema.safeParse({ ...access, quantities: {} }).success).toBe(false); });
  it("não aceita quantidade negativa ou fracionada", () => { for (const quantity of [-1, 1.5]) expect(paymentSelectionSchema.safeParse({ ...access, quantities: { "sabado-vip": quantity } }).success).toBe(false); });
  it("mantém o limite de cinco parcelas do Abadá", () => { expect(paymentInstallments({ "loja-abada": 3 })).toBe(5); });
  it("mantém o limite de onze parcelas do combo", () => { expect(paymentInstallments({ "loja-combo": 3 })).toBe(11); });
  it("não confirma apenas pelo retorno de uma página de sucesso", () => { expect(verifiedPayment({ status: "PENDING", amount: 7700, paidAmount: null, devMode: true }, 7700)).toBe(false); });
  it("não confirma valores ou ambientes diferentes", () => { expect(verifiedPayment({ status: "PAID", amount: 7700, paidAmount: 7000, devMode: true }, 7700)).toBe(false); expect(verifiedPayment({ status: "PAID", amount: 7700, paidAmount: 7700, devMode: false }, 7700)).toBe(false); });
  it("confirma pagamento de teste com preço e taxa completos", () => { expect(verifiedPayment({ status: "PAID", amount: 7700, paidAmount: 7700, devMode: true }, 7700)).toBe(true); });
  it("não confirma o Pix interno enquanto estiver pendente", () => { expect(verifiedTransparentPayment({ status: "PENDING", amount: 7700, devMode: true }, 7700)).toBe(false); });
  it("não confirma o Pix interno com valor diferente ou fora do modo teste", () => { expect(verifiedTransparentPayment({ status: "PAID", amount: 7000, devMode: true }, 7700)).toBe(false); expect(verifiedTransparentPayment({ status: "PAID", amount: 7700, devMode: false }, 7700)).toBe(false); });
  it("confirma o Pix interno de teste com o valor completo", () => { expect(verifiedTransparentPayment({ status: "PAID", amount: 7700, devMode: true }, 7700)).toBe(true); });
  it("só permite a página oficial de pagamento", () => { expect(safePaymentUrl("https://app.abacatepay.com/pay/bill_test")).toBe("https://app.abacatepay.com/pay/bill_test"); expect(() => safePaymentUrl("https://example.com/pay/test")).toThrow(); });
});

describe("MisticPay", () => {
  const selection = { ...access, quantities: { "sabado-vip": 1 }, payerName: "João da Silva", payerDocument: "529.982.247-25" };
  it("aceita pagador com CPF válido e normaliza os dígitos", () => {
    const parsed = misticPaymentSelectionSchema.parse(selection);
    expect(parsed.payerDocument).toBe("52998224725");
  });
  it("rejeita CPF inválido ou pagador ausente", () => {
    expect(misticPaymentSelectionSchema.safeParse({ ...selection, payerDocument: "529.982.247-26" }).success).toBe(false);
    expect(misticPaymentSelectionSchema.safeParse({ ...access, quantities: selection.quantities }).success).toBe(false);
  });
  it("converte o valor em reais retornado pela API para centavos", () => {
    expect(misticAmountCents(1.55)).toBe(155);
    expect(misticAmountCents(38.5)).toBe(3850);
    expect(misticAmountCents(77)).toBe(7700);
  });
  it("só confirma transação COMPLETO com o valor exato em centavos", () => {
    expect(verifiedMisticPayment({ state: "PENDENTE", amountCents: 7700 }, 7700)).toBe(false);
    expect(verifiedMisticPayment({ state: "COMPLETO", amountCents: 7000 }, 7700)).toBe(false);
    expect(verifiedMisticPayment({ state: "COMPLETO", amountCents: 7700 }, 7700)).toBe(true);
  });
});