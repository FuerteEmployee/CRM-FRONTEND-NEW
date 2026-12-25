// Project > Files tab: a progress bar with % while files upload.
import { describe, it, expect, vi } from "vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }), toast: vi.fn() }));
vi.mock("@/context/SettingsContext", () => ({ useSettings: () => ({ getSetting: (_k: string, d: any) => d, settings: {} }) }));
vi.mock("@/context/CurrencyContext", () => ({ useCurrency: () => ({ symbol: "₹" }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ user: { _id: "me" }, isAdmin: true, isModuleEnabled: () => true }) }));
vi.mock("@/lib/reminderSettings", () => ({ useReminderSettings: () => ({ defaultStaff: () => "", moduleOn: () => true }) }));
vi.mock("@/components/tasks/TaskVoiceNotes", () => ({ TaskVoiceNotes: () => null, isAudioFile: () => false }));
vi.mock("@/components/shared/RichTextEditor", () => ({ RichTextEditor: () => null }));

const h = vi.hoisted(() => ({ upload: vi.fn(), finish: null as null | (() => void) }));
vi.mock("@/api/services/file.service", () => ({
  fileService: { getFiles: vi.fn().mockResolvedValue([]), uploadFiles: h.upload, deleteFile: vi.fn() },
}));

import { ProjectFilesTab } from "@/components/projects/ProjectTabs";

describe("Project files upload progress", () => {
  it("shows the file name, size and % while uploading, then hides", async () => {
    h.upload.mockImplementation((_id: string, _t: string, _list: File[], onProgress: (p: number) => void) =>
      new Promise((resolve) => {
        onProgress(42);
        h.finish = () => resolve([]);
      })
    );
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const { container } = render(
      <QueryClientProvider client={qc}><MemoryRouter><ProjectFilesTab projectId="p1" /></MemoryRouter></QueryClientProvider>
    );
    const input = await waitFor(() => {
      const el = container.querySelector('input[type="file"]') as HTMLInputElement;
      if (!el) throw new Error("no input");
      return el;
    });
    const file = new File([new Uint8Array(2 * 1024 * 1024)], "plan.pdf", { type: "application/pdf" });
    fireEvent.change(input, { target: { files: [file] } });

    const bar = await screen.findByTestId("project-upload-progress");
    expect(bar.textContent).toContain("plan.pdf");
    expect(bar.textContent).toContain("2.0 MB");
    expect(bar.textContent).toContain("42%");
    expect(h.upload.mock.calls[0][3]).toBeTypeOf("function");

    h.finish!();
    await waitFor(() => expect(screen.queryByTestId("project-upload-progress")).toBeNull());
  });
});
