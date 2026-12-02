// Task view → Attachments cards: who added + when, picture preview / file tile,
// download, delete, and "Download All (.zip)".
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

const h = vi.hoisted(() => ({ downloadZip: vi.fn(), toast: vi.fn() }));
vi.mock("@/api/services/file.service", () => ({ fileService: { downloadZip: h.downloadZip } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: h.toast }) }));

import { TaskAttachments, uploaderName } from "@/components/tasks/TaskAttachments";

const threeMonthsAgo = new Date(Date.now() - 92 * 24 * 3600 * 1000).toISOString();
const files = [
  { _id: "f1", file_name: "postman.png", filetype: "image/png", attachment_key: "1-postman.png", size: 52000, dateadded: threeMonthsAgo, addedfrom: { _id: "s1", firstname: "Brij", lastname: "Parekh" } },
  { _id: "f2", file_name: "quote.pdf", filetype: "application/pdf", attachment_key: "2-quote.pdf", size: 2 * 1024 * 1024, dateadded: new Date().toISOString(), addedfrom: "s2" },
];
const staff = [{ label: "Ravi Kumar", value: "s2" }];
const url = (k: string) => `/uploads/${k}`;

beforeEach(() => { h.downloadZip.mockReset(); h.toast.mockReset(); });
afterEach(() => cleanup());

describe("Task attachments", () => {
  it("one card per file: uploader name - time ago", () => {
    render(<TaskAttachments taskId="t1" files={files} getFileUrl={url} staffOptions={staff} />);
    const cards = screen.getAllByTestId("attachment-card");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent(/Brij Parekh\s*-\s*3 months ago/);
    // uploader not populated → name from the staff list
    expect(cards[1]).toHaveTextContent(/Ravi Kumar/);
    expect(screen.getByText("Attachments")).toBeInTheDocument();
  });

  it("an image shows a picture preview; other files a type tile", () => {
    render(<TaskAttachments taskId="t1" files={files} getFileUrl={url} />);
    const img = screen.getByAltText("postman.png") as HTMLImageElement;
    expect(img.getAttribute("src")).toBe("/uploads/1-postman.png");
    expect(screen.getByText("PDF")).toBeInTheDocument();
    expect(screen.getByText("2.0 MB")).toBeInTheDocument();
  });

  it("file name opens the file; download link per file", () => {
    render(<TaskAttachments taskId="t1" files={files} getFileUrl={url} />);
    expect(screen.getByRole("link", { name: "quote.pdf" })).toHaveAttribute("href", "/uploads/2-quote.pdf");
    expect(screen.getByRole("link", { name: "Download quote.pdf" })).toHaveAttribute("download", "quote.pdf");
  });

  it("delete asks first, then removes", () => {
    const onDelete = vi.fn();
    const confirm = vi.spyOn(window, "confirm").mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<TaskAttachments taskId="t1" files={files} getFileUrl={url} onDelete={onDelete} />);
    fireEvent.click(screen.getByRole("button", { name: "Delete quote.pdf" }));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete quote.pdf" }));
    expect(onDelete).toHaveBeenCalledWith("f2");
    confirm.mockRestore();
  });

  it("Download All (.zip) asks the server for this task's zip", async () => {
    h.downloadZip.mockResolvedValue(new Blob(["zip"]));
    (URL as any).createObjectURL = vi.fn(() => "blob:x");
    (URL as any).revokeObjectURL = vi.fn();
    render(<TaskAttachments taskId="t1" files={files} getFileUrl={url} />);
    fireEvent.click(screen.getByRole("button", { name: /Download All \(\.zip\)/ }));
    await waitFor(() => expect(h.downloadZip).toHaveBeenCalledWith("t1", "task"));
    expect(h.toast).not.toHaveBeenCalled();
  });

  it("zip failure shows a message", async () => {
    h.downloadZip.mockRejectedValue(new Error("The files are missing on the server"));
    render(<TaskAttachments taskId="t1" files={files} getFileUrl={url} />);
    fireEvent.click(screen.getByRole("button", { name: /Download All/ }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ description: "The files are missing on the server" })));
  });

  it("nothing when there are no files; 'Unknown' when the uploader is unknown", () => {
    const { container } = render(<TaskAttachments taskId="t1" files={[]} getFileUrl={url} />);
    expect(container).toBeEmptyDOMElement();
    expect(uploaderName({ addedfrom: "zz" }, staff)).toBe("Unknown");
  });
});
