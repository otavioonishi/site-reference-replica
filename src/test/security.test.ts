import { describe, expect, it, vi } from "vitest";
import { createRateLimiter, MAX_RATE_LIMIT_BUCKETS, resolveClientAddress } from "@/lib/rate-limit";
import {
  paymentAccessSchema,
  paymentSelectionSchema,
  nextOrderStatus,
} from "@/lib/payment-selection";
import { publicError, publicErrorMessage } from "@/lib/public-error";
import { withSecurityHeaders } from "@/lib/security-headers";

const access = {
  orderId: "aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",
  accessToken: "bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb",
};

describe("Segurança do pagamento", () => {
  it("não deixa o cliente forjar X-Forwarded-For para escapar do limite de tentativas", () => {
    // Proxy local: o último IP foi acrescentado pelo proxy; o primeiro veio do cliente.
    expect(resolveClientAddress("127.0.0.1", "1.2.3.4, 203.0.113.9")).toBe("203.0.113.9");
    expect(resolveClientAddress("::1", "203.0.113.9, 198.51.100.7")).toBe("198.51.100.7");
    expect(resolveClientAddress("::ffff:10.0.0.5", "203.0.113.9")).toBe("203.0.113.9");
    // Conexão direta de IP público: ignora o cabeçalho forjado.
    expect(resolveClientAddress("203.0.113.20", "1.2.3.4")).toBe("203.0.113.20");
    // Entradas inválidas são descartadas.
    expect(resolveClientAddress("127.0.0.1", "lixo, 203.0.113.9")).toBe("203.0.113.9");
    expect(resolveClientAddress("127.0.0.1", "lixo")).toBe("127.0.0.1");
    expect(resolveClientAddress(undefined, undefined)).toBe("unknown");

    let now = 0;
    const limiter = createRateLimiter(() => now);
    const rule = { name: "teste", limit: 2, windowMs: 60_000 };
    expect(
      limiter.check(resolveClientAddress("127.0.0.1", "1.2.3.4, 203.0.113.9"), rule).allowed,
    ).toBe(true);
    now += 1000;
    expect(
      limiter.check(resolveClientAddress("127.0.0.1", "5.6.7.8, 203.0.113.9"), rule).allowed,
    ).toBe(true);
    now += 1000;
    expect(
      limiter.check(resolveClientAddress("127.0.0.1", "9.9.9.9, 203.0.113.9"), rule).allowed,
    ).toBe(false);
  });

  it("limita o número de baldes em memória para não crescer indefinidamente", () => {
    const limiter = createRateLimiter(() => 1000);
    const rule = { name: "teste", limit: 5, windowMs: 60_000 };
    for (let index = 0; index < MAX_RATE_LIMIT_BUCKETS + 50; index++) {
      limiter.check(`ip-${index}`, rule);
    }
    expect(limiter.size()).toBeLessThanOrEqual(MAX_RATE_LIMIT_BUCKETS);
  });

  it("só expõe mensagens de erro marcadas como públicas", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(publicErrorMessage(publicError("Pedido não encontrado."), "Genérico")).toBe(
      "Pedido não encontrado.",
    );
    expect(publicErrorMessage(new Error("relation ticket_orders does not exist"), "Genérico")).toBe(
      "Genérico",
    );
    expect(publicErrorMessage("string qualquer", "Genérico")).toBe("Genérico");
    expect(spy).toHaveBeenCalledTimes(2);
    spy.mockRestore();
  });

  it("exige identificadores no formato UUID para acessar pedidos", () => {
    expect(paymentAccessSchema.safeParse(access).success).toBe(true);
    expect(paymentAccessSchema.safeParse({ ...access, orderId: "1" }).success).toBe(false);
    expect(paymentAccessSchema.safeParse({ ...access, accessToken: "token" }).success).toBe(false);
    expect(paymentAccessSchema.safeParse({ orderId: access.orderId }).success).toBe(false);
    expect(paymentAccessSchema.safeParse({ ...access, isAdmin: true }).success).toBe(false);
  });

  it("rejeita quantidades que estouram o valor máximo aceito", () => {
    expect(
      paymentSelectionSchema.safeParse({
        ...access,
        quantities: { "passaporte-lounge": 1_000_000 },
      }).success,
    ).toBe(false);
    expect(
      paymentSelectionSchema.safeParse({ ...access, quantities: { "sabado-vip": 3 } }).success,
    ).toBe(true);
  });

  it("nunca rebaixa um pedido já pago", () => {
    expect(nextOrderStatus("PAID", "PENDING")).toBeNull();
    expect(nextOrderStatus("PAID", "FAILED")).toBeNull();
    expect(nextOrderStatus("PAID", "REVIEW")).toBeNull();
    expect(nextOrderStatus("PAID", "PAID")).toBeNull();
    expect(nextOrderStatus("PENDING", "PAID")).toBe("PAID");
    expect(nextOrderStatus("FAILED", "PAID")).toBe("PAID");
    expect(nextOrderStatus(undefined, "PENDING")).toBe("PENDING");
  });

  it("adiciona cabeçalhos de segurança e não cacheia respostas POST", () => {
    const response = withSecurityHeaders(
      new Request("https://evento.example/pagamento", { method: "POST" }),
      new Response("ok", { headers: { "content-type": "text/plain" } }),
    );
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(response.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
    expect(response.headers.get("permissions-policy")).toContain("camera=()");
    expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'self'");
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=");

    const local = withSecurityHeaders(new Request("http://localhost:3000/"), new Response("ok"));
    expect(local.headers.get("strict-transport-security")).toBeNull();
    expect(local.headers.get("cache-control")).toBeNull();
  });
});
