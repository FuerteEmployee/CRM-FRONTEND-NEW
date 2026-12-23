import { apiClient } from "../client";

// Saved list filters (the funnel "Filter" button): mine + the team's shared ones.
export const savedFilterService = {
  list: (module) => apiClient.get("/saved-filters", { params: { module } }),
  create: (data) => apiClient.post("/saved-filters", data),
  update: (id, data) => apiClient.put(`/saved-filters/${id}`, data),
  remove: (id) => apiClient.delete(`/saved-filters/${id}`),
};
