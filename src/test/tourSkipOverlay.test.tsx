// Demo tour (driver.js, shared config in components/shared/PageTourButton):
// every step has a "Skip tour" button, a click on the dark backdrop does not
// close the tour, and Skip cancels the whole multi-module tour like closing it.
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { driver, type Driver } from "driver.js";
import { tourDriverConfig, chainDriver, TOUR_SKIP_CLASS } from "@/components/shared/PageTourButton";

const STATE_KEY = "crm_full_tour";
let d: Driver | undefined;

const makeTargets = () => {
  document.body.innerHTML = `<div id="a">A</div><div id="b">B</div><div id="c">C</div>`;
};
const start = (extra: Record<string, unknown> = {}) => {
  d = driver({
    ...tourDriverConfig(),
    animate: false,
    steps: ["#a", "#b", "#c"].map((element) => ({ element, popover: { title: element, description: "x" } })),
    ...extra,
  });
  d.drive();
  return d;
};
const click = (el: Element) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
const skipBtn = () => document.querySelector(`.${TOUR_SKIP_CLASS}`) as HTMLButtonElement | null;

beforeEach(() => {
  makeTargets();
  sessionStorage.setItem(STATE_KEY, JSON.stringify({ i: -1, prefix: "/admin" }));
});
afterEach(() => {
  try { d?.destroy(); } catch { /* ignore */ }
  d = undefined;
  sessionStorage.clear();
  document.body.innerHTML = "";
});

describe("shared tour config", () => {
  it("disables closing on backdrop click and keeps progress", () => {
    const cfg = tourDriverConfig();
    expect(typeof cfg.overlayClickBehavior).toBe("function");
    expect(cfg.overlayClickBehavior).not.toBe("close");
    expect(cfg.showProgress).toBe(true);
    expect(typeof cfg.onPopoverRender).toBe("function");
  });

  it("shows a Skip tour button on every step", () => {
    const t = start();
    for (let i = 0; i < 3; i++) {
      expect(t.getActiveIndex()).toBe(i);
      expect(skipBtn()).not.toBeNull();
      expect(skipBtn()!.textContent).toBe("Skip tour");
      expect(document.querySelectorAll(`.${TOUR_SKIP_CLASS}`)).toHaveLength(1);
      if (i < 2) t.moveNext();
    }
  });

  // driver.js draws the backdrop as an <svg class="driver-overlay"><path/></svg>
  // and treats a click on the path as "overlayClick".
  const overlayPath = () => vi.waitFor(() => {
    const p = document.querySelector(".driver-overlay path");
    if (!p) throw new Error("overlay not drawn yet");
    return p;
  });

  it("clicking the dark overlay does not close the tour", async () => {
    const t = start();
    click(await overlayPath());
    expect(t.isActive()).toBe(true);
    expect(t.getActiveIndex()).toBe(0);
    expect(sessionStorage.getItem(STATE_KEY)).not.toBeNull();
  });

  it("(control) without the shared config the same overlay click closes the tour", async () => {
    const t = start({ overlayClickBehavior: "close" });
    click(await overlayPath());
    expect(t.isActive()).toBe(false);
  });

  it("Skip ends the tour and cancels the module-by-module continuation", () => {
    const navigate = vi.fn();
    const t = start({ onDestroyStarted: () => chainDriver(t, navigate)() });
    t.moveNext();
    click(skipBtn()!);
    expect(t.isActive()).toBe(false);
    expect(document.querySelector(".driver-popover")).toBeNull();
    expect(sessionStorage.getItem(STATE_KEY)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });

  it("Skip on the last step also cancels instead of moving to the next module", () => {
    const navigate = vi.fn();
    const t = start({ onDestroyStarted: () => chainDriver(t, navigate)() });
    t.moveTo(2);
    click(skipBtn()!);
    expect(t.isActive()).toBe(false);
    expect(sessionStorage.getItem(STATE_KEY)).toBeNull();
    expect(navigate).not.toHaveBeenCalled();
  });
});
