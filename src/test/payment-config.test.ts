import { afterEach, describe, expect, it, vi } from "vitest";
import { requirePaymentConfig } from "@/lib/misticpay.server";
import { isPublicError } from "@/lib/public-error";

const required = [
  "MISTICPAY_PUBLIC_KEY",
  "MISTICPAY_SECRET_KEY",
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
] as const;

afterEach(() => {
  vi.unstubAllEnvs();
});

describe("Configuração de pagamento no servidor", () => {
  it("informa quais Secrets faltam como erro público, sem expor valores", () => {
    vi.stubEnv("MISTICPAY_PUBLIC_KEY", "pk_exemplo");
    vi.stubEnv("MISTICPAY_SECRET_KEY", "sk_exemplo");
    vi.stubEnv("SUPABASE_URL", "https://example.supabase.co");
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "");

    let caught: unknown;
    try {
      requirePaymentConfig();
    } catch (error) {
      caught = error;
    }

    expect(isPublicError(caught)).toBe(true);
    expect((caught as Error).message).toContain("SUPABASE_SERVICE_ROLE_KEY");
    expect((caught as Error).message).not.toContain("pk_exemplo");
    expect((caught as Error).message).not.toContain("sk_exemplo");
  });

  it("não lança quando todas as variáveis estão presentes", () => {
    for (const name of required) vi.stubEnv(name, "valor");
    expect(() => requirePaymentConfig()).not.toThrow();
  });
});
