// Shared by the Connected Apps screens (IntegrationsSettingsTab, -Detail, -ConnectDialog).
export interface ProviderField { key: string; label: string; required?: boolean; secret?: boolean; placeholder?: string; help?: string }
export interface AuthMode { key: string; label: string; help?: string; fields: ProviderField[] }
export interface Provider {
  key: string; name: string; description: string; logo: string;
  status: "available" | "coming_soon"; account_field: string; auth_modes: AuthMode[];
}
export interface Integration {
  _id: string; provider: string; status: "pending" | "active" | "error" | "disconnected";
  display_name: string; external_account_id: string; auth_mode: string; config: Record<string, any>;
  credentials_masked: Record<string, string>; credentials_unreadable: boolean;
  last_sync_at: string | null; last_error: string; customers_synced_at?: string | null; customers_error?: string; connected_at: string | null; syncing: boolean;
  last_sync?: { kind: string; started_at: string | null; finished_at: string | null; checked: number; saved: number; failed: number; error: string };
}

export const STATUS_LABEL = { pending: "Connecting", active: "Connected", error: "Needs attention", disconnected: "Disconnected" } as const;
export const STATUS_CLASS = {
  pending: "bg-amber-50 text-amber-700 border-amber-200",
  active: "bg-emerald-50 text-emerald-700 border-emerald-200",
  error: "bg-red-50 text-red-700 border-red-200",
  disconnected: "bg-muted text-muted-foreground",
} as const;
