// Credentials panel: the list has no passwords; 👁 fetches one from the server.
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CredentialsPanel, generatePassword } from "@/components/credentials/CredentialsPanel";
import { credentialService } from "@/api/services/credential.service";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const row = (over: any = {}) => ({
  _id: "c1", title: "GoDaddy", category: "domain", link_type: "internal", client: null, project: null,
  url: "https://godaddy.com", username: "owner@co.in", host: "", port: "", visibility: "all_staff",
  has_password: true, has_notes: false, updatedAt: "2026-12-03T10:00:00Z", created_by: { name: "Admin T" },
  can_view_password: true, can_edit: true, can_delete: true, ...over,
});

const renderPanel = (opts: any = {}) => {
  vi.spyOn(credentialService, "list").mockResolvedValue(opts.rows || [row()]);
  vi.spyOn(credentialService, "options").mockResolvedValue({
    encryption: true, can: { create: true, edit: true, delete: true, viewPassword: true, admin: true, ...(opts.can || {}) },
    clients: [], projects: [],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CredentialsPanel {...(opts.props || {})} /></QueryClientProvider>);
};

describe("CredentialsPanel", () => {
  it("lists entries with the password hidden and opens it on 👁", async () => {
    const secret = vi.spyOn(credentialService, "getSecret").mockResolvedValue({ password: "S3cret!", notes: "" });
    renderPanel();
    expect(await screen.findByText("GoDaddy")).toBeTruthy();
    expect(screen.getByTestId("pw-c1").textContent).toBe("••••••••");
    fireEvent.click(screen.getByTitle("Show password"));
    await waitFor(() => expect(screen.getByTestId("pw-c1").textContent).toBe("S3cret!"));
    expect(secret).toHaveBeenCalledWith("c1", "view");
    fireEvent.click(screen.getByTitle("Hide password"));
    expect(screen.getByTestId("pw-c1").textContent).toBe("••••••••");
  });

  it("hides open / edit / delete buttons the person may not use", async () => {
    renderPanel({ rows: [row({ can_view_password: false, can_edit: false, can_delete: false })], can: { create: false, admin: false } });
    expect(await screen.findByText("GoDaddy")).toBeTruthy();
    expect(screen.queryByTitle("Show password")).toBeNull();
    expect(screen.queryByTitle("Edit")).toBeNull();
    expect(screen.queryByTitle("Delete")).toBeNull();
    expect(screen.queryByText("New Credential")).toBeNull();
  });

  it("the customer / project tab asks the server only for that customer", async () => {
    renderPanel({ props: { clientId: "cust1", embedded: true } });
    await screen.findByText("GoDaddy");
    expect(credentialService.list).toHaveBeenCalledWith({ client: "cust1", project: undefined });
    expect(screen.queryByText("Linked to")).toBeNull();
  });

  it("generates strong random passwords", () => {
    const a = generatePassword();
    expect(a).toHaveLength(16);
    expect(generatePassword()).not.toBe(a);
  });
});
