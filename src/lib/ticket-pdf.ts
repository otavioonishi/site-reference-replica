import type { IssuedTicket, ReceiptItem } from "./ticket-delivery";

export type PdfTicket = IssuedTicket & { qrCode: string };

export type PdfDelivery = {
  tickets: PdfTicket[];
  receiptItems: ReceiptItem[];
};

export const TICKET_PDF_FILENAME = "ingressos-bloco-do-gorila.pdf";

const EVENT_TITLE = "Bloco do Gorila";
const EVENT_SUBTITLE =
  "06 a 09 de fevereiro de 2027 · Estádio José Costa · Espírito Santo do Pinhal - SP";

/** Monta o PDF dos ingressos no navegador, com um cartão por QR e o comprovante dos itens sem QR. */
export async function buildTicketsPdf(delivery: PdfDelivery): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;
  const width = pageWidth - margin * 2;
  const cardHeight = 76;
  const cardGap = 6;

  function drawHeader() {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(16);
    doc.setTextColor(20, 20, 20);
    doc.text(EVENT_TITLE, margin, 16);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(105, 105, 105);
    doc.text(EVENT_SUBTITLE, margin, 21.5);
  }

  drawHeader();
  let cursorY = 29;
  const newPage = () => {
    doc.addPage();
    drawHeader();
    cursorY = 29;
  };

  for (const ticket of delivery.tickets) {
    if (cursorY + cardHeight > pageHeight - 16) newPage();
    doc.setDrawColor(170, 170, 170);
    doc.setLineWidth(0.35);
    doc.roundedRect(margin, cursorY, width, cardHeight, 3, 3);
    doc.addImage(ticket.qrCode, "PNG", margin + 7, cursorY + 12, 52, 52);

    const isAbada = ticket.kind === "abada";
    const kicker = isAbada ? "VOUCHER DE RETIRADA DE ABADÁ" : "INGRESSO DE ENTRADA";
    const title = isAbada
      ? `Retirada de abadá — Tamanho ${ticket.abadaSize ?? "a confirmar"}`
      : `${ticket.name}${ticket.suffix}`;
    const subtitle = isAbada
      ? `${ticket.name}${ticket.suffix} · Voucher ${ticket.index} · Apresente este QR Code para retirar o abadá.`
      : `Ingresso ${ticket.index} · Apresente este QR Code na entrada.`;

    const textX = margin + 66;
    const textWidth = width - 66 - 8;
    doc.setFont("helvetica", "bold");
    doc.setFontSize(7.5);
    doc.setTextColor(110, 110, 110);
    doc.text(kicker, textX, cursorY + 15);

    doc.setFont("helvetica", "bold");
    doc.setFontSize(13);
    doc.setTextColor(15, 15, 15);
    const titleLines = doc.splitTextToSize(title, textWidth).slice(0, 2);
    doc.text(titleLines, textX, cursorY + 23);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(90, 90, 90);
    const subtitleLines = doc.splitTextToSize(subtitle, textWidth).slice(0, 3);
    doc.text(subtitleLines, textX, cursorY + 23 + titleLines.length * 5.5 + 4);

    doc.setFont("courier", "bold");
    doc.setFontSize(12);
    doc.setTextColor(15, 15, 15);
    doc.text(ticket.code, textX, cursorY + cardHeight - 9);
    cursorY += cardHeight + cardGap;
  }

  if (delivery.receiptItems.length > 0) {
    const blockHeight = 16 + delivery.receiptItems.length * 11;
    if (cursorY + blockHeight > pageHeight - 16) newPage();
    doc.setDrawColor(170, 170, 170);
    doc.roundedRect(margin, cursorY, width, blockHeight, 3, 3);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(11);
    doc.setTextColor(15, 15, 15);
    doc.text("Também faz parte do pedido", margin + 7, cursorY + 9);
    delivery.receiptItems.forEach((item, index) => {
      const rowY = cursorY + 17 + index * 11;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(15, 15, 15);
      doc.text(`${item.quantity} × ${item.name}${item.suffix}`, margin + 7, rowY);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(90, 90, 90);
      doc.text(
        "Apresente este comprovante na loja do evento para retirar.",
        margin + 7,
        rowY + 4.2,
      );
    });
    cursorY += blockHeight + cardGap;
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text(`${EVENT_TITLE} · ingressos`, margin, pageHeight - 8);
    doc.text(`Página ${page} de ${pageCount}`, pageWidth - margin, pageHeight - 8, {
      align: "right",
    });
  }

  return doc.output("blob");
}

/** Gera o PDF e dispara o download no navegador. */
export async function downloadTicketsPdf(delivery: PdfDelivery) {
  const blob = await buildTicketsPdf(delivery);
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = TICKET_PDF_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
