const FRAME_ANCESTORS = "'self' https://lovable.dev https://*.lovable.dev https://*.lovable.app";

/** Cabeçalhos de segurança aplicados a todas as respostas do servidor. */
export function withSecurityHeaders(request: Request, response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=(), payment=()");

  const existingCsp = headers.get("Content-Security-Policy");
  headers.set(
    "Content-Security-Policy",
    existingCsp
      ? `${existingCsp}; frame-ancestors ${FRAME_ANCESTORS}`
      : `frame-ancestors ${FRAME_ANCESTORS}`,
  );

  const forwardedProto = request.headers
    .get("x-forwarded-proto")
    ?.split(",")[0]
    ?.trim()
    .toLowerCase();
  let isHttps = forwardedProto === "https";
  try {
    isHttps = isHttps || new URL(request.url).protocol === "https:";
  } catch {
    // URL inválida: mantém apenas a checagem do cabeçalho do proxy.
  }
  if (isHttps) {
    headers.set("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
  }
  if (request.method === "POST") {
    headers.set("Cache-Control", "no-store");
  }

  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
