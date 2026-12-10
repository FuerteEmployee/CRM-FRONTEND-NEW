// Credentials Phase 3 (panel): 2FA key + live code, files dialog,
// admin Excel export, import from a file.
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor, within, act } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const toastErr = vi.hoisted(() => vi.fn());
const toastOk = vi.hoisted(() => vi.fn());
vi.mock("sonner", () => ({ toast: Object.assign(vi.fn(), { success: toastOk, error: toastErr }) }));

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
// The real popup reads an Excel file; here a button hands over already-mapped rows.
vi.mock("@/components/ui/import-dialog", () => ({
  ImportDialog: ({ onData, triggerLabel }: any) => (
    <button onClick={() => onData([{ Title: "Row A", Password: "x" }, { Title: "", Password: "y" }])}>{triggerLabel}</button>
  ),
}));

import { CredentialsPanel, CREDENTIAL_IMPORT_COLUMNS } from "@/components/credentials/CredentialsPanel";
import * as svc from "@/api/services/credential.service";
const { credentialService } = svc;

afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.useRealTimers(); toastErr.mockReset(); toastOk.mockReset(); });

const row = (over: any = {}) => ({
  _id: "c1", title: "Google Ads", category: "ads", link_type: "internal", client: null, project: null,
  url: "", username: "ads@co.in", host: "", port: "", visibility: "all_staff", shared_with: [],
  rotate_days: 0, expires_at: null, expiry_status: null, has_totp: false, file_count: 0,
  has_password: true, has_notes: false, updatedAt: "2026-12-03T10:00:00Z", created_by: { name: "Admin T" },
  can_view_password: true, can_edit: true, can_delete: true, ...over,
});

const renderPanel = (rows: any[] = [row()], can: any = {}) => {
  vi.spyOn(credentialService, "list").mockResolvedValue(rows);
  vi.spyOn(credentialService, "options").mockResolvedValue({
    encryption: true, can: { create: true, edit: true, delete: true, viewPassword: true, admin: true, ...can },
    clients: [], projects: [], rotate_days: [0, 30, 60, 90, 180, 365], staff: [],
  });
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}><CredentialsPanel /></QueryClientProvider>);
};

describe("2FA", () => {
  it("new credential sends the 2FA key; editing gets the saved key back and clearing it removes 2FA", async () => {
    const create = vi.spyOn(credentialService, "create").mockResolvedValue({});
    const update = vi.spyOn(credentialService, "update").mockResolvedValue({});
    vi.spyOn(credentialService, "getSecret").mockResolvedValue({ password: "p", notes: "", totp: "JBSWY3DPEHPK3PXP" });
    renderPanel([row({ has_totp: true })]);

    fireEvent.click(await screen.findByText("New Credential"));
    fireEvent.change(await screen.findByLabelText(/Title/), { target: { value: "AWS" } });
    fireEvent.change(screen.getByLabelText("Username / Email"), { target: { value: "root" } });
    fireEvent.change(screen.getByLabelText("2FA setup key (optional)"), { target: { value: " jbsw y3dp " } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0].totp).toBe("jbsw y3dp");

    fireEvent.click(await screen.findByTitle("Edit"));
    await waitFor(() => expect((screen.getByLabelText("2FA setup key (optional)") as HTMLInputElement).value).toBe("JBSWY3DPEHPK3PXP"));
    fireEvent.change(screen.getByLabelText("2FA setup key (optional)"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(update).toHaveBeenCalledTimes(1));
    expect(update.mock.calls[0][1].totp).toBe("");
  });

  it("2FA button only when a key is saved and the password may be opened", async () => {
    renderPanel([
      row({ _id: "a", title: "With", has_totp: true }),
      row({ _id: "b", title: "Without" }),
      row({ _id: "c", title: "NoPerm", has_totp: true, can_view_password: false }),
    ]);
    await screen.findByText("With");
    expect(screen.getAllByTitle("2FA code")).toHaveLength(1);
  });

  it("shows the code with a countdown and fetches a new one when it runs out", async () => {
    const otp = vi.spyOn(credentialService, "otp")
      .mockResolvedValueOnce({ code: "123456", expires_in: 2, period: 30, issuer: "Google", account: "ads@co.in" })
      .mockResolvedValueOnce({ code: "654321", expires_in: 30, period: 30 });
    renderPanel([row({ has_totp: true })]);
    fireEvent.click(await screen.findByTitle("2FA code"));
    expect((await screen.findByTestId("otp-code")).textContent).toBe("123 456");
    expect(screen.getByText("Google – ads@co.in")).toBeTruthy();
    expect(screen.getByTestId("otp-left").textContent).toBe("New code in 2 s");
    await waitFor(() => expect(screen.getByTestId("otp-code").textContent).toBe("654 321"), { timeout: 4000 });
    expect(otp).toHaveBeenCalledTimes(2);
  });

  it("an error from the server is shown in the dialog", async () => {
    vi.spyOn(credentialService, "otp").mockRejectedValue({ response: { data: { message: "No 2FA key saved for this credential" } } });
    renderPanel([row({ has_totp: true })]);
    fireEvent.click(await screen.findByTitle("2FA code"));
    expect(await screen.findByText("No 2FA key saved for this credential")).toBeTruthy();
  });
});

describe("files", () => {
  it("lists, uploads (1 MB max on the page), downloads and removes", async () => {
    const files = vi.spyOn(credentialService, "files").mockResolvedValue([
      { _id: "f1", name: "id_rsa.pem", size: 2048, uploaded_by_name: "Admin T", createdAt: "2026-12-10T10:00:00Z" },
    ]);
    const up = vi.spyOn(credentialService, "uploadFile").mockResolvedValue({});
    const down = vi.spyOn(credentialService, "downloadFile").mockResolvedValue(new Blob(["k"]));
    const save = vi.spyOn(svc, "saveBlob").mockImplementation(() => {});
    const del = vi.spyOn(credentialService, "deleteFile").mockResolvedValue({});
    vi.spyOn(window, "confirm").mockReturnValue(true);
    renderPanel([row({ file_count: 1 })]);

    expect((await screen.findByTestId("files-c1")).textContent).toBe("1");
    fireEvent.click(screen.getByTitle("Files"));
    const list = await screen.findByTestId("cred-files");
    expect(within(list).getByText("id_rsa.pem")).toBeTruthy();
    expect(within(list).getByText(/2 KB · Admin T/)).toBeTruthy();

    const input = screen.getByTestId("cred-file-input");
    const small = new File(["abc"], "cert.crt");
    const big = new File([new Uint8Array(1024 * 1024 + 1)], "huge.zip");
    fireEvent.change(input, { target: { files: [small, big] } });
    await waitFor(() => expect(up).toHaveBeenCalledTimes(1));
    expect(up.mock.calls[0]).toEqual(["c1", small]);
    expect(toastErr).toHaveBeenCalledWith("huge.zip: too large (1 MB max)");

    fireEvent.click(within(list).getByTitle("Download id_rsa.pem"));
    await waitFor(() => expect(save).toHaveBeenCalledWith(expect.any(Blob), "id_rsa.pem"));
    expect(down).toHaveBeenCalledWith("c1", "f1");

    fireEvent.click(within(list).getByTitle("Remove id_rsa.pem"));
    await waitFor(() => expect(del).toHaveBeenCalledWith("c1", "f1"));
    expect(files).toHaveBeenCalled();
  });

  it("someone who can't edit or open the password: no upload, no download", async () => {
    vi.spyOn(credentialService, "files").mockResolvedValue([{ _id: "f1", name: "a.key", size: 10 }]);
    renderPanel([row({ file_count: 1, can_edit: false, can_view_password: false })]);
    fireEvent.click(await screen.findByTitle("Files"));
    await screen.findByText("a.key");
    expect(screen.queryByTitle("Download a.key")).toBeNull();
    expect(screen.queryByTitle("Remove a.key")).toBeNull();
    expect(screen.queryByText("Add file")).toBeNull();
  });

  it("no files and no edit right: no paperclip", async () => {
    renderPanel([row({ can_edit: false })]);
    await screen.findByText("Google Ads");
    expect(screen.queryByTitle("Files")).toBeNull();
  });
});

describe("export / import", () => {
  it("export is admin only; passwords only when ticked, with a warning", async () => {
    const exp = vi.spyOn(credentialService, "exportExcel").mockResolvedValue(new Blob(["x"]));
    const save = vi.spyOn(svc, "saveBlob").mockImplementation(() => {});
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: /Export/ }));
    expect(screen.queryByText(/The file will not be encrypted/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Download Excel/ }));
    await waitFor(() => expect(exp).toHaveBeenCalledWith(false));
    expect(save.mock.calls[0][1]).toMatch(/^credentials-\d{4}-\d{2}-\d{2}\.xlsx$/);

    fireEvent.click(screen.getByRole("button", { name: /Export/ }));
    fireEvent.click(screen.getByLabelText("Include passwords, notes and 2FA keys"));
    expect(screen.getByText(/The file will not be encrypted/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Download Excel/ }));
    await waitFor(() => expect(exp).toHaveBeenLastCalledWith(true));
  });

  it("non-admin sees no Export; no Create = no Import", async () => {
    renderPanel([row()], { admin: false, create: false });
    await screen.findByText("Google Ads");
    expect(screen.queryByRole("button", { name: /Export/ })).toBeNull();
    expect(screen.queryByRole("button", { name: "Import" })).toBeNull();
  });

  it("import sends the rows and lists the rows that were skipped", async () => {
    const imp = vi.spyOn(credentialService, "importRows").mockResolvedValue({
      count: 1, message: "Imported 1 credential(s), skipped 1", errors: [{ row: 3, title: "", message: "Title is required" }],
    });
    renderPanel();
    fireEvent.click(await screen.findByRole("button", { name: "Import" }));
    await waitFor(() => expect(imp).toHaveBeenCalledTimes(1));
    expect(imp.mock.calls[0][0]).toHaveLength(2);
    expect(await screen.findByText("Imported 1 credential(s), skipped 1")).toBeTruthy();
    expect(within(screen.getByTestId("import-errors")).getByText(/Row 3/)).toBeTruthy();
  });

  it("import columns: Title is required and the names match the Excel export", () => {
    expect(CREDENTIAL_IMPORT_COLUMNS.find((c) => c.key === "Title")?.required).toBe(true);
    expect(CREDENTIAL_IMPORT_COLUMNS.map((c) => c.key)).toEqual(expect.arrayContaining(["Customer", "Who Can See", "2FA Setup Key"]));
  });
});
