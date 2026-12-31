import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildOrderItems } from "@/lib/ticket-delivery";
import {
  clearStoredPayment,
  LAST_ORDER_STORAGE_KEY,
  readStoredPayment,
  saveStoredPayment,
} from "@/lib/order-storage";

const quantities = { "passaporte-vip": 1 };
const payment = {
  orderId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
  accessToken: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
  qrCode: "data:image/png;base64,AAAA",
  pixCode: "000201pix",
  expiresAt: null,
  status: "PENDING",
  total: 27500,
  items: buildOrderItems(quantities, { "passaporte-vip": ["M"] }),
};

const values = new Map<string, string>();

beforeEach(() => {
  values.clear();
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      setItem: (key: string, value: string) => {
        values.set(key, String(value));
      },
      removeItem: (key: string) => {
        values.delete(key);
      },
      clear: () => {
        values.clear();
      },
      key: (index: number) => [...values.keys()][index] ?? null,
      get length() {
        return values.size;
      },
    },
  });
});

afterEach(() => clearStoredPayment());

describe("Acesso guardado do pedido", () => {
  it("salva e reabre o pedido com itens e tamanhos", () => {
    saveStoredPayment(payment);
    expect(readStoredPayment()).toEqual(payment);
  });

  it("ignora conteúdo inválido e limpa o pedido", () => {
    window.localStorage.setItem(LAST_ORDER_STORAGE_KEY, "{quebrado");
    expect(readStoredPayment()).toBeNull();
    saveStoredPayment(payment);
    clearStoredPayment();
    expect(readStoredPayment()).toBeNull();
  });

  it("descarta pedido adulterado, com total divergente ou item incompleto", () => {
    const items = payment.items;
    const writes = [
      { ...payment, orderId: "nao-e-uuid" },
      { ...payment, total: 1 },
      { ...payment, items: [{ ...items[0], quantity: 0 }] },
      { ...payment, items: [{ ...items[0], abada: "sim" }] },
      { ...payment, items: [{ ...items[0], abadaSizes: ["XG"] }] },
      { ...payment, items: [] },
    ];
    for (const value of writes) {
      window.localStorage.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(value));
      expect(readStoredPayment()).toBeNull();
    }
    window.localStorage.setItem(
      LAST_ORDER_STORAGE_KEY,
      JSON.stringify({ ...payment, status: "inventado" }),
    );
    expect(readStoredPayment()?.status).toBe("PENDING");
  });

  it("descarta data de expiração inválida sem perder o pedido", () => {
    window.localStorage.setItem(
      LAST_ORDER_STORAGE_KEY,
      JSON.stringify({ ...payment, expiresAt: "data-invalida" }),
    );
    expect(readStoredPayment()?.expiresAt).toBeNull();
    window.localStorage.setItem(
      LAST_ORDER_STORAGE_KEY,
      JSON.stringify({ ...payment, expiresAt: "2027-02-06T22:00:00.000Z" }),
    );
    expect(readStoredPayment()?.expiresAt).toBe("2027-02-06T22:00:00.000Z");
  });
});
