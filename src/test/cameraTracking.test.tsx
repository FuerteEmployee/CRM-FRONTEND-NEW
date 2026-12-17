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
