// Staff presence cards: today's list (Overview) and faces + alert settings (Camera Settings).
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
const svc = vi.hoisted(() => ({
  getPresence: vi.fn(),
  getFaces: vi.fn(),
  deleteFace: vi.fn(),
  getAlertSettings: vi.fn(),
  saveAlertSettings: vi.fn(),
}));
vi.mock("@/api/services/camera.service", () => ({ cameraService: svc }));

import { PresenceToday, FacesAndAlerts } from "@/pages/camera/Presence";

const wrap = (ui: any) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
afterEach(() => cleanup());

describe("PresenceToday", () => {
  it("lists staff with their state, came-in time and place", async () => {
    svc.getPresence.mockResolvedValue({
      people: [
        { staff_id: "1", staff_name: "Ramesh Patel", state: "in", first_in_at: "2026-12-21T04:00:00Z", last_seen_at: "2026-12-21T06:00:00Z", last_camera_name: "Camera 2", seat_camera_name: "Camera 2", away_since: null },
        { staff_id: "2", staff_name: "Sita", state: "away", first_in_at: "2026-12-21T04:10:00Z", last_seen_at: null, last_camera_name: "", seat_camera_name: "Camera 1", away_since: "2026-12-21T06:30:00Z" },
        { staff_id: "3", staff_name: "Tirth", state: "out", first_in_at: null, last_seen_at: null, last_camera_name: "", seat_camera_name: "", away_since: null },
      ],
    });
    wrap(<PresenceToday />);
    const rows = await screen.findAllByTestId("presence-row");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Ramesh Patel");
    expect(rows[0]).toHaveTextContent("In");
    expect(rows[1]).toHaveTextContent("Away from place");
    expect(rows[2]).toHaveTextContent("Not in office");
  });
  it("shows nothing when no face is enrolled", async () => {
    svc.getPresence.mockResolvedValue({ people: [] });
    const { container } = wrap(<PresenceToday />);
    await waitFor(() => expect(svc.getPresence).toHaveBeenCalled());
    expect(container).toBeEmptyDOMElement();
  });
});

describe("FacesAndAlerts", () => {
  it("shows faces, removes one, and saves the alert settings", async () => {
    svc.getFaces.mockResolvedValue({ faces: [{ _id: "f1", staff_name: "Ramesh Patel", email: "r@x.test", photos: 5, updated_at: "" }] });
    svc.getAlertSettings.mockResolvedValue({ enabled: false, notify_in: true, away_min: 5, out_min: 30, seat_min: 2, start_hour: 9, end_hour: 19 });
    svc.saveAlertSettings.mockImplementation(async (d: any) => d);
    svc.deleteFace.mockResolvedValue({ ok: true });
    wrap(<FacesAndAlerts />);
    expect(await screen.findByTestId("face-item")).toHaveTextContent("Ramesh Patel");
    fireEvent.click(screen.getByLabelText("Remove face"));
    await waitFor(() => expect(svc.deleteFace).toHaveBeenCalledWith("f1"));

    await screen.findByTestId("alert-settings");
    fireEvent.click(screen.getByTestId("alerts-enabled"));
    fireEvent.change(screen.getByTestId("away-min"), { target: { value: "10" } });
    fireEvent.click(screen.getByTestId("save-alerts"));
    await waitFor(() => expect(svc.saveAlertSettings).toHaveBeenCalled());
    expect(svc.saveAlertSettings.mock.calls[0][0]).toMatchObject({ enabled: true, away_min: 10, out_min: 30 });
  });
});
