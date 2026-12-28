/**
 * Setup > Settings > Connected Apps (cards, connect form, detail, disconnect)
 * and the Online Orders / Online Customers pages. The API is mocked.
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import React from "react";

vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
const toast = vi.hoisted(() => ({ success: vi.fn(), error: vi.fn(), warning: vi.fn() }));
vi.mock("sonner", () => ({ toast }));
const who = vi.hoisted(() => ({ features: ["shopify_integration"], view: true }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({ user: { _id: "u", admin: true, tenant: { enabled_features: who.features } }, isAdmin: true, can: () => who.view, canView: () => who.view }),
}));
const { api, orders, customers } = vi.hoisted(() => ({
  api: { providers: vi.fn(), list: vi.fn(), connect: vi.fn(), health: vi.fn(), events: vi.fn(), retryEvent: vi.fn(), test: vi.fn(), sync: vi.fn(), backfill: vi.fn(), disconnect: vi.fn() },
  orders: { list: vi.fn(), getById: vi.fn(), details: vi.fn() },
  customers: { list: vi.fn(), getById: vi.fn(), addToCustomers: vi.fn() },
}));
vi.mock("@/api/services/integration.service", () => ({ integrationService: api, salesOrderService: orders, salesCustomerService: customers }));

import { IntegrationsSettingsTab } from "@/pages/setup/IntegrationsSettingsTab";
import OnlineOrders from "@/pages/OnlineOrders";
import OnlineCustomers from "@/pages/OnlineCustomers";

const domain = { key: "shop_domain", label: "Store domain", required: true };
const PROVIDERS = [
  { key: "shopify", name: "Shopify", description: "d", logo: "shopify", status: "available", account_field: "shop_domain", auth_modes: [
    { key: "client_credentials", label: "New app", fields: [domain, { key: "client_id", label: "Client ID", required: true }, { key: "client_secret", label: "Client secret", required: true, secret: true }] },
    { key: "access_token", label: "Older app", fields: [domain, { key: "access_token", label: "Admin API access token", required: true, secret: true }] },
  ] },
  { key: "woo", name: "WooCommerce", description: "d", logo: "", status: "coming_soon", account_field: "", auth_modes: [] },
];
const SHOP = { _id: "i1", provider: "shopify", status: "active", display_name: "My Shop", external_account_id: "one.myshopify.com", auth_mode: "client_credentials", config: { can_read_old_orders: false },
  credentials_masked: { client_secret: "shps••••abcd" }, credentials_unreadable: false, last_sync_at: null, last_error: "", connected_at: null, syncing: false };
const PERSON = { _id: "c1", source_provider: "shopify", name: "Asha Patel", email: "asha@x.test", phone: "98", city: "Surat", orders_count: 3, total_spent: 1500, currency: "INR", consent: { whatsapp: "subscribed", sms: "never_subscribed" }, client_id: null };
const ORDER = { _id: "o1", source_provider: "shopify", order_number: "#1001", external_created_at: "2026-12-01T10:00:00Z", customer: { name: "Asha Patel", phone: "98" }, items: [{ external_id: "1", title: "Shirt", qty: 2, rate: 50, amount: 100 }], total: 100, currency: "INR", payment_status: "paid", fulfillment_status: "fulfilled", cancelled_at: null, delivery_status: "in_transit", tracking: [{ company: "Delhivery", number: "AWB1", url: "https://t.test/1" }, { company: "Bad", number: "X9", url: "javascript:alert(1)" }] };

const show = (el: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>);

beforeEach(() => {
  vi.clearAllMocks();
  who.features = ["shopify_integration"]; who.view = true;
  api.providers.mockResolvedValue(PROVIDERS);
  api.list.mockResolvedValue([]);
  api.health.mockResolvedValue({ webhooks_ok: true, missing_webhooks: [], failed_events: 1, error: "" });
  api.events.mockResolvedValue({ events: [{ _id: "e1", topic: "orders/create", status: "failed", error: "Boom", received_at: "2026-12-01T10:00:00Z" }], total: 1 });
  orders.list.mockResolvedValue({ orders: [ORDER, { ...ORDER, _id: "o2", order_number: "#A2", source_provider: "amazon" }], sources: ["amazon", "shopify"], total: 10000, more: true });
  customers.list.mockResolvedValue({ customers: [PERSON], sources: ["shopify"], total: 1 });
  customers.getById.mockResolvedValue({ ...PERSON, orders: [ORDER] });
  orders.getById.mockResolvedValue(ORDER);
  orders.details.mockResolvedValue({ confirmation: "ABC", payment_status: "pending", fulfillment_status: "fulfilled", payment_methods: ["Cash on Delivery (COD)"], tags: [], taxes: [], taxes_included: true, subtotal: 100, discount: 0, shipping: 0, tax: 0, total: 100, paid: 0, refunded: 0, balance: 100, shipping_method: "Standard",
    extra: [{ key: "utm_source", value: "facebook" }], items: { 1: { qty: 2, image: "https://cdn.test/1.jpg" } }, timeline: [{ at: "2026-12-01T10:00:00Z", text: "Asha placed this order" }],
    shipments: [{ name: "#1001-F1", status: "in_transit", created_at: "2026-12-01T10:00:00Z", tracking: ORDER.tracking, items: [{ id: "1", qty: 2 }] }] });
});

describe("Connected Apps", () => {
  it("shows a card per provider; coming-soon ones can't be connected", async () => {
    show(<IntegrationsSettingsTab />);
    expect(within(await screen.findByTestId("provider-shopify")).getByRole("button", { name: "Connect" })).toBeInTheDocument();
    const woo = screen.getByTestId("provider-woo");
    expect(within(woo).queryByRole("button")).toBeNull();
    expect(within(woo).getByText("Coming soon")).toBeInTheDocument();
  });

  it("requires every field, shows Shopify's own error, then connects and opens the store", async () => {
    show(<IntegrationsSettingsTab />);
    fireEvent.click(await screen.findByRole("button", { name: "Connect" }));
    const dlg = within(await screen.findByRole("dialog"));
    fireEvent.click(dlg.getByRole("button", { name: "Connect" }));
    expect(dlg.getByRole("alert")).toHaveTextContent("Store domain is required");
    expect(api.connect).not.toHaveBeenCalled();
    fireEvent.change(dlg.getByLabelText(/Store domain/), { target: { value: "one.myshopify.com" } });
    fireEvent.change(dlg.getByLabelText(/Client ID/), { target: { value: "cid" } });
    const secret = dlg.getByLabelText(/Client secret/);
    expect(secret).toHaveAttribute("type", "password");
    fireEvent.change(secret, { target: { value: "s3" } });
    api.connect.mockRejectedValueOnce(new Error("Client secret is wrong"));
    fireEvent.click(dlg.getByRole("button", { name: "Connect" }));
    await waitFor(() => expect(dlg.getByRole("alert")).toHaveTextContent("Client secret is wrong"));
    api.connect.mockResolvedValueOnce(SHOP);
    api.list.mockResolvedValue([SHOP]);
    fireEvent.click(dlg.getByRole("button", { name: "Connect" }));
    expect(await screen.findByText("Recent activity")).toBeInTheDocument();
    expect(api.connect).toHaveBeenLastCalledWith("shopify", "client_credentials", { shop_domain: "one.myshopify.com", client_id: "cid", client_secret: "s3" });
  });

  it("detail: masked secret, retry, import dates, disconnect only after confirming", async () => {
    api.list.mockResolvedValue([SHOP]);
    show(<IntegrationsSettingsTab />);
    fireEvent.click(await screen.findByText("My Shop"));
    expect(await screen.findByText("shps••••abcd")).toBeInTheDocument();
    expect(await screen.findByText("Working")).toBeInTheDocument();
    expect(screen.getByText(/last 60 days/)).toBeInTheDocument();
    api.retryEvent.mockResolvedValue({ ok: true });
    fireEvent.click(await screen.findByRole("button", { name: "Retry" }));
    await waitFor(() => expect(api.retryEvent).toHaveBeenCalledWith("i1", "e1"));
    await waitFor(() => expect(screen.getByRole("button", { name: "Import" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Import" }));
    expect(api.backfill).not.toHaveBeenCalled();
    api.disconnect.mockResolvedValue({ integration: SHOP, warning: "" });
    fireEvent.click(screen.getByRole("button", { name: "Disconnect" }));
    expect(api.disconnect).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Disconnect" }));
    await waitFor(() => expect(api.disconnect).toHaveBeenCalledWith("i1"));
  });

  it("shows a load error with Try again, and an empty state", async () => {
    api.providers.mockRejectedValueOnce(new Error("Server down"));
    show(<IntegrationsSettingsTab />);
    expect(await screen.findByText("Server down")).toBeInTheDocument();
    api.providers.mockResolvedValue([]);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByText(/No integrations are switched on/)).toBeInTheDocument();
  });
});

describe("Online Orders", () => {
  it("lists orders, filters on the server and opens one", async () => {
    show(<OnlineOrders />);
    expect(await screen.findByText("#1001")).toBeInTheDocument();
    expect(screen.getAllByText("₹100.00").length).toBeGreaterThan(0);
    const row = (no: string) => within(screen.getByText(no).closest("tr") as HTMLElement);
    expect(row("#1001").getByText("Shopify")).toBeInTheDocument();
    expect(row("#1001").getByText("In transit")).toBeInTheDocument();
    expect(row("#A2").getByText("Amazon")).toBeInTheDocument();
    expect(screen.getByText(/Showing the first 10,000/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Source"), { target: { value: "amazon" } });
    await waitFor(() => expect(orders.list).toHaveBeenLastCalledWith(expect.objectContaining({ source: "amazon" })));
    fireEvent.change(screen.getByLabelText("Payment"), { target: { value: "paid" } });
    await waitFor(() => expect(orders.list).toHaveBeenLastCalledWith(expect.objectContaining({ payment: "paid", page: 1 })));
    fireEvent.click(await screen.findByText("#1001"));
    expect(await within(await screen.findByRole("dialog")).findByText("Shirt")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "AWB1" })).toHaveAttribute("href", "https://t.test/1");
    expect(screen.queryByRole("link", { name: "X9" })).toBeNull();
    const panel = within(screen.getByRole("dialog"));
    for (const t of ["#1001-F1", "Asha placed this order", "facebook", "Cash on Delivery (COD)"]) expect(panel.getByText(t)).toBeInTheDocument();
    expect(panel.queryByText("Unfulfilled")).toBeNull();
    fireEvent.click(panel.getByRole("button", { name: "Next order" }));
    await waitFor(() => expect(orders.getById).toHaveBeenLastCalledWith("o2"));
  });

  it("the saved order still shows when the store can't be reached", async () => {
    orders.details.mockRejectedValue(new Error("Could not reach Shopify"));
    show(<OnlineOrders />);
    fireEvent.click(await screen.findByText("#1001"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not reach Shopify");
    expect(within(screen.getByRole("dialog")).getByText("Shirt")).toBeInTheDocument();
  });

  it("empty list tells where to connect; no add-on or permission = no request", async () => {
    orders.list.mockResolvedValue({ orders: [], total: 0 });
    const first = show(<OnlineOrders />);
    expect(await screen.findByText(/Connect your store in Setup/)).toBeInTheDocument();
    first.unmount();
    orders.list.mockClear();
    who.features = [];
    show(<OnlineOrders />).unmount();
    who.features = ["shopify_integration"]; who.view = false;
    show(<OnlineOrders />);
    expect(orders.list).not.toHaveBeenCalled();
  });
});

describe("Online Customers", () => {
  it("lists people with source and consent, filters on the server, shows their orders", async () => {
    show(<OnlineCustomers />);
    const row = within((await screen.findByText("Asha Patel")).closest("tr") as HTMLElement);
    for (const t of ["Shopify", "Surat", "₹1,500.00", "WhatsApp"]) expect(row.getByText(t)).toBeInTheDocument();
    expect(row.queryByText("SMS")).toBeNull();
    fireEvent.change(screen.getByLabelText("Agreed to marketing on"), { target: { value: "whatsapp" } });
    await waitFor(() => expect(customers.list).toHaveBeenLastCalledWith(expect.objectContaining({ consent: "whatsapp", page: 1 })));
    fireEvent.click(await screen.findByText("Asha Patel"));
    expect(await within(await screen.findByRole("dialog")).findByText("#1001")).toBeInTheDocument();
  });

  it("Add to Customers, then shows the link", async () => {
    show(<OnlineCustomers />);
    fireEvent.click(await screen.findByText("Asha Patel"));
    customers.addToCustomers.mockResolvedValue({ created: true, client: { _id: "k1", company: "Asha Patel" } });
    const button = await screen.findByRole("button", { name: "Add to Customers" });
    customers.getById.mockResolvedValue({ ...PERSON, client_id: { _id: "k1", company: "Asha Traders" }, orders: [] });
    fireEvent.click(button);
    expect(await screen.findByRole("link", { name: "Asha Traders" })).toHaveAttribute("href", "/admin/customers/k1");
    expect(customers.addToCustomers).toHaveBeenCalledWith("c1");
  });

  it("no add-on or permission = no request", () => {
    who.features = [];
    show(<OnlineCustomers />).unmount();
    who.features = ["shopify_integration"]; who.view = false;
    show(<OnlineCustomers />);
    expect(customers.list).not.toHaveBeenCalled();
  });
});
