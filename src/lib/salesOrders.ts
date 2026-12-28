// Online Orders (from Shopify and later stores) and Setup > Settings >
// Integrations > Connected Apps. Shown to companies for which the super admin
// switched on any "<provider>_integration" add-on
// (CRM-BACKEND/src/config/tenantFeatures.js).

export const ORDERS_MODULE = "Online Orders";
export const ORDERS_URL = "/admin/online-orders";
export const CUSTOMERS_URL = "/admin/online-customers";

/** "shopify" -> "Shopify". A new provider works without a change here. */
export const sourceName = (key: string) =>
  ({ woocommerce: "WooCommerce" } as Record<string, string>)[key] || key.charAt(0).toUpperCase() + key.slice(1).replace(/_/g, " ");

// Extra row for Setup > Roles and the staff form. The page is read-only.
export const ONLINE_ORDERS_PERMISSION = { name: ORDERS_MODULE, caps: ["View(Global)"] };

/** Automatic WhatsApp messages about an order (CRM-BACKEND/src/services/orderMessages.js). */
export const AUTO_MESSAGES: Record<string, string> = {
  cart_reminder: "Checkout reminder (abandoned cart)", order_placed: "Order placed", shipped: "Order shipped", out_for_delivery: "Out for delivery", delivered: "Order delivered", cancelled: "Order cancelled",
};

/** WhatsApp > Auto Messages: only while the super admin's Shopify switch is on for this company. */
export const hasAutoMessages = (user: any): boolean => !!user?.tenant?.enabled_features?.includes?.("shopify_integration");

export const hasIntegrations = (user: any): boolean =>
  Array.isArray(user?.tenant?.enabled_features) &&
  user.tenant.enabled_features.some((f: string) => f.endsWith("_integration"));
