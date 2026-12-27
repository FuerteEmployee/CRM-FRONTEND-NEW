// "Add face from camera": choose staff + camera, the office agent takes the face, the dialog follows it.
import React from "react";
import { describe, it, expect, vi, afterEach } from "vitest";
import { render, screen, cleanup, waitFor, fireEvent } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/components/ui/select", () => {
  const SelectTrigger = (_: any) => null;
  const Select = ({ value, onValueChange, children }: any) => {
    let label = "";
    React.Children.forEach(children, (c: any) => { if (c?.type === SelectTrigger) label = c.props["aria-label"]; });
    return <select aria-label={label} value={value} onChange={(e) => onValueChange?.(e.target.value)}><option value="" />{children}</select>;
  };
  const Pass = ({ children }: any) => <>{children}</>;
  const SelectItem = ({ value, children }: any) => <option value={value}>{typeof children === "string" ? children : value}</option>;
  return { Select, SelectContent: Pass, SelectItem, SelectTrigger, SelectValue: () => null };
});
const svc = vi.hoisted(() => ({ getCameras: vi.fn(), startFaceCapture: vi.fn(), getFaceCapture: vi.fn() }));
vi.mock("@/api/services/camera.service", () => ({ cameraService: svc }));
vi.mock("@/api/services/staff.service", () => ({
  staffService: { getAssignable: vi.fn().mockResolvedValue([{ _id: "s1", firstname: "Tirth", lastname: "Aghara" }]) },
}));

import { FaceCaptureDialog } from "@/pages/camera/FaceCapture";

const wrap = (ui: any) => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>{ui}</QueryClientProvider>);
afterEach(() => cleanup());

describe("FaceCaptureDialog", () => {
  it("starts a capture for the chosen staff and camera, then shows Saved", async () => {
    svc.getCameras.mockResolvedValue({ data: [{ _id: "c1", name: "Camera 2", enabled: true, status: "online" }] });
    const base = { _id: "r1", staff_name: "Tirth Aghara", camera_name: "Camera 2", message: "", photos: 0 };
    svc.startFaceCapture.mockResolvedValue({ ...base, status: "waiting" });
    svc.getFaceCapture.mockResolvedValue({ ...base, status: "done", photos: 6, message: "Saved 6 face pictures (looked at 9)." });
    wrap(<FaceCaptureDialog open onClose={() => {}} />);
    expect(screen.getByTestId("capture-start")).toBeDisabled();
    await screen.findByRole("option", { name: "Tirth Aghara" });
    await screen.findByRole("option", { name: "c1" });
    fireEvent.change(screen.getByLabelText("Staff member"), { target: { value: "s1" } });
    fireEvent.change(screen.getByLabelText("Camera"), { target: { value: "c1" } });
    fireEvent.click(screen.getByTestId("capture-start"));
    await waitFor(() => expect(svc.startFaceCapture).toHaveBeenCalledWith({ staff_id: "s1", camera_id: "c1" }));
    expect(await screen.findByText(/Waiting for the office agent/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId("capture-status")).toHaveTextContent("Saved 6 face pictures"), { timeout: 5000 });
    expect(svc.getFaceCapture).toHaveBeenCalledWith("r1");
  });

  it("shows the reason when the capture fails", async () => {
    svc.getCameras.mockResolvedValue({ data: [{ _id: "c1", name: "Camera 2", enabled: true, status: "online" }] });
    svc.startFaceCapture.mockResolvedValue({ _id: "r2", staff_name: "Tirth Aghara", camera_name: "Camera 2", status: "failed", message: "This face looks like Bharat Kadavala", photos: 0 });
    wrap(<FaceCaptureDialog open onClose={() => {}} />);
    await screen.findByRole("option", { name: "Tirth Aghara" });
    await screen.findByRole("option", { name: "c1" });
    fireEvent.change(screen.getByLabelText("Staff member"), { target: { value: "s1" } });
    fireEvent.change(screen.getByLabelText("Camera"), { target: { value: "c1" } });
    fireEvent.click(screen.getByTestId("capture-start"));
    expect(await screen.findByText(/looks like Bharat Kadavala/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Add another/ })).toBeInTheDocument();
  });
});
