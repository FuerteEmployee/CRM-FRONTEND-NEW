// URL of a file the backend stores in src/uploads (File.attachment_key),
// served by express.static at /uploads/<key>.
// The key is encoded: older uploads kept the raw file name as the key, and a
// "#", "?" or "%" in it cut the URL short (preview/download gave 404).
// express.static decodes %23 / %3F / %25 back to the file on disk.
export const uploadFileUrl = (attachmentKey: string): string => {
  const raw = String(attachmentKey || "").trim();
  if (/^(https?:|data:|blob:)/i.test(raw)) return raw;
  const apiBase = (import.meta.env.VITE_API_URL as string) || "/api";
  const key = raw
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  return `${apiBase.replace(/\/api\/?$/, "")}/uploads/${key}`;
};
