
import { apiClient } from '../client';

export const projectService = {
  getAll: (params) => apiClient.get('/projects', { params }),
  // Projects dashboard: ?date_period, ?date_from, ?date_to, ?tz
  getDashboard: (params) => apiClient.get('/projects/dashboard', { params }),
  
  getById: (id) => apiClient.get(`/projects/${id}`),
  
  create: (data) => apiClient.post('/projects', data),
  
  update: (id, data) => apiClient.put(`/projects/${id}`, data),
  
  delete: (id) => apiClient.delete(`/projects/${id}`),

  bulkDelete: (ids) => apiClient.post('/projects/bulk-delete', { ids }),
  // Adds staff to the team of many projects (replace: true swaps the team).
  bulkAssign: (ids, staff, replace = false) => apiClient.post('/projects/bulk-assign', { ids, staff, replace }),

  // Tasks
  getTasks: (params) => apiClient.get('/tasks', params ? { params } : undefined),
  
  createTask: (data) => apiClient.post('/tasks', data),
};
