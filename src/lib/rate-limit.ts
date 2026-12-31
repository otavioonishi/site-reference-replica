export type RateLimitRule = { name: string; limit: number; windowMs: number };

export const RATE_LIMITS = {
  createPayment: { name: "payment-create", limit: 6, windowMs: 10 * 60_000 },
  checkPayment: { name: "payment-check", limit: 90, windowMs: 60_000 },
  orderTickets: { name: "order-tickets", limit: 30, windowMs: 60_000 },
} as const satisfies Record<string, RateLimitRule>;

export type RateLimitRuleName = keyof typeof RATE_LIMITS;

export type RateLimitResult = { allowed: true } | { allowed: false; retryAfterMs: number };

export const MAX_RATE_LIMIT_BUCKETS = 5000;

function isValidIpv4(value: string) {
  const parts = value.split(".");
  return (
    parts.length === 4 &&
    parts.every((part) => /^(0|[1-9]\d{0,2})$/.test(part) && Number(part) <= 255)
  );
}

function isValidIpv6(value: string) {
  if (!/^[0-9a-f:]+$/.test(value)) return false;
  const halves = value.split("::");
  if (halves.length > 2) return false;
  const groups = (part: string | undefined) => (part ? part.split(":") : []);
  const head = groups(halves[0]);
  const tail = halves.length === 2 ? groups(halves[1]) : [];
  if ([...head, ...tail].some((group) => !/^[0-9a-f]{1,4}$/.test(group))) return false;
  if (halves.length === 2) return head.length + tail.length < 8;
  return head.length === 8;
}

function normalizeIp(value: string | null | undefined) {
  if (!value) return null;
  let candidate = value.trim().toLowerCase();
  if (candidate.startsWith("[") && candidate.endsWith("]")) candidate = candidate.slice(1, -1);
  const zone = candidate.indexOf("%");
  if (zone >= 0) candidate = candidate.slice(0, zone);
  if (candidate.startsWith("::ffff:") && isValidIpv4(candidate.slice(7))) {
    candidate = candidate.slice(7);
  }
  if (!candidate || candidate.length > 45) return null;
  if (isValidIpv4(candidate) || isValidIpv6(candidate)) return candidate;
  return null;
}

function isPrivateAddress(ip: string) {
  const normalized = normalizeIp(ip);
  if (!normalized) return false;
  if (isValidIpv4(normalized)) {
    const [a, b] = normalized.split(".").map(Number);
    if (a === undefined || b === undefined) return false;
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168)
    );
  }
  return (
    normalized === "::1" ||
    normalized.startsWith("fc") ||
    normalized.startsWith("fd") ||
    normalized.startsWith("fe8") ||
    normalized.startsWith("fe9") ||
    normalized.startsWith("fea") ||
    normalized.startsWith("feb")
  );
}

/**
 * Descobre o IP do visitante sem confiar no começo do X-Forwarded-For (que o cliente pode forjar).
 * Atrás de um proxy local/privado, usa o último IP do cabeçalho — o que o proxy acrescentou.
 * Quando a conexão chega direto de um IP público, ignora o cabeçalho e usa o IP da conexão.
 */
export function resolveClientAddress(
  socketIp: string | null | undefined,
  forwardedFor: string | null | undefined,
) {
  const socket = normalizeIp(socketIp);
  const forwarded = (forwardedFor ?? "")
    .split(",")
    .map((part) => normalizeIp(part))
    .filter((ip): ip is string => Boolean(ip));
  const proxied = forwarded.at(-1);
  if (proxied && (!socket || isPrivateAddress(socket))) return proxied;
  return socket ?? "unknown";
}

/** Limitador em memória por chave (IP), com janela deslizante. É best-effort por instância do servidor. */
export function createRateLimiter(now: () => number = () => Date.now()) {
  const buckets = new Map<string, number[]>();
  return {
    check(key: string, rule: RateLimitRule): RateLimitResult {
      const current = now();
      const bucketKey = `${rule.name}:${key}`;
      const cutoff = current - rule.windowMs;
      const timestamps = (buckets.get(bucketKey) ?? []).filter((time) => time > cutoff);
      if (timestamps.length >= rule.limit) {
        buckets.set(bucketKey, timestamps);
        const oldest = timestamps[0] ?? current;
        return { allowed: false, retryAfterMs: Math.max(0, oldest + rule.windowMs - current) };
      }
      timestamps.push(current);
      buckets.set(bucketKey, timestamps);
      if (buckets.size > MAX_RATE_LIMIT_BUCKETS) {
        const maxWindow = Math.max(...Object.values(RATE_LIMITS).map((rule) => rule.windowMs));
        for (const [bucket, times] of buckets) {
          const newest = times[times.length - 1] ?? 0;
          if (newest <= current - maxWindow) buckets.delete(bucket);
        }
        while (buckets.size > MAX_RATE_LIMIT_BUCKETS) {
          const oldestBucket = buckets.keys().next().value;
          if (oldestBucket === undefined) break;
          buckets.delete(oldestBucket);
        }
      }
      return { allowed: true };
    },
    reset() {
      buckets.clear();
    },
    size() {
      return buckets.size;
    },
  };
}
