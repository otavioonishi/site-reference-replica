import { z } from "zod";
import { misticAmountCents, verifiedMisticPayment, type MisticPaymentSelection, type PaymentAccess } from "./payment-selection";
import { ticketTotal } from "./ticket-selection";

const API_BASE = "https://api.misticpay.com/api";

const createSchema = z.object({
  data: z.object({
    transactionId: z.union([z.string().min(1), z.number().int().positive()]),
    transactionAmount: z.number().positive(),
    transactionState: z.string().min(1),
    qrCodeBase64: z.string().max(200000).regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
    copyPaste: z.string().min(20).max(4096),
  }),
});

const checkSchema = z.object({
  transaction: z.object({
    transactionId: z.union([z.string().min(1), z.number().int().positive()]),
    value: z.number().positive(),
    transactionState: z.string().min(1),
    endToEndId: z.string().nullish(),
  }),
});

type MisticTransaction = z.infer<typeof createSchema>["data"];

function authorization() {
  const publicKey = process.env["MISTICPAY_PUBLIC_KEY"]?.trim();
  const secretKey = process.env["MISTICPAY_SECRET_KEY"]?.trim();
  if (!publicKey || !secretKey) {
    throw new Error("A conexão com a MisticPay não está configurada. Cadastre as credenciais da conta no servidor.");
  }
  return `Basic ${btoa(`${publicKey}:${secretKey}`)}`;
}

async function provider(path: string, body: object) {
  const response = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: { Authorization: authorization(), "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(25000),
  });
  const payload = await response.json().catch(() => null) as { message?: string; error?: unknown } | null;
  if (!response.ok || !payload) {
    // Never log raw provider responses: they may contain private customer data or echoed credentials.
    console.error("MisticPay request failed", { status: response.status, endpoint: path });
    if (response.status === 401) throw new Error("As credenciais da MisticPay foram recusadas. Gere uma nova chave de acesso (pk_/sk_) no painel com os escopos de criação e consulta de transações.");
    if (response.status === 403) throw new Error("A chave da MisticPay não tem permissão para criar ou consultar cobranças Pix.");
    if (response.status === 400) throw new Error("A MisticPay recusou os dados do pedido. Confira o nome e o CPF do pagador e tente novamente.");
    throw new Error(`Não foi possível concluir a solicitação à MisticPay (${response.status}). Confira a conexão e tente novamente.`);
  }
  return payload;
}

async function accessHash(value: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
}

function orderStatus(state: string) {
  if (state === "COMPLETO") return "PAID";
  if (state === "FALHA" || state === "CANCELADO") return "FAILED";
  return "PENDING";
}

async function getTransaction(providerId: string) {
  return checkSchema.parse(await provider("/transactions/check", { transactionId: providerId })).transaction;
}

function paymentResult(payment: MisticTransaction, total: number, orderId: string) {
  // A API devolve transactionAmount em reais (ex.: 38.5 = R$ 38,50), não em centavos.
  if (misticAmountCents(payment.transactionAmount) !== total) throw new Error("O valor retornado pela MisticPay não corresponde ao pedido.");
  return {
    qrCode: payment.qrCodeBase64,
    pixCode: payment.copyPaste,
    expiresAt: null as string | null,
    status: orderStatus(payment.transactionState),
    total,
    orderId,
  };
}

export async function createPayment(data: MisticPaymentSelection) {
  authorization();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const total = ticketTotal(data.quantities);
  const inserted = await supabaseAdmin.from("ticket_orders").insert({
    id: data.orderId,
    access_hash: hash,
    quantities: data.quantities,
    total_cents: total,
    dev_mode: false,
    status: "CREATING",
  });
  if (inserted.error) {
    const existing = await supabaseAdmin.from("ticket_orders").select("access_hash, provider_id, total_cents, status").eq("id", data.orderId).maybeSingle();
    if (!existing.data || existing.data.access_hash !== hash || existing.data.total_cents !== total) throw new Error("Não foi possível preparar o pedido.");
    if (existing.data.provider_id) throw new Error("Este Pix já foi gerado para este pedido. Inicie uma nova seleção para obter outro QR Code.");
    throw new Error("Este pedido já está em processamento. Aguarde ou inicie uma nova seleção.");
  }
  try {
    const payment = createSchema.parse(await provider("/transactions/create", {
      amount: Number((total / 100).toFixed(2)),
      payerName: data.payerName,
      payerDocument: data.payerDocument,
      description: `Bloco do Gorila - pedido ${data.orderId}`,
      transactionId: data.orderId,
    }));
    const result = paymentResult(payment.data, total, data.orderId);
    const updated = await supabaseAdmin.from("ticket_orders").update({ provider_id: String(payment.data.transactionId), status: result.status, dev_mode: false }).eq("id", data.orderId).eq("access_hash", hash);
    if (updated.error) throw new Error("O Pix foi preparado, mas não foi possível registrar o pedido. Não tente pagar novamente.");
    return result;
  } catch (error) {
    await supabaseAdmin.from("ticket_orders").update({ status: "FAILED" }).eq("id", data.orderId).eq("access_hash", hash).is("provider_id", null);
    throw error;
  }
}

export async function checkPayment(data: PaymentAccess) {
  authorization();
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const hash = await accessHash(data.accessToken);
  const order = await supabaseAdmin.from("ticket_orders").select("provider_id, total_cents, dev_mode").eq("id", data.orderId).eq("access_hash", hash).maybeSingle();
  if (order.error || !order.data?.provider_id || order.data.dev_mode !== false) throw new Error("Pedido não encontrado ou acesso inválido.");
  const transaction = await getTransaction(order.data.provider_id);
  if (String(transaction.transactionId) !== order.data.provider_id) throw new Error("A transação retornada não corresponde ao pedido.");
  const amountCents = misticAmountCents(transaction.value);
  if (amountCents !== order.data.total_cents) throw new Error("O pagamento não corresponde ao valor do pedido.");
  const paid = verifiedMisticPayment({ state: transaction.transactionState, amountCents }, order.data.total_cents);
  const status = paid ? "PAID" : transaction.transactionState === "COMPLETO" ? "REVIEW" : orderStatus(transaction.transactionState);
  const updated = await supabaseAdmin.from("ticket_orders").update({ status }).eq("id", data.orderId).eq("access_hash", hash);
  if (updated.error) throw new Error("Não foi possível registrar a confirmação. Tente verificar novamente.");
  return { paid, status };
}
