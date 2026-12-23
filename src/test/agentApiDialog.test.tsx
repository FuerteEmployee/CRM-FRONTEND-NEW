import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";

const get = vi.fn();
const post = vi.fn();
const del = vi.fn();
vi.mock("@/api/client", () => ({ apiClient: { get: (...a: any[]) => get(...a), post: (...a: any[]) => post(...a), delete: (...a: any[]) => del(...a) } }));
vi.mock("@/lib/superAdminQueries", () => ({
  useSaTenantPage: () => ({ data: { data: [{ _id: "t1", company_name: "Fuerte Developers" }, { _id: "t2", company_name: "Rudraverse" }] } }),
}));
vi.mock("sonner", () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

import AgentApiDialog from "@/pages/super-admin/AgentApiDialog";

describe("Agent API dialog: per-company key", () => {
  beforeEach(() => {
    get.mockReset(); post.mockReset(); del.mockReset();
    get.mockResolvedValue({ api_url: "https://x/api/public/v1", has_key: true, key_prefix: "crm_glob", created_at: null, last_used_at: null, company_keys: [] });
    post.mockResolvedValue({ api_key: "crm_company_key_123" });
  });

  it("generates a key for the chosen company only", async () => {
    render(<AgentApiDialog open onClose={() => {}} />);
    const select = await screen.findByTestId("api-key-scope");
    fireEvent.change(select, { target: { value: "t1" } });
    expect(screen.getByText(/shows only Fuerte Developers/)).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: /Generate API key/ }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/super-admin/api-access/generate", { tenant_id: "t1" }));
    expect(await screen.findByDisplayValue("crm_company_key_123")).toBeTruthy();
  });

  it("all-companies key still posts without a company", async () => {
    vi.spyOn(window, "confirm").mockReturnValue(true);
    render(<AgentApiDialog open onClose={() => {}} />);
    await screen.findByTestId("api-key-scope");
    fireEvent.click(screen.getByRole("button", { name: /Regenerate key/ }));
    await waitFor(() => expect(post).toHaveBeenCalledWith("/super-admin/api-access/generate", {}));
  });
});
