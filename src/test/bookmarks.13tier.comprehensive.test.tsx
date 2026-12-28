import { describe, expect, test, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup, within } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import Bookmarks from "../pages/Bookmarks";
import { bookmarkService } from "@/api/services/bookmark.service";

// Universal Bookmarks page (Phase 2): tabs, cards, filters, add / edit / share,
// favorites, trash, categories and the admin history tab.

vi.mock("@/components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));
const mockNavigate = vi.fn();
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<typeof import("react-router-dom")>()), useNavigate: () => mockNavigate }));
const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mockToast }) }));
let mockIsAdmin = false;
vi.mock("@/context/PermissionContext", () => ({
  usePermissionContext: () => ({ user: { _id: "me" }, isAdmin: mockIsAdmin, can: () => true, canView: () => true }),
}));
// Fake live socket: tests fire "bookmarks:changed" by hand.
const socketHandlers: Record<string, ((p?: unknown) => void)[]> = {};
const fakeSocket = {
  on: (e: string, fn: (p?: unknown) => void) => { (socketHandlers[e] ||= []).push(fn); },
  off: (e: string, fn: (p?: unknown) => void) => { socketHandlers[e] = (socketHandlers[e] || []).filter((x) => x !== fn); },
};
vi.mock("@/context/NotificationContext", () => ({ useNotificationContext: () => ({ socket: fakeSocket }) }));
vi.mock("@/api/services/bookmark.service", () => ({
  bookmarkService: {
    list: vi.fn(), stats: vi.fn(), options: vi.fn(), categories: vi.fn(), audit: vi.fn(),
    createBookmark: vi.fn(), updateBookmark: vi.fn(), share: vi.fn(), favorite: vi.fn(),
    deleteBookmark: vi.fn(), restore: vi.fn(), purge: vi.fn(), deleteAllBookmarks: vi.fn(),
    createCategory: vi.fn(), updateCategory: vi.fn(), deleteCategory: vi.fn(),
    extPairCode: vi.fn(), extDevices: vi.fn(), extRevoke: vi.fn(),
  },
}));
const svc = bookmarkService as unknown as Record<string, ReturnType<typeof vi.fn>>;

const mine = {
  _id: "b1", title: "GST Portal", url: "https://www.gst.gov.in/", domain: "gst.gov.in", visibility: "company",
  tags: ["tax"], notes: "File by 20th", created_by: { _id: "me", firstname: "Tirth" }, can_edit: true, is_favorite: false,
  category_id: { _id: "c1", name: "Finance", color: "#16a34a" }, createdAt: "2026-12-20T10:00:00Z",
};
const theirs = {
  _id: "b2", title: "Team Wiki", url: "/admin/tasks", visibility: "team", department_ids: ["Sales"],
  created_by: { _id: "x", firstname: "Vijay" }, can_edit: false, is_favorite: true,
};
const page = (items: unknown[]) => ({ items, total: items.length, page: 1, limit: 24, pages: 1 });

const renderPage = (url = "/admin/bookmarks") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[url]}><Bookmarks /></MemoryRouter>
    </QueryClientProvider>,
  );
};

beforeEach(() => {
  vi.clearAllMocks();
  mockIsAdmin = false;
  svc.list.mockResolvedValue(page([mine, theirs]));
  svc.stats.mockResolvedValue({ all: 2, my: 1, team: 1, company: 1, shared: 0, favorites: 1, recent: 2, trash: 0 });
  svc.options.mockResolvedValue({ is_admin: false, my_departments: ["Sales"], departments: ["Sales"], staff: [{ _id: "s2", name: "Vijay Patel" }], trash_days: 30 });
  svc.categories.mockResolvedValue([{ _id: "c1", name: "Finance", color: "#16a34a", count: 1, can_edit: true }]);
  svc.createBookmark.mockResolvedValue({});
  svc.updateBookmark.mockResolvedValue({});
  svc.share.mockResolvedValue({});
  svc.favorite.mockResolvedValue({});
  svc.deleteBookmark.mockResolvedValue({});
  svc.restore.mockResolvedValue({});
  svc.purge.mockResolvedValue({});
  svc.extDevices.mockResolvedValue([{ _id: "d1", name: "Chrome on Windows", last_seen_at: "2026-12-26T10:00:00Z" }]);
  svc.extPairCode.mockResolvedValue({ code: "ABCD-2345", expires_at: new Date(Date.now() + 600000).toISOString() });
  svc.extRevoke.mockResolvedValue({});
});
afterEach(cleanup);

describe("Universal Bookmarks page", () => {
  test("shows stat cards and cards with domain, category, tags, notes, owner and visibility", async () => {
    renderPage();
    expect(await screen.findByText("GST Portal")).toBeInTheDocument();
    expect(screen.getByText("gst.gov.in")).toBeInTheDocument();
    expect(screen.getByText("#tax")).toBeInTheDocument();
    expect(screen.getByText("File by 20th")).toBeInTheDocument();
    expect(screen.getAllByText("Finance").length).toBeGreaterThan(0);
    expect(screen.getByText(/Team: Sales/)).toBeInTheDocument();
    await waitFor(() => expect(within(screen.getByTestId("stat-all")).getByText("2")).toBeInTheDocument());
  });

  test("only the owner's card has Edit / Share / Delete", async () => {
    renderPage();
    const own = await screen.findByTestId("bookmark-card-b1");
    const other = screen.getByTestId("bookmark-card-b2");
    expect(within(own).getByTitle("Edit")).toBeInTheDocument();
    expect(within(own).getByTitle("Share")).toBeInTheDocument();
    expect(within(other).queryByTitle("Edit")).toBeNull();
    expect(within(other).queryByTitle("Delete")).toBeNull();
  });

  test("switching tabs asks the server for that view; ?view= opens a tab", async () => {
    renderPage("/admin/bookmarks?view=shared");
    await waitFor(() => expect(svc.list).toHaveBeenCalledWith(expect.objectContaining({ view: "shared" })));
    fireEvent.click(within(screen.getByRole("navigation")).getByRole("button", { name: /Favorites/ }));
    await waitFor(() => expect(svc.list).toHaveBeenCalledWith(expect.objectContaining({ view: "favorites", page: 1 })));
  });

  test("search is sent after typing; filters are sent too", async () => {
    renderPage();
    await screen.findByText("GST Portal");
    fireEvent.change(screen.getByPlaceholderText(/Search title/), { target: { value: "gst" } });
    await waitFor(() => expect(svc.list).toHaveBeenCalledWith(expect.objectContaining({ q: "gst" })));
    // Visibility now lives inside the Filter menu.
    fireEvent.click(screen.getByRole("button", { name: "Filter" }));
    fireEvent.change(screen.getByLabelText("Visibility"), { target: { value: "team" } });
    await waitFor(() => expect(svc.list).toHaveBeenCalledWith(expect.objectContaining({ visibility: "team" })));
  });

  test("add bookmark: blocks unsafe URL, then saves with visibility and tags", async () => {
    renderPage();
    await screen.findByText("GST Portal");
    fireEvent.click(screen.getAllByRole("button", { name: /Add bookmark/ })[0]);
    fireEvent.change(await screen.findByLabelText(/^\*?Title/), { target: { value: "Docs" } });
    fireEvent.change(screen.getByLabelText(/^\*?URL/), { target: { value: "javascript:alert(1)" } });
    fireEvent.click(screen.getByRole("button", { name: "Save bookmark" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/blocked/);
    expect(svc.createBookmark).not.toHaveBeenCalled();
    fireEvent.change(screen.getByLabelText(/^\*?URL/), { target: { value: "https://docs.example.com" } });
    fireEvent.change(screen.getByLabelText("Tags"), { target: { value: "help, docs" } });
    fireEvent.click(screen.getByTestId("vis-team"));
    fireEvent.click(screen.getByRole("button", { name: "Save bookmark" }));
    await waitFor(() => expect(svc.createBookmark).toHaveBeenCalledWith(expect.objectContaining({
      title: "Docs", url: "https://docs.example.com", tags: ["help", "docs"], visibility: "team", department_ids: ["Sales"],
    })));
  });

  test("duplicate save shows 'Already saved'", async () => {
    svc.createBookmark.mockRejectedValue(Object.assign(new Error("dup"), { response: { status: 409, data: {} } }));
    renderPage();
    await screen.findByText("GST Portal");
    fireEvent.click(screen.getAllByRole("button", { name: /Add bookmark/ })[0]);
    fireEvent.change(await screen.findByLabelText(/^\*?Title/), { target: { value: "Docs" } });
    fireEvent.change(screen.getByLabelText(/^\*?URL/), { target: { value: "https://docs.example.com" } });
    fireEvent.click(screen.getByRole("button", { name: "Save bookmark" }));
    await waitFor(() => expect(mockToast).toHaveBeenCalledWith(expect.objectContaining({ title: "Already saved" })));
  });

  test("edit pre-fills the form and sends an update", async () => {
    renderPage();
    const own = await screen.findByTestId("bookmark-card-b1");
    fireEvent.click(within(own).getByTitle("Edit"));
    expect(await screen.findByLabelText(/^\*?Title/)).toHaveValue("GST Portal");
    fireEvent.change(screen.getByLabelText(/^\*?Title/), { target: { value: "GST" } });
    fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(svc.updateBookmark).toHaveBeenCalledWith("b1", expect.objectContaining({ title: "GST", category_id: "c1" })));
  });

  test("share with a person", async () => {
    renderPage();
    const own = await screen.findByTestId("bookmark-card-b1");
    fireEvent.click(within(own).getByTitle("Share"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByText("Vijay Patel"));
    fireEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(svc.share).toHaveBeenCalledWith("b1", expect.objectContaining({ visibility: "company", shared_with: ["s2"] })));
  });

  test("favorite star toggles", async () => {
    renderPage();
    const own = await screen.findByTestId("bookmark-card-b1");
    fireEvent.click(within(own).getByLabelText("Add to favorites"));
    await waitFor(() => expect(svc.favorite).toHaveBeenCalledWith("b1", true));
  });

  test("delete asks first and moves to Trash", async () => {
    renderPage();
    const own = await screen.findByTestId("bookmark-card-b1");
    fireEvent.click(within(own).getByTitle("Delete"));
    fireEvent.click(await screen.findByRole("button", { name: "Move to Trash" }));
    await waitFor(() => expect(svc.deleteBookmark).toHaveBeenCalledWith("b1"));
  });

  test("Trash tab: restore and delete forever", async () => {
    svc.list.mockResolvedValue(page([{ ...mine, is_deleted: true }]));
    renderPage("/admin/bookmarks?view=trash");
    expect(await screen.findByText(/deleted for good after/)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: /Restore/ }));
    await waitFor(() => expect(svc.restore).toHaveBeenCalledWith("b1"));
    fireEvent.click(screen.getByRole("button", { name: "Delete forever" }));
    fireEvent.click(await screen.findByRole("button", { name: "Delete" }));
    await waitFor(() => expect(svc.purge).toHaveBeenCalledWith("b1"));
  });

  test("open: CRM paths use the router, websites open in a new tab safely", async () => {
    const open = vi.spyOn(window, "open").mockImplementation(() => null);
    renderPage();
    fireEvent.click(await screen.findByText("Team Wiki"));
    expect(mockNavigate).toHaveBeenCalledWith("/admin/tasks");
    fireEvent.click(screen.getByText("GST Portal"));
    expect(open).toHaveBeenCalledWith("https://www.gst.gov.in/", "_blank", "noopener,noreferrer");
    open.mockRestore();
  });

  test("categories tab adds a category; History tab only for admin", async () => {
    svc.createCategory.mockResolvedValue({});
    renderPage("/admin/bookmarks?view=categories");
    fireEvent.change(await screen.findByPlaceholderText("New category name"), { target: { value: "Tools" } });
    fireEvent.click(screen.getByRole("button", { name: /Add$/ }));
    await waitFor(() => expect(svc.createCategory).toHaveBeenCalledWith(expect.objectContaining({ name: "Tools" })));
    expect(screen.queryByRole("button", { name: /History/ })).toBeNull();
  });

  test("admin sees History with audit rows", async () => {
    mockIsAdmin = true;
    svc.audit.mockResolvedValue({ items: [{ _id: "a1", action: "shared", title: "GST Portal", createdAt: "2026-12-20T10:00:00Z", staff_id: { firstname: "Tirth" } }], total: 1, page: 1, pages: 1 });
    renderPage("/admin/bookmarks?view=history");
    expect(await screen.findByText("Shared")).toBeInTheDocument();
    expect(screen.getByText("Tirth")).toBeInTheDocument();
  });

  test("empty and error states", async () => {
    svc.list.mockResolvedValueOnce(page([]));
    renderPage();
    expect(await screen.findByText("No bookmarks here yet.")).toBeInTheDocument();
    cleanup();
    svc.list.mockRejectedValue(new Error("down"));
    renderPage();
    expect(await screen.findByText("Could not load bookmarks.")).toBeInTheDocument();
  });

  test("Connect extension: download link, connect key the extension can read, disconnect a browser", async () => {
    renderPage();
    fireEvent.click(await screen.findByRole("button", { name: /Connect extension/ }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByRole("link", { name: /Download extension/ })).toHaveAttribute("href", "/downloads/fuerte-bookmarks.zip");
    expect(await within(dlg).findByText("Chrome on Windows")).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole("button", { name: /Make connect key/ }));
    const key = (await within(dlg).findByTestId("connect-key")).textContent || "";
    const { parseConnectKey } = await import("../../bookmark-extension/lib.js");
    const parsed = parseConnectKey(key);
    expect(parsed.code).toBe("ABCD-2345");
    expect(parsed.apiBase).toMatch(/\/api$/);
    expect(parsed.webBase).toBe(window.location.origin);
    fireEvent.click(within(dlg).getByRole("button", { name: /Disconnect/ }));
    await waitFor(() => expect(svc.extRevoke).toHaveBeenCalledWith("d1"));
  });

  test("live: when someone else saves a bookmark the list reloads without a page refresh", async () => {
    renderPage();
    await screen.findByText("GST Portal");
    expect(screen.queryByText("New from Vijay")).toBeNull();
    svc.list.mockResolvedValue(page([{ ...theirs, _id: "b9", title: "New from Vijay" }, mine, theirs]));
    (socketHandlers["bookmarks:changed"] || []).forEach((fn) => fn({ action: "created", id: "b9" }));
    expect(await screen.findByText("New from Vijay", {}, { timeout: 3000 })).toBeInTheDocument();
  });
});
