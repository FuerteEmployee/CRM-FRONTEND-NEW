// First-time language popup: asked once, saved on the user (staff) or in the
// browser (customer portal), a saved language is applied on later logins.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import React from "react";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({
  user: null as any,
  disabled: false,
  put: vi.fn(),
  i18n: { language: "en", resolvedLanguage: "en", changeLanguage: (c: string) => { h.i18n.language = c; h.i18n.resolvedLanguage = c; } },
}));

vi.mock("@/i18n/config", () => ({ default: h.i18n }));
vi.mock("@/api/client", () => ({ apiClient: { put: (...a: any[]) => h.put(...a) } }));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => ({ user: h.user }) }));
vi.mock("@/context/SettingsContext", () => ({
  useSettings: () => ({ getSetting: (k: string, d: any) => (k === "locDisableLanguages" ? h.disabled : d) }),
}));

import { LanguagePreferencePopup } from "@/components/shared/LanguagePreferencePopup";

beforeEach(() => {
  localStorage.clear();
  h.user = null;
  h.disabled = false;
  h.put.mockReset().mockResolvedValue({ preferred_language: "x" });
  h.i18n.changeLanguage("en");
});
afterEach(() => cleanup());

describe("LanguagePreferencePopup — staff", () => {
  it("asks a staff member who never picked, then saves the choice on their record", async () => {
    localStorage.setItem("crm_token", "t");
    localStorage.setItem("crm_user", JSON.stringify({ _id: "u1" }));
    h.user = { _id: "u1", preferred_language: "" };
    render(<LanguagePreferencePopup />);

    expect(screen.getByText("Choose your language")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: /ગુજરાતી/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));

    await waitFor(() => expect(h.put).toHaveBeenCalledWith("/auth/language", { language: "gu" }));
    expect(h.i18n.language).toBe("gu");
    expect(localStorage.getItem("crm_language")).toBe("gu");
    expect(JSON.parse(localStorage.getItem("crm_user")!).preferred_language).toBe("gu");
    expect(screen.queryByText("Choose your language")).toBeNull();

    // Another page mounts the layout again: not asked twice.
    cleanup();
    render(<LanguagePreferencePopup />);
    expect(screen.queryByText("Choose your language")).toBeNull();
  });

  it("uses the saved language after a new login (no popup, nothing saved again)", async () => {
    h.user = { _id: "u2", preferred_language: "hi" };
    render(<LanguagePreferencePopup />);
    expect(screen.queryByText("Choose your language")).toBeNull();
    await waitFor(() => expect(h.i18n.language).toBe("hi"));
    expect(h.put).not.toHaveBeenCalled();
  });

  it("is not shown when the company disabled languages, or before login", () => {
    h.disabled = true;
    h.user = { _id: "u3", preferred_language: "" };
    render(<LanguagePreferencePopup />);
    expect(screen.queryByText("Choose your language")).toBeNull();

    cleanup();
    h.disabled = false;
    h.user = null;
    render(<LanguagePreferencePopup />);
    expect(screen.queryByText("Choose your language")).toBeNull();
  });
});

describe("LanguagePreferencePopup — customer portal", () => {
  it("asks once per browser and keeps the choice there (no API call)", () => {
    render(<LanguagePreferencePopup mode="client" />);
    fireEvent.click(screen.getByRole("radio", { name: /हिंदी/ }));
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(h.i18n.language).toBe("hi");
    expect(h.put).not.toHaveBeenCalled();

    cleanup();
    render(<LanguagePreferencePopup mode="client" />);
    expect(screen.queryByText("Choose your language")).toBeNull();
  });
});
