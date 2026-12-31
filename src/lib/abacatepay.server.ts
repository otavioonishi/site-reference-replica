import { z } from "zod";
import {
  nextOrderStatus,
  verifiedTransparentPayment,
  type PaymentAccess,
  type PaymentSelection,
} from "./payment-selection";
import { publicError } from "./public-error";
import { ticketTotal } from "./ticket-selection";
import { buildOrderItems, packOrderSelection } from "./ticket-delivery";

const transparentSchema = z.object({
  id: z.string().regex(/^pix_char_/),
  amount: z.number().int().positive(),
  status: z.string(),
  devMode: z.boolean(),
  brCode: z.string().min(20).max(4096),
  brCodeBase64: z
    .string()
    .max(200000)
    .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
  expiresAt: z.string().datetime(),
});
type TransparentPayment = z.infer<typeof transparentSchema>;

async function provider(path: string, body?: object) {
  const key = process.env["UDC_ABACATEPAY_API_KEY"];
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  if (!key || !gatewayKey) throw new Error("A conexão com AbacatePay não está disponível.");
  const response = await fetch(`https://connector-gateway.lovable.dev/udc_abacatepay/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      Authorization: `Bearer ${gatewayKey}`,
      "X-Connection-Api-Key": key,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(25000),
  });
  const payload = (await response.json()) as {
    success?: boolean;
    error?: unknown;
    data?: unknown;
  };
  if (!response.ok || !payload.success) {
    // Never log raw provider responses: they may contain private customer data or echoed credentials.
    console.error("AbacatePay request failed", {
      status: response.status,
      endpoint: path.split("?")[0],
    });
    if (typeof payload.error === "string" && payload.error.includes("Insufficient permissions")) {
      throw publicError(
        "A conexão precisa das permissões para criar e consultar pagamentos Pix no site.",
      );
    }
    if (payload.error === "PIX is not available for this store")
      throw publicError("O Pix ainda não está liberado nesta conta do AbacatePay.");
    throw new Error(
      `Não foi possível concluir a solicitação ao AbacatePay (${response.status}). Confira a conexão e tente novamente.`,
    );
  }
  return payload.data;
}

async function accessHash(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getTransparentPayment(providerId: string) {
  return transparentSchema.parse(
    await provider(`transparents/get?id=${encodeURIComponent(providerId)}`),
  );
}

function paymentResult(payment: TransparentPayment, total: number, orderId: string) {
  if (!payment.devMode || payment.amount !== total)
    throw new Error("O pagamento retornado não corresponde ao pedido de teste.");
  return {
    qrCode: payment.brCodeBase64,
    pixCode: payment.brCode,
    expiresAt: payment.expiresAt,
    status: payment.status,
    total,
    orderId,
  };
}

export async function createPayment(data: PaymentSelection) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const total = ticketTotal(data.quantities);
  const items = buildOrderItems(data.quantities, data.abadaSizes);
  const inserted = await supabaseAdmin.from("ticket_orders").insert({
    id: data.orderId,
    access_hash: hash,
    quantities: packOrderSelection(data.quantities, items),
    total_cents: total,
  });
  if (inserted.error) {
    const existing = await supabaseAdmin
      .from("ticket_orders")
      .select("access_hash, provider_id, total_cents, status")
      .eq("id", data.orderId)
      .maybeSingle();
    if (!existing.data || existing.data.access_hash !== hash || existing.data.total_cents !== total)
      throw publicError("Não foi possível preparar o pedido.");
    if (existing.data.provider_id && existing.data.status !== "FAILED") {
      return paymentResult(
        await getTransparentPayment(existing.data.provider_id),
        total,
        data.orderId,
      );
    }
    throw publicError("Este pedido já está em processamento. Aguarde ou inicie uma nova seleção.");
  }
  try {
    const payment = transparentSchema.parse(
      await provider("transparents/create", {
        method: "PIX",
        data: {
          amount: total,
          description: `Bloco do Gorila - pedido ${data.orderId}`,
          expiresIn: 3600,
          externalId: data.orderId,
          metadata: { orderId: data.orderId },
        },
      }),
    );
    const result = paymentResult(payment, total, data.orderId);
    const updated = await supabaseAdmin
      .from("ticket_orders")
      .update({ provider_id: payment.id, status: payment.status, dev_mode: payment.devMode })
      .eq("id", data.orderId)
      .eq("access_hash", hash);
    if (updated.error)
      throw publicError(
        "O Pix foi preparado, mas não foi possível registrar o pedido. Não tente pagar novamente.",
      );
    return result;
  } catch (error) {
    await supabaseAdmin
      .from("ticket_orders")
      .update({ status: "FAILED" })
      .eq("id", data.orderId)
      .eq("access_hash", hash)
      .is("provider_id", null);
    throw error;
  }
}

export async function checkPayment(data: PaymentAccess) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const order = await supabaseAdmin
    .from("ticket_orders")
    .select("provider_id, total_cents, dev_mode, status")
    .eq("id", data.orderId)
    .eq("access_hash", hash)
    .maybeSingle();
  if (order.error || !order.data?.provider_id)
    throw publicError("Pedido não encontrado ou acesso inválido.");
  if (order.data.status === "PAID") return { paid: true, status: "PAID" as const };
  const payment = await getTransparentPayment(order.data.provider_id);
  if (!order.data.dev_mode || payment.amount !== order.data.total_cents || !payment.devMode)
    throw publicError("O pagamento não corresponde ao pedido de teste.");
  const paid = verifiedTransparentPayment(payment, order.data.total_cents);
  const status = paid ? "PAID" : payment.status === "PAID" ? "REVIEW" : payment.status;
  const statusUpdate = nextOrderStatus(
    order.data.status,
    status === "PAID" || status === "REVIEW" || status === "FAILED" ? status : "PENDING",
  );
  if (!statusUpdate) return { paid: true, status: "PAID" as const };
  const update = supabaseAdmin
    .from("ticket_orders")
    .update({ status: statusUpdate })
    .eq("id", data.orderId)
    .eq("access_hash", hash);
  const updated = await (statusUpdate === "PAID" ? update : update.neq("status", "PAID"));
  if (updated.error)
    throw new Error("Não foi possível registrar a confirmação. Tente verificar novamente.");
  return { paid, status };
}
