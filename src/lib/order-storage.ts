import type { OrderItemSnapshot } from "./ticket-delivery";
import { isAbadaSize } from "./ticket-selection";

export const LAST_ORDER_STORAGE_KEY = "gorila:last-order";

export type StoredPayment = {
  orderId: string;
  accessToken: string;
  qrCode: string;
  pixCode: string;
  expiresAt: string | null;
  status: string;
  total: number;
  items: OrderItemSnapshot[];
};

const STORED_STATUSES = new Set(["PENDING", "PAID", "REVIEW", "FAILED"]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function isUuid(value: unknown): value is string {
  return (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  );
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= 0;
}

function isStoredItem(value: unknown): value is OrderItemSnapshot {
  if (!isRecord(value)) return false;
  const sizes = value["abadaSizes"];
  if (
    sizes !== undefined &&
    !(
      Array.isArray(sizes) &&
      sizes.length <= 200 &&
      sizes.every((size) => typeof size === "string" && isAbadaSize(size))
    )
  ) {
    return false;
  }
  const ticketId = value["ticketId"];
  const quantity = value["quantity"];
  return (
    typeof ticketId === "string" &&
    ticketId.length > 0 &&
    typeof value["name"] === "string" &&
    typeof value["suffix"] === "string" &&
    isNonNegativeInteger(value["price"]) &&
    isNonNegativeInteger(value["fee"]) &&
    typeof value["abada"] === "boolean" &&
    typeof value["copo"] === "boolean" &&
    typeof quantity === "number" &&
    Number.isSafeInteger(quantity) &&
    quantity > 0
  );
}

function browserStorage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : (window.localStorage ?? null);
  } catch {
    return null;
  }
}

/** Guarda o acesso do último pedido neste navegador para reabrir o Pix ou os ingressos depois de recarregar. */
export function saveStoredPayment(payment: StoredPayment) {
  try {
    browserStorage()?.setItem(LAST_ORDER_STORAGE_KEY, JSON.stringify(payment));
  } catch {
    // Armazenamento indisponível: a entrega continua funcionando enquanto a página estiver aberta.
  }
}

export function readStoredPayment(): StoredPayment | null {
  try {
    const raw = browserStorage()?.getItem(LAST_ORDER_STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as unknown;
    if (!isRecord(value)) return null;
    const orderId = value["orderId"];
    const accessToken = value["accessToken"];
    const qrCode = value["qrCode"];
    const pixCode = value["pixCode"];
    const total = value["total"];
    const items = value["items"];
    if (
      !isUuid(orderId) ||
      !isUuid(accessToken) ||
      typeof qrCode !== "string" ||
      qrCode.length === 0 ||
      typeof pixCode !== "string" ||
      pixCode.length === 0 ||
      typeof total !== "number" ||
      !Number.isSafeInteger(total) ||
      total <= 0 ||
      !Array.isArray(items) ||
      items.length === 0 ||
      items.length > 200 ||
      !items.every(isStoredItem)
    ) {
      return null;
    }
    const itemsTotal = items.reduce(
      (sum, item) => sum + (item.price + item.fee) * item.quantity,
      0,
    );
    if (itemsTotal !== total) return null;
    const status = value["status"];
    const expiresAt = value["expiresAt"];
    return {
      orderId,
      accessToken,
      qrCode,
      pixCode,
      expiresAt:
        typeof expiresAt === "string" && !Number.isNaN(Date.parse(expiresAt)) ? expiresAt : null,
      status: typeof status === "string" && STORED_STATUSES.has(status) ? status : "PENDING",
      total,
      items: items as OrderItemSnapshot[],
    };
  } catch {
    return null;
  }
}

export function clearStoredPayment() {
  try {
    browserStorage()?.removeItem(LAST_ORDER_STORAGE_KEY);
  } catch {
    // Sem armazenamento disponível não há nada para limpar.
  }
}
