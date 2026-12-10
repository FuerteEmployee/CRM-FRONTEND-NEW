// Credentials Phase 2 (panel): share with selected staff, change-password
// reminder + "due / expired" badge and filter, old passwords in History.
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastErr = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: vi.fn(), error: toastErr }) }));

// Native stand-ins for Radix Select (aria-label taken from the trigger) and SearchableSelect.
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
vi.mock("@/components/ui/searchable-select", () => ({
  SearchableSelect: ({ options, value, onValueChange, multiple }: any) => (
    <div data-testid={multiple ? "multi" : "single"}>
      {options.map((o: any) => (
        <label key={o.value}>
          <input
            type="checkbox"
            checked={multiple ? (value || []).includes(o.value) : value === o.value}
            onChange={() => onValueChange(multiple ? ((value || []).includes(o.value) ? value.filter((v: string) => v !== o.value) : [...(value || []), o.value]) : o.value)}
          />
          {o.label}
        </label>
      ))}
    </div>
  ),
}));

import { CredentialsPanel, expiryText, rotateLabel } from "@/components/credentials/CredentialsPanel";
import { credentialService } from "@/api/services/credential.service";

afterEach(() => { cleanup(); vi.restoreAllMocks(); toastErr.mockReset(); });

const row = (over: any = {}) => ({
  _id: "c1", title: "GoDaddy", category: "domain", link_type: "internal", client: null, project: null,
  url: "", username: "owner@co.in", host: "", port: "", visibility: "all_staff", shared_with: [],
  rotate_days: 0, expires_at: null, expiry_status: null,
  has_password: true, has_notes: false, updatedAt: "2026-12-03T10:00:00Z", created_by: { name: "Admin T" },
  can_view_password: true, can_edit: true, can_delete: true, ...over,
});

const renderPanel = (rows: any[] = [row()]) => {
  vi.spyOn(credentialService, "list").mockResolvedValue(rows);
  vi.spyOn(credentialService, "options").mockResolvedValue({
    encryption: true, can: { create: true, edit: true, delete: true, viewPassword: true, admin: true },
    clients: [], projects: [], rotate_days: [0, 30, 60, 90, 180, 365],
    staff: [{ _id: "s1", name: "Asha P" }, { _id: "s2", name: "Bharat P" }, { _id: "s3", name: "Ravi K" }],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CredentialsPanel /></QueryClientProvider>);
};

describe("share with selected staff", () => {
  it("'Selected staff' needs at least one person, then sends shared_with + rotate_days", async () => {
    const create = vi.spyOn(credentialService, "create").mockResolvedValue({});
    renderPanel([]);
    fireEvent.click(await screen.findByText("New Credential"));
    fireEvent.change(await screen.findByLabelText(/Title/), { target: { value: "Bank" } });
    fireEvent.change(screen.getByLabelText("Username / Email"), { target: { value: "co@bank" } });
    expect(screen.queryByTestId("share-with")).toBeNull();
    fireEvent.change(screen.getByLabelText("Who can see"), { target: { value: "selected" } });
    const share = await screen.findByTestId("share-with");

    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(toastErr).toHaveBeenCalledWith("Choose at least one staff member to share with");
    expect(create).not.toHaveBeenCalled();

    fireEvent.click(within(share).getByLabelText("Asha P"));
    fireEvent.click(within(share).getByLabelText("Ravi K"));
    fireEvent.change(screen.getByLabelText("Change password every"), { target: { value: "90" } });
    expect(screen.getByText("A reminder comes 7 days before and on the day it is due.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0]).toMatchObject({ title: "Bank", visibility: "selected", shared_with: ["s1", "s3"], rotate_days: 90 });
  });

  it("not shared: no shared_with is sent; the table shows who it is shared with", async () => {
    const create = vi.spyOn(credentialService, "create").mockResolvedValue({});
    renderPanel([row({ visibility: "selected", shared_with: [{ _id: "s1", name: "Asha P" }, { _id: "s2", name: "Bharat P" }, { _id: "s3", name: "Ravi K" }] })]);
    expect(await screen.findByText("Asha P, Bharat P +1")).toBeTruthy();
    fireEvent.click(screen.getByText("New Credential"));
    fireEvent.change(await screen.findByLabelText(/Title/), { target: { value: "Wi-Fi" } });
    fireEvent.change(screen.getByLabelText("Username / Email"), { target: { value: "office" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(create).toHaveBeenCalled());
    expect(create.mock.calls[0][0]).not.toHaveProperty("shared_with");
    expect(create.mock.calls[0][0].rotate_days).toBe(0);
  });

  it("editing a shared entry keeps its people ticked", async () => {
    vi.spyOn(credentialService, "getSecret").mockResolvedValue({ password: "x", notes: "" });
    const update = vi.spyOn(credentialService, "update").mockResolvedValue({});
    renderPanel([row({ visibility: "selected", shared_with: [{ _id: "s2", name: "Bharat P" }], rotate_days: 30 })]);
    fireEvent.click(await screen.findByTitle("Edit"));
    const share = await screen.findByTestId("share-with");
    expect((within(share).getByLabelText("Bharat P") as HTMLInputElement).checked).toBe(true);
    expect((screen.getByLabelText("Change password every") as HTMLSelectElement).value).toBe("30");
    await waitFor(() => expect((screen.getByLabelText("Password") as HTMLInputElement).value).toBe("x"));
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(update).toHaveBeenCalled());
    expect(update.mock.calls[0][1]).toMatchObject({ shared_with: ["s2"], rotate_days: 30 });
  });
});

describe("change-password reminder", () => {
  it("badges: expired in red, due soon in amber; the filter shows only those", async () => {
    const past = new Date(Date.now() - 3 * 86_400_000).toISOString();
    const soon = new Date(Date.now() + 4 * 86_400_000).toISOString();
    renderPanel([
      row({ _id: "a", title: "Old one", rotate_days: 30, expires_at: past, expiry_status: "expired" }),
      row({ _id: "b", title: "Soon one", rotate_days: 90, expires_at: soon, expiry_status: "soon" }),
      row({ _id: "c", title: "Fine one", rotate_days: 90, expires_at: soon, expiry_status: "ok" }),
    ]);
    expect((await screen.findByTestId("expiry-a")).textContent).toContain("Password expired 3 days ago");
    expect(screen.getByTestId("expiry-a").className).toMatch(/red/);
    expect(screen.getByTestId("expiry-b").textContent).toMatch(/Change by \d{2} \w{3}/);
    expect(screen.queryByTestId("expiry-c")).toBeNull();

    fireEvent.change(screen.getByLabelText("Password change filter"), { target: { value: "due" } });
    expect(screen.getByText("Old one")).toBeTruthy();
    expect(screen.getByText("Soon one")).toBeTruthy();
    expect(screen.queryByText("Fine one")).toBeNull();
    fireEvent.change(screen.getByLabelText("Password change filter"), { target: { value: "expired" } });
    expect(screen.queryByText("Soon one")).toBeNull();
    expect(screen.getByText("Old one")).toBeTruthy();
  });

  it("helpers", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    expect(expiryText("expired", "2026-12-10T08:00:00Z", now)).toBe("Password expired today");
    expect(expiryText("expired", "2026-12-09T08:00:00Z", now)).toBe("Password expired 1 day ago");
    expect(expiryText("ok", "2027-01-01T00:00:00Z", now)).toBe("");
    expect(expiryText(null, null, now)).toBe("");
    expect(rotateLabel(0)).toBe("Never");
    expect(rotateLabel(90)).toBe("Every 90 days");
    expect(rotateLabel(365)).toBe("Every year");
  });
});

describe("old passwords", () => {
  it("History → Show old passwords lists them (newest first) with copy", async () => {
    vi.spyOn(credentialService, "logs").mockResolvedValue([]);
    const hist = vi.spyOn(credentialService, "passwordHistory").mockResolvedValue([
      { password: "Old#2", set_at: "2026-11-01T00:00:00Z", replaced_at: "2026-12-01T00:00:00Z", replaced_by_name: "Admin T" },
      { password: "Old#1", set_at: "2026-10-01T00:00:00Z", replaced_at: "2026-11-01T00:00:00Z", replaced_by_name: "Admin T" },
    ]);
    renderPanel();
    fireEvent.click(await screen.findByTitle("History"));
    expect(hist).not.toHaveBeenCalled(); // nothing is opened until asked
    fireEvent.click(await screen.findByRole("button", { name: "Show old passwords" }));
    const list = await screen.findByTestId("old-passwords");
    expect(hist).toHaveBeenCalledWith("c1");
    expect(within(list).getAllByText(/Old#\d/).map((e) => e.textContent)).toEqual(["Old#2", "Old#1"]);
    expect(within(list).getByText("Used 01 Nov 2026 – 01 Dec 2026, changed by Admin T")).toBeTruthy();
    expect(within(list).getAllByTitle("Copy old password")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Hide" }));
    expect(screen.queryByTestId("old-passwords")).toBeNull();
  });

  it("no 'Show old passwords' for someone who can't open the password", async () => {
    vi.spyOn(credentialService, "logs").mockResolvedValue([]);
    renderPanel([row({ can_view_password: false })]);
    fireEvent.click(await screen.findByTitle("History"));
    await screen.findByText("No history yet.");
    expect(screen.queryByRole("button", { name: "Show old passwords" })).toBeNull();
  });
});
