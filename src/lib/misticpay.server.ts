import { z } from "zod";
import {
  matchesMisticTransaction,
  misticAmountCents,
  misticOrderStatus,
  misticPaymentStatus,
  nextOrderStatus,
  type MisticPaymentSelection,
  type PaymentAccess,
} from "./payment-selection";
import { accessHash } from "./order-access.server";
import { ticketTotal } from "./ticket-selection";
import { buildOrderItems, packOrderSelection } from "./ticket-delivery";
import { publicError } from "./public-error";
import { supabaseAdmin } from "@/integrations/supabase/client.server";

const API_BASE = "https://api.misticpay.com/api";
const PROVIDER_TIMEOUT_MS = 15_000;
const DATABASE_TIMEOUT_MS = 8_000;

/** Garante que nenhuma consulta ao banco prenda a geração do Pix indefinidamente. */
function dbTimeout<T>(query: PromiseLike<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    Promise.resolve(query),
    new Promise<never>((_, reject) => {
      timer = setTimeout(
        () => reject(publicError("O banco de pedidos demorou para responder. Tente novamente.")),
        DATABASE_TIMEOUT_MS,
      );
    }),
  ]).finally(() => {
    if (timer) clearTimeout(timer);
  });
}

const createSchema = z.object({
  data: z.object({
    transactionId: z.union([z.string().min(1), z.number().int().positive()]),
    transactionAmount: z.coerce.number().positive(),
    transactionState: z.string().min(1),
    qrCodeBase64: z
      .string()
      .max(200000)
      .regex(/^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/),
    copyPaste: z.string().min(20).max(4096),
  }),
});

const checkSchema = z.object({
  transaction: z.object({
    transactionId: z.union([z.string().min(1), z.number().int().positive()]),
    value: z.coerce.number().positive(),
    transactionState: z.string().min(1),
    endToEndId: z.string().nullish(),
  }),
});

type MisticTransaction = z.infer<typeof createSchema>["data"];

/** Valida apenas a presença das variáveis; nunca expõe valores de segredos. */
export function requirePaymentConfig() {
  const missing = [
    [
      "MISTICPAY_PUBLIC_KEY",
      "MISTICPAY_SECRET_KEY",
      "SUPABASE_URL",
      "SUPABASE_SERVICE_ROLE_KEY",
    ] as const,
  ]
    .flat()
    .filter((name) => !process.env[name]?.trim());
  if (missing.length > 0) {
    throw publicError(
      `Configuração de pagamento incompleta neste ambiente. Cadastre nos Secrets do servidor: ${missing.join(", ")}.`,
    );
  }
}

function authorization() {
  requirePaymentConfig();
  const publicKey = process.env["MISTICPAY_PUBLIC_KEY"]!.trim();
  const secretKey = process.env["MISTICPAY_SECRET_KEY"]!.trim();
  return `Basic ${btoa(`${publicKey}:${secretKey}`)}`;
}

async function provider(path: string, body: object) {
  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method: "POST",
      headers: { Authorization: authorization(), "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(PROVIDER_TIMEOUT_MS),
    });
  } catch (error) {
    if (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError")) {
      throw publicError("A MisticPay demorou para responder. Tente novamente.");
    }
    throw publicError(
      "Não foi possível conectar à MisticPay. Verifique sua internet e tente novamente.",
    );
  }
  const payload = (await response.json().catch(() => null)) as {
    message?: string;
    error?: unknown;
  } | null;
  if (!response.ok || !payload) {
    // Never log raw provider responses: they may contain private customer data or echoed credentials.
    console.error("MisticPay request failed", { status: response.status, endpoint: path });
    if (response.status === 401)
      throw publicError(
        "As credenciais da MisticPay foram recusadas. Confira as chaves pk_/sk_ cadastradas nos Secrets do servidor.",
      );
    if (response.status === 403)
      throw publicError(
        "A chave da MisticPay não tem permissão para criar ou consultar cobranças Pix.",
      );
    if (response.status === 400)
      throw publicError(
        "A MisticPay recusou os dados do pedido. Confira o nome e o CPF do pagador e tente novamente.",
      );
    throw publicError(
      `Não foi possível concluir a solicitação à MisticPay (HTTP ${response.status}). Tente novamente.`,
    );
  }
  return payload;
}

async function getTransaction(orderId: string, providerId?: string | null) {
  try {
    return checkSchema.parse(await provider("/transactions/check", { transactionId: orderId }))
      .transaction;
  } catch (error) {
    // A consulta costuma aceitar o transactionId que enviamos na criação; se a API só
    // reconhecer o id interno devolvido por ela, tenta esse identificador antes de falhar.
    if (!providerId || providerId === orderId) throw error;
    try {
      return checkSchema.parse(await provider("/transactions/check", { transactionId: providerId }))
        .transaction;
    } catch {
      throw error;
    }
  }
}

function paymentResult(payment: MisticTransaction, total: number, orderId: string) {
  // Criar e consultar devolvem o valor em reais (ex.: 902 = R$ 902,00).
  if (misticAmountCents(payment.transactionAmount) !== total)
    throw new Error("O valor retornado pela MisticPay não corresponde ao pedido.");
  return {
    qrCode: payment.qrCodeBase64,
    pixCode: payment.copyPaste,
    expiresAt: null as string | null,
    status: misticOrderStatus(payment.transactionState),
    total,
    orderId,
  };
}

/** Aquece módulos, conexão com o Supabase e DNS/TLS da MisticPay enquanto o pagador preenche os dados. */
export async function preparePayment() {
  authorization();
  await Promise.allSettled([
    supabaseAdmin.from("ticket_orders").select("id", { head: true }).limit(1),
    fetch(`${API_BASE}/`, {
      method: "HEAD",
      signal: AbortSignal.timeout(5000),
      headers: { Authorization: authorization() },
    }),
  ]);
}

function logCreateTiming(
  orderId: string,
  timings: { insertMs: number; providerMs: number; updateMs: number; totalMs: number },
) {
  if (process.env["NODE_ENV"] !== "production" || timings.totalMs >= 5000) {
    console.info("MisticPay: tempo para gerar Pix", {
      order: orderId.slice(0, 8),
      ...timings,
    });
  }
}

export async function createPayment(data: MisticPaymentSelection) {
  const startedAt = Date.now();
  authorization();
  const hash = await accessHash(data.accessToken);
  const total = ticketTotal(data.quantities);
  const items = buildOrderItems(data.quantities, data.abadaSizes);
  const insertStartedAt = Date.now();
  const inserted = await dbTimeout(
    supabaseAdmin.from("ticket_orders").insert({
      id: data.orderId,
      access_hash: hash,
      quantities: packOrderSelection(data.quantities, items),
      total_cents: total,
      dev_mode: false,
      status: "CREATING",
    }),
  );
  const insertMs = Date.now() - insertStartedAt;
  if (inserted.error) {
    const existing = await dbTimeout(
      supabaseAdmin
        .from("ticket_orders")
        .select("access_hash, provider_id, total_cents, status")
        .eq("id", data.orderId)
        .maybeSingle(),
    );
    if (!existing.data || existing.data.access_hash !== hash || existing.data.total_cents !== total)
      throw publicError("Não foi possível preparar o pedido.");
    if (existing.data.provider_id)
      throw publicError(
        "Este Pix já foi gerado para este pedido. Inicie uma nova seleção para obter outro QR Code.",
      );
    throw publicError("Este pedido já está em processamento. Aguarde ou inicie uma nova seleção.");
  }
  try {
    const providerStartedAt = Date.now();
    const payment = createSchema.parse(
      await provider("/transactions/create", {
        amount: Number((total / 100).toFixed(2)),
        payerName: data.payerName,
        payerDocument: data.payerDocument,
        description: `Bloco do Gorila - pedido ${data.orderId}`,
        transactionId: data.orderId,
      }),
    );
    const providerMs = Date.now() - providerStartedAt;
    const result = paymentResult(payment.data, total, data.orderId);
    const updateStartedAt = Date.now();
    const updated = await dbTimeout(
      supabaseAdmin
        .from("ticket_orders")
        .update({
          provider_id: String(payment.data.transactionId),
          status: result.status,
          dev_mode: false,
        })
        .eq("id", data.orderId)
        .eq("access_hash", hash),
    );
    const updateMs = Date.now() - updateStartedAt;
    if (updated.error)
      throw publicError(
        "O Pix foi preparado, mas não foi possível registrar o pedido. Não tente pagar novamente.",
      );
    logCreateTiming(data.orderId, {
      insertMs,
      providerMs,
      updateMs,
      totalMs: Date.now() - startedAt,
    });
    return { ...result, items };
  } catch (error) {
    await dbTimeout(
      supabaseAdmin
        .from("ticket_orders")
        .update({ status: "FAILED" })
        .eq("id", data.orderId)
        .eq("access_hash", hash)
        .is("provider_id", null),
    ).catch(() => undefined);
    throw error;
  }
}

export async function checkPayment(data: PaymentAccess) {
  authorization();
  const hash = await accessHash(data.accessToken);
  const order = await dbTimeout(
    supabaseAdmin
      .from("ticket_orders")
      .select("provider_id, total_cents, dev_mode, status")
      .eq("id", data.orderId)
      .eq("access_hash", hash)
      .maybeSingle(),
  );
  if (order.error || !order.data?.provider_id || order.data.dev_mode !== false)
    throw publicError("Pedido não encontrado ou acesso inválido.");
  const previousStatus = order.data.status;
  if (previousStatus === "PAID") return { paid: true, status: "PAID" as const };
  // Como enviamos um transactionId customizado (o id do pedido), a consulta usa esse id.
  const transaction = await getTransaction(data.orderId, order.data.provider_id);
  if (
    !matchesMisticTransaction(
      String(transaction.transactionId),
      order.data.provider_id,
      data.orderId,
    )
  )
    throw new Error("A transação retornada não corresponde ao pedido.");
  const amountCents = misticAmountCents(transaction.value);
  // Valor divergente nunca libera ingressos: se a MisticPay disser COMPLETO, o pedido vai para conferência.
  const result = misticPaymentStatus(
    transaction.transactionState,
    amountCents,
    order.data.total_cents,
  );
  const statusUpdate = nextOrderStatus(previousStatus, result.status);
  if (!statusUpdate) return { paid: true, status: "PAID" as const };
  // O polling é frequente: não grava no banco quando o status não mudou.
  if (statusUpdate === previousStatus) return result;
  const update = supabaseAdmin
    .from("ticket_orders")
    .update({ status: statusUpdate })
    .eq("id", data.orderId)
    .eq("access_hash", hash);
  const updated = await (statusUpdate === "PAID"
    ? update.select("status")
    : update.neq("status", "PAID").select("status"));
  if (updated.error)
    throw new Error("Não foi possível registrar a confirmação. Tente verificar novamente.");
  const storedStatus = updated.data?.[0]?.status;
  if (storedStatus === "PAID") return { paid: true, status: "PAID" as const };
  if (storedStatus === undefined) {
    // Outra verificação pode ter marcado o pedido como pago entre a leitura e a gravação.
    const current = await supabaseAdmin
      .from("ticket_orders")
      .select("status")
      .eq("id", data.orderId)
      .eq("access_hash", hash)
      .maybeSingle();
    if (current.data?.status === "PAID") return { paid: true, status: "PAID" as const };
  }
  return result;
}
