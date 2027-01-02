import { CalendarDays, MapPin, ShieldCheck, Shirt, Ticket } from "lucide-react";
import type { PdfDelivery } from "@/lib/ticket-pdf";

export function TicketDeliveryView({ delivery }: { delivery: PdfDelivery }) {
  return (
    <div className="ticket-delivery">
      <div className="delivery-event">
        <span className="delivery-eyebrow">SEU CARNAVAL ESTÁ AQUI</span>
        <h3>Bloco do Gorila</h3>
        <p><CalendarDays size={15} /> 06 a 09 de fevereiro de 2027</p>
        <p><MapPin size={15} /> Estádio José Costa · Espírito Santo do Pinhal - SP</p>
      </div>
      {(["entry", "abada"] as const).map((kind) => {
        const tickets = delivery.tickets.filter((ticket) => ticket.kind === kind);
        if (!tickets.length) return null;
        return (
          <section className="delivery-section" key={kind} aria-label={kind === "entry" ? "Ingressos de entrada" : "Retirada de abadás"}>
            <div className="delivery-section-heading">
              {kind === "entry" ? <Ticket size={20} /> : <Shirt size={20} />}
              <h3>{kind === "entry" ? "Ingressos de entrada" : "Retirada de abadás"}</h3>
              <span>{tickets.length}</span>
            </div>
            <p className="delivery-section-note">{kind === "entry" ? "Apresente cada QR Code na entrada. Confira o dia e a modalidade de cada ingresso." : "Estes QR Codes são para retirar os abadás, não para entrar no evento."}</p>
            <div className="ticket-passes">
              {tickets.map((ticket) => (
                <article className={`ticket-pass delivery-pass delivery-pass-${kind}`} key={ticket.code}>
                  <div className="delivery-pass-info">
                    <span className="delivery-pass-label">{kind === "entry" ? `INGRESSO DE ENTRADA · ${ticket.index}` : `VOUCHER DE ABADÁ · ${ticket.index}`}</span>
                    <strong>{kind === "abada" ? `Abadá · Tamanho ${ticket.abadaSize ?? "a confirmar"}` : `${ticket.name}${ticket.suffix}`}</strong>
                    {kind === "abada" && <span>{ticket.name}{ticket.suffix}</span>}
                    <span className="delivery-code-label">Código de identificação</span>
                    <code>{ticket.code}</code>
                  </div>
                  <div className="delivery-qr">
                    <img src={ticket.qrCode} alt={`QR Code ${kind === "abada" ? "do voucher de abadá" : "do ingresso"} ${ticket.code}`} width="160" height="160" />
                    <span>{kind === "entry" ? "Apresente na entrada" : "Apresente na retirada"}</span>
                  </div>
                </article>
              ))}
            </div>
          </section>
        );
      })}
      {delivery.receiptItems.length > 0 && (
        <section className="ticket-receipts" aria-label="Retirada na loja">
          <h3>Retirada na loja</h3>
          {delivery.receiptItems.map((item) => <p key={item.ticketId}><strong>{item.quantity} × {item.name}{item.suffix}</strong></p>)}
          <p><span>Estes itens não têm QR Code. Apresente este comprovante na loja do evento para retirar.</span></p>
        </section>
      )}
      <div className="delivery-save-note"><ShieldCheck size={20} /><p><strong>Guarde seus ingressos</strong><span>Baixe o PDF antes de sair. Mantenha os QR Codes legíveis e não os compartilhe publicamente.</span></p></div>
    </div>
  );
}