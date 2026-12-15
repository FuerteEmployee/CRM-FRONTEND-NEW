import "regenerator-runtime/runtime";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import { RootErrorBoundary } from "./components/RootErrorBoundary.tsx";
import "./index.css";
import "./i18n/config"; // i18next — must be imported before App renders


// Fix to prevent translation widgets or extensions from shifting body/html layout
const resetLayoutShift = () => {
  const resetStyles = (el: HTMLElement) => {
    if (el.style.top && el.style.top !== "0px") {
      el.style.setProperty("top", "0px", "important");
    }
    if (el.style.marginTop && el.style.marginTop !== "0px") {
      el.style.setProperty("margin-top", "0px", "important");
    }
    if (el.style.paddingTop && el.style.paddingTop !== "0px") {
      el.style.setProperty("padding-top", "0px", "important");
    }
  };

  resetStyles(document.documentElement);
  resetStyles(document.body);

  const observer = new MutationObserver(() => {
    resetStyles(document.documentElement);
    resetStyles(document.body);
  });

  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["style"] });
  observer.observe(document.body, { attributes: true, attributeFilter: ["style"] });
};

// After a new version is deployed, a tab opened earlier still asks for the old
// hashed JS files (e.g. when clicking Export). Vite fires this event when such
// a file is gone: reload once to pick up the new version instead of failing.
const PRELOAD_RELOAD_KEY = "crm_preload_error_reload";
window.addEventListener("vite:preloadError", (event) => {
  // Already reloaded for this a moment ago: let the error show (no loop).
  if (sessionStorage.getItem(PRELOAD_RELOAD_KEY)) return;
  sessionStorage.setItem(PRELOAD_RELOAD_KEY, "1");
  event.preventDefault();
  window.location.reload();
});
// The page stayed up after the reload: allow a reload again for a later deploy.
setTimeout(() => sessionStorage.removeItem(PRELOAD_RELOAD_KEY), 10000);

try {
  resetLayoutShift();
} catch (e) {
  console.error("Layout reset failed:", e);
}

createRoot(document.getElementById("root")!).render(
  <RootErrorBoundary>
    <App />
  </RootErrorBoundary>
);
