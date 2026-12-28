import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const mocks = vi.hoisted(() => ({
  getPublishMeta: vi.fn(),
  getPublishPosts: vi.fn(),
  createPublishPost: vi.fn(),
  updatePublishPost: vi.fn(),
  publishPostAction: vi.fn(),
  deletePublishPost: vi.fn(),
  updatePublishSettings: vi.fn(),
  uploadPublishMedia: vi.fn(),
  getComments: vi.fn(),
  replyToComment: vi.fn(),
  assignComment: vi.fn(),
  setCommentStatus: vi.fn(),
  hideComment: vi.fn(),
  deleteComment: vi.fn(),
  toast: vi.fn(),
  perm: { isAdmin: false, user: { _id: "me" } },
}));

vi.mock("@/api/services/social.service", () => ({ socialService: { ...mocks } }));
vi.mock("@/api/services/staff.service", () => ({ staffService: { getAll: async () => [{ _id: "s1", firstname: "Asha", lastname: "K" }] } }));
vi.mock("@/components/layout/DashboardLayout", () => ({ DashboardLayout: ({ children }: any) => <div>{children}</div> }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: mocks.toast }) }));
vi.mock("@/context/PermissionContext", () => ({ usePermissionContext: () => mocks.perm }));

import SocialPublishing from "@/pages/social/SocialPublishing";
import SocialComments from "@/pages/social/SocialComments";
import { problemsFor, composeText } from "@/components/social/SocialComposer";

const accounts = [
  { _id: "fb", platform: "facebook", accountName: "Fuerte FB", connectionStatus: "connected", canPublish: true, externalId: "P1" },
  { _id: "ig", platform: "instagram", accountName: "Fuerte IG", connectionStatus: "connected", canPublish: false, linkedFacebookPageId: "P1" },
  { _id: "fb2", platform: "facebook", accountName: "Solo Page", connectionStatus: "connected", canPublish: true, externalId: "P2" },
];
const meta = (over: any = {}) => ({
  requireApproval: false,
  can: { create: true, publish: true, approve: false, reply: true },
  capabilities: { facebook: { hide: true }, instagram: { hide: true }, linkedin: { hide: false } },
  accounts,
  ...over,
});
const renderPage = (el: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <MemoryRouter>{el}</MemoryRouter>
    </QueryClientProvider>
  );

beforeEach(() => {
  Object.values(mocks).forEach((m: any) => typeof m?.mockReset === "function" && m.mockReset());
  mocks.perm = { isAdmin: false, user: { _id: "me" } };
  mocks.getPublishPosts.mockResolvedValue({ posts: [], counts: {}, pagination: { page: 1, totalPages: 1, total: 0 } });
});

describe("platform rules + text", () => {
  it("mirrors the server checks", () => {
    expect(problemsFor(["instagram"], "hi", [])).toEqual(["Instagram: add at least one photo or video."]);
    expect(problemsFor(["youtube"], "", [{ url: "https://x/a.jpg", type: "image" }])[0]).toMatch(/YouTube: add exactly one video/);
    expect(problemsFor(["facebook"], "", [{ url: "https://x/a.mp4", type: "video" }, { url: "https://x/a.jpg", type: "image" }])).toContain(
      "Facebook: photos or one video, not both."
    );
    expect(problemsFor(["instagram"], "x", [{ url: "https://x/a.png", type: "image", mimeType: "image/png", storage: "local" }])).toContain(
      "Instagram: photos must be JPEG (.jpg)."
    );
    expect(composeText("Sale #offer", ["offer", "new"], "https://a.test")).toBe("Sale #offer\n\n#new\n\nhttps://a.test");
  });
});

describe("Publishing page", () => {
  it("new post: pick account, preview, publish now (saves then publishes)", async () => {
    mocks.getPublishMeta.mockResolvedValue(meta());
    mocks.createPublishPost.mockResolvedValue({ post: { _id: "p1" } });
    mocks.publishPostAction.mockResolvedValue({});
    renderPage(<SocialPublishing />);
    fireEvent.click(await screen.findByRole("button", { name: /New post/ }));
    const dlg = await screen.findByTestId("social-composer");
    // A Page and its linked Instagram share one row; a Page without Instagram has only Facebook.
    const rows = within(dlg).getAllByTestId("post-to-group");
    expect(rows).toHaveLength(2);
    expect(within(rows[0]).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual(["Facebook: Fuerte FB", "Instagram: Fuerte IG"]);
    expect(within(rows[1]).getAllByRole("button")).toHaveLength(1);
    fireEvent.click(within(dlg).getByRole("button", { name: /Fuerte FB/ }));
    fireEvent.change(within(dlg).getByLabelText("Caption / description"), { target: { value: "Diwali offer" } });
    fireEvent.click(within(dlg).getByTitle("Hashtags")); // hashtags field opens from the # button
    fireEvent.change(within(dlg).getByLabelText("Hashtags"), { target: { value: "#sale" } });
    const preview = within(dlg).getByTestId("preview-facebook").textContent || "";
    expect(preview).toContain("Diwali offer");
    expect(preview).toContain("#sale");
    fireEvent.click(within(dlg).getByRole("button", { name: /Publish now/ }));
    await waitFor(() => expect(mocks.publishPostAction).toHaveBeenCalledWith("p1", "publish"));
    expect(mocks.createPublishPost.mock.calls[0][0]).toMatchObject({ text: "Diwali offer", hashtags: ["sale"], accountIds: ["fb"] });
  });

  it("Instagram account without publish permission shows reconnect + text-only problem", async () => {
    mocks.getPublishMeta.mockResolvedValue(meta());
    renderPage(<SocialPublishing />);
    fireEvent.click(await screen.findByRole("button", { name: /New post/ }));
    const dlg = await screen.findByTestId("social-composer");
    fireEvent.click(within(dlg).getByRole("button", { name: /Fuerte IG/ }));
    expect(within(dlg).getByText(/Reconnect these accounts/)).toBeTruthy();
    expect(within(dlg).getByTestId("sc-problems").textContent).toMatch(/Instagram: add at least one photo/);
    expect((within(dlg).getByRole("button", { name: /Publish now/ }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("approval on: writer only sees Submit for approval", async () => {
    mocks.getPublishMeta.mockResolvedValue(meta({ requireApproval: true }));
    renderPage(<SocialPublishing />);
    fireEvent.click(await screen.findByRole("button", { name: /New post/ }));
    const dlg = await screen.findByTestId("social-composer");
    expect(within(dlg).getByRole("button", { name: /Submit for approval/ })).toBeTruthy();
    expect(within(dlg).queryByRole("button", { name: /Publish now/ })).toBeNull();
  });

  it("approver sees Approve / Reject on waiting posts; per-account results shown", async () => {
    mocks.getPublishMeta.mockResolvedValue(meta({ requireApproval: true, can: { create: true, publish: true, approve: true, reply: true } }));
    mocks.getPublishPosts.mockResolvedValue({
      posts: [
        { _id: "w1", status: "pending_approval", text: "Please check", hashtags: [], link: "", media: [], createdBy: "other", createdByName: "Ravi",
          targets: [{ socialAccountId: "fb", platform: "facebook", accountName: "Fuerte FB", status: "pending" }] },
        { _id: "f1", status: "partially_published", approvedAt: "2026-12-26", text: "Both", hashtags: [], link: "", media: [], createdBy: "me",
          targets: [
            { socialAccountId: "fb", platform: "facebook", accountName: "Fuerte FB", status: "published", permalink: "https://fb.test/1" },
            { socialAccountId: "ig", platform: "instagram", accountName: "Fuerte IG", status: "failed", error: "reconnect this instagram account" },
          ] },
      ],
      counts: { pending_approval: 1, partially_published: 1 },
      pagination: { page: 1, totalPages: 1, total: 2 },
    });
    mocks.publishPostAction.mockResolvedValue({});
    renderPage(<SocialPublishing />);
    const cards = await screen.findAllByTestId("publish-post");
    fireEvent.click(within(cards[0]).getByRole("button", { name: /Approve/ }));
    await waitFor(() => expect(mocks.publishPostAction).toHaveBeenCalledWith("w1", "approve", undefined));
    expect(within(cards[1]).getByText(/reconnect this instagram account/)).toBeTruthy();
    fireEvent.click(within(cards[1]).getByRole("button", { name: /Retry/ }));
    await waitFor(() => expect(mocks.publishPostAction).toHaveBeenCalledWith("f1", "publish", undefined));
  });

  it("admin sees the Require approval switch", async () => {
    mocks.perm = { isAdmin: true, user: { _id: "me" } };
    mocks.getPublishMeta.mockResolvedValue(meta({ can: { create: true, publish: true, approve: true, reply: true } }));
    mocks.updatePublishSettings.mockResolvedValue({ requireApproval: true });
    renderPage(<SocialPublishing />);
    fireEvent.click(await screen.findByRole("switch", { name: /Require approval/ }));
    await waitFor(() => expect(mocks.updatePublishSettings).toHaveBeenCalledWith({ requireApproval: true }));
  });
});

describe("Comments inbox", () => {
  const comment = {
    _id: "c1", platform: "facebook", text: "Price?", commenter: { name: "Mina" }, replyStatus: "unanswered",
    commentCreatedAt: "2026-12-26T10:00:00Z", externalPostId: "p", replies: [
      { _id: "r0", text: "Old answer", commenter: { name: "Fuerte FB" }, commentCreatedAt: "2026-12-26T10:05:00Z", repliedFromCrmByName: "Asha K" },
    ],
  };

  it("Unanswered tab asks the server for unanswered top-level comments; reply is sent", async () => {
    mocks.getPublishMeta.mockResolvedValue(meta());
    mocks.getComments.mockResolvedValue({ comments: [comment], unansweredCount: 4, pagination: { page: 1, totalPages: 1, total: 1 } });
    mocks.replyToComment.mockResolvedValue({ reply: {} });
    renderPage(<SocialComments />);
    fireEvent.click(await screen.findByRole("button", { name: /Unanswered \(4\)/ }));
    await waitFor(() => expect(mocks.getComments).toHaveBeenLastCalledWith(expect.objectContaining({ replyStatus: "unanswered", topLevel: 1 })));
    expect(screen.getByText("Sent from CRM by Asha K")).toBeTruthy();
    fireEvent.click(await screen.findByRole("button", { name: /^Reply$/ }));
    fireEvent.change(screen.getByPlaceholderText(/Write a reply/), { target: { value: "₹500" } });
    fireEvent.click(screen.getByRole("button", { name: "Send" }));
    await waitFor(() => expect(mocks.replyToComment).toHaveBeenCalledWith("c1", "₹500"));
  });

  it("no Reply switch: no action buttons", async () => {
    mocks.getPublishMeta.mockResolvedValue(meta({ can: { create: false, publish: false, approve: false, reply: false } }));
    mocks.getComments.mockResolvedValue({ comments: [comment], unansweredCount: 1, pagination: { page: 1, totalPages: 1, total: 1 } });
    renderPage(<SocialComments />);
    await screen.findByText("Price?");
    expect(screen.queryByRole("button", { name: /^Reply$/ })).toBeNull();
  });
});
