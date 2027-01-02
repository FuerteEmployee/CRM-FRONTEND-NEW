import { describe, it, expect } from "vitest";
import { newestStaffFirst } from "@/lib/staffOrder";

// ObjectIds start with the creation time in hex: a larger id = added later.
describe("newestStaffFirst", () => {
  it("puts the most recently added staff at the top", () => {
    const staff = [
      { _id: "650000000000000000000001", firstname: "Old" },
      { _id: "670000000000000000000001", firstname: "Newest" },
      { _id: "660000000000000000000001", firstname: "Middle" },
    ];
    expect(newestStaffFirst(staff).map((s) => s.firstname)).toEqual(["Newest", "Middle", "Old"]);
    expect(staff[0].firstname).toBe("Old"); // input not changed
  });

  it("works on picker options ({ value, label })", () => {
    const opts = [{ value: "650000000000000000000001", label: "A" }, { value: "670000000000000000000001", label: "B" }];
    expect(newestStaffFirst(opts, (o) => o.value).map((o) => o.label)).toEqual(["B", "A"]);
  });
});
