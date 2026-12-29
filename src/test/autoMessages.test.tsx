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
    fireEvent.click(await screen.findByRole("button", { name: "Set up: Cart Reminder Messages" }));
    expect(await screen.findByLabelText("API Endpoint")).toHaveValue("https://crm.test/api/webhooks/fastrr/s1");
    expect(screen.getByLabelText("Header value")).toHaveValue("abc");
    expect(screen.getByText(/this person has ordered/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/^\*?\s*Template/), { target: { value: "order_ok|en" } });
    fireEvent.change(screen.getByLabelText("Variable 2"), { target: { value: "cart_link" } });
    fireEvent.change(screen.getByLabelText("Send it after"), { target: { value: "60" } });
    fireEvent.click(screen.getByRole("button", { name: "Save and switch on" }));
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "cart_reminder", { template: "order_ok", language: "en", fields: ["first_name", "cart_link"], delay_minutes: 60, lookback_days: 1, messages_per_day: 1, interval_hours: 24, send_times: null, first_now: false, on: true }));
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

  it("cart reminder: picks the template with a picture, which other messages can't use", async () => {
    api.getCartConnection.mockResolvedValue({ url: "u", header: "h", key: "k", received: 1, latest: [] });
    const photo = T("crm_cart_reminder_photo_list_3", { series: true, variables: 4, headerFormat: "IMAGE", body: "{{1}} {{2}} {{3}} {{4}} ok", buttons: [{ type: "URL", text: "Complete Order", url: "https://x.test/{{1}}" }], problem: "needs_media", cart_problem: "" });
    api.getAutoMessages.mockResolvedValue(data({ templates: [T("crm_cart_reminder_list_3", { series: true, variables: 5 }), photo] }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Set up: Order placed" }));
    expect(screen.getByRole("option", { name: /photo/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Back to auto messages" }));
    fireEvent.click(screen.getByRole("button", { name: "Set up: Cart Reminder Messages" }));
    expect(screen.getByLabelText(/^\*?\s*Template/)).toHaveValue("crm_cart_reminder_photo_list_3|en");
    expect(phone().getByText("Complete Order")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Save and switch on" }));
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "cart_reminder", { template: "crm_cart_reminder_photo_list_3", language: "en", fields: ["first_name", "item_1", "item_2", "item_3"], delay_minutes: 30, lookback_days: 1, messages_per_day: 1, interval_hours: 24, send_times: null, first_now: false, on: true }));
  });

  it("cart reminder: days, messages a day and wait time, with a live summary, errors and a warning", async () => {
    api.getCartConnection.mockResolvedValue({ url: "u", header: "h", key: "k", received: 1, latest: [] });
    const rule = { on: true, template: "order_ok", language: "en", fields: ["first_name", "cart_link"], delay_minutes: 15, lookback_days: 5, messages_per_day: 3, interval_hours: 4 };
    api.getAutoMessages.mockResolvedValue(data({ stores: [{ ...data().stores[0], rules: { cart_reminder: rule } }] }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change: Cart Reminder Messages" }));
    expect(screen.getByText("Customers will get up to 3 messages a day, 4 hours apart, for 5 days.")).toBeInTheDocument();
    const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    const save = screen.getByRole("button", { name: "Save" });
    for (const label of ["Send reminders for how many days?", "How many messages in one day?", "Wait time between two messages"]) {
      const good = (screen.getByLabelText(label) as HTMLInputElement).value;
      set(label, "");
      expect(screen.getByText("Please enter a number.")).toBeInTheDocument();
      expect(save).toBeDisabled();
      for (const bad of ["0", "-1", "1.5"]) { set(label, bad); expect(screen.getByText("Please enter a whole number of 1 or more.")).toBeInTheDocument(); }
      set(label, good);
      expect(save).toBeEnabled();
    }
    expect(screen.queryByText(/do not fit in one day/)).toBeNull();
    expect(screen.getByText(/will go at night/)).toBeInTheDocument();
    set("Wait time between two messages", "9");
    expect(screen.getByText("These settings do not fit in one day. Fewer messages may be sent. Try fewer messages or a shorter wait time.")).toBeInTheDocument();
    expect(screen.getByText("Customers will get up to 3 messages a day, 9 hours apart, for 5 days.")).toBeInTheDocument();
    fireEvent.click(save);
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "cart_reminder", { ...rule, interval_hours: 9, send_times: null, first_now: false }));
  });

  it("cart reminder: one time field per message of the day", async () => {
    api.getCartConnection.mockResolvedValue({ url: "u", header: "h", key: "k", received: 1, latest: [] });
    const rule = { on: true, template: "order_ok", language: "en", fields: ["first_name", "cart_link"], delay_minutes: 15, lookback_days: 2, messages_per_day: 3, interval_hours: 4 };
    api.getAutoMessages.mockResolvedValue(data({ stores: [{ ...data().stores[0], rules: { cart_reminder: rule } }] }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Change: Cart Reminder Messages" }));
    fireEvent.click(screen.getByLabelText("At the times I choose"));
    const now = screen.getByLabelText("Send the first message soon after the customer leaves");
    expect(now).toBeChecked();
    expect(screen.getByText(/Only between 9 AM and 9 PM/)).toBeInTheDocument();
    fireEvent.click(now);
    expect(screen.queryByLabelText("Wait time between two messages")).toBeNull();
    expect(screen.getByText("Customers will get messages at 10:00 AM, 2:00 PM, 7:00 PM, for 2 days.")).toBeInTheDocument();
    // The examples follow the settings. Without "first message soon", 3 PM waits for 7 PM.
    const row = (left: string) => screen.getByRole("cell", { name: left }).closest("tr")!.textContent;
    expect(row("3:00 PM")).toBe("3:00 PM7:00 PMNext day 10:00 AM, 2:00 PM, 7:00 PM, Day 3 10:00 AM and 1 more");
    fireEvent.click(now);
    expect(row("3:00 PM")).toBe("3:00 PM3:30 PM7:00 PM, Next day 10:00 AM, 2:00 PM, 7:00 PM and 2 more");
    fireEvent.click(now);
    expect(screen.queryByText(/will go at night/)).toBeNull();
    const save = screen.getByRole("button", { name: "Save" });
    const set = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
    set("How many messages in one day?", "4");
    expect(screen.getByText("Please choose a time.")).toBeInTheDocument();
    expect(save).toBeDisabled();
    set("Message 4 time", "10:00");
    expect(screen.getByText("Choose a different time for each message.")).toBeInTheDocument();
    set("Message 4 time", "21:30");
    set("Message 1 time", "09:15");
    expect(screen.getByText("Customers will get messages at 9:15 AM, 2:00 PM, 7:00 PM, 9:30 PM, for 2 days.")).toBeInTheDocument();
    fireEvent.click(save);
    await waitFor(() => expect(api.saveAutoMessage).toHaveBeenCalledWith("s1", "cart_reminder", { ...rule, messages_per_day: 4, send_times: ["09:15", "14:00", "19:00", "21:30"], first_now: false }));
  });

  it("without the Edit right nothing can be changed", async () => {
    rights.edit = false;
    show();
    expect(await screen.findByRole("switch", { name: /Order placed/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: /Set up/ })).toBeNull();
  });
});
