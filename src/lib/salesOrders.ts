// Online Orders (from Shopify and later stores) and Setup > Settings >
// Integrations > Connected Apps. Shown to companies for which the super admin
// switched on any "<provider>_integration" add-on
// (CRM-BACKEND/src/config/tenantFeatures.js).

export const ORDERS_MODULE = "Online Orders";
export const ORDERS_URL = "/admin/online-orders";

// Extra row for Setup > Roles and the staff form. The page is read-only.
export const ONLINE_ORDERS_PERMISSION = { name: ORDERS_MODULE, caps: ["View(Global)"] };

export const hasIntegrations = (user: any): boolean =>
  Array.isArray(user?.tenant?.enabled_features) &&
  user.tenant.enabled_features.some((f: string) => f.endsWith("_integration"));
