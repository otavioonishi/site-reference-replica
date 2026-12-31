import { describe, expect, it } from "vitest";
import { createRateLimiter, RATE_LIMITS } from "@/lib/rate-limit";

describe("Limite de tentativas", () => {
  it("bloqueia depois do limite e informa quanto esperar", () => {
    let now = 1000;
    const limiter = createRateLimiter(() => now);
    const rule = { name: "teste", limit: 2, windowMs: 10_000 };
    expect(limiter.check("ip-a", rule)).toEqual({ allowed: true });
    now += 1000;
    expect(limiter.check("ip-a", rule)).toEqual({ allowed: true });
    now += 1000;
    expect(limiter.check("ip-a", rule)).toEqual({ allowed: false, retryAfterMs: 8000 });
  });

  it("libera novamente quando a janela passa e separa chaves e regras", () => {
    let now = 0;
    const limiter = createRateLimiter(() => now);
    const rule = { name: "teste", limit: 1, windowMs: 5000 };
    expect(limiter.check("ip-a", rule).allowed).toBe(true);
    expect(limiter.check("ip-a", rule).allowed).toBe(false);
    expect(limiter.check("ip-b", rule).allowed).toBe(true);
    expect(limiter.check("ip-a", { ...rule, name: "outra" }).allowed).toBe(true);
    now = 5000;
    expect(limiter.check("ip-a", rule).allowed).toBe(true);
  });

  it("mantém limites definidos para pagamento e ingressos", () => {
    expect(RATE_LIMITS.createPayment.limit).toBeGreaterThan(0);
    expect(RATE_LIMITS.checkPayment.limit).toBeGreaterThan(RATE_LIMITS.createPayment.limit);
    expect(RATE_LIMITS.orderTickets.limit).toBeGreaterThan(0);
    expect(new Set(Object.values(RATE_LIMITS).map((rule) => rule.name)).size).toBe(3);
  });
});
