/**
 * Utilities > Browser Analytics page: company on/off (admin only), connect key
 * for the Chrome extension, own browsers, report (admin: all staff, staff: own).
 */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

vi.mock("@/components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

const who = vi.hoisted(() => ({ admin: true }));
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({
    user: { _id: who.admin ? "admin-1" : "staff-1", admin: who.admin },
    isAdmin: who.admin,
    isStaff: !who.admin,
    can: () => true,
    canView: () => true,
    isModuleEnabled: () => true,
  }),
}));

const api = vi.hoisted(() => ({
  enabled: false,
  settings: vi.fn(),
  setEnabled: vi.fn(),
  pairCode: vi.fn(),
  devices: vi.fn(),
  revokeDevice: vi.fn(),
  summary: vi.fn(),
}));
vi.mock("@/api/services/browserAnalytics.service", () => ({ browserAnalyticsService: api }));

import BrowserAnalytics, { EXTENSION_ZIP } from "@/pages/BrowserAnalytics";
import { apiBaseAbsolute, formatDuration, makeConnectKey, readConnectKey } from "@/lib/browserConnectKey";

const SUMMARY_ALL = {
  total_active_seconds: 5400,
  total_visits: 12,
  domains: [
    { domain: "github.com", active_seconds: 3600, visits: 8 },
    { domain: "youtube.com", active_seconds: 1800, visits: 4 },
  ],
  days: [{ date: "2026-12-08", active_seconds: 5400, visits: 12 }],
  by_staff: [
    { staff: "s-asha", name: "Asha Patel", active_seconds: 3600, visits: 8 },
    { staff: "s-bharat", name: "Bharat Shah", active_seconds: 1800, visits: 4 },
  ],
};
const SUMMARY_BHARAT = { ...SUMMARY_ALL, total_active_seconds: 1800, domains: [SUMMARY_ALL.domains[1]], by_staff: [] };

const renderPage = () =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <BrowserAnalytics />
    </QueryClientProvider>,
  );

beforeEach(() => {
  who.admin = true;
  api.enabled = false;
  Object.values(api).forEach((f: any) => typeof f === "function" && f.mockReset?.());
  api.settings.mockImplementation(async () => ({ enabled: api.enabled, retention_days: 90, can_manage: who.admin }));
  api.setEnabled.mockImplementation(async (v: boolean) => { api.enabled = v; return { enabled: v }; });
  api.pairCode.mockResolvedValue({ code: "ABCD-EFGH", expires_at: new Date(Date.now() + 600_000).toISOString() });
  api.devices.mockImplementation(async (p?: any) => ({
    devices: p?.staff
      ? [{ _id: "d-own", staff: p.staff, name: "Office PC", browser: "Chrome/140", createdAt: "2026-12-08T04:00:00Z", last_seen_at: "2026-12-08T05:00:00Z" }]
      : [
          { _id: "d-own", staff: "admin-1", staff_name: "Admin", name: "Office PC" },
          { _id: "d-2", staff: "s-asha", staff_name: "Asha Patel", name: "Asha laptop" },
        ],
  }));
  api.revokeDevice.mockResolvedValue({ ok: true });
  api.summary.mockImplementation(async (p: any) => (p.staff === "s-bharat" ? SUMMARY_BHARAT : SUMMARY_ALL));
  vi.spyOn(window, "confirm").mockReturnValue(true);
});

describe("company switch", () => {
  it("off: admin sees what it does and can turn it on", async () => {
    renderPage();
    expect(await screen.findByText(/Browser Analytics is off for your company/)).toBeInTheDocument();
    expect(screen.getByText(/Tell your staff in writing/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Turn on for the company" }));
    await waitFor(() => expect(api.setEnabled).toHaveBeenCalledWith(true));
    expect(await screen.findByText("My browsers")).toBeInTheDocument();
  });

  it("off: staff only see 'ask your admin', no switch", async () => {
    who.admin = false;
    renderPage();
    expect(await screen.findByText(/Ask your admin/)).toBeInTheDocument();
    expect(screen.queryByRole("switch")).toBeNull();
    expect(screen.queryByRole("button", { name: /Turn on/ })).toBeNull();
  });

  it("on: turning off asks first", async () => {
    api.enabled = true;
    renderPage();
    const sw = await screen.findByRole("switch", { name: "Browser Analytics for the company" });
    fireEvent.click(sw);
    expect(window.confirm).toHaveBeenCalled();
    await waitFor(() => expect(api.setEnabled).toHaveBeenCalledWith(false));
  });
});

describe("connect browser", () => {
  it("download link + connect key holds this CRM's API address and the code", async () => {
    api.enabled = true;
    renderPage();
    const dl = await screen.findByRole("link", { name: /Download \(zip\)/ });
    expect(dl.getAttribute("href")).toBe(EXTENSION_ZIP);
    fireEvent.click(screen.getByRole("button", { name: /Connect Browser/ }));
    const input = (await screen.findByTestId("connect-key")) as HTMLInputElement;
    expect(readConnectKey(input.value)).toEqual({ a: apiBaseAbsolute(), c: "ABCD-EFGH" });
    expect(screen.getByTestId("pair-code").textContent).toBe("ABCD-EFGH");
    // Counted from when the dialog opened (not from page load): never above 10:00.
    expect(screen.getByText(/Valid for (9:[0-5]\d|10:00) more/)).toBeInTheDocument();
  });

  it("own browsers listed; Disconnect asks and calls the API", async () => {
    api.enabled = true;
    renderPage();
    const card = (await screen.findByText("My browsers")).closest("div.rounded-lg, .rounded-xl, [class*='card']") || document.body;
    await screen.findAllByText("Office PC");
    expect(api.devices).toHaveBeenCalledWith({ staff: "admin-1" });
    fireEvent.click(within(card as HTMLElement).getAllByRole("button", { name: /Disconnect/ })[0]);
    await waitFor(() => expect(api.revokeDevice).toHaveBeenCalledWith("d-own"));
  });
});

describe("report", () => {
  it("admin: totals, top websites, staff list; clicking a staff member filters", async () => {
    api.enabled = true;
    renderPage();
    expect(await screen.findByTestId("stat-Active time")).toHaveTextContent("1 h 30 min");
    expect(screen.getByTestId("stat-Websites")).toHaveTextContent("2");
    expect(screen.getAllByTestId("domain-row").map((r) => r.textContent)).toEqual([
      expect.stringContaining("github.com"),
      expect.stringContaining("youtube.com"),
    ]);
    const rows = screen.getAllByTestId("staff-row");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("Asha Patel"), expect.stringContaining("Bharat Shah")]);
    fireEvent.click(rows[1]);
    await waitFor(() => expect(api.summary).toHaveBeenCalledWith(expect.objectContaining({ staff: "s-bharat" })));
    await waitFor(() => expect(screen.getByTestId("stat-Active time")).toHaveTextContent("30 min"));
    expect(screen.queryAllByTestId("staff-row")).toHaveLength(0);
    // Admin also sees every connected browser.
    expect(screen.getAllByTestId("company-device").map((r) => r.textContent)).toEqual([
      expect.stringContaining("Admin"),
      expect.stringContaining("Asha laptop"),
    ]);
  });

  it("staff: own report only — no staff filter, no company browsers", async () => {
    who.admin = false;
    api.enabled = true;
    renderPage();
    expect(await screen.findByText("My browsing (work time)")).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Staff" })).toBeNull();
    expect(screen.queryByText(/Connected browsers \(all staff\)/)).toBeNull();
    await waitFor(() => expect(api.summary).toHaveBeenCalled());
    for (const [p] of api.summary.mock.calls) expect(p.staff).toBeUndefined();
  });
});

describe("helpers", () => {
  it("connect key round trip + absolute API base", () => {
    expect(apiBaseAbsolute("/api", "https://crm.example.com")).toBe("https://crm.example.com/api");
    expect(apiBaseAbsolute("https://api.example.com/api/", "https://crm.example.com")).toBe("https://api.example.com/api");
    const k = makeConnectKey("https://api.example.com/api", "WXYZ-2345");
    expect(k).toMatch(/^FCRM1\.[A-Za-z0-9_-]+$/);
    expect(readConnectKey(k)).toEqual({ a: "https://api.example.com/api", c: "WXYZ-2345" });
    expect(readConnectKey("nope")).toBeNull();
  });
  it("formatDuration", () => {
    expect(formatDuration(3725)).toBe("1 h 2 min");
    expect(formatDuration(59)).toBe("59 s");
  });
});
