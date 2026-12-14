// Clickable links in task / project descriptions (rich text) and in plain-text
// notes, comments, ticket replies etc.
import { describe, it, expect } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { toDisplayHtml, toRichHtml } from "@/lib/richText";
import { RichTextContent } from "@/components/shared/RichTextContent";
import { Linkify } from "@/components/chat/LinkifiedText";

const anchors = (html: string) => {
  const div = document.createElement("div");
  div.innerHTML = html;
  return Array.from(div.querySelectorAll("a")).map((a) => ({
    href: a.getAttribute("href"),
    text: a.textContent,
    target: a.getAttribute("target"),
    rel: a.getAttribute("rel"),
  }));
};

describe("toDisplayHtml (rich text descriptions)", () => {
  it("turns a typed web address in HTML into a new-tab link", () => {
    const out = anchors(toDisplayHtml("<p>Design: https://figma.com/file/abc?x=1. Thanks</p>"));
    expect(out).toEqual([{ href: "https://figma.com/file/abc?x=1", text: "https://figma.com/file/abc?x=1", target: "_blank", rel: "noopener noreferrer" }]);
  });

  it("works for old plain-text descriptions and keeps line breaks", () => {
    const html = toDisplayHtml("Site www.acme.com\nMail ops@acme.com");
    expect(html).toContain("<br>");
    expect(anchors(html).map((a) => a.href)).toEqual(["https://www.acme.com", "mailto:ops@acme.com"]);
  });

  it("does not double-link an existing link, and opens it in a new tab", () => {
    const out = anchors(toDisplayHtml('<p><a href="https://acme.com">https://acme.com</a> and <code>http://x.io</code></p>'));
    expect(out).toEqual([{ href: "https://acme.com", text: "https://acme.com", target: "_blank", rel: "noopener noreferrer" }]);
  });

  it("stays sanitized: no script, no javascript: link", () => {
    const html = toDisplayHtml('<p onclick="x()">hi</p><script>alert(1)</script><a href="javascript:alert(1)">bad</a> javascript:alert(2)');
    expect(html).not.toMatch(/<script|onclick|href="javascript:/i);
  });

  it("does not change the value used by the editor", () => {
    expect(toRichHtml("see https://acme.com")).toBe("see https://acme.com");
  });

  it("RichTextContent shows the link and a link click does not reach the card around it", () => {
    let cardClicks = 0;
    render(
      <div onClick={() => cardClicks++}>
        <RichTextContent value="<p>Brief: https://drive.google.com/file/d/1</p>" />
      </div>,
    );
    const link = screen.getByRole("link", { name: "https://drive.google.com/file/d/1" });
    expect(link).toHaveAttribute("target", "_blank");
    fireEvent.click(link);
    expect(cardClicks).toBe(0);
  });
});

describe("Linkify (plain-text notes, comments, replies)", () => {
  it("renders text with clickable url / email / phone and nothing for empty", () => {
    const { container, rerender } = render(<p><Linkify text={"Call 98765 43210 or see example.com www.example.com/x, mail a@b.co"} /></p>);
    const links = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    expect(links).toEqual(["tel:9876543210", "https://www.example.com/x", "mailto:a@b.co"]);
    expect(container.textContent).toBe("Call 98765 43210 or see example.com www.example.com/x, mail a@b.co");
    rerender(<p><Linkify text={null} /></p>);
    expect(container.textContent).toBe("");
  });
});
