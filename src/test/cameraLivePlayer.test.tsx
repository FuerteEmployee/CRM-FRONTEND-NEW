// AI Camera Tracking Phase 3: Live player — asks the server for live, plays the
// HLS address with the viewer token on every request, and stops on close.
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";

const svc = vi.hoisted(() => ({ startLive: vi.fn(), stopLive: vi.fn() }));
vi.mock("@/api/services/camera.service", () => ({ cameraService: svc }));

const hlsState = vi.hoisted(() => ({ instances: [] as any[] }));
vi.mock("hls.js", () => {
  class FakeHls {
    static isSupported = () => true;
    static Events = { MANIFEST_PARSED: "manifestParsed", ERROR: "error" };
    config: any;
    handlers: Record<string, (...a: any[]) => void> = {};
    src = "";
    destroyed = false;
    constructor(config: any) {
      this.config = config;
      hlsState.instances.push(this);
    }
    on(ev: string, fn: any) { this.handlers[ev] = fn; }
    loadSource(src: string) { this.src = src; }
    attachMedia() {}
    destroy() { this.destroyed = true; }
  }
  return { default: FakeHls };
});

import { LivePlayer, withToken } from "@/pages/camera/LivePlayer";

const CAM = { _id: "c1", name: "Entry Gate" };
const LIVE = { hls_url: "https://api.test/camera-live/cam_c1/index.m3u8", token: "999.sig", keepalive_sec: 30, agent_online: true };

beforeEach(() => {
  hlsState.instances = [];
  svc.startLive.mockReset();
  svc.stopLive.mockReset().mockResolvedValue({ ok: true });
  vi.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
});
afterEach(() => cleanup());

describe("LivePlayer", () => {
  it("withToken adds the token to any HLS address", () => {
    expect(withToken("https://api.test/camera-live/cam_c1/index.m3u8", "1.a")).toBe("https://api.test/camera-live/cam_c1/index.m3u8?token=1.a");
    expect(withToken("https://api.test/x/seg.mp4?_HLS_msn=4", "1.a")).toBe("https://api.test/x/seg.mp4?_HLS_msn=4&token=1.a");
  });

  it("plays the HLS address with the token on every request and stops on close", async () => {
    svc.startLive.mockResolvedValue(LIVE);
    const { rerender } = render(<LivePlayer cam={CAM} onClose={() => {}} />);
    await waitFor(() => expect(hlsState.instances).toHaveLength(1));
    const hls = hlsState.instances[0];
    expect(svc.startLive).toHaveBeenCalledWith("c1");
    expect(hls.src).toBe(LIVE.hls_url);

    const xhr = { open: vi.fn() };
    hls.config.xhrSetup(xhr, "https://api.test/camera-live/cam_c1/part.mp4");
    expect(xhr.open).toHaveBeenCalledWith("GET", "https://api.test/camera-live/cam_c1/part.mp4?token=999.sig", true);

    rerender(<LivePlayer cam={null} onClose={() => {}} />);
    expect(svc.stopLive).toHaveBeenCalledWith("c1");
    expect(hls.destroyed).toBe(true);
  });

  it("explains when live video is not set up on the server", async () => {
    svc.startLive.mockRejectedValue({ response: { data: { code: "LIVE_NOT_CONFIGURED", message: "x" } } });
    render(<LivePlayer cam={CAM} onClose={() => {}} />);
    expect(await screen.findByTestId("live-error")).toHaveTextContent("Live video is not set up on the server yet.");
    expect(hlsState.instances).toHaveLength(0);
  });

  it("explains when the office agent is not running", async () => {
    svc.startLive.mockResolvedValue({ ...LIVE, agent_online: false });
    render(<LivePlayer cam={CAM} onClose={() => {}} />);
    expect(await screen.findByTestId("live-error")).toHaveTextContent(/Office agent is not running/);
    expect(hlsState.instances).toHaveLength(0);
  });
});
