// AI Camera Tracking basic setup: Camera Settings list + Overview counts.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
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
    getSnapshotUrl: vi.fn().mockResolvedValue(null),
  },
}));

import CameraTracking from "@/pages/camera/CameraTracking";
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

  it("Watch live is hidden until live video is set up on the server", async () => {
    show("overview");
    expect(await screen.findByText("Entry Gate")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Watch live/ })).toBeNull();
    cleanup();
    (cameraService.getCameras as any).mockResolvedValueOnce({ data: [{ ...cam, status: "online" }], live_enabled: true, agents: 1, agent_online: true });
    show("overview");
    expect(await screen.findByRole("button", { name: /Watch live/ })).toBeInTheDocument();
  });
});
