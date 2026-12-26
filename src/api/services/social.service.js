import { apiClient } from "../client";

const qs = (params = {}) => {
  const sp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== "" && v !== "all") {
      sp.set(k, String(v));
    }
  });
  const str = sp.toString();
  return str ? `?${str}` : "";
};

export const socialService = {
  getAccounts: (params) => apiClient.get(`/social/accounts${qs(params)}`),
  getAccountsStatus: () => apiClient.get("/social/accounts/status"),
  startConnect: (platform) =>
    apiClient.post("/social/accounts/connect", {
      platform,
      returnOrigin: typeof window !== "undefined" ? window.location.origin : "",
    }),
  disconnectAccount: (id) => apiClient.delete(`/social/accounts/${id}`),

  getPosts: (params) => apiClient.get(`/social/posts${qs(params)}`),
  getPostById: (id) => apiClient.get(`/social/posts/${id}`),
  syncPosts: (payload = {}) => apiClient.post("/social/posts/sync", payload),

  getComments: (params) => apiClient.get(`/social/comments${qs(params)}`),
  syncComments: (payload = {}) => apiClient.post("/social/comments/sync", payload),

  getOverview: (params) => apiClient.get(`/social/analytics/overview${qs(params)}`),
  getAnalytics: (params) => apiClient.get(`/social/analytics${qs(params)}`),

  getActivities: (params) => apiClient.get(`/social/activities${qs(params)}`),
  getEmployeeActivities: (employeeId, params) =>
    apiClient.get(`/social/activities/employee/${employeeId}${qs(params)}`),

  // Comments inbox actions
  replyToComment: (id, text) => apiClient.post(`/social/comments/${id}/reply`, { text }),
  assignComment: (id, staffId) => apiClient.post(`/social/comments/${id}/assign`, { staffId }),
  setCommentStatus: (id, replyStatus) => apiClient.post(`/social/comments/${id}/status`, { replyStatus }),
  hideComment: (id, hidden) => apiClient.post(`/social/comments/${id}/hide`, { hidden }),
  deleteComment: (id) => apiClient.delete(`/social/comments/${id}`),

  // Posts written in the CRM
  getPublishMeta: () => apiClient.get("/social/publish/meta"),
  updatePublishSettings: (payload) => apiClient.put("/social/publish/settings", payload),
  uploadPublishMedia: (file) => {
    const fd = new FormData();
    fd.append("file", file);
    return apiClient.post("/social/publish/media", fd);
  },
  getPublishPosts: (params) => apiClient.get(`/social/publish${qs(params)}`),
  getPublishPost: (id) => apiClient.get(`/social/publish/${id}`),
  createPublishPost: (payload) => apiClient.post("/social/publish", payload),
  updatePublishPost: (id, payload) => apiClient.put(`/social/publish/${id}`, payload),
  deletePublishPost: (id) => apiClient.delete(`/social/publish/${id}`),
  publishPostAction: (id, action, payload = {}) => apiClient.post(`/social/publish/${id}/${action}`, payload),

  getSyncStatus: (params) => apiClient.get(`/social/sync/status${qs(params)}`),
  triggerManualSync: (payload = {}) => apiClient.post("/social/sync/manual", payload),
};
