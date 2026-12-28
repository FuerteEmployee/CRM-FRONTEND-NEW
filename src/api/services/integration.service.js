import { apiClient } from "../client";

// Connected Apps (CRM-BACKEND/src/routes/integration_routes.js) and the
// orders they bring in (sales_order_routes.js).
export const integrationService = {
  providers: () => apiClient.get("/integrations/providers"),
  list: () => apiClient.get("/integrations"),
  connect: (provider, auth_mode, fields) => apiClient.post(`/integrations/providers/${provider}/connect`, { auth_mode, fields }),
  health: (id) => apiClient.get(`/integrations/${id}/health`),
  events: (id, params) => apiClient.get(`/integrations/${id}/events`, { params }),
  retryEvent: (id, eventId) => apiClient.post(`/integrations/${id}/events/${eventId}/retry`, {}),
  test: (id) => apiClient.post(`/integrations/${id}/test`, {}),
  sync: (id) => apiClient.post(`/integrations/${id}/sync`, {}),
  backfill: (id, from, to) => apiClient.post(`/integrations/${id}/backfill`, { from, to }),
  disconnect: (id) => apiClient.post(`/integrations/${id}/disconnect`, {}),
};

export const salesOrderService = {
  list: (params) => apiClient.get("/sales-orders", { params }),
  getById: (id) => apiClient.get(`/sales-orders/${id}`),
  details: (id) => apiClient.get(`/sales-orders/${id}/details`),
};

export const salesCustomerService = {
  list: (params) => apiClient.get("/sales-customers", { params }),
  getById: (id) => apiClient.get(`/sales-customers/${id}`),
  addToCustomers: (id) => apiClient.post(`/sales-customers/${id}/add-to-customers`, {}),
};
