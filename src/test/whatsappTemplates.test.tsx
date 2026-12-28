/** WhatsApp > Templates: list, filters, phone preview, create, copy, delete, start a campaign. The API is mocked. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter } from "react-router-dom";
import React from "react";

vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
const rights = vi.hoisted(() => ({ all: true, features: [] as string[] }));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ({ user: { tenant: { company_name: "Lady Zone", enabled_features: rights.features } }, can: () => rights.all, canView: () => true }) }));
const api = vi.hoisted(() => ({ getTemplates: vi.fn(), getAllTemplates: vi.fn(), createTemplate: vi.fn(), deleteTemplate: vi.fn(), getAnalytics: vi.fn(), getCampaigns: vi.fn(), previewAudience: vi.fn() }));
vi.mock("@/api/services/whatsappCampaign.service", () => ({ whatsappCampaignService: api }));
vi.mock("@/api/services/lead.service", () => ({ leadService: { getStatuses: vi.fn(async () => []), getSources: vi.fn(async () => []) } }));
vi.mock("@/api/services/whatsappInbox.service", () => ({ whatsappInboxService: { getUnreadCount: vi.fn(async () => ({ count: 0 })) } }));
vi.mock("@/components/whatsapp/WhatsAppChat", () => ({ WhatsAppChat: () => null }));

import WhatsAppMarketing from "@/pages/WhatsAppMarketing";
import { TemplatesPanel } from "@/components/whatsapp/TemplatesPanel";

const T = (n: string, more = {}) => ({ id: n, metaId: `m-${n}`, name: n, label: n.replace(/_/g, " "), language: "en", category: "MARKETING", status: "APPROVED", body: `Body of ${n}`, headerFormat: null, buttons: [], variables: [], ...more });
const show = (el: React.ReactElement) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><MemoryRouter>{el}</MemoryRouter></QueryClientProvider>);
const phone = () => within(screen.getByRole("img", { name: "Preview" }));

beforeEach(() => {
  vi.clearAllMocks();
  rights.features = [];
  rights.all = true;
  const list = [T("cart_reminder", { buttons: [{ type: "URL", text: "Shop now", url: "https://x.test" }], createdAt: "2026-12-28T12:00:00+0000" }), T("order_update", { category: "UTILITY", status: "PENDING" })];
  api.getAllTemplates.mockResolvedValue({ data: list });
  api.getTemplates.mockResolvedValue({ data: [list[0]] });
  api.getCampaigns.mockResolvedValue({ data: [] });
  api.getAnalytics.mockResolvedValue({ data: {} });
  api.previewAudience.mockResolvedValue({ count: 3 });
  api.createTemplate.mockResolvedValue({});
  api.deleteTemplate.mockResolvedValue({});
});

describe("Auto Messages tab", () => {
  it("shows only while the company's Shopify switch is on", async () => {
    const { unmount } = show(<WhatsAppMarketing />);
    expect(await screen.findByRole("tab", { name: "Templates" })).toBeInTheDocument();
    expect(screen.queryByRole("tab", { name: "Auto Messages" })).toBeNull();
    unmount();
    rights.features = ["amazon_integration"];
    const other = show(<WhatsAppMarketing />);
    expect(screen.queryByRole("tab", { name: "Auto Messages" })).toBeNull();
    other.unmount();
    rights.features = ["shopify_integration"];
    show(<WhatsAppMarketing />);
    expect(screen.getByRole("tab", { name: "Auto Messages" })).toBeInTheDocument();
  });
});

describe("WhatsApp templates", () => {
  it("previews the chosen template and filters the list", async () => {
    show(<TemplatesPanel />);
    await screen.findByText("cart reminder");
    expect(phone().getByText("Shop now")).toBeInTheDocument();
    expect(screen.getByText("Created At")).toBeInTheDocument();
    expect(screen.getByText(/28 Dec 2026/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("order update"));
    expect(phone().getByText("Body of order_update")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("All categories"), { target: { value: "MARKETING" } });
    expect(screen.queryByText("order update")).toBeNull();
    fireEvent.change(screen.getByPlaceholderText("Search template"), { target: { value: "zzz" } });
    expect(screen.getByText("No templates match these filters.")).toBeInTheDocument();
  });

  it("creates one with a variable and a link button, shown live in the phone", async () => {
    show(<TemplatesPanel businessName="Lady Zone" />);
    fireEvent.click(await screen.findByRole("button", { name: "Create Template" }));
    const send = screen.getByRole("button", { name: "Submit to Meta" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText(/Template name/), { target: { value: "New Offer" } });
    fireEvent.change(screen.getByLabelText(/^\*?\s*Message/), { target: { value: "Hi *you* " } });
    fireEvent.click(screen.getByRole("button", { name: "Add variable" }));
    await waitFor(() => expect(phone().getByText(/Ramesh/)).toBeInTheDocument());
    fireEvent.click(screen.getByRole("radio", { name: "Button click" }));
    fireEvent.click(screen.getByRole("button", { name: "URL Button" }));
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Button text 1"), { target: { value: "Shop" } });
    fireEvent.change(screen.getByLabelText("Link"), { target: { value: "https://x.test" } });
    expect(phone().getByText("Shop")).toBeInTheDocument();
    fireEvent.click(send);
    await waitFor(() => expect(api.createTemplate).toHaveBeenCalledTimes(1));
    const sent = api.createTemplate.mock.calls[0][0];
    expect(sent).toMatchObject({ name: "new_offer", bodyExamples: ["Ramesh"], buttons: [{ type: "URL", text: "Shop", url: "https://x.test" }] });
    expect(sent.body).toContain("{{1}}");
    expect(await screen.findByText("cart reminder")).toBeInTheDocument();
  });

  it("Copy Code: one only, Marketing only, needs its code; the chips count down", async () => {
    show(<TemplatesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Create Template" }));
    fireEvent.change(screen.getByLabelText(/Template name/), { target: { value: "offer" } });
    fireEvent.change(screen.getByLabelText(/^\*?\s*Message/), { target: { value: "Sale" } });
    fireEvent.click(screen.getByRole("radio", { name: "Button click" }));
    const chip = (name: string) => screen.getByRole("button", { name });
    expect(["Copy Code", "URL Button", "Phone Number", "Quick Reply"].map((n) => chip(n).textContent)).toEqual(["Copy Code1", "URL Button2", "Phone Number1", "Quick Reply10"]);
    fireEvent.click(chip("Copy Code"));
    expect(chip("Copy Code")).toBeDisabled();
    expect(chip("Quick Reply").textContent).toBe("Quick Reply9");
    expect(phone().getByText("Copy offer code")).toBeInTheDocument();
    const send = screen.getByRole("button", { name: "Submit to Meta" });
    expect(send).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Offer code"), { target: { value: "diwali 20" } });
    expect(send).toBeEnabled();
    fireEvent.click(screen.getByRole("radio", { name: /Utility/ }));
    expect(send).toBeDisabled();
    fireEvent.click(screen.getByRole("radio", { name: /Marketing/ }));
    fireEvent.click(send);
    await waitFor(() => expect(api.createTemplate.mock.calls[0][0].buttons).toEqual([{ type: "COPY_CODE", text: "", example: "DIWALI20" }]));
  });

  it("copies, and deletes only after confirming", async () => {
    show(<TemplatesPanel />);
    fireEvent.click(await screen.findByRole("button", { name: "Make a copy: cart reminder" }));
    expect(screen.getByLabelText(/Template name/)).toHaveValue("cart_reminder_copy");
    expect(screen.getByLabelText("Button text 1")).toHaveValue("Shop now");
    fireEvent.click(screen.getByRole("button", { name: "Back to templates" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete: cart reminder" }));
    expect(api.deleteTemplate).not.toHaveBeenCalled();
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(api.deleteTemplate).toHaveBeenCalledWith("m-cart_reminder"));
  });

  it("view-only people get no actions; Send opens a new campaign with that template", async () => {
    rights.all = false;
    const { unmount } = show(<TemplatesPanel onUse={() => {}} />);
    await screen.findByText("cart reminder");
    expect(screen.queryByRole("button", { name: /Create Template|Make a copy|Delete|Send in/ })).toBeNull();
    unmount();
    rights.all = true;
    show(<WhatsAppMarketing />);
    const tab = screen.getByRole("tab", { name: "Templates" });
    fireEvent.mouseDown(tab, { button: 0 });
    expect(await screen.findByRole("button", { name: "Send in a campaign: order update" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Send in a campaign: cart reminder" }));
    const form = within(await screen.findByRole("dialog"));
    expect(form.getByText("New WhatsApp Campaign")).toBeInTheDocument();
    expect(await form.findByText("Body of cart_reminder")).toBeInTheDocument();
  });
});
