import { getRequestHeader, getRequestIP } from "@tanstack/react-start/server";
import {
  createRateLimiter,
  RATE_LIMITS,
  resolveClientAddress,
  type RateLimitRuleName,
} from "./rate-limit";

const limiter = createRateLimiter();

function clientAddress() {
  try {
    const socketIp = getRequestIP();
    const forwardedFor = getRequestHeader("x-forwarded-for");
    return resolveClientAddress(socketIp, forwardedFor);
  } catch {
    return "unknown";
  }
}

export function enforceRateLimit(ruleName: RateLimitRuleName) {
  const result = limiter.check(clientAddress(), RATE_LIMITS[ruleName]);
  if (result.allowed) return { ok: true as const };
  const seconds = Math.max(1, Math.ceil(result.retryAfterMs / 1000));
  const minutes = Math.ceil(seconds / 60);
  const wait =
    seconds >= 60
      ? `${minutes} minuto${minutes > 1 ? "s" : ""}`
      : `${seconds} segundo${seconds > 1 ? "s" : ""}`;
  return {
    ok: false as const,
    error: `Muitas tentativas em pouco tempo. Aguarde ${wait} e tente novamente.`,
  };
}
