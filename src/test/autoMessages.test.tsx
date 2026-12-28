/** WhatsApp > Auto Messages: set up, switch, preview, test, warnings. The API is mocked. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const rights = vi.hoisted(() => ({ edit: true }));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ({ user: {}, can: () => rights.edit, canView: () => true }) }));
const api = vi.hoisted(() => ({ getAutoMessages: vi.fn(), saveAutoMessage: vi.fn(), testAutoMessage: vi.fn(), createTemplate: vi.fn(), getCartConnection: vi.fn() }));
vi.mock("@/api/services/whatsappCampaign.service", () => ({ whatsappCampaignService: api }));

import { AutoMessagesPanel } from "@/components/whatsapp/AutoMessagesPanel";

const T = (name: string, more = {}) => ({ name, label: name.replace(/_/g, " "), language: "en", status: "APPROVED", body: "Hi {{1}}, order {{2}} came.", variables: 2, problem: "", buttons: [], ...more });
const data = (more = {}) => ({
  connected: true, live: true, triggers: ["cart_reminder", "order_placed", "shipped"], delays: [15, 30, 60], fields: { cart_reminder: ["first_name", "items", "cart_link"], order_placed: ["first_name", "order_number", "total"], shipped: ["first_name"] }, counts: { order_placed: { Sent: 2, Read: 3, Failed: 1 } },
  stores: [{ _id: "s1", name: "Lady Zone", provider: "shopify", rules: {}, error: "", sample: { first_name: "Asha", order_number: "#77" } }],
  templates: [T("order_ok"), T("with_picture", { problem: "needs_media" })], ...more,
});
const onConnect = vi.fn();
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><AutoMessagesPanel businessName="Lady Zone" onConnect={onConnect} /></QueryClientProvider>);
const phone = () => within(screen.getByRole("img", { name: "Preview" }));

beforeEach(() => { vi.clearAllMocks(); rights.edit = true; api.getAutoMessages.mockResolvedValue(data()); api.saveAutoMessage.mockResolvedValue({}); api.testAutoMessage.mockResolvedValue({}); });

describe("Auto messages", () => {
  it("switching on the first time opens the setup; saves only when every variable is filled", async () => {
    show();
    fireEvent.click(await screen.findByRole("switch", { name: /Order placed/ }));
    expect(api.saveAutoMessage).not.toHaveBeenCalled();
    expect(screen.getByRole("option", { name: /with picture/ })).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/^\*?\s*Template/), { target: { value: "order_ok|en" } });
    const save = screen.getByRole("button", { name: "Save and switch on" });
    expect(save).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Variable 2"), { target: { value: "order_number" } });
    expect(phone().getByText("Hi Asha, order #77 came.")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Try it on your own number"), { target: { value: "9800000000" } });
    fireEvent.click(screen.getByRole("button", { name: "Send test" }));
    const rule = { template: "order_ok", language: "en", fields: ["first_name", "order_number"] };
    await waitFor(() => expect(api.testAutoMessage).toHaveBeenCalledWith("s1", "order_placed", { ...rule, mobile: "9800000000" }));
    fireEvent.click(save);
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "order_placed", { ...rule, on: true }));
  });

  it("cart reminder: shows what to paste into Shiprocket, and saves the delay", async () => {
    api.getCartConnection.mockResolvedValue({ url: "https://crm.test/api/webhooks/fastrr/s1", header: "X-CRM-Key", key: "abc", received: 2, latest: [{ _id: "1", received_at: "2026-12-26T10:00:00Z", status: "processed", error: "Not sent: this person has ordered" }] });
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Set up: Checkout reminder (abandoned cart)" }));
    expect(await screen.findByLabelText("API Endpoint")).toHaveValue("https://crm.test/api/webhooks/fastrr/s1");
    expect(screen.getByLabelText("Header value")).toHaveValue("abc");
    expect(screen.getByText(/this person has ordered/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^\*?\s*Template/), { target: { value: "order_ok|en" } });
    fireEvent.change(screen.getByLabelText("Variable 2"), { target: { value: "cart_link" } });
    fireEvent.change(screen.getByLabelText("Send it after"), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and switch on" }));
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "cart_reminder", { template: "order_ok", language: "en", fields: ["first_name", "cart_link"], delay_minutes: 60, on: true }));
  });

  it("offers a ready text for Meta with examples already filled", async () => {
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Set up: Order shipped" }));
    fireEvent.click(screen.getByRole("button", { name: "Use ready text" }));
    expect(screen.getByLabelText(/Template name/)).toHaveValue("crm_shipped");
    api.createTemplate.mockResolvedValue({});
    fireEvent.click(screen.getByRole("button", { name: "Submit to Meta" }));
    await waitFor(() => expect(api.createTemplate).toHaveBeenCalledTimes(1));
    const sent = api.createTemplate.mock.calls[0][0];
    expect(sent).toMatchObject({ category: "UTILITY", bodyExamples: ["Ramesh", "#1001", "Delhivery", "AWB123456", "https://www.delhivery.com/track"] });
    expect(sent.body.trim()).not.toMatch(/\}\}$/);
  });

  it("shows refusals, Live sends off, the double-message warning, and switches off in one click", async () => {
    const rule = { on: true, template: "order_ok", language: "en", fields: ["first_name", "order_number"] };
    api.getAutoMessages.mockResolvedValue(data({ live: false, stores: [{ ...data().stores[0], rules: { order_placed: rule }, error: "No permission" }] }));
    show();
    expect(await screen.findByText(/No permission/)).toBeInTheDocument();
    expect(screen.getByText(/customer gets two/)).toBeInTheDocument();
    expect(screen.getByText(/Sent 5 · Read 3 · Failed 1/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Open Connect" }));
    expect(onConnect).toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Change: Order placed" }));
    expect(screen.getByLabelText(/^\*?\s*Template/)).toHaveValue("order_ok|en");
    expect(screen.getByLabelText("Variable 2")).toHaveValue("order_number");
    fireEvent.click(screen.getByRole("button", { name: "Back to auto messages" }));
    fireEvent.click(screen.getByRole("switch", { name: /Order placed/ }));
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "order_placed", { ...rule, on: false }));
  });

  it("chooses the row-by-row template by itself and fills every variable", async () => {
    api.getAutoMessages.mockResolvedValue(data({ templates: [T("crm_order_placed"), T("crm_order_placed_list_3", { series: true, variables: 6, body: "{{1}} {{2}} {{3}} {{4}} {{5}} {{6}} ok" })] }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Set up: Order placed" }));
    expect(screen.getByLabelText(/^\*?\s*Template/)).toHaveValue("crm_order_placed_list_3|en");
    fireEvent.click(screen.getByRole("button", { name: "Save and switch on" }));
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "order_placed", { template: "crm_order_placed_list_3", language: "en", fields: ["first_name", "order_number", "item_1", "item_2", "item_3", "total"], on: true }));
  });

  it("without the Edit right nothing can be changed", async () => {
    rights.edit = false;
    show();
    expect(await screen.findByRole("switch", { name: /Order placed/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Set up/ })).toBeNull();
  });
});
