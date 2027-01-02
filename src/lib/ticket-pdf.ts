import type { IssuedTicket, ReceiptItem } from "./ticket-delivery";

export type PdfTicket = IssuedTicket & { qrCode: string };

export type PdfDelivery = {
  tickets: PdfTicket[];
  receiptItems: ReceiptItem[];
};

export const TICKET_PDF_FILENAME = "ingressos-bloco-do-gorila.pdf";

const EVENT_TITLE = "Bloco do Gorila";
// Paleta de impressão: RGB equivalente aos tons semânticos da entrega no site.
const INK = [29, 21, 45] as const;
const BRAND = [94, 35, 174] as const;
const PAPER = [255, 255, 255] as const;
const MUTED = [99, 94, 108] as const;

/** Cartões completos, sem cortes de texto ou QR, com paginação por documento. */
export async function buildTicketsPdf(delivery: PdfDelivery): Promise<Blob> {
  const { jsPDF } = await import("jspdf");
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: "Ingressos e comprovantes · Bloco do Gorila", subject: "Entrada e retirada de itens", author: EVENT_TITLE });
  const margin = 14;
  const width = 182;
  const bottom = 277;
  let y = 58;

  function header() {
    doc.setFillColor(...INK);
    doc.rect(0, 0, 210, 43, "F");
    doc.setFillColor(...BRAND);
    doc.rect(0, 43, 210, 2, "F");
    doc.setTextColor(...PAPER);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(9);
    doc.text("SEU CARNAVAL ESTÁ AQUI", margin, 12);
    doc.setFontSize(25);
    doc.text(EVENT_TITLE, margin, 24);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text("06 a 09 de fevereiro de 2027 · Estádio José Costa", margin, 32);
    doc.text("Espírito Santo do Pinhal - SP", margin, 38);
    doc.setTextColor(...MUTED);
    doc.setFontSize(8);
    doc.text("Guarde este PDF. Não compartilhe seus QR Codes publicamente.", margin, 52);
    y = 58;
  }
  function ensureRoom(height: number) {
    if (y + height > bottom) { doc.addPage(); header(); }
  }
  header();
  // Entradas e retirada ficam separadas também no PDF.
  for (const kind of ["entry", "abada"] as const) {
    for (const ticket of delivery.tickets.filter((item) => item.kind === kind)) {
      const abada = kind === "abada";
      const title = abada ? `Abadá · Tamanho ${ticket.abadaSize ?? "a confirmar"}` : `${ticket.name}${ticket.suffix}`;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(13);
      const titleLines: string[] = doc.splitTextToSize(title, 103);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      const detailLines: string[] = abada ? doc.splitTextToSize(`${ticket.name}${ticket.suffix}`, 103) : [];
      const height = Math.max(93, 65 + titleLines.length * 5.5 + detailLines.length * 4);
      ensureRoom(height);
      doc.setDrawColor(218, 212, 226);
      doc.setFillColor(...PAPER);
      doc.roundedRect(margin, y, width, height, 3, 3, "FD");
      if (abada) doc.setFillColor(...INK);
      else doc.setFillColor(...BRAND);
      doc.rect(margin, y, width, 12, "F");
      doc.setTextColor(...PAPER);
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9);
      doc.text(abada ? "VOUCHER DE RETIRADA DE ABADÁ" : "INGRESSO DE ENTRADA", margin + 6, y + 8);
      doc.text(`#${ticket.index}`, margin + width - 6, y + 8, { align: "right" });
      const tx = margin + 7;
      doc.setTextColor(...INK);
      doc.setFontSize(13);
      doc.text(titleLines, tx, y + 23);
      let textY = y + 23 + titleLines.length * 5.5 + 3;
      if (detailLines.length) {
        doc.setFont("helvetica", "normal");
        doc.setFontSize(8.5);
        doc.setTextColor(...MUTED);
        doc.text(detailLines, tx, textY);
        textY += detailLines.length * 4 + 5;
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(...MUTED);
      doc.text(doc.splitTextToSize(abada ? "Use este QR Code para retirar o abadá. Este voucher não substitui o ingresso de entrada." : "Apresente este QR Code na entrada. Confira o dia e a modalidade do seu ingresso.", 103), tx, textY);
      doc.setLineDashPattern([1, 1], 0);
      doc.line(margin + 117, y + 17, margin + 117, y + height - 7);
      doc.setLineDashPattern([], 0);
      doc.addImage(ticket.qrCode, "PNG", margin + 124, y + 19, 51, 51);
      doc.setFontSize(7.5);
      doc.text(abada ? "APRESENTE NA RETIRADA" : "APRESENTE NA ENTRADA", margin + 149.5, y + 76, { align: "center" });
      doc.setFontSize(7);
      doc.text("CÓDIGO DE IDENTIFICAÇÃO", tx, y + height - 17);
      doc.setFont("courier", "bold");
      doc.setFontSize(11);
      doc.setTextColor(...INK);
      doc.text(ticket.code, tx, y + height - 9);
      y += height + 7;
    }
  }
  for (const item of delivery.receiptItems) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(12);
    const lines: string[] = doc.splitTextToSize(`${item.quantity} × ${item.name}${item.suffix}`, width - 14);
    const height = 38 + lines.length * 5;
    ensureRoom(height);
    doc.setFillColor(246, 243, 250);
    doc.setDrawColor(218, 212, 226);
    doc.roundedRect(margin, y, width, height, 3, 3, "FD");
    doc.setTextColor(...BRAND);
    doc.setFontSize(8);
    doc.text("COMPROVANTE · RETIRADA NA LOJA", margin + 7, y + 10);
    doc.setTextColor(...INK);
    doc.setFontSize(12);
    doc.text(lines, margin + 7, y + 19);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(...MUTED);
    doc.text("Item sem QR Code. Apresente este comprovante na loja do evento para retirar.", margin + 7, y + height - 9);
    y += height + 7;
  }
  const count = doc.getNumberOfPages();
  for (let page = 1; page <= count; page++) {
    doc.setPage(page);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8);
    doc.setTextColor(...MUTED);
    doc.text("Bloco do Gorila · Ingressos e comprovantes", margin, 288);
    doc.text(`${page} / ${count}`, 196, 288, { align: "right" });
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
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
