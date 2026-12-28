// Phase 2: dashboard Calendar widget, tag field look + Esc, Utilities permissions.
import * as React from "react";
import { readFileSync } from "node:fs";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { format } from "date-fns";

const h = vi.hoisted(() => ({ events: vi.fn(), feed: vi.fn(), nav: vi.fn() }));
vi.mock("@/api/services/calendar_event.service", () => ({ calendarEventService: { getEvents: h.events, getFeed: h.feed } }));
vi.mock("@/api/services/tag.service", () => ({ tagService: { list: vi.fn().mockResolvedValue([{ _id: "1", name: "VIP" }]), create: vi.fn() }, default: {} }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: string) => d }) }));
vi.mock("react-router-dom", async (orig) => ({ ...(await orig<typeof import("react-router-dom")>()), useNavigate: () => h.nav }));

import { DashboardCalendar } from "@/components/dashboard/DashboardCalendar";
import { TagInput } from "@/components/shared/TagInput";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const wrap = (ui: React.ReactElement) =>
  render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);

beforeEach(() => {
  h.nav.mockReset();
  const noon = new Date(); noon.setHours(12, 0, 0, 0);
  h.events.mockReset().mockResolvedValue([{ _id: "e1", title: "Team lunch", start: noon.toISOString() }]);
  h.feed.mockReset().mockResolvedValue([{ _id: "p1", title: "Project deadline: Site", start: noon.toISOString(), allDay: true, link: "/admin/projects/64b000000000000000000001" }]);
});

describe("Dashboard calendar widget", () => {
  it("shows today's own events and due dates; a click opens this person's own page", async () => {
    wrap(<DashboardCalendar basePath="/staff" />);
    expect(await screen.findByText("Team lunch")).toBeInTheDocument();
    fireEvent.click(await screen.findByText("Project deadline: Site"));
    expect(h.nav).toHaveBeenCalledWith("/staff/projects/view/64b000000000000000000001");
    fireEvent.click(screen.getByRole("button", { name: "Open calendar" }));
    expect(h.nav).toHaveBeenLastCalledWith("/staff/calendar");
  });

  it("next month loads that month's dates; an API failure shows a message", async () => {
    h.events.mockRejectedValue(new Error("x"));
    h.feed.mockResolvedValue([]);
    wrap(<DashboardCalendar />);
    expect(await screen.findByText("Could not load the calendar")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Next month" }));
    const d = new Date();
    expect(screen.getByText(format(new Date(d.getFullYear(), d.getMonth() + 1, 1), "MMMM yyyy"))).toBeInTheDocument();
    await waitFor(() => expect(h.feed).toHaveBeenCalledTimes(2));
  });

  it("is a dashboard widget behind the Calendar permission and module", () => {
    expect(readFileSync("src/pages/Dashboard.tsx", "utf8")).toMatch(/id: "calendar", label: "Calendar".*isModuleEnabled\("calendar"\) && canView\("Calendar"\)/);
  });
});

describe("Tag field", () => {
  it("starts with only the label and + Add tag; the input opens inside the box", async () => {
    wrap(<TagInput value={[]} onChange={() => {}} />);
    const field = screen.getByTestId("tag-input");
    expect(within(field).getByText("Tags")).toBeInTheDocument();
    expect(within(field).getAllByRole("button")).toHaveLength(1);
    expect(within(field).queryByRole("combobox")).toBeNull();
    fireEvent.click(within(field).getByRole("button", { name: /add tag/i }));
    expect(within(field).getByPlaceholderText("Search or type a new tag")).toBeInTheDocument();
    expect(await screen.findByRole("option", { name: "VIP" })).toBeInTheDocument();
  });

  it("Esc closes only the input, not the dialog around it", async () => {
    const onOpenChange = vi.fn();
    wrap(<Dialog open onOpenChange={onOpenChange}><DialogContent><DialogTitle>Edit</DialogTitle><TagInput value={["A"]} onChange={() => {}} /></DialogContent></Dialog>);
    fireEvent.click(screen.getByRole("button", { name: /add tag/i }));
    const input = screen.getByPlaceholderText("Search or type a new tag");
    await screen.findByRole("option", { name: "VIP" });
    fireEvent.keyDown(input, { key: "Escape" });
    await waitFor(() => expect(screen.queryByPlaceholderText("Search or type a new tag")).toBeNull());
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: /add tag/i })).toBeInTheDocument();
  });
});

describe("Utilities permissions are on every Role / Staff screen", () => {
  it.each(["pages/setup/SetupRolesNew.tsx", "pages/setup/SetupRolesLegacy.tsx", "pages/setup/SetupStaffForm.tsx", "hrms/pages/staff/StaffFormPage.tsx"])("%s", (f) => {
    const src = readFileSync("src/" + f, "utf8");
    for (const name of ["Media", "Bulk PDF Export", "Calendar", "Credentials", "Browser Analytics", "Announcements", "Goals", "Activity Log", "Ticket Pipe Log"]) {
      expect(src.split(`{ name: "${name}", caps:`).length - 1, name).toBe(1);
    }
  });
});
