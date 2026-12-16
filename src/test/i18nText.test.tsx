// tr(): screen text keyed by its English text; English when no translation.
import { describe, it, expect, vi, beforeAll } from "vitest";
import React from "react";
import { render, screen, act } from "@testing-library/react";

const inst = vi.hoisted(() => ({ i18n: null as any }));
vi.mock("@/i18n/config", async () => {
  const i18next = (await import("i18next")).default;
  const i = i18next.createInstance();
  await i.init({ lng: "en", fallbackLng: "en", ns: ["translation", "ui"], resources: {}, interpolation: { escapeValue: false } });
  inst.i18n = i;
  return { default: i };
});

import { tr } from "@/lib/i18nText";
import { LanguageRoot } from "@/i18n/LanguageRoot";

beforeAll(() => {
  inst.i18n.addResourceBundle("gu", "ui", {
    Save: "સેવ કરો",
    "Showing {{start}} to {{end}} of {{total}} entries": "{{total}} માંથી {{start}} થી {{end}} એન્ટ્રીઓ",
    "Due: 5. Done": "ડ્યુ: 5. પૂરું",
  });
});

describe("tr()", () => {
  it("shows the English text when there is no translation, with variables filled", () => {
    expect(tr("Save")).toBe("Save");
    expect(tr("Not translated yet")).toBe("Not translated yet");
    expect(tr("Showing {{start}} to {{end}} of {{total}} entries", { start: 1, end: 10, total: 42 })).toBe(
      "Showing 1 to 10 of 42 entries",
    );
  });

  it("shows the translation after switching language; keys with ':' and '.' work", async () => {
    await act(async () => { await inst.i18n.changeLanguage("gu"); });
    expect(tr("Save")).toBe("સેવ કરો");
    expect(tr("Due: 5. Done")).toBe("ડ્યુ: 5. પૂરું");
    expect(tr("Showing {{start}} to {{end}} of {{total}} entries", { start: 1, end: 10, total: 42 })).toBe("42 માંથી 1 થી 10 એન્ટ્રીઓ");
    expect(tr("Not translated yet")).toBe("Not translated yet");
    await act(async () => { await inst.i18n.changeLanguage("en"); });
  });

  it("LanguageRoot redraws the screen in the new language", async () => {
    const Btn = () => <button>{tr("Save")}</button>;
    render(<LanguageRoot><Btn /></LanguageRoot>);
    expect(screen.getByRole("button").textContent).toBe("Save");
    await act(async () => { await inst.i18n.changeLanguage("gu"); });
    expect(screen.getByRole("button").textContent).toBe("સેવ કરો");
    await act(async () => { await inst.i18n.changeLanguage("en"); });
    expect(screen.getByRole("button").textContent).toBe("Save");
  });
});
