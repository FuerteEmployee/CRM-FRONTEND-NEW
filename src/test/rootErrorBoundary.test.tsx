import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { RootErrorBoundary, isReloadFixableError } from "@/components/RootErrorBoundary";

const Boom = ({ msg }: { msg: string }) => {
  throw new Error(msg);
};

describe("RootErrorBoundary", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("shows the real error and 'Reload page' does not wipe the login", () => {
    const reload = vi.fn();
    Object.defineProperty(window, "location", { value: { ...window.location, reload }, writable: true });
    localStorage.setItem("crm_token", "tok");
    localStorage.setItem("crm_user", "{}");
    render(
      <RootErrorBoundary>
        <Boom msg="Cannot read properties of undefined (reading 'name')" />
      </RootErrorBoundary>
    );
    expect(screen.getByTestId("root-error-message").textContent).toContain("reading 'name'");
    fireEvent.click(screen.getByRole("button", { name: "Reload page" }));
    expect(reload).toHaveBeenCalled();
    expect(localStorage.getItem("crm_token")).toBe("tok");
  });

  it("Reset clears app data but keeps crm_token / crm_user", () => {
    Object.defineProperty(window, "location", { value: { ...window.location, reload: vi.fn(), href: "" }, writable: true });
    localStorage.setItem("crm_token", "tok");
    localStorage.setItem("crm_user", "{\"id\":1}");
    localStorage.setItem("leads_filters", "x");
    render(
      <RootErrorBoundary>
        <Boom msg="bad" />
      </RootErrorBoundary>
    );
    fireEvent.click(screen.getByRole("button", { name: /Reset saved app data/ }));
    expect(localStorage.getItem("leads_filters")).toBeNull();
    expect(localStorage.getItem("crm_token")).toBe("tok");
    expect(localStorage.getItem("crm_user")).toBe("{\"id\":1}");
  });

  it("knows which errors a reload fixes", () => {
    expect(isReloadFixableError(new Error("Failed to fetch dynamically imported module: https://x/assets/a.js"))).toBe(true);
    expect(isReloadFixableError(new Error("Failed to execute 'removeChild' on 'Node': The node to be removed is not a child of this node."))).toBe(true);
    expect(isReloadFixableError(new Error("Cannot read properties of undefined"))).toBe(false);
  });
});
