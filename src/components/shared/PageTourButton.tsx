import { driver, type Config, type DriveStep, type Driver, type PopoverDOM } from "driver.js";
import "driver.js/dist/driver.css";
import { useEffect, useRef } from "react";
import { useLocation, useNavigate, type NavigateFunction } from "react-router-dom";
import { usePermissionContext } from "@/context/PermissionContext";
import { tourSequence, type TourTarget } from "./tourSteps";
import { claimTour, releaseTour, useStartupPopups } from "@/lib/startupPopups";

/**
 * Full-CRM demo tour.
 *
 * The Dashboard "Start Demo Tour" button begins it. The Dashboard steps run
 * first, then the tour moves to each module page in turn (Customers, Leads,
 * Sales, Tasks, HRMS) and continues there. Progress is kept in sessionStorage
 * so it survives the page change; closing the tour (Skip / X / Esc) cancels it.
 */

const STATE_KEY = "crm_full_tour";
interface TourState {
  i: number; // index into the module sequence (-1 = still on Dashboard)
  prefix: string; // "/admin" or "/staff"
  started?: boolean; // current module's steps already launched
}

const readState = (): TourState | null => {
  try {
    const raw = sessionStorage.getItem(STATE_KEY);
    return raw ? (JSON.parse(raw) as TourState) : null;
  } catch {
    return null;
  }
};
const writeState = (s: TourState | null) => {
  try {
    if (s) sessionStorage.setItem(STATE_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(STATE_KEY);
  } catch {
    /* ignore */
  }
};

const resolve = (t: TourTarget): Element | null =>
  typeof t === "function" ? t() : document.querySelector(t);
const isVisible = (el: Element | null): el is Element =>
  !!el && (el as HTMLElement).getClientRects().length > 0;

/** Call when the Dashboard tour is launched. */
export function beginFullTour() {
  const prefix = window.location.pathname.startsWith("/staff") ? "/staff" : "/admin";
  writeState({ i: -1, prefix });
}

/** Move on to the next module page, skipping ones the user can't open. */
export function advanceTour(navigate: NavigateFunction) {
  const st = readState();
  if (!st) return;
  const seq = tourSequence(st.prefix);
  const next = st.i + 1;
  if (next >= seq.length) {
    writeState(null);
    return;
  }
  writeState({ ...st, i: next, started: false });
  navigate(seq[next].path);
  // Watchdog: page redirected / has nothing to show -> skip to the following one.
  setTimeout(() => {
    const cur = readState();
    if (cur && cur.i === next && !cur.started) advanceTour(navigate);
  }, 6000);
}

/** Wires a driver instance so finishing continues the chain and closing cancels it. */
export function chainDriver(d: Driver, navigate: NavigateFunction) {
  return () => {
    const finished = !d.hasNextStep();
    d.destroy();
    if (finished) advanceTour(navigate);
    else writeState(null);
  };
}

/** Ends the whole tour (all modules), the same as closing it with X / Esc. */
export function skipTour(d: Driver) {
  writeState(null);
  d.destroy();
}

export const TOUR_SKIP_CLASS = "crm-tour-skip-btn";

// The class must not contain "driver-popover": driver.js swallows clicks on
// those and our own click handler would never run.
const addSkipButton = (popover: PopoverDOM, d: Driver) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = TOUR_SKIP_CLASS;
  btn.textContent = "Skip tour";
  btn.style.marginRight = "6px";
  btn.addEventListener("click", () => skipTour(d));
  popover.footerButtons.prepend(btn);
};

/**
 * Settings shared by every demo tour: a "Skip tour" button on each step, and a
 * click on the dark backdrop does nothing (only Skip, X, Esc or the last
 * step's button end the tour).
 */
export function tourDriverConfig(): Config {
  return {
    showProgress: true,
    animate: true,
    overlayClickBehavior: () => {},
    onPopoverRender: (popover, { driver: d }) => addSkipButton(popover, d),
  };
}

/** Mounted once inside the router: runs the current module's steps after navigation. */
export function TourContinuation() {
  const { pathname } = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    const st = readState();
    if (!st || st.i < 0 || st.started) return;
    const seq = tourSequence(st.prefix);
    const mod = seq[st.i];
    if (!mod || pathname.replace(/\/$/, "") !== mod.path) return;

    let tries = 0;
    const timer = setInterval(() => {
      tries++;
      const live = mod.steps
        .map((s) => ({ s, el: resolve(s.target) }))
        .filter(({ el }) => isVisible(el));
      // Wait for the heading plus at least one more element (data loaded).
      if (live.length < 2 && tries < 20) return;
      clearInterval(timer);
      if (live.length === 0) return; // watchdog will skip this module
      writeState({ ...st, started: true });
      const isLast = st.i === seq.length - 1;
      const d: Driver = driver({
        ...tourDriverConfig(),
        doneBtnText: isLast ? "Finish" : "Next module →",
        steps: live.map<DriveStep>(({ s, el }) => ({
          element: el as Element,
          popover: { title: s.title, description: s.description, side: s.side ?? "bottom", align: "start" },
        })),
        onDestroyStarted: () => chainDriver(d, navigate)(),
      });
      d.drive();
    }, 300);
    return () => clearInterval(timer);
  }, [pathname, navigate]);

  return null;
}

/**
 * Runs `start` automatically the first time this user lands on the page
 * identified by `key` (remembered per user in this browser).
 * Second in the opening popups (lib/startupPopups): it waits until the
 * work-timer popup is closed, and the notifications wait until it is over.
 */
export function useAutoTour(key: string, start: () => void) {
  const { user } = usePermissionContext() as any;
  const uid = user?._id || user?.id || user?.email;
  const startRef = useRef(start);
  startRef.current = start;
  const { tourMayStart: mayStart } = useStartupPopups();
  const storageKey = uid ? `demo_tour_seen:${uid}:${key}` : "";
  const unseen = (() => {
    if (!storageKey) return false;
    try { return !localStorage.getItem(storageKey); } catch { return false; }
  })();

  // Hold the notifications back while this tour is waiting for its turn.
  useEffect(() => {
    if (!unseen) return;
    claimTour();
    return () => releaseTour();
  }, [unseen]);

  useEffect(() => {
    if (!unseen || !mayStart) return;
    const t = setTimeout(() => {
      try {
        localStorage.setItem(storageKey, "1");
      } catch {
        /* ignore */
      }
      startRef.current();
      // From here the running tour itself (sessionStorage) holds the notifications back.
      releaseTour();
    }, 1800);
    return () => clearTimeout(t);
  }, [unseen, mayStart, storageKey]);
}
