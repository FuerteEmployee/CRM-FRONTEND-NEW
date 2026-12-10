// Credentials: payment card details (name on card, number, expiry, CVV).
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastErr = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: toastErr }) }));
vi.mock("@/components/ui/select", () => {
  const SelectTrigger = (_: any) => null;
  const Select = ({ value, onValueChange, children }: any) => {
    let label = "";
    React.Children.forEach(children, (c: any) => { if (c?.type === SelectTrigger) label = c.props["aria-label"]; });
    return <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}>{children}</select>;
  };
  const Pass = ({ children }: any) => <>{children}</>;
  const SelectItem = ({ value, children }: any) => <option value={value}>{typeof children === "string" ? children : value}</option>;
  return { Select, SelectContent: Pass, SelectItem, SelectTrigger, SelectValue: () => null };
});
vi.mock("@/components/ui/searchable-select", () => ({ SearchableSelect: () => null }));
vi.mock("@/components/ui/import-dialog", () => ({ ImportDialog: () => null }));

import { CredentialsPanel, formatCardNumber, formatExpiryInput, cardBrandOf, luhnOk } from "@/components/credentials/CredentialsPanel";
import { credentialService } from "@/api/services/credential.service";

afterEach(() => { cleanup(); vi.restoreAllMocks(); toastErr.mockReset(); });

const row = (over: any = {}) => ({
  _id: "c1", title: "HDFC card", category: "card", link_type: "internal", client: null, project: null,
  url: "", username: "", host: "", port: "", visibility: "all_staff", shared_with: [],
  rotate_days: 0, expires_at: null, expiry_status: null, has_totp: false, file_count: 0,
  has_card: true, card_brand: "Visa", card_last4: "1111", card_expiry: "08/30", card_status: "ok",
  has_password: false, has_notes: false, updatedAt: "2026-12-03T10:00:00Z", created_by: { name: "Admin T" },
  can_view_password: true, can_edit: true, can_delete: true, ...over,
});

const renderPanel = (rows: any[] = [row()]) => {
  vi.spyOn(credentialService, "list").mockResolvedValue(rows);
  vi.spyOn(credentialService, "options").mockResolvedValue({
    encryption: true, can: { create: true, edit: true, delete: true, viewPassword: true, admin: true },
    clients: [], projects: [], rotate_days: [0, 30, 60, 90, 180, 365], staff: [],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CredentialsPanel /></QueryClientProvider>);
};

describe("card helpers", () => {
  it("formats number and expiry while typing, finds the brand, checks the digits", () => {
    expect(formatCardNumber("4111111111111111")).toBe("4111 1111 1111 1111");
    expect(formatCardNumber("378282246310005")).toBe("3782 822463 10005");
    expect(formatExpiryInput("0828")).toBe("08/28");
    expect(formatExpiryInput("8")).toBe("08/");
    expect(cardBrandOf("5555 5555")).toBe("Mastercard");
    expect(cardBrandOf("6521")).toBe("RuPay");
    expect(luhnOk("4111 1111 1111 1111")).toBe(true);
    expect(luhnOk("4111 1111 1111 1112")).toBe(false);
  });
});

describe("card form", () => {
  const openNewCard = async () => {
    fireEvent.click(await screen.findByText("New Credential"));
    fireEvent.change(await screen.findByLabelText(/Title/), { target: { value: "Company card" } });
    fireEvent.change(screen.getByLabelText("Type"), { target: { value: "card" } });
  };

  it("Card type shows the card boxes (not host/port) and sends the card", async () => {
    const create = vi.spyOn(credentialService, "create").mockResolvedValue({});
    renderPanel([]);
    await openNewCard();
    expect(screen.getByTestId("card-section")).toBeTruthy();
    expect(screen.queryByLabelText("Host / Server")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(toastErr).toHaveBeenCalledWith("Enter the card number");

    fireEvent.change(screen.getByLabelText("Name on card"), { target: { value: "Ravi Shah" } });
    fireEvent.change(screen.getByLabelText("Card number"), { target: { value: "4111111111111111" } });
    expect((screen.getByLabelText("Card number") as HTMLInputElement).value).toBe("4111 1111 1111 1111");
    expect(within(screen.getByTestId("card-section")).getByText("Visa")).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Expiry (MM/YY)"), { target: { value: "0830" } });
    fireEvent.change(screen.getByLabelText("CVV"), { target: { value: "12a3" } });
    expect((screen.getByLabelText("CVV") as HTMLInputElement).value).toBe("123");
    expect((screen.getByLabelText("CVV") as HTMLInputElement).type).toBe("password");
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toMatchObject({
      category: "card", card: { holder: "Ravi Shah", number: "4111111111111111", cvv: "123", expiry: "08/30" },
    });
  });

  it("a wrong card number or expiry is stopped on the page", async () => {
    const create = vi.spyOn(credentialService, "create").mockResolvedValue({});
    renderPanel([]);
    await openNewCard();
    fireEvent.change(screen.getByLabelText("Card number"), { target: { value: "4111111111111112" } });
    expect(screen.getByText(/doesn't look right/)).toBeTruthy();
    fireEvent.change(screen.getByLabelText("Expiry (MM/YY)"), { target: { value: "0830" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(toastErr).toHaveBeenCalledWith("Card number is not valid – please check the digits");
    fireEvent.change(screen.getByLabelText("Card number"), { target: { value: "4111111111111111" } });
    fireEvent.change(screen.getByLabelText("Expiry (MM/YY)"), { target: { value: "1" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(toastErr).toHaveBeenCalledWith("Card expiry must be MM/YY, e.g. 08/28");
    expect(create).not.toHaveBeenCalled();
  });

  it("other types: 'Add card details' link opens the card boxes; no card typed = no card sent", async () => {
    const create = vi.spyOn(credentialService, "create").mockResolvedValue({});
    renderPanel([]);
    fireEvent.click(await screen.findByText("New Credential"));
    fireEvent.change(await screen.findByLabelText(/Title/), { target: { value: "Bank login" } });
    fireEvent.change(screen.getByLabelText("Username / Email"), { target: { value: "corp" } });
    expect(screen.queryByTestId("card-section")).toBeNull();
    fireEvent.click(screen.getByText(/Add card details/));
    expect(screen.getByTestId("card-section")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect("card" in create.mock.calls[0][0]).toBe(false);
  });

  it("edit loads the saved card; emptying every box removes it", async () => {
    vi.spyOn(credentialService, "getSecret").mockResolvedValue({ password: "", notes: "", card: { holder: "Ravi", number: "4111111111111111", cvv: "123", expiry: "08/30" } });
    const update = vi.spyOn(credentialService, "update").mockResolvedValue({});
    renderPanel([row({ category: "bank", username: "corp" })]);
    fireEvent.click(await screen.findByTitle("Edit"));
    await waitFor(() => expect((screen.getByLabelText("Card number") as HTMLInputElement).value).toBe("4111 1111 1111 1111"));
    expect((screen.getByLabelText("CVV") as HTMLInputElement).value).toBe("123");
    for (const l of ["Name on card", "Card number", "Expiry (MM/YY)", "CVV"]) fireEvent.change(screen.getByLabelText(l), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].card).toBeNull();
  });
});

describe("card in the table", () => {
  it("shows brand + last 4; the eye opens number, CVV and name; copy copies the number", async () => {
    const secret = vi.spyOn(credentialService, "getSecret").mockResolvedValue({ card: { holder: "Ravi Shah", number: "4111111111111111", cvv: "123", expiry: "08/30" } });
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    renderPanel();
    const cell = await screen.findByTestId("card-c1");
    expect(within(cell).getByText("Visa •••• 1111")).toBeTruthy();
    expect(screen.getByTestId("card-info-c1").textContent).toBe("Exp 08/30");
    expect(cell.textContent).not.toContain("123");

    fireEvent.click(within(cell).getByTitle("Show card"));
    expect(await within(cell).findByText("4111 1111 1111 1111")).toBeTruthy();
    expect(screen.getByTestId("card-info-c1").textContent).toBe("Exp 08/30 · CVV 123 · Ravi Shah");
    expect(secret).toHaveBeenCalledWith("c1", "view");

    fireEvent.click(within(cell).getByTitle("Copy card number"));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("4111111111111111"));
    expect(secret).toHaveBeenLastCalledWith("c1", "copy");
  });

  it("expired card gets a red badge; no View Password = no eye", async () => {
    renderPanel([row({ card_status: "expired", card_expiry: "11/26", can_view_password: false })]);
    const cell = await screen.findByTestId("card-c1");
    expect(within(cell).getByText("Card expired")).toBeTruthy();
    expect(within(cell).queryByTitle("Show card")).toBeNull();
  });
});
