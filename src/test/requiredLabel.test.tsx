// Required fields: the red "*" is always BEFORE the label text, in every form,
// however the form wrote it — and a `required` field gets one even if the label forgot it.
import { describe, it, expect, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";

afterEach(() => cleanup());

const marks = (el: HTMLElement) => el.querySelectorAll("[data-required-mark]");
const label = (text: RegExp) => screen.getByText(text, { selector: "label" }) as HTMLElement;

describe("required-field label", () => {
  it.each([
    ["'Subject *' (text after)", <Label>Subject *</Label>],
    ["'Subject <span>*</span>' (span after)", <Label>Subject <span className="text-destructive">*</span></Label>],
    ["'<span>*</span> Subject' (span before)", <Label><span className="text-red-500">*</span> Subject</Label>],
    ["'* Subject' (text before)", <Label>* Subject</Label>],
    ["required prop", <Label required>Subject</Label>],
  ])("%s → one red * before the text", (_n, ui) => {
    render(ui);
    const l = label(/Subject/);
    expect(marks(l)).toHaveLength(1);
    const star = marks(l)[0] as HTMLElement;
    expect(star.className).toMatch(/text-red-500/);
    expect(l.firstElementChild).toBe(star);
    expect(l.textContent).toBe("*Subject");
  });

  it("conditional star ({isNew && <span>*</span>}) is moved to the front too", () => {
    render(<Label>Password{true && <span className="text-destructive ml-1">*</span>}</Label>);
    expect(label(/Password/).textContent).toBe("*Password");
  });

  it("no star when the field is optional", () => {
    render(<div><Label>Notes</Label><Input /></div>);
    expect(marks(label(/Notes/))).toHaveLength(0);
  });

  it("a `required` field gets the * even when the label has none (field next to it)", () => {
    render(<div><Label>Email</Label><Input required /></div>);
    expect(marks(label(/Email/))).toHaveLength(1);
  });

  it("a `required` field linked with htmlFor gets the *", () => {
    render(<form><Label htmlFor="ph">Phone</Label><div><Input id="ph" required /></div><Input /></form>);
    expect(marks(label(/Phone/))).toHaveLength(1);
  });

  it("never two stars (label already has one and the field is required)", () => {
    render(<div><Label>Name *</Label><Input required /></div>);
    expect(marks(label(/Name/))).toHaveLength(1);
  });

  it("text with a * in the middle is left alone", () => {
    render(<Label>Rate * Qty</Label>);
    const l = label(/Rate/);
    expect(marks(l)).toHaveLength(0);
    expect(l.textContent).toBe("Rate * Qty");
  });
});
