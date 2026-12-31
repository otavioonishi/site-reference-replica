import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-start", () => ({
  useServerFn: (fn: unknown) => fn,
}));
vi.mock("@/lib/misticpay.functions", () => ({
  createMisticPayment: vi.fn(),
  checkMisticPayment: vi.fn(() => Promise.resolve({ ok: false })),
  prepareMisticPayment: vi.fn(() => Promise.resolve({ ok: true })),
}));
vi.mock("@/lib/ticket-delivery.functions", () => ({
  getOrderTickets: vi.fn(),
}));

import { TicketPicker } from "@/components/ticket-picker";

function renderPicker() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <TicketPicker />
    </QueryClientProvider>,
  );
}

describe("Tamanhos dos abadás", () => {
  it("libera o pagamento assim que o tamanho do abadá é escolhido", () => {
    renderPicker();

    fireEvent.click(screen.getByRole("button", { name: "Selecionar Passaporte" }));
    fireEvent.click(screen.getByRole("button", { name: /Adicionar Passaporte Lounge Gorila/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    const continueButton = screen.getByRole("button", { name: "Continuar para pagamento" });
    expect(continueButton).toBeDisabled();

    fireEvent.change(screen.getByRole("combobox"), { target: { value: "G" } });

    expect(continueButton).toBeEnabled();
    fireEvent.click(continueButton);
    expect(screen.getByRole("heading", { name: "Dados do pagador" })).toBeInTheDocument();
  });
});
