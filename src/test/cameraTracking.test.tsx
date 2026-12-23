// AI Camera Tracking basic setup: Camera Settings list + Overview counts.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const perm = vi.hoisted(() => ({ isAdmin: true, rights: [] as string[] }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({ isAdmin: perm.isAdmin, can: (m: string, a: string) => perm.rights.includes(`${m}:${a}`) }),
}));
const cam = vi.hoisted(() => ({
  _id: "c1", name: "Entry Gate", brand: "hikvision", camera_type: "ip_camera", ip: "192.168.1.64", port: 554, channel: 1,
  stream: "sub", rtsp_path: "", username: "admin", has_password: true, location: "Ground floor", zone: "Gate",
  enabled: true, status: "offline", last_error: "Wrong username or password", has_snapshot: false,
  rtsp_preview: "rtsp://admin:****@192.168.1.64:554/Streaming/Channels/102",
}));
vi.mock("@/api/services/camera.service", () => ({
  cameraService: {
    getCameras: vi.fn().mockResolvedValue({ data: [cam], agents: 1, agent_online: false, agent_last_seen_at: null }),
    getOverview: vi.fn().mockResolvedValue({ total: 1, online: 0, offline: 1, not_checked: 0, recent_health: [], agents: 1, agent_online: false }),
    getAgents: vi.fn().mockResolvedValue([]),
    showAgentKey: vi.fn().mockResolvedValue({ key: "camagent_0123456789abcdef" }),
    getSnapshotUrl: vi.fn().mockResolvedValue(null),
    getZones: vi.fn().mockResolvedValue({ data: [] }),
    createZone: vi.fn().mockResolvedValue({}),
    updateZone: vi.fn().mockResolvedValue({}),
    deleteZone: vi.fn().mockResolvedValue({}),
    getPresence: vi.fn().mockResolvedValue({ people: [] }),
    getFaces: vi.fn().mockResolvedValue({ faces: [] }),
    deleteFace: vi.fn().mockResolvedValue({}),
    getAlertSettings: vi.fn().mockResolvedValue({ enabled: false, notify_in: true, away_min: 5, out_min: 30, seat_min: 2, start_hour: 9, end_hour: 19 }),
    saveAlertSettings: vi.fn().mockResolvedValue({}),
    downloadAgentSetup: vi.fn().mockResolvedValue("crm-camera-agent-1.6.0.zip"),
  },
}));
vi.mock("@/api/services/staff.service", () => ({
  staffService: { getAssignable: vi.fn().mockResolvedValue([{ _id: "s1", firstname: "Ramesh", lastname: "Patel" }]) },
}));

import CameraTracking, { SETUP_CMD } from "@/pages/camera/CameraTracking";
import { cameraService } from "@/api/services/camera.service";

const show = (view: "overview" | "cameras") =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter><CameraTracking view={view} /></MemoryRouter>
    </QueryClientProvider>,
  );

// jsdom has no object URLs; the snapshot component frees its picture URL on unmount.
if (!URL.revokeObjectURL) (URL as any).revokeObjectURL = () => {};
beforeEach(() => { perm.isAdmin = true; perm.rights = []; });
afterEach(() => cleanup());

describe("AI Camera Tracking", () => {
  it("Camera Settings lists cameras with a masked address and the error", async () => {
    show("cameras");
    expect(await screen.findByText("Entry Gate")).toBeInTheDocument();
    expect(screen.getByText(cam.rtsp_preview)).toBeInTheDocument();
    expect(screen.getByText("Wrong username or password")).toBeInTheDocument();
    expect(screen.getByText(/Office agent is not running/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add Camera/ })).toBeInTheDocument();
    expect(screen.getByText("Office Agent")).toBeInTheDocument(); // admin sees the agent keys
  });

  it("view-only staff: no Add / Test / Delete, no agent keys", async () => {
    perm.isAdmin = false;
    show("cameras");
    expect(await screen.findByText("Entry Gate")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Add Camera/ })).toBeNull();
    expect(screen.queryByTitle("Delete")).toBeNull();
    expect(screen.queryByText("Office Agent")).toBeNull();
    expect(screen.queryByTestId("agent-setup")).toBeNull();
  });

  it("admin: one-time agent setup card downloads the zip and shows the highlighted line", async () => {
    show("cameras");
    expect(await screen.findByTestId("agent-setup")).toBeInTheDocument();
    expect(screen.getByTestId("agent-setup-cmd").textContent).toBe(SETUP_CMD);
    expect(SETUP_CMD).toContain("install-agent.ps1");
    fireEvent.click(screen.getByTestId("agent-setup-download"));
    await waitFor(() => expect(cameraService.downloadAgentSetup).toHaveBeenCalled());
  });

  it("Overview shows real counts", async () => {
    show("overview");
    expect(await screen.findByText("Total Cameras")).toBeInTheDocument();
    expect(await screen.findByText("No picture yet")).toBeInTheDocument();
  });

  it("AI: people count, boxes on the analysed picture, 'People now' card", async () => {
    const at = new Date().toISOString();
    const seen = { ...cam, status: "online", has_snapshot: true, people_now: 2, people_at: at, people_boxes: [[0.1, 0.2, 0.3, 0.4, 0.9], [0.5, 0.2, 0.2, 0.5, 0.8]] };
    (cameraService.getCameras as any).mockResolvedValueOnce({ data: [seen], agents: 1, agent_online: true });
    (cameraService.getOverview as any).mockResolvedValueOnce({ total: 1, online: 1, offline: 0, not_checked: 0, recent_health: [], agents: 1, agent_online: true, people_now: 2, ai_cameras: 1 });
    (cameraService.getSnapshotUrl as any).mockResolvedValueOnce({ url: "blob:x", takenAt: at });
    show("overview");
    expect(await screen.findByText("People now")).toBeInTheDocument();
    expect(await screen.findByTestId("people-badge")).toHaveTextContent("2 people");
    const boxes = await screen.findAllByTestId("person-box");
    expect(boxes).toHaveLength(2);
    expect(boxes[0]).toHaveStyle({ left: "10%", top: "20%", width: "30%", height: "40%" });
  });

  it("no AI: no 'People now' card and no badge; agent row shows AI on", async () => {
    show("overview");
    expect(await screen.findByText("Total Cameras")).toBeInTheDocument();
    expect(screen.queryByText("People now")).toBeNull();
    expect(screen.queryByTestId("people-badge")).toBeNull();
    cleanup();
    (cameraService.getAgents as any).mockResolvedValueOnce([{ _id: "a1", name: "Office agent", key_hint: "camagent_abc", online: true, revoked: false, ai_model: "yolox_tiny" }]);
    show("cameras");
    expect(await screen.findByTestId("agent-ai")).toHaveTextContent("AI on");
  });

  it("Show key opens the existing key again; only keys with a stored copy offer it", async () => {
    (cameraService.getAgents as any).mockResolvedValueOnce([
      { _id: "a1", name: "Office agent", key_hint: "camagent_abc", online: true, can_show_key: true },
      { _id: "a2", name: "Old agent", key_hint: "camagent_old", online: false, can_show_key: false },
    ]);
    show("cameras");
    const btns = await screen.findAllByRole("button", { name: /Show key/ });
    expect(btns).toHaveLength(1);
    expect(screen.getAllByRole("button", { name: /Revoke/ })).toHaveLength(2);
    fireEvent.click(btns[0]);
    expect(await screen.findByText(/camagent_0123456789abcdef/)).toBeInTheDocument();
    expect(cameraService.showAgentKey).toHaveBeenCalledWith("a1");
  });

  it("Watch live is hidden until live video is set up on the server", async () => {
    show("overview");
    expect(await screen.findByText("Entry Gate")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Watch live/ })).toBeNull();
    cleanup();
    (cameraService.getCameras as any).mockResolvedValueOnce({ data: [{ ...cam, status: "online" }], live_enabled: true, agents: 1, agent_online: true });
    show("overview");
    expect(await screen.findByRole("button", { name: /Watch live/ })).toBeInTheDocument();
  });

  it("Zones today: occupied now, time today, staff", async () => {
    (cameraService.getZones as any).mockResolvedValueOnce({
      data: [{ _id: "z1", camera_id: "c1", name: "Desk - Ramesh", kind: "desk", points: [], staff_name: "Ramesh Patel", camera_name: "Entry Gate",
        camera_online: true, occupied_now: true, people_now: 1, occupied_sec: 3900, first_seen_at: "2026-12-18T04:00:00Z", last_seen_at: "2026-12-18T10:00:00Z" }],
    });
    show("overview");
    expect(await screen.findByText("Zones today")).toBeInTheDocument();
    const row = await screen.findByTestId("zone-row");
    expect(row).toHaveTextContent("Desk - Ramesh");
    expect(row).toHaveTextContent("Ramesh Patel");
    expect(row).toHaveTextContent("Occupied (1)");
    expect(row).toHaveTextContent("1h 05m 00s");
  });

  it("no zones: no Zones today card", async () => {
    show("overview");
    expect(await screen.findByText("Total Cameras")).toBeInTheDocument();
    expect(screen.queryByText("Zones today")).toBeNull();
  });

  it("draws a zone on the picture and saves it", async () => {
    (cameraService.getSnapshotUrl as any).mockResolvedValueOnce({ url: "blob:z", takenAt: null });
    show("cameras");
    fireEvent.click(await screen.findByTitle("Zones"));
    const canvas = await screen.findByTestId("zone-canvas");
    canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 200, height: 100, right: 200, bottom: 100, x: 0, y: 0, toJSON: () => {} }) as DOMRect;
    fireEvent.pointerDown(canvas, { clientX: 20, clientY: 10, pointerId: 1 });
    fireEvent.pointerMove(canvas, { clientX: 100, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: 100, clientY: 60, pointerId: 1 });
    fireEvent.change(await screen.findByPlaceholderText("e.g. Desk - Ramesh"), { target: { value: "Desk 1" } });
    fireEvent.click(screen.getByRole("button", { name: /Save zone/ }));
    await waitFor(() => expect(cameraService.createZone).toHaveBeenCalled());
    expect((cameraService.createZone as any).mock.calls[0]).toEqual(["c1", { name: "Desk 1", kind: "desk", staff_id: null, points: [[0.1, 0.1], [0.5, 0.1], [0.5, 0.6], [0.1, 0.6]] }]);
  });

  it("edits an existing zone: rename and assign staff", async () => {
    (cameraService.getSnapshotUrl as any).mockResolvedValueOnce({ url: "blob:e", takenAt: null });
    (cameraService.getZones as any).mockResolvedValue({
      data: [{ _id: "z9", camera_id: "c1", name: "Desk A", kind: "desk", points: [[0.1, 0.1], [0.4, 0.1], [0.4, 0.5], [0.1, 0.5]], staff_id: null, occupied_now: false, people_now: 0, occupied_sec: 0 }],
    });
    show("cameras");
    fireEvent.click(await screen.findByTitle("Zones"));
    fireEvent.click(await screen.findByTestId("zone-item"));
    expect(await screen.findByText("Edit zone")).toBeInTheDocument();
    fireEvent.change(screen.getByDisplayValue("Desk A"), { target: { value: "Desk - Ramesh" } });
    fireEvent.click(screen.getByRole("button", { name: /^Save$/ }));
    await waitFor(() => expect(cameraService.updateZone).toHaveBeenCalledWith("z9", { name: "Desk - Ramesh", kind: "desk", staff_id: null }));
    (cameraService.getZones as any).mockResolvedValue({ data: [] });
  });
});
