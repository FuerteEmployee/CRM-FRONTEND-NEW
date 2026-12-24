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

describe("LivePlayer zoom and sound", () => {
  it("zoomAt keeps the pointed spot in place and clampView stops black edges", async () => {
    const { zoomAt, clampView, NO_ZOOM, MAX_ZOOM } = await import("@/pages/camera/LivePlayer");
    // zoom 2x at the centre of a 400x200 box
    expect(zoomAt(NO_ZOOM, 2, 200, 100, 400, 200)).toEqual({ s: 2, x: -200, y: -100 });
    // zoom at the top-left corner stays at the corner
    expect(zoomAt(NO_ZOOM, 2, 0, 0, 400, 200)).toEqual({ s: 2, x: 0, y: 0 });
    // never smaller than 1x, never bigger than MAX_ZOOM
    expect(zoomAt({ s: 2, x: -200, y: -100 }, 0.1, 10, 10, 400, 200)).toEqual(NO_ZOOM);
    expect(zoomAt(NO_ZOOM, 100, 0, 0, 400, 200).s).toBe(MAX_ZOOM);
    // dragging too far is stopped at the picture edge
    expect(clampView({ s: 2, x: 50, y: -999 }, 400, 200)).toEqual({ s: 2, x: 0, y: -200 });
  });

  it("has zoom buttons and a sound button that unmutes the video", async () => {
    const { fireEvent } = await import("@testing-library/react");
    svc.startLive.mockResolvedValue(LIVE);
    render(<LivePlayer cam={CAM} onClose={() => {}} />);
    await waitFor(() => expect(hlsState.instances).toHaveLength(1));
    const { act } = await import("react");
    await act(async () => hlsState.instances[0].handlers.manifestParsed?.("manifestParsed", { audio: true, video: true }));

    const video = screen.getByTestId("live-video") as HTMLVideoElement;
    expect(video.muted).toBe(true);
    fireEvent.click(screen.getByTestId("live-sound"));
    expect(video.muted).toBe(false);

    expect(screen.getByTestId("live-zoom-level")).toHaveTextContent("100%");
    fireEvent.click(screen.getByTestId("live-zoom-in"));
    expect(screen.getByTestId("live-zoom-level")).toHaveTextContent("150%");
    expect(video.style.transform).toContain("scale(1.5)");
    fireEvent.click(screen.getByTestId("live-zoom-reset"));
    expect(screen.getByTestId("live-zoom-level")).toHaveTextContent("100%");
  });

  it("says when a camera sends no sound", async () => {
    svc.startLive.mockResolvedValue(LIVE);
    render(<LivePlayer cam={CAM} onClose={() => {}} />);
    await waitFor(() => expect(hlsState.instances).toHaveLength(1));
    const { act } = await import("react");
    await act(async () => hlsState.instances[0].handlers.manifestParsed?.("manifestParsed", { audio: false, video: true }));
    expect(screen.getByTestId("live-sound")).toBeDisabled();
    expect(screen.getByText("No sound")).toBeInTheDocument();
  });

  it("draws the AI boxes with names over the live video, and hides old ones", async () => {
    svc.startLive.mockResolvedValue(LIVE);
    const fresh = { _id: "c1", at: new Date().toISOString(), fresh: true, people: [{ box: [0.1, 0.1, 0.2, 0.5], staff_id: "s1", name: "Aryan Fuerte" }] };
    const { rerender } = render(<LivePlayer cam={CAM} onClose={() => {}} people={fresh} />);
    await waitFor(() => expect(hlsState.instances).toHaveLength(1));
    const { act } = await import("react");
    await act(async () => hlsState.instances[0].handlers.manifestParsed?.("manifestParsed", { audio: false, video: true }));
    expect(screen.getByTestId("person-label")).toHaveTextContent("Aryan Fuerte");
    const old = { ...fresh, at: new Date(Date.now() - 60000).toISOString() };
    rerender(<LivePlayer cam={CAM} onClose={() => {}} people={old} />);
    expect(screen.queryByTestId("person-label")).toBeNull();
  });
});
