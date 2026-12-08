import { apiClient } from "../client";

// Browser Analytics (/api/browser-analytics): the CRM Chrome extension.
// Admins see the whole company; other staff only themselves (server rule).
export const browserAnalyticsService = {
  settings: () => apiClient.get("/browser-analytics/settings"),
  setEnabled: (enabled) => apiClient.put("/browser-analytics/settings", { enabled }),
  pairCode: () => apiClient.post("/browser-analytics/pair-code"),
  devices: (params) => apiClient.get("/browser-analytics/devices", params ? { params } : undefined),
  revokeDevice: (id) => apiClient.delete(`/browser-analytics/devices/${id}`),
  // params: { from, to, staff }
  summary: (params) => apiClient.get("/browser-analytics/summary", { params }),
};
