import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import React from "react";
import { MemoryRouter } from "react-router-dom";

// Polyfill IntersectionObserver for Framer Motion useInView in JSDOM
if (typeof window !== "undefined" && !("IntersectionObserver" in window)) {
  (window as any).IntersectionObserver = class IntersectionObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

// Keep JSDOM fast & WebGL-safe while verifying the lazy Hero3DDashboardScene & CrmThreeUniverse fallbacks
vi.mock("@react-three/fiber", () => ({
  Canvas: ({ children }: any) => <div data-testid="r3f-canvas">{children}</div>,
  useFrame: vi.fn(),
}));

vi.mock("@react-three/drei", () => ({
  ContactShadows: () => null,
  Float: ({ children }: any) => <>{children}</>,
  Html: ({ children }: any) => <>{children}</>,
  RoundedBox: ({ children }: any) => <>{children}</>,
  Sparkles: () => null,
}));

vi.mock("three", async (orig) => {
  const actual = await orig<typeof import("three")>();
  return {
    ...actual,
    WebGLRenderer: class {
      constructor() {
        throw new Error("WebGL unsupported in JSDOM");
      }
    },
  };
});

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div data-testid="recharts-container">{children}</div>,
  AreaChart: () => <div data-testid="recharts-area" />,
  Area: () => null,
  BarChart: () => <div data-testid="recharts-bar" />,
  Bar: () => null,
  XAxis: () => null,
  YAxis: () => null,
  Tooltip: () => null,
  CartesianGrid: () => null,
}));

import Modules3DLanding from "../pages/Modules3DLanding";

describe("Modules3DLanding Light 3D SaaS (/modules)", () => {
  beforeEach(() => {
    localStorage.clear();
  });
  afterEach(() => cleanup());

  it("renders Light Purple SaaS landing, lazy 3D dashboard fallback, Recharts, theme switcher, EN/GU toggle & modal", async () => {
    render(
      <MemoryRouter initialEntries={["/modules"]}>
        <Modules3DLanding />
      </MemoryRouter>
    );

    // Wait for lazy 3D components to resolve
    expect(await screen.findByText("Interactive 3D CRM Dashboard", {}, { timeout: 10000 })).toBeInTheDocument();
    expect(screen.getByText("Every CRM Module.")).toBeInTheDocument();
    expect(screen.getByText("One 3D Universe.")).toBeInTheDocument();
    expect(screen.getByText("Monthly Lead & Conversion Growth")).toBeInTheDocument();
    expect(screen.getByText("Leads & Kanban Pipeline")).toBeInTheDocument();
    expect(screen.getByText("Credentials, Card & 2FA Vault")).toBeInTheDocument();

    // Switch Color Theme -> Midnight Purple
    fireEvent.click(screen.getByRole("button", { name: "Theme Midnight Purple" }));
    expect(localStorage.getItem("crm_modules_theme_v3")).toBe("crmDark");

    // Search module
    fireEvent.change(screen.getByPlaceholderText(/Search module/i), { target: { value: "2FA" } });
    expect(screen.getByText("Credentials, Card & 2FA Vault")).toBeInTheDocument();
    expect(screen.queryByText("Leads & Kanban Pipeline")).not.toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/Search module/i), { target: { value: "" } });

    // Switch language to Gujarati
    fireEvent.click(screen.getByRole("button", { name: "ગુજરાતી" }));
    expect(screen.getByText("દરેક CRM મોડ્યુલ.")).toBeInTheDocument();
    expect(screen.getByText("એક 3D યુનિવર્સ.")).toBeInTheDocument();
    expect(screen.getByText("Credentials, કાર્ડ અને 2FA વોલ્ટ")).toBeInTheDocument();

    // Filter by Vault & Support pillar
    const pillarBtns = await screen.findAllByRole("button", { name: /Vault & Support/i });
    fireEvent.click(pillarBtns[0]);
    expect(screen.getByText("Credentials, કાર્ડ અને 2FA વોલ્ટ")).toBeInTheDocument();
    expect(screen.queryByText("Leads અને Kanban પાઇપલાઇન")).not.toBeInTheDocument();

    // Click module card to open How It Works modal
    fireEvent.click(screen.getByText("Credentials, કાર્ડ અને 2FA વોલ્ટ"));
    expect(await screen.findByRole("dialog")).toBeInTheDocument();
    expect(screen.getByText("કેવી રીતે ઉપયોગ કરવો (3 Steps)")).toBeInTheDocument();

    // Close modal via Close button
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  }, 20000);
});
