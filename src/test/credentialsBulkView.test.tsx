// Credentials: click a row -> read-only view; tick rows -> "Assign to project".
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { CredentialsPanel } from "@/components/credentials/CredentialsPanel";
import { credentialService } from "@/api/services/credential.service";

afterEach(() => { cleanup(); vi.restoreAllMocks(); });

const row = (over: any = {}) => ({
  _id: "c1", title: "GoDaddy", category: "domain", link_type: "internal", client: null, project: null,
  url: "https://godaddy.com", username: "owner@co.in", host: "", port: "", visibility: "all_staff",
  has_password: true, has_notes: false, updatedAt: "2026-12-03T10:00:00Z", created_by: { name: "Admin T" },
  can_view_password: true, can_edit: true, can_delete: true, ...over,
});

const renderPanel = (rows: any[], props: any = {}) => {
  vi.spyOn(credentialService, "list").mockResolvedValue(rows);
  vi.spyOn(credentialService, "options").mockResolvedValue({
    encryption: true, can: { create: true, edit: true, delete: true, viewPassword: true, admin: true },
    clients: [], projects: [{ _id: "p1", name: "Website", client: "x" }],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CredentialsPanel {...props} /></QueryClientProvider>);
};

describe("Credentials view + bulk assign", () => {
  it("clicking a row opens the view with the details and no password shown", async () => {
    renderPanel([row()]);
    await screen.findByText("GoDaddy");
    fireEvent.click(screen.getByText("owner@co.in"));
    const view = await screen.findByTestId("cred-view");
    expect(within(view).getByText("GoDaddy")).toBeTruthy();
    expect(within(view).getByText("Internal")).toBeTruthy();
    expect(within(view).getByText("••••••••")).toBeTruthy();
    expect(within(view).getByText("Edit")).toBeTruthy();
  });

  it("ticking rows shows the bulk bar; only editable rows can be ticked", async () => {
    renderPanel([row(), row({ _id: "c2", title: "Read only", can_edit: false })]);
    await screen.findByText("GoDaddy");
    expect(screen.queryByTestId("cred-bulk-bar")).toBeNull();
    expect((screen.getByLabelText("Select Read only") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByLabelText("Select GoDaddy"));
    const bar = await screen.findByTestId("cred-bulk-bar");
    expect(within(bar).getByText(/1/)).toBeTruthy();
    expect((within(bar).getByText("Assign to project").closest("button") as HTMLButtonElement).disabled).toBe(true);
    expect(screen.queryByTestId("cred-view")).toBeNull(); // the checkbox does not open the view
  });

  it("no checkboxes inside a project / customer tab", async () => {
    renderPanel([row()], { projectId: "p1", embedded: true });
    await screen.findByText("GoDaddy");
    expect(screen.queryByLabelText("Select GoDaddy")).toBeNull();
  });

});
