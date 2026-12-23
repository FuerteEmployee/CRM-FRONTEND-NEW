import { apiClient } from "../client";
import { getAccessToken, getRefreshToken, isTokenExpired, refreshAccessToken, fetchWithTimeout, UPLOAD_TIMEOUT_MS } from "@/lib/session";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

/** GET that returns a Blob (Excel export, file download); errors carry the server's message. */
const getBlob = async (path, fallback) => {
  let token = getAccessToken();
  if (token && isTokenExpired(token) && getRefreshToken()) {
    await refreshAccessToken();
    token = getAccessToken();
  }
  const res = await fetchWithTimeout(
    `${BASE_URL}${path}`,
    { headers: token ? { Authorization: `Bearer ${token}` } : {}, credentials: "include" },
    UPLOAD_TIMEOUT_MS,
  );
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.message || fallback);
  }
  return res.blob();
};

/** Saves a Blob as a file in the browser. */
export const saveBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

// Credentials module (/api/credentials). The list never contains passwords:
// getSecret fetches one entry's password + notes and is logged on the server.
export const credentialService = {
  list: (params) => apiClient.get("/credentials", params ? { params } : undefined),
  options: () => apiClient.get("/credentials/options"),
  create: (data) => apiClient.post("/credentials", data),
  update: (id, data) => apiClient.put(`/credentials/${id}`, data),
  remove: (id) => apiClient.delete(`/credentials/${id}`),
  // link many credentials to one project -> { updated, unchanged, skipped, not_found }
  bulkProject: (ids, project) => apiClient.post("/credentials/bulk-project", { ids, project }),
  // action: "view" | "copy" | "edit" (what the log says)
  getSecret: (id, action = "view") => apiClient.get(`/credentials/${id}/secret`, { params: { action } }),
  // replaced passwords, newest first (logged on the server)
  passwordHistory: (id) => apiClient.get(`/credentials/${id}/password-history`),
  logs: (id) => apiClient.get(`/credentials/${id}/logs`),
  allLogs: (limit) => apiClient.get("/credentials/logs", limit ? { params: { limit } } : undefined),
  // current 2FA code: { code, expires_in, period, digits, issuer, account }
  otp: (id) => apiClient.request(`/credentials/${id}/otp`, { method: "GET" }),
  // attached files (key files, certificates), stored encrypted on the server
  files: (id) => apiClient.get(`/credentials/${id}/files`),
  uploadFile: (id, file) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiClient.post(`/credentials/${id}/files`, fd);
  },
  downloadFile: (id, fileId) => getBlob(`/credentials/${id}/files/${fileId}`, "Could not download the file"),
  deleteFile: (id, fileId) => apiClient.delete(`/credentials/${id}/files/${fileId}`),
  // admins only; passwords = also export passwords, notes and 2FA keys
  exportExcel: (passwords) => getBlob(`/credentials/export${passwords ? "?passwords=1" : ""}`, "Could not export"),
  importRows: (rows) => apiClient.post("/credentials/import", { rows }),
};
