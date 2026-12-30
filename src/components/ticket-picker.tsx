import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useMutation } from "@tanstack/react-query";
import { createMisticPayment, checkMisticPayment } from "@/lib/misticpay.functions";
import { getOrderTickets } from "@/lib/ticket-delivery.functions";
import type { IssuedTicket } from "@/lib/ticket-delivery";
import type { MisticPaymentSelection } from "@/lib/payment-selection";
import { ArrowLeft, Check, ChevronRight, ChevronUp, Copy, Plus, Minus, QrCode } from "lucide-react";
import { allTickets, money, ticketGroups, ticketTotal, type GroupId, type Ticket } from "@/lib/ticket-selection";
import passaporte from "@/assets/ingresso-passaporte.asset.json";
import sabado from "@/assets/ingresso-sabado.asset.json";
import domingo from "@/assets/ingresso-domingo.asset.json";
import segunda from "@/assets/ingresso-segunda.asset.json";
import terca from "@/assets/ingresso-terca.asset.json";
import loja from "@/assets/ingresso-loja.asset.json";

const options: { name: string; price: string; image: string; group?: GroupId }[] = [
  { name: "Passaporte", price: "R$ 250,00", image: passaporte.url, group: "passaporte" },
  { name: "06 de fevereiro - Sábado", price: "R$ 70,00", image: sabado.url, group: "sabado" },
  { name: "07 de fevereiro - Domingo", price: "R$ 70,00", image: domingo.url, group: "domingo" },
  { name: "08 de fevereiro - Segunda", price: "R$ 70,00", image: segunda.url, group: "segunda" },
  { name: "09 de fevereiro - Terça", price: "R$ 70,00", image: terca.url, group: "terca" },
  { name: "Loja", price: "R$ 20,00", image: loja.url, group: "loja" },
];

function formatCpf(value: string) {
  const digits = value.replace(/\D/g, "").slice(0, 11);
  if (digits.length <= 3) return digits;
  if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
  if (digits.length <= 9) return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
  return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
}

export function TicketPicker() {
  const [selected, setSelected] = useState<(typeof options)[number] | null>(null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [summaryOpen, setSummaryOpen] = useState(false);
  const [payerOpen, setPayerOpen] = useState(false);
  const [payerName, setPayerName] = useState("");
  const [payerDocument, setPayerDocument] = useState("");
  const [message, setMessage] = useState("");
  const [payment, setPayment] = useState<{ qrCode: string; pixCode: string; expiresAt: string | null; status: string; total: number; orderId: string; accessToken: string } | null>(null);
  const [paid, setPaid] = useState(false);
  const [copied, setCopied] = useState(false);
  const [ticketsOpen, setTicketsOpen] = useState(false);
  const [issuedTickets, setIssuedTickets] = useState<(IssuedTicket & { qrCode: string })[]>([]);
  const createPayment = useServerFn(createMisticPayment);
  const checkPayment = useServerFn(checkMisticPayment);
  const loadTickets = useServerFn(getOrderTickets);
  const creation = useMutation({ mutationFn: (variables: { data: MisticPaymentSelection }) => createPayment(variables), onSuccess: (result, variables) => {
    if (result.ok) {
      setPayment({ ...result.payment, accessToken: variables.data.accessToken });
      setPaid(result.payment.status === "PAID");
      setCopied(false);
      setMessage("");
    } else setMessage(result.error);
  }, onError: () => setMessage("Não foi possível preparar o pagamento. Tente novamente.") });
  const confirmation = useMutation({ mutationFn: checkPayment, onSuccess: result => {
    if (!result.ok) { setMessage(result.error); return; }
    setPaid(result.payment.paid);
    setMessage(result.payment.paid ? "Pagamento confirmado pela MisticPay. Seus ingressos estão prontos." : result.payment.status === "REVIEW" ? "Pagamento em conferência. Não faça outro pagamento." : "A MisticPay ainda não confirmou o pagamento. Conclua o Pix e verifique novamente.");
  }, onError: () => setMessage("Não foi possível verificar agora. Tente novamente.") });
  const delivery = useMutation({ mutationFn: loadTickets, onSuccess: result => {
    if (result.ok) {
      setIssuedTickets(result.tickets);
      setTicketsOpen(true);
      setMessage("");
    } else setMessage(result.error);
  }, onError: () => setMessage("Não foi possível carregar os ingressos. Tente novamente.") });
  const total = ticketTotal(quantities);
  const tickets: readonly Ticket[] | undefined = selected?.group ? ticketGroups[selected.group] : undefined;
  function changeQuantity(id: string, amount: number) {
    setQuantities(previous => ({ ...previous, [id]: Math.max(0, (previous[id] ?? 0) + amount) }));
    setMessage("");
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
  return <div className="ticket-picker">
    <div className="ticket-scroll">
      {payment ? <>
        <div className="ticket-payment-heading"><div><span className="ticket-test-badge">PIX · MISTICPAY</span><h2 id="ticket-title">{paid ? "Pagamento confirmado" : "Pague com Pix"}</h2></div><QrCode size={28} aria-hidden="true" /></div>
        <p>As taxas já estão incluídas. Confira o valor antes de concluir o pagamento.</p>
        {paid ? ticketsOpen ? <>
          <div className="ticket-detail-heading"><button className="ticket-back" aria-label="Voltar ao resumo do pagamento" onClick={() => setTicketsOpen(false)}><ArrowLeft size={20} /></button><h2 id="ticket-title">Seus ingressos</h2></div>
          <p>Apresente o QR Code de cada ingresso na entrada. Você também pode baixar ou imprimir esta página em PDF.</p>
          <div className="ticket-passes">
            {issuedTickets.map(ticket => <article className="ticket-pass" key={ticket.code}>
              <img src={ticket.qrCode} alt={`QR Code do ingresso ${ticket.code}`} width="160" height="160" />
              <div><strong>{ticket.name}{ticket.suffix}</strong><span>Ingresso {ticket.index}</span><code>{ticket.code}</code></div>
            </article>)}
          </div>
          <button className="dialog-action" onClick={() => window.print()}>Baixar / Imprimir ingressos</button>
        </> : <div className="ticket-paid" role="status"><Check size={28} /><div><strong>Pagamento aprovado</strong><p>A MisticPay confirmou o valor total deste pedido.</p><button className="dialog-action ticket-delivery-action" disabled={delivery.isPending} onClick={() => delivery.mutate({ data: { orderId: payment.orderId, accessToken: payment.accessToken } })}>{delivery.isPending ? "Preparando ingressos…" : "Ver meus ingressos"}</button></div></div> : <>
          <div className="ticket-pix-layout">
            <div className="ticket-pix-qr"><img src={payment.qrCode} alt="QR Code Pix" width="180" height="180" /><span>Abra o aplicativo do banco e escaneie o QR Code.</span></div>
            <div className="ticket-pix-instructions">
              <ol><li>Abra a área Pix do seu banco.</li><li>Escaneie o QR Code ou use o código abaixo.</li><li>Confira o valor e conclua o pagamento.</li></ol>
              <label htmlFor="pix-copy-code">Pix copia e cola</label>
              <div className="ticket-pix-copy-row"><textarea id="pix-copy-code" aria-label="Código Pix copia e cola" readOnly value={payment.pixCode} onFocus={event => event.currentTarget.select()} /><button className="dialog-action ticket-pix-copy" onClick={copyPixCode}>{copied ? <><Check size={17} /> Código copiado</> : <><Copy size={17} /> Copiar código</>}</button></div>
              <p className="ticket-pix-expiry">{payment.expiresAt ? `Válido até ${new Intl.DateTimeFormat("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }).format(new Date(payment.expiresAt))}.` : "O prazo do QR Code é definido pela MisticPay. Se expirar, inicie uma nova seleção."}</p>
            </div>
          </div>
          <div className="ticket-payment-items">{allTickets.filter(ticket => (quantities[ticket.id] ?? 0) > 0).map(ticket => <p key={ticket.id}>{quantities[ticket.id]} × {ticket.name}{ticket.suffix}<strong>{money((ticket.price + ticket.fee) * (quantities[ticket.id] ?? 0))}</strong></p>)}</div>
          <button className="dialog-action" disabled={confirmation.isPending} onClick={() => confirmation.mutate({ data: { orderId: payment.orderId, accessToken: payment.accessToken } })}>{confirmation.isPending ? "Verificando…" : "Já paguei: verificar"}</button>
        </>}
      </> : payerOpen ? <>
        <div className="ticket-detail-heading"><button className="ticket-back" aria-label="Voltar à seleção" disabled={creation.isPending} onClick={() => { setPayerOpen(false); setMessage(""); }}><ArrowLeft size={20} /></button><h2 id="ticket-title">Dados do pagador</h2></div>
        <p>A MisticPay precisa do nome e do CPF do pagador para emitir o Pix. Os dados são usados apenas para criar a cobrança.</p>
        <div className="ticket-payer-form">
          <div><label htmlFor="payer-name">Nome completo</label><input id="payer-name" type="text" autoComplete="name" value={payerName} onChange={event => setPayerName(event.target.value)} disabled={creation.isPending} placeholder="Nome como no documento" /></div>
          <div><label htmlFor="payer-document">CPF</label><input id="payer-document" type="text" inputMode="numeric" autoComplete="off" value={payerDocument} onChange={event => setPayerDocument(formatCpf(event.target.value))} disabled={creation.isPending} placeholder="000.000.000-00" /></div>
        </div>
        <button className="dialog-action" disabled={creation.isPending || payerName.trim().length < 3 || payerDocument.replace(/\D/g, "").length !== 11} onClick={() => { setMessage(""); creation.mutate({ data: { quantities, orderId: crypto.randomUUID(), accessToken: crypto.randomUUID(), payerName: payerName.trim(), payerDocument } }); }}>{creation.isPending ? "Gerando Pix…" : "Gerar Pix"}</button>
      </> : selected ? <>
        <div className="ticket-detail-heading"><button className="ticket-back" aria-label="Voltar às opções" disabled={creation.isPending} onClick={() => { setSelected(null); setMessage(""); }}><ArrowLeft size={20} /></button><img src={selected.image} alt="" width="80" height="40" /><h2 id="ticket-title">{selected.name}</h2></div>
        {tickets ? <div className="ticket-types">
          {tickets.map(ticket => <article className="ticket-type" key={ticket.id}>
            <h3><strong>{ticket.name}</strong><span>{ticket.suffix}</span></h3>
            {ticket.abada && <p>Abadá incluso.</p>}
            <div className="ticket-type-bottom"><div><div className="ticket-type-price"><strong>{money(ticket.price)}</strong><span> + taxa de {money(ticket.fee)}</span></div><span className="ticket-installments">Em até {ticket.installments ?? 12}x no crédito</span></div>
              <div className="ticket-quantity">{(quantities[ticket.id] ?? 0) > 0 && <button disabled={creation.isPending} aria-label={`Remover ${ticket.name}${selected.group === "loja" ? ticket.suffix : ""}`} onClick={() => changeQuantity(ticket.id, -1)}><Minus size={15} /></button>}<output aria-label={`Quantidade ${ticket.name}${selected.group === "loja" ? ticket.suffix : ""}`}>{quantities[ticket.id] ?? 0}</output><button disabled={creation.isPending} aria-label={`Adicionar ${ticket.name}${selected.group === "loja" ? ticket.suffix : ""}`} onClick={() => changeQuantity(ticket.id, 1)}><Plus size={16} /></button></div>
            </div>
          </article>)}
        </div> : <p className="ticket-pending" role="status">As modalidades de ingresso desta opção ainda não estão disponíveis nesta prévia.</p>}
      </> : <>
        <h2 id="ticket-title">Selecione uma opção</h2>
        <div className="ticket-options">
          {options.map((option, index) => <button className="ticket-option" key={option.name} onClick={() => setSelected(option)} aria-label={`Selecionar ${option.name}`}>
            <img src={option.image} alt="" width="280" height="140" loading={index < 2 ? "eager" : "lazy"} />
            <span className="ticket-option-info"><strong>{option.name}</strong><span>A partir de {option.price}</span></span>
            <ChevronRight size={20} aria-hidden="true" />
          </button>)}
        </div>
      </>}
      {message && <p className="ticket-pending" role="status">{message}</p>}
    </div>
    <div className="ticket-summary">
      {summaryOpen && <div className="ticket-summary-items">{total === 0 ? "Nenhum ingresso selecionado" : <>{allTickets.filter(ticket => (quantities[ticket.id] ?? 0) > 0).map(ticket => <p key={ticket.id}>{quantities[ticket.id]} × {ticket.name}{ticket.id.startsWith("loja-") ? ticket.suffix : ""}<strong>{money((ticket.price + ticket.fee) * (quantities[ticket.id] ?? 0))}</strong></p>)}<span>Taxas incluídas no total.</span></>}</div>}
      <button className="ticket-total" aria-label="Resumo da seleção" aria-expanded={summaryOpen} onClick={() => setSummaryOpen(!summaryOpen)}><ChevronUp size={16} aria-hidden="true" /><span className="ticket-total-values"><span>Total</span><strong>{money(total)}</strong></span></button>
      {!payment && !payerOpen && <button className="ticket-continue" disabled={total === 0} onClick={() => { setMessage(""); setPayerOpen(true); }}>{total > 0 ? "Continuar" : "Selecione um ingresso"}</button>}
    </div>
  </div>;
}
