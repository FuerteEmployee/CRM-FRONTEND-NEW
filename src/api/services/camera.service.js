import { apiClient } from "../client";
import { getAccessToken } from "@/lib/session";

const BASE_URL = import.meta.env.VITE_API_URL || "/api";

export const cameraService = {
  getOverview: () => apiClient.get("/cameras/overview"),
  getCameras: () => apiClient.get("/cameras"),
  createCamera: (data) => apiClient.post("/cameras", data),
  updateCamera: (id, data) => apiClient.put(`/cameras/${id}`, data),
  deleteCamera: (id) => apiClient.delete(`/cameras/${id}`),
  testCamera: (id) => apiClient.post(`/cameras/${id}/test`, {}),
  getHealth: (id) => apiClient.get(`/cameras/${id}/health`),
  /** Start / keep live video on (call every keepalive_sec while the player is open). */
  startLive: (id) => apiClient.post(`/cameras/${id}/live`, {}),
  stopLive: (id) => apiClient.post(`/cameras/${id}/live/stop`, {}),

  // Zones (Phase 4)
  getZones: (params = {}) => apiClient.get("/cameras/zones", { params }),
  createZone: (cameraId, data) => apiClient.post(`/cameras/${cameraId}/zones`, data),
  updateZone: (id, data) => apiClient.put(`/cameras/zones/${id}`, data),
  deleteZone: (id) => apiClient.delete(`/cameras/zones/${id}`),
  // Staff presence from faces + admin alerts
  getPresence: () => apiClient.get("/cameras/presence"),
  getFaces: () => apiClient.get("/cameras/faces"),
  deleteFace: (id) => apiClient.delete(`/cameras/faces/${id}`),
  getAlertSettings: () => apiClient.get("/cameras/alert-settings"),
  saveAlertSettings: (data) => apiClient.put("/cameras/alert-settings", data),

  getAgents: () => apiClient.get("/cameras/agents"),
  createAgent: (name) => apiClient.post("/cameras/agents", { name }),
  revokeAgent: (id) => apiClient.delete(`/cameras/agents/${id}`),

  /** Latest snapshot as an object URL (camera pictures need the login, so no plain <img src>). */
  async getSnapshotUrl(id) {
    const token = getAccessToken();
    const res = await fetch(`${BASE_URL}/cameras/${id}/snapshot`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    return { url: URL.createObjectURL(await res.blob()), takenAt: res.headers.get("X-Taken-At") };
  },
};
