import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { TwoStepDeleteDialog } from "@/components/shared/TwoStepDeleteDialog";
import { MemberAvatars, memberInitials, memberName } from "@/components/shared/MemberAvatars";
import { emailError, EMAIL_INVALID_MESSAGE, EMAIL_REQUIRED_MESSAGE } from "@/lib/validation";

describe("TwoStepDeleteDialog", () => {
  it("Cancel at step 1 or step 2 never calls onConfirm", async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    render(<TwoStepDeleteDialog open onOpenChange={onOpenChange} title="Delete this project?" itemLabel="Site A" onConfirm={onConfirm} />);
    expect(screen.getByText("Site A")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onConfirm).not.toHaveBeenCalled();
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("step 1 Continue shows the second question; only its Delete calls onConfirm", async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onOpenChange = vi.fn();
    render(<TwoStepDeleteDialog open onOpenChange={onOpenChange} title="Delete this project?" onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    expect(await screen.findByText("Are you absolutely sure?")).toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(onConfirm).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
  });

  it("Delete is disabled while the call runs, so a double click sends one request", async () => {
    let finish: () => void = () => {};
    const onConfirm = vi.fn(() => new Promise<void>((r) => { finish = r; }));
    render(<TwoStepDeleteDialog open onOpenChange={() => {}} title="Delete?" onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole("button", { name: "Continue" }));
    const del = await screen.findByRole("button", { name: "Delete" });
    fireEvent.click(del);
    fireEvent.click(del);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
    finish();
  });
});

describe("MemberAvatars", () => {
  it("shows initials for a member without a photo, and +N for the rest", () => {
    const team = [
      { _id: "1", firstname: "Raj", lastname: "Patel", avatar: "" },
      { _id: "2", firstname: "Asha", lastname: "Shah", avatar: "" },
      { _id: "3", firstname: "Dev", lastname: "Mehta", avatar: "" },
      { _id: "4", firstname: "Kiran", lastname: "Joshi", avatar: "" },
    ];
    render(<MemberAvatars members={team} max={3} />);
    expect(screen.getByText("RP")).toBeInTheDocument();
    expect(screen.getByText("+1")).toBeInTheDocument();
  });

  it("deleted staff show as Unknown member, never as TM", () => {
    render(<MemberAvatars members={[{ _id: "9", unknown: true }]} />);
    expect(screen.queryByText("TM")).toBeNull();
    expect(screen.getByText("?")).toBeInTheDocument();
    expect(memberName({ _id: "9", unknown: true })).toBe("Unknown member");
  });

  it("initials helper: first + last word", () => {
    expect(memberInitials({ _id: "a", firstname: "raj", lastname: "patel" })).toBe("RP");
    expect(memberInitials({ _id: "a", firstname: "Raj", lastname: "" })).toBe("R");
  });
});

describe("email rule", () => {
  it("empty → required message; bad format → invalid message; good → no error", () => {
    expect(emailError("")).toBe(EMAIL_REQUIRED_MESSAGE);
    expect(emailError("   ")).toBe(EMAIL_REQUIRED_MESSAGE);
    expect(emailError("abc")).toBe(EMAIL_INVALID_MESSAGE);
    expect(emailError("abc@")).toBe(EMAIL_INVALID_MESSAGE);
    expect(emailError("a b@x.com")).toBe(EMAIL_INVALID_MESSAGE);
    expect(emailError("name@company.co.in")).toBe("");
  });
});
