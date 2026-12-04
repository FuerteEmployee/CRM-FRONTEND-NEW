// "+ tag" box (components/shared/TagInput): chips, autocomplete from the company
// tag list, new tag saved to the server on Enter, case-insensitive duplicates,
// 30-character limit, read-only mode, Setup "Add tag".
import * as React from "react";
import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const h = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
vi.mock("@/api/services/tag.service", () => ({ tagService: { list: h.list, create: h.create }, default: { list: h.list, create: h.create } }));

import { TagInput, AddCompanyTag, splitTags, joinTags, cleanTagName } from "@/components/shared/TagInput";

const company = [
  { _id: "1", name: "Hot Lead" },
  { _id: "2", name: "VIP" },
  { _id: "3", name: "Urgent" },
];

function Harness({ initial = [] as string[], readOnly = false, onChange }: { initial?: string[]; readOnly?: boolean; onChange?: (t: string[]) => void }) {
  const [tags, setTags] = React.useState<string[]>(initial);
  return <TagInput value={tags} readOnly={readOnly} onChange={(t) => { setTags(t); onChange?.(t); }} />;
}

const renderWithClient = (ui: React.ReactElement) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return { client, ...render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>) };
};

const openBox = async () => {
  fireEvent.click(screen.getByRole("button", { name: /add tag/i }));
  return await screen.findByPlaceholderText("Search or type a new tag");
};

beforeEach(() => {
  h.list.mockReset().mockResolvedValue(company);
  h.create.mockReset();
});
afterEach(() => cleanup());

describe("tag helpers", () => {
  it("split / join / clean", () => {
    expect(splitTags("a, b ,, c")).toEqual(["a", "b", "c"]);
    expect(splitTags(["x", " y ", ""])).toEqual(["x", "y"]);
    expect(splitTags(undefined)).toEqual([]);
    expect(joinTags(["a", "b"])).toBe("a, b");
    expect(cleanTagName("  New   Customer, x ")).toBe("New Customer x");
  });
});

describe("TagInput", () => {
  it("shows the record's tags as chips and × removes one", () => {
    const onChange = vi.fn();
    renderWithClient(<Harness initial={["VIP", "Urgent"]} onChange={onChange} />);
    const box = screen.getByTestId("tag-input");
    expect(within(box).getByText("VIP")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Remove tag VIP" }));
    expect(onChange).toHaveBeenLastCalledWith(["Urgent"]);
    expect(within(box).queryByText("VIP")).not.toBeInTheDocument();
  });

  it("+ Add tag lists the company tags (minus ones already on the record); click attaches", async () => {
    const onChange = vi.fn();
    renderWithClient(<Harness initial={["VIP"]} onChange={onChange} />);
    await openBox();
    expect(await screen.findByRole("option", { name: "Hot Lead" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "VIP" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("option", { name: "Urgent" }));
    expect(onChange).toHaveBeenLastCalledWith(["VIP", "Urgent"]);
    expect(h.create).not.toHaveBeenCalled();
  });

  it("typing filters the suggestions", async () => {
    renderWithClient(<Harness />);
    const input = await openBox();
    await screen.findByRole("option", { name: "Hot Lead" });
    fireEvent.change(input, { target: { value: "urg" } });
    expect(screen.getByRole("option", { name: "Urgent" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Hot Lead" })).not.toBeInTheDocument();
  });

  it("a new name + Enter saves it on the server and attaches it", async () => {
    h.create.mockResolvedValue({ tag: { _id: "9", name: "New Customer" }, existing: false });
    const onChange = vi.fn();
    const { client } = renderWithClient(<Harness onChange={onChange} />);
    const input = await openBox();
    await screen.findByRole("option", { name: "Hot Lead" });
    fireEvent.change(input, { target: { value: "  New   Customer " } });
    expect(screen.getByRole("option", { name: /Create "New Customer"/ })).toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(["New Customer"]));
    expect(h.create).toHaveBeenCalledWith("New Customer");
    // the company list now has it too (next record's autocomplete)
    expect((client.getQueryData(["tags"]) as any[]).map((t) => t.name)).toContain("New Customer");
  });

  it("same name in another case → the saved tag, no Create row, no new tag", async () => {
    const onChange = vi.fn();
    renderWithClient(<Harness onChange={onChange} />);
    const input = await openBox();
    await screen.findByRole("option", { name: "Hot Lead" });
    fireEvent.change(input, { target: { value: "vip" } });
    expect(screen.queryByRole("option", { name: /Create/ })).not.toBeInTheDocument();
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(["VIP"]));
    expect(h.create).not.toHaveBeenCalled();
  });

  it("server says it already exists (other spelling) → its saved spelling is attached once", async () => {
    h.list.mockResolvedValue([]);
    h.create.mockResolvedValue({ tag: { _id: "2", name: "VIP" }, existing: true });
    const onChange = vi.fn();
    renderWithClient(<Harness initial={[]} onChange={onChange} />);
    const input = await openBox();
    fireEvent.change(input, { target: { value: "Vip" } });
    fireEvent.click(await screen.findByRole("option", { name: /Create "Vip"/ }));
    await waitFor(() => expect(onChange).toHaveBeenLastCalledWith(["VIP"]));
  });

  it("more than 30 characters → message, nothing saved", async () => {
    const onChange = vi.fn();
    renderWithClient(<Harness onChange={onChange} />);
    const input = await openBox();
    await screen.findByRole("option", { name: "Hot Lead" });
    fireEvent.change(input, { target: { value: "x".repeat(31) } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText(/at most 30 characters/)).toBeInTheDocument();
    expect(screen.getByText("31/30")).toBeInTheDocument();
    expect(h.create).not.toHaveBeenCalled();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("server error is shown and the tag is not attached", async () => {
    h.create.mockRejectedValue(new Error("Tag name can be at most 30 characters"));
    const onChange = vi.fn();
    renderWithClient(<Harness onChange={onChange} />);
    const input = await openBox();
    await screen.findByRole("option", { name: "Hot Lead" });
    fireEvent.change(input, { target: { value: "Brand New" } });
    fireEvent.keyDown(input, { key: "Enter" });
    expect(await screen.findByText(/at most 30 characters/)).toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("read-only (lead view): chips only, no + button, no × and no server call", () => {
    renderWithClient(<Harness initial={["VIP"]} readOnly />);
    expect(screen.getByText("VIP")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /add tag/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Remove tag/ })).not.toBeInTheDocument();
    expect(h.list).not.toHaveBeenCalled();
  });
});

describe("Setup > Settings > Tags: Add tag", () => {
  it("adds a tag and tells the page; existing name shows a message", async () => {
    const onAdded = vi.fn();
    h.create.mockResolvedValueOnce({ tag: { name: "Partner" }, existing: false }).mockResolvedValueOnce({ tag: { name: "VIP" }, existing: true });
    renderWithClient(<AddCompanyTag onAdded={onAdded} />);
    const input = screen.getByLabelText("New tag name");
    fireEvent.change(input, { target: { value: " Partner " } });
    fireEvent.click(screen.getByRole("button", { name: /add tag/i }));
    await waitFor(() => expect(onAdded).toHaveBeenCalledWith("Partner"));
    expect(h.create).toHaveBeenCalledWith("Partner");
    expect((input as HTMLInputElement).value).toBe("");

    fireEvent.change(input, { target: { value: "vip" } });
    fireEvent.click(screen.getByRole("button", { name: /add tag/i }));
    expect(await screen.findByText(/"VIP" already exists/)).toBeInTheDocument();
  });

  it("empty or too long → message, no server call", async () => {
    renderWithClient(<AddCompanyTag />);
    fireEvent.click(screen.getByRole("button", { name: /add tag/i }));
    expect(screen.getByText("Type a tag name")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("New tag name"), { target: { value: "y".repeat(31) } });
    fireEvent.click(screen.getByRole("button", { name: /add tag/i }));
    expect(screen.getByText(/at most 30 characters/)).toBeInTheDocument();
    expect(h.create).not.toHaveBeenCalled();
  });
});
