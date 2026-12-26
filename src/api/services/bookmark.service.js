import { apiClient } from '../client';

const qs = (params = {}) => {
  const p = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '' && v !== 'ALL') p.set(k, String(v));
  });
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const bookmarkService = {
  // Old shape: plain array of everything this person can see.
  getBookmarks: async () => apiClient.get('/bookmarks'),
  // New shape: { items, total, page, limit, pages } for ?view=&q=&page=…
  list: async (params) => apiClient.get(`/bookmarks${qs({ view: 'all', ...params })}`),
  stats: async () => apiClient.get('/bookmarks/stats'),
  options: async () => apiClient.get('/bookmarks/options'),
  get: async (id) => apiClient.get(`/bookmarks/${id}`),

  createBookmark: async (data) => apiClient.post('/bookmarks', data),
  updateBookmark: async (id, data) => apiClient.put(`/bookmarks/${id}`, data),
  share: async (id, data) => apiClient.post(`/bookmarks/${id}/share`, data),
  favorite: async (id, favorite) => apiClient.post(`/bookmarks/${id}/favorite`, { favorite }),
  deleteBookmark: async (id) => apiClient.delete(`/bookmarks/${id}`),
  restore: async (id) => apiClient.post(`/bookmarks/${id}/restore`, {}),
  purge: async (id) => apiClient.delete(`/bookmarks/${id}/permanent`),
  deleteAllBookmarks: async () => apiClient.delete('/bookmarks'),

  // Save to CRM Chrome extension
  extPairCode: async () => apiClient.post('/bookmarks/ext/pair-code', {}),
  extDevices: async (all) => apiClient.get(`/bookmarks/ext/devices${all ? '?all=1' : ''}`),
  extRevoke: async (id) => apiClient.delete(`/bookmarks/ext/devices/${id}`),

  audit: async (params) => apiClient.get(`/bookmarks/audit${qs(params)}`),

  categories: async () => apiClient.get('/bookmarks/categories'),
  createCategory: async (data) => apiClient.post('/bookmarks/categories', data),
  updateCategory: async (id, data) => apiClient.put(`/bookmarks/categories/${id}`, data),
  deleteCategory: async (id) => apiClient.delete(`/bookmarks/categories/${id}`),
};
