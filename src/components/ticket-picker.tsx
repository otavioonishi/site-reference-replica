import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import {
  createMisticPayment,
  checkMisticPayment,
  prepareMisticPayment,
} from "@/lib/misticpay.functions";
import { getOrderTickets } from "@/lib/ticket-delivery.functions";
import type { IssuedTicket, OrderItemSnapshot, ReceiptItem } from "@/lib/ticket-delivery";
import {
  isValidCpf,
  type MisticPaymentSelection,
  type PaymentAccess,
} from "@/lib/payment-selection";
import {
  clearStoredPayment,
  readStoredPayment,
  saveStoredPayment,
  type StoredPayment,
} from "@/lib/order-storage";
import { ArrowLeft, Check, ChevronRight, ChevronUp, Copy, Plus, Minus, QrCode } from "lucide-react";
import {
  ABADA_SIZES,
  abadaQuantity,
  allTickets,
  isAbadaSize,
  MAX_QUANTITY_PER_TICKET,
  money,
  ticketGroups,
  ticketTotal,
  type AbadaSize,
  type GroupId,
  type Ticket,
} from "@/lib/ticket-selection";
import passaporte from "@/assets/ingresso-passaporte.asset.json";
import sabado from "@/assets/ingresso-sabado.asset.json";
import domingo from "@/assets/ingresso-domingo.asset.json";
import segunda from "@/assets/ingresso-segunda.asset.json";
import terca from "@/assets/ingresso-terca.asset.json";
import loja from "@/assets/ingresso-loja.asset.json";

class PaymentTimeoutError extends Error {}

const options: { name: string; price: string; image: string; group?: GroupId }[] = [
  { name: "Passaporte", price: "R$ 250,00", image: passaporte.url, group: "passaporte" },
  { name: "06 de fevereiro - Sábado", price: "R$ 70,00", image: sabado.url, group: "sabado" },
  { name: "07 de fevereiro - Domingo", price: "R$ 70,00", image: domingo.url, group: "domingo" },
  { name: "08 de fevereiro - Segunda", price: "R$ 70,00", image: segunda.url, group: "segunda" },
  { name: "09 de fevereiro - Terça", price: "R$ 70,00", image: terca.url, group: "terca" },
  { name: "Loja", price: "R$ 20,00", image: loja.url, group: "loja" },
];

type TicketWithQr = IssuedTicket & { qrCode: string };
type IssuedDelivery = { tickets: TicketWithQr[]; receiptItems: ReceiptItem[] };

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

function updateStoredStatus(orderId: string, status: string) {
  const stored = readStoredPayment();
  if (stored && stored.orderId === orderId && stored.status !== status && stored.status !== "PAID")
    saveStoredPayment({ ...stored, status });
}

export function TicketPicker() {
  const [selected, setSelected] = useState<(typeof options)[number] | null>(null);
  const [selection, setSelection] = useState<{
    quantities: Record<string, number>;
    abadaSizes: Record<string, (AbadaSize | "")[]>;
  }>({ quantities: {}, abadaSizes: {} });
  const { quantities, abadaSizes } = selection;
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [sizesOpen, setSizesOpen] = useState(false);
  const [payerOpen, setPayerOpen] = useState(false);
  const [payerName, setPayerName] = useState("");
  const [payerDocument, setPayerDocument] = useState("");
  const [message, setMessage] = useState("");
  const [payment, setPayment] = useState<StoredPayment | null>(null);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ticketsOpen, setTicketsOpen] = useState(false);
  const [issued, setIssued] = useState<IssuedDelivery | null>(null);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [slowCreation, setSlowCreation] = useState(false);
  const createPayment = useServerFn(createMisticPayment);
  const checkPayment = useServerFn(checkMisticPayment);
  const preparePayment = useServerFn(prepareMisticPayment);
  const loadTickets = useServerFn(getOrderTickets);
  const activeOrderRef = useRef<string | null>(null);
  const paidRef = useRef(false);
  function updatePaid(value: boolean) {
    paidRef.current = value;
    setPaid(value);
  }
  const creation = useMutation({
    mutationFn: async (variables: { data: MisticPaymentSelection }) => {
      const signal = AbortSignal.timeout(20_000);
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          createPayment({ ...variables, signal }),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new PaymentTimeoutError()), 18_000);
          }),
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    onSuccess: (result, variables) => {
      if (result.ok) {
        const stored: StoredPayment = {
          ...result.payment,
          accessToken: variables.data.accessToken,
        };
        activeOrderRef.current = stored.orderId;
        saveStoredPayment(stored);
        setPayment(stored);
        updatePaid(result.payment.status === "PAID");
        setCopied(false);
        setMessage("");
      } else setMessage(result.error);
    },
    onError: (error) =>
      setMessage(
        error instanceof PaymentTimeoutError ||
          (error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError"))
          ? "O Pix demorou para ser gerado. Tente novamente; se alguma cobrança já apareceu no seu banco, aguarde antes de repetir."
          : "Não foi possível preparar o pagamento. Tente novamente.",
      ),
  });
  const confirmation = useMutation({
    mutationFn: (variables: { data: PaymentAccess }) => checkPayment(variables),
    onSuccess: (result, variables) => {
      const orderId = variables.data.orderId;
      if (activeOrderRef.current !== orderId) return;
      if (!result.ok) {
        setMessage(result.error);
        return;
      }
      const status = result.payment.status;
      // Uma resposta antiga de verificação não pode desfazer um pagamento já confirmado.
      if (!result.payment.paid && paidRef.current) return;
      setPayment((previous) =>
        previous && previous.orderId === orderId && previous.status !== status
          ? { ...previous, status }
          : previous,
      );
      updateStoredStatus(orderId, status);
      updatePaid(result.payment.paid);
      setMessage(
        result.payment.paid
          ? "Pagamento confirmado pela MisticPay. Seus ingressos estão prontos."
          : status === "REVIEW"
            ? "Pagamento em conferência. Não faça outro pagamento."
            : status === "FAILED"
              ? "Este Pix expirou ou foi cancelado. Se você já pagou, aguarde alguns minutos antes de gerar outro Pix."
              : "A MisticPay ainda não confirmou o pagamento. Conclua o Pix e verifique novamente.",
      );
    },
    onError: () => setMessage("Não foi possível verificar agora. Tente novamente."),
  });
  const delivery = useMutation({
    mutationFn: (variables: { data: PaymentAccess }) => loadTickets(variables),
    onSuccess: (result, variables) => {
      if (activeOrderRef.current !== variables.data.orderId) return;
      if (result.ok) {
        setIssued({ tickets: result.tickets, receiptItems: result.receiptItems });
        setTicketsOpen(true);
        setMessage("");
      } else setMessage(result.error);
    },
    onError: () => setMessage("Não foi possível carregar os ingressos. Tente novamente."),
  });

  useEffect(() => {
    activeOrderRef.current = payment?.orderId ?? null;
  }, [payment?.orderId]);

  useEffect(() => {
    const stored = readStoredPayment();
    if (!stored) return;
    activeOrderRef.current = stored.orderId;
    setPayment(stored);
    updatePaid(stored.status === "PAID");
  }, []);

  const creating = creation.isPending;
  useEffect(() => {
    if (!payerOpen || payment) return;
    // Aquece o módulo e o cliente do Supabase enquanto o pagador preenche os dados.
    void preparePayment({ data: {} }).catch(() => undefined);
  }, [payerOpen, payment, preparePayment]);

  useEffect(() => {
    if (!creating) {
      setSlowCreation(false);
      return;
    }
    const timer = setTimeout(() => setSlowCreation(true), 4000);
    return () => clearTimeout(timer);
  }, [creating]);

  const resumeOrderId = payment?.orderId;
  const resumeAccessToken = payment?.accessToken;
  const slowPolling = payment?.status === "FAILED" || payment?.status === "REVIEW";
  useEffect(() => {
    if (!resumeOrderId || !resumeAccessToken || paid) return;
    const orderId = resumeOrderId;
    const accessToken = resumeAccessToken;
    let cancelled = false;
    let inFlight = false;
    async function verify() {
      if (cancelled || inFlight) return;
      inFlight = true;
      try {
        const result = await checkPayment({ data: { orderId, accessToken } });
        if (cancelled || !result.ok) return;
        if (!result.payment.paid && paidRef.current) return;
        const status = result.payment.status;
        setPayment((previous) =>
          previous && previous.orderId === orderId && previous.status !== status
            ? { ...previous, status }
            : previous,
        );
        updateStoredStatus(orderId, status);
        if (result.payment.paid) {
          updatePaid(true);
          setMessage("Pagamento confirmado pela MisticPay. Seus ingressos estão prontos.");
        } else if (status === "REVIEW") {
          setMessage("Pagamento em conferência. Não faça outro pagamento.");
        } else if (status === "FAILED") {
          setMessage(
            "Este Pix expirou ou foi cancelado. Se você já pagou, aguarde alguns minutos antes de gerar outro Pix.",
          );
        }
      } catch {
        // Sem conexão ou erro temporário: tenta novamente no próximo ciclo.
      } finally {
        inFlight = false;
      }
    }
    const first = setTimeout(verify, 800);
    // Depois de expirado ou em conferência, verifica com menos frequência.
    const interval = setInterval(verify, slowPolling ? 15000 : 5000);
    return () => {
      cancelled = true;
      clearTimeout(first);
      clearInterval(interval);
    };
  }, [resumeOrderId, resumeAccessToken, paid, checkPayment, slowPolling]);

  const total = ticketTotal(quantities);
  const tickets: readonly Ticket[] | undefined = selected?.group
    ? ticketGroups[selected.group]
    : undefined;
  const selectedTickets = allTickets.filter((ticket) => (quantities[ticket.id] ?? 0) > 0);
  const abadaUnits = allTickets.flatMap((ticket) =>
    ticket.abada
      ? Array.from({ length: Math.max(0, quantities[ticket.id] ?? 0) }, (_, position) => ({
          ticket,
          index: position + 1,
          count: Math.max(0, quantities[ticket.id] ?? 0),
        }))
      : [],
  );
  const sizesComplete = abadaUnits.every(({ ticket, index }) =>
    Boolean(abadaSizes[ticket.id]?.[index - 1]),
  );
  const payerDocumentDigits = payerDocument.replace(/\D/g, "");
  const payerDocumentValid = isValidCpf(payerDocumentDigits);
  const summaryItems = payment
    ? payment.items.map((item) => ({
        key: item.ticketId,
        label: `${item.quantity} × ${item.name}${item.suffix}${
          item.abada && item.abadaSizes?.length ? ` — Abadás: ${item.abadaSizes.join(", ")}` : ""
        }`,
        total: (item.price + item.fee) * item.quantity,
      }))
    : selectedTickets.map((ticket) => ({
        key: ticket.id,
        label: `${quantities[ticket.id]} × ${ticket.name}${ticket.suffix}${selectedSizesLabel(ticket)}`,
        total: (ticket.price + ticket.fee) * (quantities[ticket.id] ?? 0),
      }));
  const summaryTotal = payment ? payment.total : total;

  function changeQuantity(id: string, amount: number) {
    setSelection((previous) => {
      const nextQuantity = Math.min(
        MAX_QUANTITY_PER_TICKET,
        Math.max(0, (previous.quantities[id] ?? 0) + amount),
      );
      const currentSizes = previous.abadaSizes[id] ?? [];
      const isAbada = allTickets.some((ticket) => ticket.id === id && ticket.abada);
      const nextSizes: (AbadaSize | "")[] = isAbada
        ? nextQuantity > currentSizes.length
          ? [
              ...currentSizes,
              ...Array.from({ length: nextQuantity - currentSizes.length }, () => "" as const),
            ]
          : currentSizes.slice(0, nextQuantity)
        : currentSizes;
      return {
        quantities: { ...previous.quantities, [id]: nextQuantity },
        abadaSizes: { ...previous.abadaSizes, [id]: nextSizes },
      };
    });
    setMessage("");
  }

  function setAbadaSize(ticketId: string, index: number, size: AbadaSize) {
    setSelection((previous) => {
      const sizes = [...(previous.abadaSizes[ticketId] ?? [])];
      sizes[index - 1] = size;
      return { ...previous, abadaSizes: { ...previous.abadaSizes, [ticketId]: sizes } };
    });
    setMessage("");
  }

  function abadaSizesPayload() {
    const payload: Record<string, AbadaSize[]> = {};
    for (const ticket of allTickets) {
      if (!ticket.abada || (quantities[ticket.id] ?? 0) === 0) continue;
      payload[ticket.id] = (abadaSizes[ticket.id] ?? []).filter(
        (size): size is AbadaSize => size !== "",
      );
    }
    return payload;
  }

  function selectedSizesLabel(ticket: Ticket) {
    const sizes = abadaSizes[ticket.id] ?? [];
    return ticket.abada && sizes.length > 0
      ? ` — Abadás: ${sizes.map((size) => size || "—").join(", ")}`
      : "";
  }

  function retryPayment() {
    if (!payment) return;
    const nextQuantities: Record<string, number> = {};
    const nextSizes: Record<string, (AbadaSize | "")[]> = {};
    let missingSizes = false;
    for (const item of payment.items) {
      nextQuantities[item.ticketId] = item.quantity;
      if (!item.abada) continue;
      const sizes = Array.from(
        { length: item.quantity },
        (_, position) => item.abadaSizes?.[position] ?? "",
      );
      if (sizes.some((size) => !size)) missingSizes = true;
      nextSizes[item.ticketId] = sizes;
    }
    activeOrderRef.current = null;
    clearStoredPayment();
    setPayment(null);
    updatePaid(false);
    setTicketsOpen(false);
    setIssued(null);
    setSelection({ quantities: nextQuantities, abadaSizes: nextSizes });
    setSelected(null);
    setSizesOpen(missingSizes);
    setPayerOpen(!missingSizes);
    setMessage("");
    setCopied(false);
  }

  async function downloadPdf() {
    if (!issued) return;
    setDownloadingPdf(true);
    setMessage("");
    try {
      const { downloadTicketsPdf } = await import("@/lib/ticket-pdf");
      await downloadTicketsPdf(issued);
    } catch {
      setMessage("Não foi possível gerar o PDF agora. Tente novamente ou use a opção Imprimir.");
    } finally {
      setDownloadingPdf(false);
    }
  }

  async function copyPixCode() {
    if (!payment) return;
    try {
      await navigator.clipboard.writeText(payment.pixCode);
      setCopied(true);
      setMessage("");
    } catch {
      setCopied(false);
      setMessage("Não foi possível copiar automaticamente. Toque no código e selecione Copiar.");
    }
  }

  return (
    <div className="ticket-picker">
      <div className="ticket-scroll">
        {payment ? (
          <>
            <div className="ticket-payment-heading">
              <div>
                <span className="ticket-test-badge">PIX · MISTICPAY</span>
                <h2 id="ticket-title">{paid ? "Pagamento confirmado" : "Pague com Pix"}</h2>
              </div>
              <QrCode size={28} aria-hidden="true" />
            </div>
            <p>As taxas já estão incluídas. Confira o valor antes de concluir o pagamento.</p>
            {paid ? (
              ticketsOpen ? (
                <>
                  <div className="ticket-detail-heading">
                    <button
                      className="ticket-back"
                      aria-label="Voltar ao resumo do pagamento"
                      onClick={() => setTicketsOpen(false)}
                    >
                      <ArrowLeft size={20} />
                    </button>
                    <h2 id="ticket-title">Seus ingressos</h2>
                  </div>
                  <p>
                    Apresente o QR Code de cada ingresso e de cada voucher de abadá. Você também
                    pode baixar o PDF dos ingressos ou imprimir esta página.
                  </p>
                  <div className="ticket-delivery">
                    {issued && issued.tickets.length > 0 && (
                      <div className="ticket-passes">
                        {issued.tickets.map((ticket) => (
                          <article className="ticket-pass" key={ticket.code}>
                            <img
                              src={ticket.qrCode}
                              alt={`QR Code ${ticket.kind === "abada" ? "do voucher de abadá" : "do ingresso"} ${ticket.code}`}
                              width="160"
                              height="160"
                            />
                            <div>
                              <strong>
                                {ticket.kind === "abada"
                                  ? `Retirada de abadá — Tamanho ${ticket.abadaSize ?? "a confirmar"}`
                                  : `${ticket.name}${ticket.suffix}`}
                              </strong>
                              <span>
                                {ticket.kind === "abada"
                                  ? `${ticket.name}${ticket.suffix} · Voucher ${ticket.index}`
                                  : `Ingresso ${ticket.index}`}
                              </span>
                              <code>{ticket.code}</code>
                            </div>
                          </article>
                        ))}
                      </div>
                    )}
                    {issued && issued.receiptItems.length > 0 && (
                      <div className="ticket-receipts">
                        <h3>Também faz parte do pedido</h3>
                        {issued.receiptItems.map((item) => (
                          <p key={item.ticketId}>
                            <strong>
                              {item.quantity} × {item.name}
                              {item.suffix}
                            </strong>
                            <span>Apresente este comprovante na loja do evento para retirar.</span>
                          </p>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="ticket-download-actions">
                    <button
                      className="dialog-action"
                      disabled={downloadingPdf}
                      onClick={downloadPdf}
                    >
                      {downloadingPdf ? "Gerando PDF…" : "Baixar PDF dos ingressos"}
                    </button>
                    <button
                      className="dialog-action ticket-print-action"
                      onClick={() => window.print()}
                    >
                      Imprimir
                    </button>
                  </div>
                </>
              ) : (
                <div className="ticket-paid" role="status">
                  <Check size={28} />
                  <div>
                    <strong>Pagamento aprovado</strong>
                    <p>A MisticPay confirmou o valor total deste pedido.</p>
                    <button
                      className="dialog-action ticket-delivery-action"
                      disabled={delivery.isPending}
                      onClick={() =>
                        delivery.mutate({
                          data: { orderId: payment.orderId, accessToken: payment.accessToken },
                        })
                      }
                    >
                      {delivery.isPending ? "Preparando ingressos…" : "Ver meus ingressos"}
                    </button>
                  </div>
                </div>
              )
            ) : (
              <>
                <div className="ticket-pix-layout">
                  <div className="ticket-pix-qr">
                    <img src={payment.qrCode} alt="QR Code Pix" width="180" height="180" />
                    <span>Abra o aplicativo do banco e escaneie o QR Code.</span>
                  </div>
                  <div className="ticket-pix-instructions">
                    <ol>
                      <li>Abra a área Pix do seu banco.</li>
                      <li>Escaneie o QR Code ou use o código abaixo.</li>
                      <li>Confira o valor e conclua o pagamento.</li>
                    </ol>
                    <label htmlFor="pix-copy-code">Pix copia e cola</label>
                    <div className="ticket-pix-copy-row">
                      <textarea
                        id="pix-copy-code"
                        aria-label="Código Pix copia e cola"
                        readOnly
                        value={payment.pixCode}
                        onFocus={(event) => event.currentTarget.select()}
                      />
                      <button className="dialog-action ticket-pix-copy" onClick={copyPixCode}>
                        {copied ? (
                          <>
                            <Check size={17} /> Código copiado
                          </>
                        ) : (
                          <>
                            <Copy size={17} /> Copiar código
                          </>
                        )}
                      </button>
                    </div>
                    <p className="ticket-pix-expiry">
                      {payment.expiresAt
                        ? `Válido até ${new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(payment.expiresAt))}.`
                        : "O prazo do QR Code é definido pela MisticPay. Se expirar, gere um novo Pix."}
                    </p>
                  </div>
                </div>
                <div className="ticket-payment-items">
                  {payment.items.map((item) => (
                    <p key={item.ticketId}>
                      {item.quantity} × {item.name}
                      {item.suffix}
                      {item.abada && item.abadaSizes?.length
                        ? ` — Abadás: ${item.abadaSizes.join(", ")}`
                        : ""}
                      <strong>{money((item.price + item.fee) * item.quantity)}</strong>
                    </p>
                  ))}
                </div>
                <button
                  className="dialog-action"
                  disabled={confirmation.isPending}
                  onClick={() =>
                    confirmation.mutate({
                      data: { orderId: payment.orderId, accessToken: payment.accessToken },
                    })
                  }
                >
                  {confirmation.isPending ? "Verificando…" : "Já paguei: verificar"}
                </button>
                {payment.status === "FAILED" && (
                  <button className="dialog-action" onClick={retryPayment}>
                    Gerar novo Pix
                  </button>
                )}
              </>
            )}
          </>
        ) : sizesOpen ? (
          <>
            <div className="ticket-detail-heading">
              <button
                className="ticket-back"
                aria-label="Voltar à seleção"
                onClick={() => {
                  setSizesOpen(false);
                  setMessage("");
                }}
              >
                <ArrowLeft size={20} />
              </button>
              <h2 id="ticket-title">Tamanhos dos abadás</h2>
            </div>
            <p>
              Escolha o tamanho de cada abadá do pedido. O tamanho fica vinculado ao voucher de
              retirada.
            </p>
            <div className="ticket-size-list">
              {abadaUnits.map(({ ticket, index, count }) => (
                <div className="ticket-size-row" key={`${ticket.id}-${index}`}>
                  <label htmlFor={`abada-size-${ticket.id}-${index}`}>
                    <strong>
                      Abadá {index}
                      {count > 1 ? ` de ${count}` : ""} — {ticket.name}
                      {ticket.suffix}
                    </strong>
                    <span>Tamanho unissex</span>
                  </label>
                  <select
                    id={`abada-size-${ticket.id}-${index}`}
                    value={abadaSizes[ticket.id]?.[index - 1] ?? ""}
                    onChange={(event) => {
                      if (isAbadaSize(event.target.value))
                        setAbadaSize(ticket.id, index, event.target.value);
                    }}
                  >
                    <option value="" disabled>
                      Escolha
                    </option>
                    {ABADA_SIZES.map((size) => (
                      <option key={size} value={size}>
                        {size}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
            <button
              className="dialog-action"
              disabled={!sizesComplete}
              onClick={() => {
                setMessage("");
                setSizesOpen(false);
                setPayerOpen(true);
              }}
            >
              Continuar para pagamento
            </button>
          </>
        ) : payerOpen ? (
          <>
            <div className="ticket-detail-heading">
              <button
                className="ticket-back"
                aria-label="Voltar à seleção"
                disabled={creation.isPending}
                onClick={() => {
                  setPayerOpen(false);
                  if (abadaUnits.length > 0) setSizesOpen(true);
                  setMessage("");
                }}
              >
                <ArrowLeft size={20} />
              </button>
              <h2 id="ticket-title">Dados do pagador</h2>
            </div>
            <p>
              A MisticPay precisa do nome e do CPF do pagador para emitir o Pix. Os dados são usados
              apenas para criar a cobrança.
            </p>
            {creating ? (
              <div className="ticket-creating" role="status" aria-live="polite" aria-busy="true">
                <span className="ticket-spinner" aria-hidden="true" />
                <strong>
                  {slowCreation ? "A MisticPay ainda está respondendo…" : "Gerando seu Pix…"}
                </strong>
                <p>
                  Estamos reservando seu pedido e criando o QR Code. Isso pode levar alguns
                  segundos.
                </p>
              </div>
            ) : (
              <>
                <div className="ticket-payer-form">
                  <div>
                    <label htmlFor="payer-name">Nome completo</label>
                    <input
                      id="payer-name"
                      type="text"
                      autoComplete="name"
                      value={payerName}
                      onChange={(event) => setPayerName(event.target.value)}
                      maxLength={120}
                      placeholder="Nome como no documento"
                    />
                  </div>
                  <div>
                    <label htmlFor="payer-document">CPF</label>
                    <input
                      id="payer-document"
                      type="text"
                      inputMode="numeric"
                      autoComplete="off"
                      value={payerDocument}
                      onChange={(event) => setPayerDocument(formatCpf(event.target.value))}
                      placeholder="000.000.000-00"
                    />
                  </div>
                  {payerDocumentDigits.length === 11 && !payerDocumentValid && (
                    <p className="ticket-field-error" role="alert">
                      CPF inválido. Confira os números.
                    </p>
                  )}
                </div>
                <button
                  className="dialog-action"
                  disabled={!sizesComplete || payerName.trim().length < 3 || !payerDocumentValid}
                  onClick={() => {
                    setMessage("");
                    creation.mutate({
                      data: {
                        quantities,
                        orderId: crypto.randomUUID(),
                        accessToken: crypto.randomUUID(),
                        payerName: payerName.trim(),
                        payerDocument,
                        abadaSizes: abadaSizesPayload(),
                      },
                    });
                  }}
                >
                  Gerar Pix
                </button>
              </>
            )}
          </>
        ) : selected ? (
          <>
            <div className="ticket-detail-heading">
              <button
                className="ticket-back"
                aria-label="Voltar às opções"
                disabled={creation.isPending}
                onClick={() => {
                  setSelected(null);
                  setMessage("");
                }}
              >
                <ArrowLeft size={20} />
              </button>
              <img src={selected.image} alt="" width="80" height="40" />
              <h2 id="ticket-title">{selected.name}</h2>
            </div>
            {tickets ? (
              <div className="ticket-types">
                {tickets.map((ticket) => (
                  <article className="ticket-type" key={ticket.id}>
                    <h3>
                      <strong>{ticket.name}</strong>
                      <span>{ticket.suffix}</span>
                    </h3>
                    {ticket.abada && <p>Abadá incluso.</p>}
                    <div className="ticket-type-bottom">
                      <div>
                        <div className="ticket-type-price">
                          <strong>{money(ticket.price)}</strong>
                          <span> + taxa de {money(ticket.fee)}</span>
                        </div>
                        <span className="ticket-installments">
                          Em até {ticket.installments ?? 12}x no crédito
                        </span>
                      </div>
                      <div className="ticket-quantity">
                        {(quantities[ticket.id] ?? 0) > 0 && (
                          <button
                            disabled={creation.isPending}
                            aria-label={`Remover ${ticket.name}${selected.group === "loja" ? ticket.suffix : ""}`}
                            onClick={() => changeQuantity(ticket.id, -1)}
                          >
                            <Minus size={15} />
                          </button>
                        )}
                        <output
                          aria-label={`Quantidade ${ticket.name}${selected.group === "loja" ? ticket.suffix : ""}`}
                        >
                          {quantities[ticket.id] ?? 0}
                        </output>
                        <button
                          disabled={
                            creation.isPending ||
                            (quantities[ticket.id] ?? 0) >= MAX_QUANTITY_PER_TICKET
                          }
                          aria-label={`Adicionar ${ticket.name}${selected.group === "loja" ? ticket.suffix : ""}`}
                          onClick={() => changeQuantity(ticket.id, 1)}
                        >
                          <Plus size={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <p className="ticket-pending" role="status">
                As modalidades de ingresso desta opção ainda não estão disponíveis nesta prévia.
              </p>
            )}
          </>
        ) : (
          <>
            <h2 id="ticket-title">Selecione uma opção</h2>
            <div className="ticket-options">
              {options.map((option, index) => (
                <button
                  className="ticket-option"
                  key={option.name}
                  onClick={() => setSelected(option)}
                  aria-label={`Selecionar ${option.name}`}
                >
                  <img
                    src={option.image}
                    alt=""
                    width="280"
                    height="140"
                    loading={index < 2 ? "eager" : "lazy"}
                  />
                  <span className="ticket-option-info">
                    <strong>{option.name}</strong>
                    <span>A partir de {option.price}</span>
                  </span>
                  <ChevronRight size={20} aria-hidden="true" />
                </button>
              ))}
            </div>
          </>
        )}
        {message && (
          <p className="ticket-pending" role="status">
            {message}
          </p>
        )}
      </div>
      <div className="ticket-summary">
        {summaryOpen && (
          <div className="ticket-summary-items">
            {summaryItems.length === 0 ? (
              "Nenhum ingresso selecionado"
            ) : (
              <>
                {summaryItems.map((item) => (
                  <p key={item.key}>
                    {item.label}
                    <strong>{money(item.total)}</strong>
                  </p>
                ))}
                <span>Taxas incluídas no total.</span>
              </>
            )}
          </div>
        )}
        <button
          className="ticket-total"
          aria-label="Resumo da seleção"
          aria-expanded={summaryOpen}
          onClick={() => setSummaryOpen(!summaryOpen)}
        >
          <ChevronUp size={16} aria-hidden="true" />
          <span className="ticket-total-values">
            <span>Total</span>
            <strong>{money(summaryTotal)}</strong>
          </span>
        </button>
        {!payment && !sizesOpen && !payerOpen && (
          <button
            className="ticket-continue"
            disabled={total === 0}
            onClick={() => {
              setMessage("");
              if (abadaQuantity(quantities) > 0) setSizesOpen(true);
              else setPayerOpen(true);
            }}
          >
            {total > 0 ? "Continuar" : "Selecione um ingresso"}
          </button>
        )}
      </div>
    </div>
  );
}
