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
    getPeople: vi.fn().mockResolvedValue({ cameras: [] }),
    startLive: vi.fn().mockResolvedValue({ hls_url: "https://api.test/camera-live/cam_c1/index.m3u8", token: "1.t", keepalive_sec: 30, agent_online: true }),
    stopLive: vi.fn().mockResolvedValue({ ok: true }),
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

  it("Zones are gone: no Zones button and no Zones today card", async () => {
    show("cameras");
    expect(await screen.findByText("Entry Gate")).toBeInTheDocument();
    expect(screen.queryByTitle("Zones")).toBeNull();
    cleanup();
    show("overview");
    expect(await screen.findByText("Total Cameras")).toBeInTheDocument();
    expect(screen.queryByText("Zones today")).toBeNull();
  });

  it("names on the boxes: recognised person green with the name, the other 'Unknown'", async () => {
    const at = new Date().toISOString();
    const seen = { ...cam, status: "online", has_snapshot: true, people_now: 2, people_at: at, people_boxes: [[0.1, 0.2, 0.3, 0.4, 0.9], [0.5, 0.2, 0.2, 0.5, 0.8]] };
    (cameraService.getCameras as any).mockResolvedValueOnce({ data: [seen], agents: 1, agent_online: true });
    (cameraService.getSnapshotUrl as any).mockResolvedValueOnce({ url: "blob:n", takenAt: at });
    (cameraService.getPeople as any).mockResolvedValueOnce({
      cameras: [{ _id: "c1", at, fresh: true, people: [
        { box: [0.1, 0.2, 0.3, 0.4], staff_id: "s1", name: "Vijay Devaliya", score: 0.62 },
        { box: [0.5, 0.2, 0.2, 0.5], staff_id: null, name: "" },
      ] }],
    });
    show("overview");
    const labels = await screen.findAllByTestId("person-label");
    expect(labels.map((l) => l.textContent)).toEqual(["Vijay Devaliya0.62", "Unknown"]); // admins see the match score
    const boxes = screen.getAllByTestId("person-box");
    expect(boxes[0].className).toContain("border-emerald-400");
    expect(boxes[1].className).toContain("border-amber-400");
  });

  it("'Keep live video on': every online tile plays live video; offline ones keep the picture", async () => {
    const on = { ...cam, _id: "c2", name: "Desk Camera", status: "online" };
    (cameraService.getCameras as any).mockResolvedValue({ data: [cam, on], live_enabled: true, always_live: true, agents: 1, agent_online: true });
    show("overview");
    expect(await screen.findByTestId("live-tile")).toBeInTheDocument();
    expect(screen.getAllByTestId("live-tile")).toHaveLength(1);
    await waitFor(() => expect(cameraService.startLive).toHaveBeenCalledWith("c2"));
    expect(cameraService.startLive).not.toHaveBeenCalledWith("c1");
    expect(screen.getAllByRole("button", { name: /Open large/ })).toHaveLength(2);
    (cameraService.getCameras as any).mockResolvedValue({ data: [cam], agents: 1, agent_online: false, agent_last_seen_at: null });
  });
});

describe("Auto Register cameras", () => {
  it("hide the office agent banner and show the Device ID in the list", async () => {
    (cameraService.getCameras as any).mockResolvedValue({ data: [{ ...cam, connection: "autoreg", device_id: "dvr-office-1", channel: 2 }], agents: 0, agent_online: false });
    show("cameras");
    expect((await screen.findByTestId("autoreg-row")).textContent).toContain("dvr-office-1");
    expect(screen.queryByText("Office agent is not running.")).toBeNull();
  });

  it("editing one shows the Device ID, where the DVR must dial, and an optional IP", async () => {
    (cameraService.getCameras as any).mockResolvedValue({
      data: [{ ...cam, connection: "autoreg", device_id: "dvr-office-1", ip: "" }], agents: 0, agent_online: false,
      gateway: { enabled: true, host: "gw.example.test", port: 9500 },
    });
    show("cameras");
    await screen.findByTestId("autoreg-row");
    fireEvent.click(screen.getByTitle("Edit"));
    const help = await screen.findByTestId("autoreg-help");
    expect(help.textContent).toContain("gw.example.test");
    expect(help.textContent).toContain("9500");
    expect(help.textContent).toContain("dvr-office-1");
    expect(screen.getByPlaceholderText("192.168.1.64")).not.toBeRequired();
  });
});
