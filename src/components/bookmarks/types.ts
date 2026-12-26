export type Visibility = "private" | "team" | "company";

export type BookmarkView =
  | "all" | "my" | "team" | "company" | "shared" | "favorites" | "recent" | "trash";

export interface PersonRef {
  _id: string;
  firstname?: string;
  lastname?: string;
  email?: string;
  profile_image?: string;
}

export interface BookmarkCategory {
  _id: string;
  name: string;
  color?: string;
  count?: number;
  can_edit?: boolean;
}

export interface BookmarkItem {
  _id: string;
  title: string;
  url: string;
  domain?: string;
  favicon?: string;
  description?: string;
  notes?: string;
  tags?: string[];
  folder?: string;
  category_id?: BookmarkCategory | null;
  source?: "crm_manual" | "chrome_extension" | "chrome_sync";
  visibility?: Visibility;
  department_ids?: string[];
  shared_with?: PersonRef[];
  created_by?: PersonRef | null;
  is_private?: boolean;
  is_favorite?: boolean;
  can_edit?: boolean;
  is_deleted?: boolean;
  deleted_at?: string | null;
  createdAt?: string;
}

export interface BookmarkOptions {
  is_admin: boolean;
  my_departments: string[];
  departments: string[];
  staff: { _id: string; name: string }[];
  trash_days: number;
}

export const personName = (p?: PersonRef | null) =>
  p ? `${p.firstname || ""} ${p.lastname || ""}`.trim() || p.email || "" : "";

/** Same rule as the server: http(s) links or CRM paths like /admin/customers. */
export const checkUrl = (raw: string): string | null => {
  const url = raw.trim();
  if (!url) return "Bookmark URL is required.";
  if (/^(javascript|data|vbscript|file):/i.test(url)) return "This kind of link is blocked for safety.";
  if (url.startsWith("/")) return url.startsWith("//") ? "URL must start with http://, https:// or /" : null;
  try {
    const u = new URL(url);
    return ["http:", "https:"].includes(u.protocol) ? null : "URL must start with http://, https:// or /";
  } catch {
    return "URL must start with http://, https:// or /";
  }
};
