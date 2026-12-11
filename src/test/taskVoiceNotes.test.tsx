/**
 * Task voice notes: recorded at voice bitrate, named so the backend accepts
 * them, length shown even for Chrome WebM (duration Infinity), Save uploads
 * once, and a too-big upload gives a clear message.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, fireEvent, waitFor, cleanup } from "@testing-library/react";
import React from "react";

const toastSpy = vi.hoisted(() => vi.fn());
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: toastSpy }), toast: toastSpy }));

const post = vi.hoisted(() => vi.fn());
vi.mock("@/api/client", () => ({ apiClient: { post, get: vi.fn(), delete: vi.fn() } }));

import {
  TaskVoiceNotes, InlineVoiceRecorder, createVoiceRecorder, voiceNoteFile, watchAudioDuration, VOICE_BITRATE, isVoiceNote, isAudioFile,
} from "@/components/tasks/TaskVoiceNotes";
import { TaskAttachments } from "@/components/tasks/TaskAttachments";
import { fileService, friendlyUploadError, ATTACHMENT_UPLOAD_TIMEOUT_MS } from "@/api/services/file.service";

// Same rule as Backend/src/utils/allowedFileTypes.js VOICE_NOTE_NAME.
const BACKEND_VOICE_NOTE_NAME = /^voice-note-\d{8}_\d{4}\.(webm|m4a|ogg|wav)$/i;

class FakeRecorder {
  static isTypeSupported = (t: string) => t === "audio/webm;codecs=opus";
  static last: FakeRecorder | null = null;
  state = "inactive";
  mimeType: string;
  options: any;
  ondataavailable: ((e: any) => void) | null = null;
  onstop: (() => void) | null = null;
  constructor(_stream: any, options: any = {}) {
    this.options = options;
    this.mimeType = options.mimeType || "audio/webm";
    FakeRecorder.last = this;
  }
  start() { this.state = "recording"; }
  stop() {
    this.state = "inactive";
    this.ondataavailable?.({ data: new Blob([new Uint8Array(2048)], { type: this.mimeType }) });
    this.onstop?.();
  }
}

beforeEach(() => {
  (globalThis as any).MediaRecorder = FakeRecorder;
  Object.defineProperty(navigator, "mediaDevices", {
    configurable: true,
    value: { getUserMedia: vi.fn().mockResolvedValue({ getTracks: () => [{ stop: vi.fn() }] }) },
  });
  (URL as any).createObjectURL = vi.fn(() => "blob:preview");
  (URL as any).revokeObjectURL = vi.fn();
  toastSpy.mockReset();
  post.mockReset();
});
afterEach(() => cleanup());

describe("recording helpers", () => {
  it("records Opus WebM at 32 kbps voice bitrate (about 240 KB a minute)", () => {
    const rec = createVoiceRecorder({} as MediaStream) as unknown as FakeRecorder;
    expect(rec.options).toEqual({ audioBitsPerSecond: VOICE_BITRATE, mimeType: "audio/webm;codecs=opus" });
    expect(VOICE_BITRATE).toBe(32000);
  });

  it("voice note file name passes the backend's voice-note rule, for every format", () => {
    for (const [type, ext] of [["audio/webm;codecs=opus", "webm"], ["audio/mp4", "m4a"], ["audio/ogg", "ogg"], ["audio/wav", "wav"]]) {
      const f = voiceNoteFile(new Blob(["x"], { type }));
      expect(f.name).toMatch(BACKEND_VOICE_NOTE_NAME);
      expect(f.name.endsWith(`.${ext}`)).toBe(true);
      expect(f.type).toBe(type);
    }
  });

  it("Chrome WebM with duration Infinity: seeks to the end to learn the real length, then back to 0", () => {
    const audio = document.createElement("audio");
    let duration = Infinity;
    Object.defineProperty(audio, "duration", { get: () => duration });
    let time = 0;
    Object.defineProperty(audio, "currentTime", { get: () => time, set: (v) => { time = v; } });
    const got: number[] = [];
    const w = watchAudioDuration(audio, (d) => got.push(d));

    audio.dispatchEvent(new Event("loadedmetadata"));
    expect(w.isProbing()).toBe(true);
    expect(time).toBe(1e101);

    duration = 83.4; // browser scanned the file
    audio.dispatchEvent(new Event("durationchange"));
    expect(got).toEqual([83.4]);
    expect(w.isProbing()).toBe(false);
    expect(time).toBe(0);
    w.stop();
  });
});

describe("TaskVoiceNotes (task view)", () => {
  const renderNotes = (onUpload: (f: File) => Promise<unknown>) =>
    render(<TaskVoiceNotes taskId="t1" files={[]} onUpload={onUpload} onDelete={vi.fn()} getFileUrl={(k) => `/uploads/${k}`} />);

  it("Save to Task clicked many times uploads the voice note ONCE", async () => {
    let finish!: () => void;
    const onUpload = vi.fn(() => new Promise<void>((res) => { finish = res; }));
    renderNotes(onUpload);
    fireEvent.click(screen.getByRole("button", { name: /record voice note/i }));
    fireEvent.click(await screen.findByRole("button", { name: /stop & review/i }));
    const save = await screen.findByRole("button", { name: /save to task/i });
    for (let i = 0; i < 5; i++) fireEvent.click(save);
    expect(onUpload).toHaveBeenCalledTimes(1);
    expect((onUpload.mock.calls[0] as any)[0].name).toMatch(BACKEND_VOICE_NOTE_NAME);
    finish();
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: "Voice Note Added" })));
  });

  it("a failed upload keeps the recording so it can be saved again", async () => {
    const onUpload = vi.fn().mockRejectedValueOnce(new Error("Upload failed (3.2 MB).")).mockResolvedValueOnce({});
    renderNotes(onUpload);
    fireEvent.click(screen.getByRole("button", { name: /record voice note/i }));
    fireEvent.click(await screen.findByRole("button", { name: /stop & review/i }));
    fireEvent.click(await screen.findByRole("button", { name: /save to task/i }));
    await waitFor(() => expect(toastSpy).toHaveBeenCalledWith(expect.objectContaining({ title: "Upload Failed", description: "Upload failed (3.2 MB)." })));
    fireEvent.click(await screen.findByRole("button", { name: /save to task/i }));
    await waitFor(() => expect(onUpload).toHaveBeenCalledTimes(2));
  });
});

describe("InlineVoiceRecorder (new / edit task form)", () => {
  it("double click on Attach attaches the recording once", async () => {
    const onRecorded = vi.fn();
    render(<InlineVoiceRecorder onRecorded={onRecorded} />);
    fireEvent.click(screen.getByRole("button", { name: /record voice note/i }));
    fireEvent.click(await screen.findByRole("button", { name: /stop & review/i }));
    const attach = await screen.findByRole("button", { name: /attach/i });
    fireEvent.click(attach);
    fireEvent.click(attach);
    expect(onRecorded).toHaveBeenCalledTimes(1);
  });
});

describe("file upload errors", () => {
  const big = [new File([new Uint8Array(3 * 1024 * 1024)], "voice-note-20261209_1010.webm", { type: "audio/webm" })];

  it("server 413 or a blocked request (nginx limit, no CORS) → clear message with the size", async () => {
    post.mockRejectedValueOnce(new TypeError("Failed to fetch"));
    await expect(fileService.uploadFiles("t1", "task", big)).rejects.toThrow(/Upload failed \(3\.0 MB\).*upload limit/);
    expect(friendlyUploadError(Object.assign(new Error("HTTP error! status: 413"), { status: 413 }), big).message).toMatch(/Upload failed \(3\.0 MB\)/);
  });

  it("backend rule messages (file type / size setting) are kept as they are", async () => {
    const err = Object.assign(new Error('File type ".exe" is not allowed.'), { status: 400 });
    post.mockRejectedValueOnce(err);
    await expect(fileService.uploadFiles("t1", "task", big)).rejects.toBe(err);
  });

  it("uploads get a long timeout (60 min, for files up to 500 MB) instead of the normal 2 min", async () => {
    post.mockResolvedValueOnce([{ _id: "f1" }]);
    await fileService.uploadFiles("t1", "task", big);
    const [url, form, opts] = post.mock.calls[0];
    expect(url).toBe("/files");
    expect(form.get("rel_type")).toBe("task");
    expect(opts.signal).toBeInstanceOf(AbortSignal);
    expect(ATTACHMENT_UPLOAD_TIMEOUT_MS).toBe(60 * 60 * 1000);
  });
});

describe("voice note vs ordinary audio/video file (task view sections)", () => {
  const f = (id: string, file_name: string, filetype?: string) => ({ _id: id, file_name, filetype, attachment_key: `k-${id}`, size: 1000, addedfrom: "s1" });
  const recorded = f("v1", "voice-note-20261209_1010.webm", "audio/webm;codecs=opus");
  const recordedOgg = f("v2", "voice-note-20261209_1011.ogg", "audio/ogg");
  const oldNoType = f("v3", "voice-note-20261101_0900.m4a"); // old record without a type
  const video = f("a1", "screen recording.webm", "video/webm");
  const videoNamedLikeNote = f("a2", "voice-note-20261209_1010.webm", "video/webm");
  const song = f("a3", "song.mp3", "audio/mpeg");
  const meeting = f("a4", "meeting.ogg", "audio/ogg");
  const memo = f("a5", "memo.m4a", "audio/mp4");
  const mentions = f("a6", "my voice-note backup.webm", "audio/webm");
  const all = [recorded, recordedOgg, oldNoType, video, videoNamedLikeNote, song, meeting, memo, mentions];

  it("only files made by the in-app recorder count as voice notes", () => {
    expect(all.filter(isVoiceNote).map((x) => x._id)).toEqual(["v1", "v2", "v3"]);
    expect(isAudioFile).toBe(isVoiceNote); // TaskViewModal's split uses the same rule
    // A fresh recording is recognised too.
    const rec = voiceNoteFile(new Blob(["x"], { type: "audio/webm;codecs=opus" }));
    expect(isVoiceNote({ file_name: rec.name, filetype: rec.type })).toBe(true);
  });

  it("Voice Notes lists only recorder notes; an uploaded .webm/.mp3/.ogg/.m4a stays under Attachments", () => {
    const { container } = render(
      <TaskVoiceNotes taskId="t1" files={all} onUpload={vi.fn()} onDelete={vi.fn()} getFileUrl={(k) => `/uploads/${k}`} />
    );
    const players = Array.from(container.querySelectorAll("audio")).map((a) => a.getAttribute("src"));
    expect(players).toEqual(["/uploads/k-v1", "/uploads/k-v2", "/uploads/k-v3"]);
    cleanup();

    // Same split as TaskViewModal: everything that is not a voice note.
    render(<TaskAttachments taskId="t1" files={all.filter((x) => !isAudioFile(x))} getFileUrl={(k) => `/uploads/${k}`} />);
    const cards = screen.getAllByTestId("attachment-card");
    expect(cards).toHaveLength(6);
    for (const name of ["screen recording.webm", "song.mp3", "meeting.ogg", "memo.m4a", "my voice-note backup.webm"]) {
      expect(screen.getAllByText(name).length).toBeGreaterThan(0);
    }
  });
});
