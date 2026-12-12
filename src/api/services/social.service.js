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

  getSyncStatus: (params) => apiClient.get(`/social/sync/status${qs(params)}`),
  triggerManualSync: (payload = {}) => apiClient.post("/social/sync/manual", payload),
};
