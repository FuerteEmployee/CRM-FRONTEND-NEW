import { apiClient } from "../client";
import { getAccessToken, getRefreshToken, isTokenExpired, refreshAccessToken, fetchWithTimeout, UPLOAD_TIMEOUT_MS } from "@/lib/session";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

export const fileService = {
  getFiles: (relId, relType) => apiClient.get(`/files?rel_id=${relId}&rel_type=${relType}`),
  uploadFiles: (relId, relType, files) => {
    const formData = new FormData();
    formData.append("rel_id", relId);
    formData.append("rel_type", relType);
    files.forEach((file) => formData.append("files", file));
    return apiClient.post("/files", formData);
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
