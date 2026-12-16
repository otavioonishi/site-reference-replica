export const passportTickets = [
  { id: "lounge", name: "Passaporte Lounge Gorila", detail: "Unissex (2º Lote) + Abadá", price: 82000, fee: 8200 },
  { id: "camarote", name: "Passaporte Camarote Open Gorila", detail: "Unissex (2º Lote) + Abadá", price: 64000, fee: 6400 },
  { id: "vip", name: "Passaporte Área Vip", detail: "Unissex (1º Lote) + Abadá", price: 25000, fee: 2500 },
] as const;

export function ticketTotal(quantities: Record<string, number>) {
  return passportTickets.reduce((total, ticket) => total + (ticket.price + ticket.fee) * Math.max(0, Math.floor(quantities[ticket.id] ?? 0)), 0);
}

export function money(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}