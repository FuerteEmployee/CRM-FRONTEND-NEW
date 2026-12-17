import { Component, ReactNode } from "react";
import { tr } from "@/lib/i18nText";

interface Props {
  children: ReactNode;
}

interface State {
  error: Error | null;
}

// Last-resort net around the whole app: with no boundary here, an error
// thrown during render (e.g. a corrupted localStorage value read by a
// top-level provider) unmounts the entire tree and leaves #root blank
// forever, with nothing shown to the user and no way to recover short of
// manually clearing site data.
// Dev-only Vite Fast Refresh artifact: after a background tab sits idle long
// enough for the HMR websocket to drop and reconnect, it can hot-swap a
// context module (e.g. SettingsContext.tsx) in isolation from files that
// import its hook (e.g. ThemeContext.tsx), leaving the consumer holding a
// stale Context object while the Provider now provides a new one — so the
// hook's "must be used within a ...Provider" guard throws even though the
// provider nesting in App.tsx is correct. A real crash would reappear right
// after reload; this one won't, since a plain reload re-fetches every module
// fresh and consistent. Never fires in production — there's no HMR there.
const isDevProviderDriftError = (error: Error): boolean =>
  import.meta.env.DEV && /must be used within a .*Provider/.test(error.message);

// Errors a plain reload fixes, so we reload once by ourselves:
//  - a new version was deployed while the tab was open: the old page asks for
//    JS files whose hashed names no longer exist on the server;
//  - Chrome's "Translate this page" (or a similar extension) rewrote text nodes
//    React owns, so React's next update fails with removeChild/insertBefore.
export const isReloadFixableError = (error: Error): boolean => {
  const msg = `${error?.name || ""} ${error?.message || ""}`;
  return (
    /Failed to fetch dynamically imported module|Importing a module script failed|error loading dynamically imported module|Loading chunk [\w-]+ failed|ChunkLoadError/i.test(msg) ||
    /Failed to execute '(removeChild|insertBefore)' on 'Node'|The node to be removed is not a child of this node/i.test(msg)
  );
};

const RELOAD_GUARD_KEY = "crm_root_boundary_auto_reload";

// Login lives in these keys: "Reset" must keep them, otherwise the reset
// itself logs the person out.
const KEEP_ON_RESET = ["crm_token", "crm_user", "token", "user"];

export class RootErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: { componentStack: string }) {
    console.error("Unhandled render error caught by RootErrorBoundary:", error, info.componentStack);

    const autoReload = isDevProviderDriftError(error) || isReloadFixableError(error);
    if (autoReload && !sessionStorage.getItem(RELOAD_GUARD_KEY)) {
      // Guard against a reload loop if this ever turns out to be a real,
      // persistent error rather than a transient one.
      sessionStorage.setItem(RELOAD_GUARD_KEY, "1");
      window.location.reload();
    }
  }

  componentDidMount() {
    // Clear the guard only after rendering stays error-free for a few
    // seconds — confirms the reload actually fixed it, rather than clearing
    // it the instant we mount (which would let a persistent error reload
    // forever instead of ever reaching the fallback UI below).
    setTimeout(() => sessionStorage.removeItem(RELOAD_GUARD_KEY), 5000);
  }

  // Plain reload: keeps the login and every saved preference.
  handleReload = () => {
    window.location.reload();
  };

  // Clears saved app data (filters, layouts, caches) but keeps the login.
  handleReset = () => {
    const kept: Record<string, string> = {};
    for (const k of KEEP_ON_RESET) {
      const v = localStorage.getItem(k);
      if (v !== null) kept[k] = v;
    }
    localStorage.clear();
    for (const [k, v] of Object.entries(kept)) localStorage.setItem(k, v);
    window.location.href = "/";
  };

  render() {
    if (this.state.error) {
      const message = String(this.state.error?.message || this.state.error || "Unknown error").slice(0, 300);
      return (
        <div style={{
          minHeight: "100vh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: "1rem",
          padding: "2rem",
          textAlign: "center",
          fontFamily: "system-ui, sans-serif",
        }}>
          <h1 style={{ fontSize: "1.25rem", fontWeight: 600 }}>{tr("Something went wrong")}</h1>
          <p style={{ color: "#666", maxWidth: 460 }}>
            {tr("This page hit an unexpected error. Reloading usually fixes it, and you stay logged in.")}
          </p>
          <code
            data-testid="root-error-message"
            style={{ maxWidth: 560, fontSize: 12, color: "#b91c1c", background: "#fef2f2", padding: "0.4rem 0.7rem", borderRadius: 6, wordBreak: "break-word" }}
          >
            {message}
          </code>
          {/* Which page broke: production component names are minified, the path is not. */}
          <small data-testid="root-error-page" style={{ color: "#888", fontSize: 11 }}>
            {tr("Page")}: {typeof window !== "undefined" ? window.location.pathname : ""}
          </small>
          <button
            onClick={this.handleReload}
            style={{
              padding: "0.6rem 1.4rem",
              borderRadius: "0.5rem",
              border: "none",
              background: "#2563eb",
              color: "#fff",
              fontWeight: 600,
              cursor: "pointer",
            }}
          >
            {tr("Reload page")}
          </button>
          <button
            onClick={this.handleReset}
            style={{ background: "none", border: "none", color: "#2563eb", fontSize: 13, cursor: "pointer", textDecoration: "underline" }}
          >
            {tr("Still broken? Reset saved app data (you stay logged in)")}
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
