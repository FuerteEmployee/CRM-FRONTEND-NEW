import { apiClient } from "../client";
import { getAccessToken, getRefreshToken, isTokenExpired, refreshAccessToken, fetchWithTimeout, UPLOAD_TIMEOUT_MS } from "@/lib/session";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

/** Attachment uploads (up to 500 MB) may run up to 60 minutes before giving up. */
export const ATTACHMENT_UPLOAD_TIMEOUT_MS = 60 * 60 * 1000;

const uploadSignal = () => {
  if (typeof AbortSignal !== "undefined" && typeof AbortSignal.timeout === "function") {
    return AbortSignal.timeout(ATTACHMENT_UPLOAD_TIMEOUT_MS);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ATTACHMENT_UPLOAD_TIMEOUT_MS);
  return controller.signal;
};

const sizeText = (files) => {
  const bytes = (files || []).reduce((sum, f) => sum + (f?.size || 0), 0);
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
};

/**
 * A server (nginx) that refuses a too-big upload answers 413 without CORS
 * headers, so the browser only reports "Failed to fetch". Both cases get a
 * message the user can act on; backend messages (type/size rules) stay as is.
 */
export const friendlyUploadError = (err, files) => {
  const status = err?.status || err?.response?.status;
  const network = !status && (err instanceof TypeError || /failed to fetch|network|load failed/i.test(err?.message || ""));
  const timedOut = err?.name === "TimeoutError" || err?.name === "AbortError";
  if (status === 413 || network) {
    const e = new Error(
      `Upload failed (${sizeText(files)}). The file may be bigger than the server allows — ask your admin to raise the upload limit — or the internet connection dropped. Please try again.`
    );
    e.status = status || 0;
    e.cause = err;
    return e;
  }
  if (timedOut) {
    const e = new Error(`Upload took too long (${sizeText(files)}). Check the internet connection and try again.`);
    e.cause = err;
    return e;
  }
  return err;
};

export const fileService = {
  getFiles: (relId, relType) => apiClient.get(`/files?rel_id=${relId}&rel_type=${relType}`),
  uploadFiles: async (relId, relType, files) => {
    const formData = new FormData();
    formData.append("rel_id", relId);
    formData.append("rel_type", relType);
    files.forEach((file) => formData.append("files", file));
    try {
      // Big files (long voice notes, videos) on a slow line need longer than
      // the normal 2-minute upload timeout.
      return await apiClient.post("/files", formData, { signal: uploadSignal() });
    } catch (err) {
      throw friendlyUploadError(err, files);
    }
  },
  deleteFile: (fileId) => apiClient.delete(`/files/${fileId}`),

  /** "Download All (.zip)": every file of one record in one zip, as a Blob. */
  downloadZip: async (relId, relType) => {
    let token = getAccessToken();
    if (token && isTokenExpired(token) && getRefreshToken()) {
      await refreshAccessToken();
      token = getAccessToken();
    }
    const res = await fetchWithTimeout(
      `${BASE_URL}/files/zip?rel_id=${encodeURIComponent(relId)}&rel_type=${encodeURIComponent(relType)}`,
      { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include" },
      UPLOAD_TIMEOUT_MS,
    );
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || "Could not create the zip file");
    }
    return res.blob();
  },
};
