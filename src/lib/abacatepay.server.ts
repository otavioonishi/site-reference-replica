import { z } from "zod";
import { paymentItems, paymentInstallments, safePaymentUrl, verifiedPayment, type PaymentAccess, type PaymentSelection } from "./payment-selection";
import { ticketTotal } from "./ticket-selection";

const productSchema = z.object({ id: z.string(), price: z.number().int(), devMode: z.boolean(), status: z.string() });
const checkoutSchema = z.object({ id: z.string(), url: z.string(), amount: z.number().int(), paidAmount: z.number().nullable(), status: z.string(), devMode: z.boolean() });

async function provider(path: string, body?: object) {
  const key = process.env["UDC_ABACATEPAY_API_KEY"];
  const gatewayKey = process.env["LOVABLE_API_KEY"];
  if (!key || !gatewayKey) throw new Error("A conexão com AbacatePay não está disponível.");
  const response = await fetch(`https://connector-gateway.lovable.dev/udc_abacatepay/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${gatewayKey}`, "X-Connection-Api-Key": key, "Content-Type": "application/json" },
    ...(body ? { body: JSON.stringify(body) } : {}),
    signal: AbortSignal.timeout(25000),
  });
  const payload = await response.json() as { success?: boolean; error?: unknown; data?: unknown };
  if (!response.ok || !payload.success) {
    // Never log raw provider responses: they may contain private customer data or echoed credentials.
    if (payload.error === "Product not found") return null;
    if (payload.error === "Product with externalId already exists") return null;
    console.error("AbacatePay request failed", { status: response.status, endpoint: path.split("?")[0] });
    throw new Error(`Não foi possível concluir a solicitação ao AbacatePay (${response.status}). Confira as permissões de pagamentos e produtos da conexão.`);
  }
  return payload.data;
}

async function accessHash(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function createPayment(data: PaymentSelection) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const total = ticketTotal(data.quantities);
  const inserted = await supabaseAdmin.from("ticket_orders").insert({ id: data.orderId, access_hash: hash, quantities: data.quantities, total_cents: total });
  if (inserted.error) {
    const existing = await supabaseAdmin.from("ticket_orders").select("access_hash, payment_url, total_cents, status").eq("id", data.orderId).maybeSingle();
    if (!existing.data || existing.data.access_hash !== hash || existing.data.total_cents !== total) throw new Error("Não foi possível preparar o pedido.");
    if (existing.data.payment_url && existing.data.status !== "FAILED") return { url: safePaymentUrl(existing.data.payment_url), total, orderId: data.orderId };
    throw new Error("Este pedido já está em processamento. Aguarde ou inicie uma nova seleção.");
  }
  try {
    const items: { id: string; quantity: number }[] = [];
    for (const item of paymentItems(data.quantities)) {
      const query = `products/get?externalId=${encodeURIComponent(item.externalId)}`;
      let raw = await provider(query);
      if (!raw) {
        raw = await provider("products/create", { externalId: item.externalId, name: `Bloco do Gorila — ${item.ticket.name}${item.ticket.suffix}`, price: item.unitPrice, currency: "BRL", description: "Preço do ingresso ou produto com a taxa de serviço já incluída." });
        if (!raw) raw = await provider(query);
      }
      const product = productSchema.parse(raw);
      if (!product.devMode) throw new Error("Esta etapa aceita apenas pagamentos de teste. Cadastre uma conexão de teste no AbacatePay.");
      if (product.price !== item.unitPrice || product.status !== "ACTIVE") throw new Error("O preço ou a disponibilidade do ingresso no AbacatePay não confere.");
      items.push({ id: product.id, quantity: item.quantity });
    }
    const checkout = checkoutSchema.parse(await provider("checkouts/create", { items, methods: ["PIX", "CARD"], externalId: data.orderId, card: { maxInstallments: paymentInstallments(data.quantities), passFeesToCustomer: false } }));
    if (!checkout.devMode || checkout.amount !== total) throw new Error("O pagamento retornado não corresponde ao pedido de teste.");
    const url = safePaymentUrl(checkout.url);
    const updated = await supabaseAdmin.from("ticket_orders").update({ provider_id: checkout.id, payment_url: url, status: checkout.status, dev_mode: checkout.devMode }).eq("id", data.orderId).eq("access_hash", hash);
    if (updated.error) throw new Error("O pagamento foi preparado, mas não foi possível registrar o pedido. Não tente pagar novamente.");
    return { url, total, orderId: data.orderId };
  } catch (error) {
    await supabaseAdmin.from("ticket_orders").update({ status: "FAILED" }).eq("id", data.orderId).is("provider_id", null);
    throw error;
  }
}

export async function checkPayment(data: PaymentAccess) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const order = await supabaseAdmin.from("ticket_orders").select("provider_id, total_cents, dev_mode").eq("id", data.orderId).eq("access_hash", hash).maybeSingle();
  if (order.error || !order.data?.provider_id) throw new Error("Pedido não encontrado ou acesso inválido.");
  const checkout = checkoutSchema.parse(await provider(`checkouts/get?id=${encodeURIComponent(order.data.provider_id)}`));
  const paid = verifiedPayment(checkout, order.data.total_cents);
  if (checkout.amount !== order.data.total_cents || !checkout.devMode) throw new Error("O pagamento não corresponde ao pedido.");
  const updated = await supabaseAdmin.from("ticket_orders").update({ status: paid ? "PAID" : checkout.status === "PAID" ? "REVIEW" : checkout.status }).eq("id", data.orderId).eq("access_hash", hash);
  if (updated.error) throw new Error("Não foi possível registrar a confirmação. Tente verificar novamente.");
  return { paid, status: paid ? "PAID" : checkout.status === "PAID" ? "REVIEW" : checkout.status };
}