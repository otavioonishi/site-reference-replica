export const ABADA_SIZES = ["P", "M", "G", "GG", "XGG"] as const;

export const MAX_QUANTITY_PER_TICKET = 100;

export type AbadaSize = (typeof ABADA_SIZES)[number];

export function isAbadaSize(value: string): value is AbadaSize {
  return (ABADA_SIZES as readonly string[]).includes(value);
}

export type Ticket = {
  id: string;
  name: string;
  suffix: string;
  price: number;
  fee: number;
  abada: boolean;
  copo?: boolean;
  installments?: number;
};

export const ticketGroups = {
  passaporte: [
    {
      id: "passaporte-lounge",
      name: "Passaporte Lounge Gorila",
      suffix: " - Unissex (2º Lote) + Abadá",
      price: 82000,
      fee: 8200,
      abada: true,
    },
    {
      id: "passaporte-camarote",
      name: "Passaporte Camarote Open Gorila",
      suffix: " - Unissex (2º Lote) + Abadá",
      price: 64000,
      fee: 6400,
      abada: true,
    },
    {
      id: "passaporte-vip",
      name: "Passaporte Área Vip",
      suffix: " - Unissex (1º Lote) + Abadá",
      price: 25000,
      fee: 2500,
      abada: true,
    },
  ],
  sabado: [
    {
      id: "sabado-lounge",
      name: "Por dia - Lounge Gorila - 06/02",
      suffix: " (1º Lote)",
      price: 22000,
      fee: 2200,
      abada: false,
    },
    {
      id: "sabado-camarote",
      name: "Por dia - Camarote Open Gorila - 06/02",
      suffix: " (1º Lote)",
      price: 18000,
      fee: 1800,
      abada: false,
    },
    {
      id: "sabado-vip",
      name: "Por dia - Área Vip - 06/02",
      suffix: " (1º Lote)",
      price: 7000,
      fee: 700,
      abada: false,
    },
  ],
  domingo: [
    {
      id: "domingo-lounge",
      name: "Por dia - Lounge Gorila - 07/02",
      suffix: " (1º Lote)",
      price: 22000,
      fee: 2200,
      abada: false,
    },
    {
      id: "domingo-camarote",
      name: "Por dia - Camarote Open Gorila - 07/02",
      suffix: " (1º Lote)",
      price: 18000,
      fee: 1800,
      abada: false,
    },
    {
      id: "domingo-vip",
      name: "Por dia - Área Vip - 07/02",
      suffix: " (1º Lote)",
      price: 7000,
      fee: 700,
      abada: false,
    },
  ],
  segunda: [
    {
      id: "segunda-lounge",
      name: "Por dia - Lounge Gorila - 08/02",
      suffix: " (1º Lote)",
      price: 22000,
      fee: 2200,
      abada: false,
    },
    {
      id: "segunda-camarote",
      name: "Por dia - Camarote Open Gorila - 08/02",
      suffix: " (1º Lote)",
      price: 18000,
      fee: 1800,
      abada: false,
    },
    {
      id: "segunda-vip",
      name: "Por dia - Área Vip - 08/02",
      suffix: " (1º Lote)",
      price: 7000,
      fee: 700,
      abada: false,
    },
  ],
  terca: [
    {
      id: "terca-lounge",
      name: "Por dia - Lounge Gorila - 09/02",
      suffix: " (1º Lote)",
      price: 22000,
      fee: 2200,
      abada: false,
    },
    {
      id: "terca-camarote",
      name: "Por dia - Camarote Open Gorila - 09/02",
      suffix: " (1º Lote)",
      price: 18000,
      fee: 1800,
      abada: false,
    },
    {
      id: "terca-vip",
      name: "Por dia - Área Vip - 09/02",
      suffix: " (1º Lote)",
      price: 7000,
      fee: 700,
      abada: false,
    },
  ],
  loja: [
    {
      id: "loja-abada",
      name: "Loja",
      suffix: " - Abadá",
      price: 2000,
      fee: 200,
      abada: true,
      installments: 5,
    },
    {
      id: "loja-copo",
      name: "Loja",
      suffix: " - Copo",
      price: 2000,
      fee: 200,
      abada: false,
      installments: 5,
    },
    {
      id: "loja-combo",
      name: "Loja",
      suffix: " - Combo abadá + Copo",
      price: 3500,
      fee: 350,
      abada: true,
      copo: true,
      installments: 11,
    },
  ],
} as const;

export type GroupId = keyof typeof ticketGroups;

export const allTickets: readonly Ticket[] = Object.values(ticketGroups).flat();

export function ticketTotal(quantities: Record<string, number>) {
  return allTickets.reduce(
    (total, ticket) =>
      total + (ticket.price + ticket.fee) * Math.max(0, Math.floor(quantities[ticket.id] ?? 0)),
    0,
  );
}

export function abadaQuantity(quantities: Record<string, number>) {
  return allTickets.reduce(
    (total, ticket) =>
      total + (ticket.abada ? Math.max(0, Math.floor(quantities[ticket.id] ?? 0)) : 0),
    0,
  );
}

export function money(cents: number) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}
