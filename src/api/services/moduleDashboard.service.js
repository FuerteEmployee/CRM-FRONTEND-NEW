import { apiClient } from "../client";

// Dashboard numbers for the Phase 4 modules (read only). One small helper so
// each module's own service file stays untouched.
const dash = (path) => (params) => apiClient.get(`${path}/dashboard`, { params });

export const moduleDashboardService = {
  expenses: dash("/expenses"),
  purchases: dash("/purchases"),
  purchaseOrders: dash("/purchase-orders"),
  vendors: dash("/vendors"),
  items: dash("/items"),
  subscriptions: dash("/subscriptions"),
  contracts: dash("/contracts"),
  support: dash("/tickets"),
  meetings: dash("/meetings"),
  goals: dash("/goals"),
  hrms: dash("/hrms/attendance"),
};
