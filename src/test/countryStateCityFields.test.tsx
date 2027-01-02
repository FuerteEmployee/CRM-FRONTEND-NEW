/**
 * Customer address pickers: all countries from public/geo (India first),
 * states of the picked country, cities of the picked state, and dependent
 * fields cleared when the parent changes.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { useState } from "react";
import fs from "fs";
import path from "path";
import { CountryStateCityFields } from "@/components/shared/CountryStateCityFields";

beforeAll(() => {
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    const rel = String(url).replace(/^.*?\/geo\//, "geo/");
    const file = path.resolve(__dirname, "../../public", rel);
    if (!fs.existsSync(file)) return { ok: false, status: 404, json: async () => ({}) } as any;
    return { ok: true, status: 200, json: async () => JSON.parse(fs.readFileSync(file, "utf8")) } as any;
  }));
});

let last: any = {};
function Host({ init = {} }: { init?: any }) {
  const [v, setV] = useState<any>(init);
  last = v;
  return <CountryStateCityFields {...v} onChange={(p) => setV((o: any) => ({ ...o, ...p }))} />;
}

const open = async (i: number) => {
  fireEvent.click(screen.getAllByRole("combobox")[i]);
  return screen.findByPlaceholderText("Search...");
};
const optionTexts = () => screen.queryAllByRole("option").map((o) => o.textContent?.trim());

describe("CountryStateCityFields", () => {
  it("lists every country with India first, and finds India by search", async () => {
    render(<Host />);
    await waitFor(() => expect(screen.getByText("Select country")).toBeTruthy());
    await open(0);
    const all = optionTexts();
    expect(all.length).toBeGreaterThanOrEqual(240);
    expect(all[0]).toBe("India");
    fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "india" } });
    expect(optionTexts()).toContain("India");
  });

  it("shows the states of India and the cities of Gujarat", async () => {
    render(<Host init={{ country: "India" }} />);
    await waitFor(() => expect(screen.getByText("Select state")).toBeTruthy());
    await open(1);
    expect(optionTexts()).toContain("Gujarat");
    expect(optionTexts()).not.toContain("California");
    fireEvent.click(screen.getByRole("option", { name: "Gujarat" }));
    expect(last.state).toBe("Gujarat");
    await waitFor(() => expect(screen.getByText("Select city")).toBeTruthy());
    await open(2);
    await waitFor(() => expect(optionTexts()).toContain("Rajkot"));
  });

  it("clears state and city when the country changes", async () => {
    render(<Host init={{ country: "India", state: "Gujarat", city: "Rajkot" }} />);
    await waitFor(() => expect(screen.getByText("Rajkot")).toBeTruthy());
    await open(0);
    fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "Nepal" } });
    fireEvent.click(screen.getByRole("option", { name: "Nepal" }));
    expect(last).toMatchObject({ country: "Nepal", state: "", city: "" });
  });

  it("keeps an old name that is not in the list, and allows a typed city", async () => {
    render(<Host init={{ country: "India", state: "Gujarat", city: "My Village" }} />);
    await waitFor(() => expect(screen.getByText("My Village")).toBeTruthy());
    await open(2);
    fireEvent.change(screen.getByPlaceholderText("Search..."), { target: { value: "Navagam Xyz" } });
    fireEvent.click(screen.getByRole("option", { name: /Navagam Xyz/ }));
    expect(last.city).toBe("Navagam Xyz");
  });
});
