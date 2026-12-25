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

/**
 * POST a FormData with XMLHttpRequest so the upload progress can be shown
 * (fetch cannot report it). Same auth headers as apiClient; one token renew
 * and retry on 401. onProgress gets 0..100.
 */
export const xhrUpload = async (endpoint, formData, onProgress, retried = false) => {
  let token = getAccessToken();
  if (token && isTokenExpired(token) && getRefreshToken()) {
    await refreshAccessToken();
    token = getAccessToken();
  }
  let user = null;
  try { user = JSON.parse(localStorage.getItem("crm_user") || "null"); } catch { user = null; }
  const res = await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", `${BASE_URL}${endpoint}`);
    xhr.withCredentials = true;
    xhr.timeout = ATTACHMENT_UPLOAD_TIMEOUT_MS;
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    if (user?._id) xhr.setRequestHeader("X-Admin-ID", user._id);
    if (user?.tenant?._id) xhr.setRequestHeader("X-Tenant-ID", user.tenant._id);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onProgress) onProgress(Math.min(100, Math.round((e.loaded / e.total) * 100)));
    };
    xhr.onload = () => {
      let body = {};
      try { body = JSON.parse(xhr.responseText || "{}"); } catch { body = {}; }
      resolve({ status: xhr.status, body });
    };
    xhr.onerror = () => reject(new TypeError("Failed to fetch"));
    xhr.ontimeout = () => { const e = new Error("Upload timed out"); e.name = "TimeoutError"; reject(e); };
    xhr.send(formData);
  });
  if (res.status === 401 && !retried && getRefreshToken()) {
    await refreshAccessToken();
    return xhrUpload(endpoint, formData, onProgress, true);
  }
  if (res.status < 200 || res.status >= 300) {
    const e = new Error(res.body?.message || `Upload failed (${res.status})`);
    e.status = res.status;
    e.response = { status: res.status, data: res.body };
    throw e;
  }
  return res.body;
};

export const fileService = {
  getFiles: (relId, relType) => apiClient.get(`/files?rel_id=${relId}&rel_type=${relType}`),
  /** onProgress (optional) gets the upload % (0..100). */
  uploadFiles: async (relId, relType, files, onProgress) => {
    const formData = new FormData();
    formData.append("rel_id", relId);
    formData.append("rel_type", relType);
    files.forEach((file) => formData.append("files", file));
    try {
      // Big files (long voice notes, videos) on a slow line need longer than
      // the normal 2-minute upload timeout.
      if (onProgress && typeof XMLHttpRequest !== "undefined") return await xhrUpload("/files", formData, onProgress);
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
