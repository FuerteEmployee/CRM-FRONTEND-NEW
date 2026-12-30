import { apiClient } from "../client";

export const taskService = {
  getAll: (params = {}) => apiClient.get("/tasks", { params }),
  // Tasks dashboard: ?date_period, ?date_from, ?date_to, ?tz
  getDashboard: (params) => apiClient.get("/tasks/dashboard", { params }),

  getById: (id) => apiClient.get(`/tasks/${id}`),

  create: (data) => apiClient.post("/tasks", data),

  update: (id, data) => apiClient.put(`/tasks/${id}`, data),

  delete: (id) => apiClient.delete(`/tasks/${id}`),

  importTasks: (data) => apiClient.post("/tasks/import", data)
};
