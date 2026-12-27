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
  it("shows the clear labels: at seat, in office (not at seat), away, not seen, camera not checking", async () => {
    const base = { first_in_at: "2026-12-21T04:00:00Z", last_seen_at: "2026-12-21T06:00:00Z", last_camera_name: "Camera 2", seat_camera_name: "Camera 2", away_since: null, checking: true, has_seat: true };
    svc.getPresence.mockResolvedValue({
      people: [
        { ...base, staff_id: "1", staff_name: "Ramesh Patel", state: "in", seat_confirmed: true, in_camera_name: "Camera 2", in_score: 0.62 },
        { ...base, staff_id: "2", staff_name: "Sita", state: "elsewhere", away_since: "2026-12-21T06:30:00Z", elsewhere_camera_name: "Camera 3" },
        { ...base, staff_id: "3", staff_name: "Aryan", state: "away", away_since: "2026-12-21T06:30:00Z" },
        { ...base, staff_id: "4", staff_name: "Tirth", state: "out", first_in_at: null, last_seen_at: null, seat_camera_name: "", has_seat: false },
        { ...base, staff_id: "5", staff_name: "Meera", state: "in", checking: false },
        { ...base, staff_id: "6", staff_name: "Kiran", state: "in", seat_confirmed: false },
        { ...base, staff_id: "7", staff_name: "Dev", state: "elsewhere", has_seat: false },
      ],
    });
    wrap(<PresenceToday />);
    const rows = await screen.findAllByTestId("presence-row");
    expect(rows).toHaveLength(7);
    expect(rows[0]).toHaveTextContent("At seat");
    expect(rows[0]).not.toHaveTextContent("not confirmed");
    expect(rows[0].querySelectorAll("td")[2].getAttribute("title")).toMatch(/Camera 2 · face match 0\.62/);
    expect(rows[1]).toHaveTextContent("In office (not at seat)");
    expect(rows[1]).toHaveTextContent("Camera 3");
    expect(rows[1]).toHaveTextContent("seat empty since");
    expect(rows[2]).toHaveTextContent("Away");
    expect(rows[3]).toHaveTextContent("Not seen");
    expect(rows[4]).toHaveTextContent("Camera not checking");
    expect(rows[4]).not.toHaveTextContent("At seat");
    expect(rows[5]).toHaveTextContent("not confirmed");
    expect(rows[6]).toHaveTextContent("In office");
    expect(rows[6]).not.toHaveTextContent("not at seat");
    for (const r of rows) expect(r).not.toHaveTextContent(/not working/i);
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
    svc.getFaces.mockResolvedValue({
      faces: [
        { _id: "f1", staff_name: "Ramesh Patel", email: "r@x.test", photos: 5, updated_at: "" },
        { _id: "f2", staff_name: "Sita Shah", email: "s@x.test", photos: 3, updated_at: "", needs_reenrol: true },
      ],
    });
    svc.getAlertSettings.mockResolvedValue({ enabled: false, notify_in: true, away_min: 5, out_min: 30, seat_min: 2, start_hour: 9, end_hour: 19 });
    svc.saveAlertSettings.mockImplementation(async (d: any) => d);
    svc.deleteFace.mockResolvedValue({ ok: true });
    wrap(<FacesAndAlerts />);
    expect((await screen.findAllByTestId("face-item"))[0]).toHaveTextContent("Ramesh Patel");
    // only the face saved another way asks to be enrolled again
    expect(screen.getAllByTestId("face-reenrol")).toHaveLength(1);
    expect(screen.getAllByTestId("face-item")[1]).toHaveTextContent("enrol again");
    fireEvent.click(screen.getAllByLabelText("Remove face")[0]);
    await waitFor(() => expect(svc.deleteFace).toHaveBeenCalledWith("f1"));

    await screen.findByTestId("alert-settings");
    fireEvent.click(screen.getByTestId("alerts-enabled"));
    fireEvent.change(screen.getByTestId("away-min"), { target: { value: "10" } });
    fireEvent.click(screen.getByTestId("save-alerts"));
    await waitFor(() => expect(svc.saveAlertSettings).toHaveBeenCalled());
    expect(svc.saveAlertSettings.mock.calls[0][0]).toMatchObject({ enabled: true, away_min: 10, out_min: 30 });
  });
});
