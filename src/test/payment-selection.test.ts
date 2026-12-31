import { describe, expect, it } from "vitest";
import {
  paymentSelectionSchema,
  misticPaymentSelectionSchema,
  paymentItems,
  paymentInstallments,
  verifiedPayment,
  verifiedTransparentPayment,
  misticAmountCents,
  matchesMisticTransaction,
  verifiedMisticPayment,
  misticOrderStatus,
  misticPaymentStatus,
  safePaymentUrl,
} from "@/lib/payment-selection";

const access = {
  orderId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
  accessToken: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
};
describe("Pagamento de ingressos", () => {
  it("envia o preço de sábado com a taxa confirmada", () => {
    expect(paymentItems({ "sabado-vip": 2 })[0]?.unitPrice).toBe(7700);
  });
  it("envia o preço do combo com a taxa confirmada", () => {
    expect(paymentItems({ "loja-combo": 1 })[0]?.unitPrice).toBe(3850);
  });
  it("exige tamanho para cada abadá comprado", () => {
    expect(
      paymentSelectionSchema.safeParse({ ...access, quantities: { "passaporte-vip": 1 } }).success,
    ).toBe(false);
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "passaporte-vip": 1 },
        abadaSizes: { "passaporte-vip": ["M"] },
      }).success,
    ).toBe(true);
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "loja-combo": 2 },
        abadaSizes: { "loja-combo": ["P"] },
      }).success,
    ).toBe(false);
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "loja-combo": 2 },
        abadaSizes: { "loja-combo": ["P", "GG"] },
      }).success,
    ).toBe(true);
  });
  it("rejeita tamanho inválido ou para item sem abadá", () => {
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "loja-abada": 1 },
        abadaSizes: { "loja-abada": ["XG"] },
      }).success,
    ).toBe(false);
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "sabado-vip": 1 },
        abadaSizes: { "sabado-vip": ["M"] },
      }).success,
    ).toBe(false);
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "loja-abada": 1, "sabado-vip": 1 },
        abadaSizes: { "loja-abada": ["M"] },
      }).success,
    ).toBe(true);
  });
  it("não aceita ingressos desconhecidos", () => {
    expect(paymentSelectionSchema.safeParse({ ...access, quantities: { falso: 1 } }).success).toBe(
      false,
    );
  });
  it("não aceita seleção vazia", () => {
    expect(paymentSelectionSchema.safeParse({ ...access, quantities: {} }).success).toBe(false);
  });
  it("limita a quantidade por ingresso a 100 unidades", () => {
    expect(
      paymentSelectionSchema.safeParse({ ...access, quantities: { "loja-copo": 101 } }).success,
    ).toBe(false);
    expect(
      paymentSelectionSchema.safeParse({ ...access, quantities: { "loja-copo": 100 } }).success,
    ).toBe(true);
  });
  it("não aceita quantidade negativa ou fracionada", () => {
    for (const quantity of [-1, 1.5])
      expect(
        paymentSelectionSchema.safeParse({ ...access, quantities: { "sabado-vip": quantity } })
          .success,
      ).toBe(false);
  });
  it("mantém o limite de cinco parcelas do Abadá", () => {
    expect(paymentInstallments({ "loja-abada": 3 })).toBe(5);
  });
  it("mantém o limite de onze parcelas do combo", () => {
    expect(paymentInstallments({ "loja-combo": 3 })).toBe(11);
  });
  it("não confirma apenas pelo retorno de uma página de sucesso", () => {
    expect(
      verifiedPayment({ status: "PENDING", amount: 7700, paidAmount: null, devMode: true }, 7700),
    ).toBe(false);
  });
  it("não confirma valores ou ambientes diferentes", () => {
    expect(
      verifiedPayment({ status: "PAID", amount: 7700, paidAmount: 7000, devMode: true }, 7700),
    ).toBe(false);
    expect(
      verifiedPayment({ status: "PAID", amount: 7700, paidAmount: 7700, devMode: false }, 7700),
    ).toBe(false);
  });
  it("confirma pagamento de teste com preço e taxa completos", () => {
    expect(
      verifiedPayment({ status: "PAID", amount: 7700, paidAmount: 7700, devMode: true }, 7700),
    ).toBe(true);
  });
  it("não confirma o Pix interno enquanto estiver pendente", () => {
    expect(
      verifiedTransparentPayment({ status: "PENDING", amount: 7700, devMode: true }, 7700),
    ).toBe(false);
  });
  it("não confirma o Pix interno com valor diferente ou fora do modo teste", () => {
    expect(verifiedTransparentPayment({ status: "PAID", amount: 7000, devMode: true }, 7700)).toBe(
      false,
    );
    expect(verifiedTransparentPayment({ status: "PAID", amount: 7700, devMode: false }, 7700)).toBe(
      false,
    );
  });
  it("confirma o Pix interno de teste com o valor completo", () => {
    expect(verifiedTransparentPayment({ status: "PAID", amount: 7700, devMode: true }, 7700)).toBe(
      true,
    );
  });
  it("só permite a página oficial de pagamento", () => {
    expect(safePaymentUrl("https://app.abacatepay.com/pay/bill_test")).toBe(
      "https://app.abacatepay.com/pay/bill_test",
    );
    expect(() => safePaymentUrl("https://example.com/pay/test")).toThrow();
  });
});

describe("MisticPay", () => {
  const selection = {
    ...access,
    quantities: { "sabado-vip": 1 },
    payerName: "João da Silva",
    payerDocument: "529.982.247-25",
  };
  it("aceita pagador com CPF válido e normaliza os dígitos", () => {
    const parsed = misticPaymentSelectionSchema.parse(selection);
    expect(parsed.payerDocument).toBe("52998224725");
  });
  it("rejeita CPF inválido ou pagador ausente", () => {
    expect(
      misticPaymentSelectionSchema.safeParse({ ...selection, payerDocument: "529.982.247-26" })
        .success,
    ).toBe(false);
    expect(
      misticPaymentSelectionSchema.safeParse({ ...access, quantities: selection.quantities })
        .success,
    ).toBe(false);
  });
  it("converte o valor em reais retornado pela MisticPay para centavos", () => {
    expect(misticAmountCents(1.55)).toBe(155);
    expect(misticAmountCents(38.5)).toBe(3850);
    expect(misticAmountCents(77)).toBe(7700);
    expect(misticAmountCents(902)).toBe(90200);
  });
  it("aceita a consulta pelo id do pedido ou pelo id retornado na criação", () => {
    expect(matchesMisticTransaction(access.orderId, "31484480", access.orderId)).toBe(true);
    expect(matchesMisticTransaction("31484480", "31484480", access.orderId)).toBe(true);
    expect(matchesMisticTransaction("outra-transacao", "31484480", access.orderId)).toBe(false);
    expect(matchesMisticTransaction("31484480", null, access.orderId)).toBe(false);
  });
  it("só confirma transação COMPLETO com o valor exato em centavos", () => {
    expect(verifiedMisticPayment({ state: "PENDENTE", amountCents: 7700 }, 7700)).toBe(false);
    expect(verifiedMisticPayment({ state: "COMPLETO", amountCents: 7000 }, 7700)).toBe(false);
    expect(verifiedMisticPayment({ state: "COMPLETO", amountCents: 7700 }, 7700)).toBe(true);
    expect(verifiedMisticPayment({ state: " completo ", amountCents: 7700 }, 7700)).toBe(true);
  });
  it("trata Pix expirado ou cancelado como falha e desconhecido como pendente", () => {
    for (const state of [
      "FALHA",
      "CANCELADO",
      "EXPIRADO",
      "expirada",
      " expired ",
      "VENCIDO",
      "DEVOLVIDO",
      "DEVOLVIDO_PARCIAL",
    ]) {
      expect(misticOrderStatus(state)).toBe("FAILED");
    }
    expect(misticOrderStatus("COMPLETO")).toBe("PAID");
    expect(misticOrderStatus("PENDENTE")).toBe("PENDING");
    expect(misticOrderStatus("AGUARDANDO")).toBe("PENDING");
  });
  it("mantém pagamento completo com valor divergente em conferência", () => {
    expect(misticPaymentStatus("COMPLETO", 7000, 7700)).toEqual({ paid: false, status: "REVIEW" });
    expect(misticPaymentStatus("EXPIRADO", 7700, 7700)).toEqual({ paid: false, status: "FAILED" });
    expect(misticPaymentStatus("COMPLETO", 7700, 7700)).toEqual({ paid: true, status: "PAID" });
  });
});
