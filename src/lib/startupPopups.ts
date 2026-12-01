// Order of the popups when the CRM opens (after login):
//   1. Work timer — "Start your work day?" (components/layout/WorkTimerWidget)
//   2. Demo tour  — only the first time on the Dashboard (components/shared/PageTourButton)
//   3. Notifications — the unread / live cards top-right (components/layout/LiveNotifications)
// Each one waits until the previous one is closed (or has nothing to show), so
// they never pile up on top of each other. Reset on every new login (token).
import { useEffect, useState } from "react";

type WorkStep = "pending" | "showing" | "done";
const state = { key: "\u0000", work: "pending" as WorkStep, tourClaim: false, safety: 0 as any };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((f) => f());

const tokenKey = () => {
  try { return (localStorage.getItem("crm_token") || "").slice(-24); } catch { return ""; }
};
/** New login (or first use) → start the sequence again. */
const sync = () => {
  const k = tokenKey();
  if (k === state.key) return;
  state.key = k;
  state.work = "pending";
  state.tourClaim = false;
  clearTimeout(state.safety);
  // Never block the rest if the work step can't decide (offline, no timer for this account…).
  state.safety = setTimeout(() => { if (state.work === "pending") { state.work = "done"; emit(); } }, 10000);
};

/** The demo tour is running (it keeps its progress in sessionStorage while active). */
export const isTourRunning = () => {
  try { return !!sessionStorage.getItem("crm_full_tour"); } catch { return false; }
};

/** Step 1: the work-timer popup is on screen. */
export const workPromptShowing = () => { sync(); if (state.work === "pending") { state.work = "showing"; emit(); } };
/** Step 1 finished: closed, answered, or nothing to ask. */
export const workPromptDone = () => { sync(); if (state.work !== "done") { state.work = "done"; emit(); } };
/** Step 2: a demo tour wants to start (holds the notifications back until it has started or given up). */
export const claimTour = () => { sync(); state.tourClaim = true; emit(); };
export const releaseTour = () => { if (state.tourClaim) { state.tourClaim = false; emit(); } };

export const tourMayStart = () => { sync(); return state.work === "done"; };
export const notificationsMayShow = () => { sync(); return state.work === "done" && !state.tourClaim && !isTourRunning(); };

/**
 * Re-renders when the sequence moves on. The tour's own state lives in
 * sessionStorage, so it is also checked every second.
 */
export function useStartupPopups() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1);
    listeners.add(f);
    const id = window.setInterval(f, 1000);
    return () => { listeners.delete(f); window.clearInterval(id); };
  }, []);
  return { tourMayStart: tourMayStart(), notificationsMayShow: notificationsMayShow() };
}

/** For tests. */
export const __resetStartupPopups = () => { state.key = "\u0000"; clearTimeout(state.safety); sync(); emit(); };
