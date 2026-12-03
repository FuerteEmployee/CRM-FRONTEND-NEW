import { apiClient } from "../client";

// Credentials module (/api/credentials). The list never contains passwords:
// getSecret fetches one entry's password + notes and is logged on the server.
export const credentialService = {
  list: (params) => apiClient.get("/credentials", params ? { params } : undefined),
  options: () => apiClient.get("/credentials/options"),
  create: (data) => apiClient.post("/credentials", data),
  update: (id, data) => apiClient.put(`/credentials/${id}`, data),
  remove: (id) => apiClient.delete(`/credentials/${id}`),
  // action: "view" | "copy" | "edit" (what the log says)
  getSecret: (id, action = "view") => apiClient.get(`/credentials/${id}/secret`, { params: { action } }),
  logs: (id) => apiClient.get(`/credentials/${id}/logs`),
  allLogs: (limit) => apiClient.get("/credentials/logs", limit ? { params: { limit } } : undefined),
};
