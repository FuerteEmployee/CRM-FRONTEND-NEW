import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const mocks = vi.hoisted(() => ({
  getOverview: vi.fn(),
  getAccounts: vi.fn(),
  getAccountsStatus: vi.fn(),
  startConnect: vi.fn(),
  disconnectAccount: vi.fn(),
  getPosts: vi.fn(),
  getPostById: vi.fn(),
  getComments: vi.fn(),
  getAnalytics: vi.fn(),
  getActivities: vi.fn(),
  getSyncStatus: vi.fn(),
  triggerManualSync: vi.fn(),
  toast: vi.fn(),
  isAdmin: vi.fn(() => true),
}));

vi.mock("@/api/services/social.service", () => ({
  socialService: {
    getOverview: mocks.getOverview,
    getAccounts: mocks.getAccounts,
    getAccountsStatus: mocks.getAccountsStatus,
    startConnect: mocks.startConnect,
    disconnectAccount: mocks.disconnectAccount,
    getPosts: mocks.getPosts,
    getPostById: mocks.getPostById,
    getComments: mocks.getComments,
    getAnalytics: mocks.getAnalytics,
    getActivities: mocks.getActivities,
    getSyncStatus: mocks.getSyncStatus,
    triggerManualSync: mocks.triggerManualSync,
  },
}));

vi.mock("@/components/layout/DashboardLayout", () => ({
  DashboardLayout: ({ children }: { children: React.ReactNode }) => <div data-testid="layout">{children}</div>,
}));

vi.mock("@/hooks/use-toast", () => ({
  useToast: () => ({ toast: mocks.toast }),
}));

vi.mock("@/hooks/usePermissions", () => ({
  usePermissions: () => ({
    isAdmin: mocks.isAdmin(),
    user: {},
    can: () => mocks.isAdmin(),
  }),
}));

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  AreaChart: ({ children }: any) => <svg data-testid="area-chart">{children}</svg>,
  BarChart: ({ children }: any) => <svg data-testid="bar-chart">{children}</svg>,
  Area: () => null,
  Bar: () => null,
  Cell: () => null,
  XAxis: () => null,
  YAxis: () => null,
  CartesianGrid: () => null,
  Tooltip: () => null,
  Legend: () => null,
}));

import SocialOverview from "@/pages/social/SocialOverview";
import SocialAccounts from "@/pages/social/SocialAccounts";
import SocialPosts from "@/pages/social/SocialPosts";
import SocialComments from "@/pages/social/SocialComments";
import SocialAnalytics from "@/pages/social/SocialAnalytics";
import SocialSyncManagement from "@/pages/social/SocialSyncManagement";
import { PlatformLogo } from "@/components/social/PlatformLogo";

const wrap = (ui: React.ReactElement, initialPath = "/admin/social/overview") => {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
};

describe("Social Media Monitoring UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("SocialOverview distinguishes unavailable (N/A) metrics from real 0", async () => {
    mocks.getOverview.mockResolvedValue({
      totals: {
        totalAccounts: 1,
        connectedAccounts: 1,
        totalPosts: 3,
        totalComments: 4,
        totalViews: null,
        totalLikes: 0,
        totalReach: 250,
        totalImpressions: null,
        failedSyncCount: 1,
        lastSyncedAt: "2026-12-12T10:00:00.000Z",
      },
      accounts: [{ _id: "a1", platform: "facebook", accountName: "CRM Page", connectionStatus: "connected" }],
      recentActivities: [{ _id: "act1", description: "Synced Facebook Page", employeeName: "System", platform: "facebook", timestamp: "2026-12-12T10:00:00.000Z" }],
    });

    wrap(<SocialOverview />);
    expect(await screen.findByText("CRM Page")).toBeInTheDocument();
    expect(screen.getAllByText("N/A").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("250")).toBeInTheDocument();
    // Every stat card is a button that opens its detail page.
    for (const name of ["Connected Accounts", "Posts Collected", "Comments Collected", "Total Views", "Failed Syncs"]) {
      expect(screen.getByRole("button", { name: `${name}: view details` })).toBeInTheDocument();
    }
  });

  it("SocialAccounts displays missing env notice, masks tokens, and allows disconnect", async () => {
    mocks.getAccounts.mockResolvedValue({
      accounts: [
        {
          _id: "a1",
          platform: "youtube",
          accountId: "UC123",
          accountName: "Fuerte YT",
          connectionStatus: "expired",
          tokenHint: "ya29••••••••1234",
          statusMessage: "Token expired",
        },
      ],
    });
    mocks.getAccountsStatus.mockResolvedValue({
      platforms: [
        { platform: "facebook", configured: true, missingConfig: [] },
        { platform: "instagram", configured: true, missingConfig: [] },
        { platform: "linkedin", configured: false, missingConfig: ["LINKEDIN_CLIENT_ID"] },
        { platform: "youtube", configured: true, missingConfig: [] },
      ],
    });
    mocks.disconnectAccount.mockResolvedValue({ message: "Social account disconnected" });

    wrap(<SocialAccounts />, "/admin/social/accounts");
    expect(await screen.findByText("Fuerte YT")).toBeInTheDocument();
    expect(screen.getByText(/Missing server env: LINKEDIN_CLIENT_ID/)).toBeInTheDocument();
    expect(screen.getByText("Reconnect")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Disconnect"));
    await waitFor(() => expect(mocks.disconnectAccount).toHaveBeenCalledWith("a1"));
  });

  it("SocialPosts & SocialComments are strictly read-only monitoring views", async () => {
    mocks.getAccounts.mockResolvedValue({ accounts: [] });
    mocks.getPosts.mockResolvedValue({
      posts: [
        {
          _id: "p1",
          platform: "instagram",
          accountName: "@brand",
          externalPostId: "ig-99",
          caption: "New interior design showcase",
          publishedAt: "2026-12-11T12:00:00.000Z",
          metrics: { likes: 42, comments: 2, views: null, reach: 300, impressions: 410 },
          permalink: "https://instagram.com/p/ig-99",
        },
      ],
      pagination: { page: 1, totalPages: 1, total: 1 },
    });
    mocks.getPostById.mockResolvedValue({
      post: { _id: "p1", platform: "instagram", accountName: "@brand", authorName: "Unknown / External", caption: "New interior design showcase" },
      comments: [],
    });

    wrap(<SocialPosts />, "/admin/social/posts");
    expect(await screen.findByText("New interior design showcase")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Publish|Schedule|Delete/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByText("Details"));
    expect(await screen.findByText(/Publisher: Unknown \/ External/)).toBeInTheDocument();

    mocks.getComments.mockResolvedValue({
      comments: [
        {
          _id: "c1",
          platform: "youtube",
          externalCommentId: "yc-1",
          externalPostId: "vid-1",
          text: "Loved this video",
          commenter: { name: "Viewer A" },
          commentCreatedAt: "2026-12-12T08:00:00.000Z",
          replies: [{ _id: "r1", text: "Reply text", commenter: { name: "Creator" }, commentCreatedAt: "2026-12-12T08:05:00.000Z" }],
        },
      ],
      lastSyncedAt: "2026-12-12T09:00:00.000Z",
      pagination: { page: 1, totalPages: 1, total: 1 },
    });

    wrap(<SocialComments />, "/admin/social/comments");
    expect(await screen.findByText("Loved this video")).toBeInTheDocument();
    expect(screen.getByText("Reply text")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Reply|Delete/i })).not.toBeInTheDocument();
  });

  it("SocialAnalytics & SocialSyncManagement render metrics and trigger manual sync", async () => {
    mocks.getAnalytics.mockResolvedValue({
      period: "daily",
      summary: { totalEngagement: 15, views: 500, likes: 10, comments: 5, shares: null, reach: 400, impressions: null },
      platformPerformance: [
        { platform: "facebook", postsCount: 2, views: null, likes: 10, comments: 5, shares: null, reach: 400, impressions: null, sources: ["facebook_graph_api"], lastUpdatedAt: "2026-12-12T10:00:00.000Z" },
      ],
      trends: [{ period: "2026-12-12", likes: 10, comments: 5, shares: null }],
    });

    wrap(<SocialAnalytics />, "/admin/social/analytics");
    expect(await screen.findByText("facebook_graph_api")).toBeInTheDocument();

    mocks.getSyncStatus.mockResolvedValue({
      accounts: [{ _id: "a1", platform: "facebook", accountName: "CRM Page", connectionStatus: "connected", lastSyncedAt: "2026-12-12T10:00:00.000Z" }],
      logs: [{ _id: "l1", platform: "facebook", accountName: "CRM Page", syncType: "full", trigger: "manual", status: "failed", recordsFetched: 0, recordsUpserted: 0, errorMessage: "Rate limit hit", startedAt: "2026-12-12T10:00:00.000Z" }],
      pagination: { page: 1, totalPages: 1, total: 1 },
    });
    mocks.triggerManualSync.mockResolvedValue({ message: "Manual sync completed", results: [] });

    wrap(<SocialSyncManagement />, "/admin/social/sync");
    expect(await screen.findByText("Rate limit hit")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Run Manual Sync"));
    await waitFor(() => expect(mocks.triggerManualSync).toHaveBeenCalled());

    // Platform tab: only that platform's accounts, and the button syncs that platform.
    fireEvent.click(screen.getByRole("tab", { name: /Instagram/ }));
    expect(await screen.findByText(/No connected Instagram accounts/)).toBeInTheDocument();
    fireEvent.click(screen.getByText("Sync Instagram"));
    await waitFor(() => expect(mocks.triggerManualSync).toHaveBeenLastCalledWith(expect.objectContaining({ platform: "instagram" })));
  });
});

describe("Social Media brand logos & polish", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.isAdmin.mockReturnValue(true);
  });

  it("PlatformLogo renders an accessible coloured logo for every platform, with a Globe fallback", () => {
    render(
      <div>
        <PlatformLogo platform="facebook" />
        <PlatformLogo platform="instagram" />
        <PlatformLogo platform="linkedin" />
        <PlatformLogo platform="youtube" />
        <PlatformLogo platform="tiktok" />
      </div>
    );
    const fb = screen.getByRole("img", { name: "Facebook" });
    expect(fb.tagName.toLowerCase()).toBe("svg");
    expect(fb.querySelector(":scope > circle")?.getAttribute("fill")).toBe("#1877F2");
    expect(screen.getByRole("img", { name: "Instagram" }).querySelector("radialGradient")).not.toBeNull();
    expect(screen.getByRole("img", { name: "LinkedIn" }).querySelector("rect")?.getAttribute("fill")).toBe("#0A66C2");
    expect(screen.getByRole("img", { name: "YouTube" }).querySelector("rect")?.getAttribute("fill")).toBe("#FF0000");
    expect(screen.getByRole("img", { name: "Tiktok" })).toBeInTheDocument();
  });

  it("decorative PlatformLogo is hidden from screen readers (used next to written names)", () => {
    const { container } = render(<PlatformLogo platform="youtube" decorative />);
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
  });

  it("account with a profile picture shows the image with the platform logo overlaid", async () => {
    mocks.getAccounts.mockResolvedValue({
      accounts: [
        {
          _id: "a1",
          platform: "instagram",
          accountId: "17841",
          accountName: "@brand",
          profileImage: "https://cdn.example.com/brand.jpg",
          connectionStatus: "connected",
        },
      ],
    });
    mocks.getAccountsStatus.mockResolvedValue({ platforms: [] });

    wrap(<SocialAccounts />, "/admin/social/accounts");
    const img = await screen.findByAltText("@brand profile picture");
    expect(img).toHaveAttribute("src", "https://cdn.example.com/brand.jpg");
    const avatar = img.closest("[data-testid='social-account-avatar']") as HTMLElement;
    expect(within(avatar).getByRole("img", { name: "Instagram" })).toBeInTheDocument();
  });

  it("broken or missing profile picture falls back to the platform logo", async () => {
    mocks.getAccounts.mockResolvedValue({
      accounts: [
        { _id: "a1", platform: "facebook", accountId: "p1", accountName: "CRM Page", profileImage: "https://broken.example/x.jpg", connectionStatus: "connected" },
        { _id: "a2", platform: "linkedin", accountId: "o1", accountName: "Fuerte Org", profileImage: "", connectionStatus: "connected" },
      ],
    });
    mocks.getAccountsStatus.mockResolvedValue({ platforms: [] });

    wrap(<SocialAccounts />, "/admin/social/accounts");
    const img = await screen.findByAltText("CRM Page profile picture");
    fireEvent.error(img);
    await waitFor(() => expect(screen.queryByAltText("CRM Page profile picture")).not.toBeInTheDocument());

    const avatars = screen.getAllByTestId("social-account-avatar");
    expect(within(avatars[0]).getByRole("img", { name: "Facebook" })).toBeInTheDocument();
    expect(within(avatars[1]).getByRole("img", { name: "LinkedIn" })).toBeInTheDocument();
    expect(within(avatars[1]).queryByRole("img", { name: /profile picture/ })).not.toBeInTheDocument();
  });

  it("empty Accounts page shows 'No accounts connected yet' with a connect button per platform", async () => {
    mocks.getAccounts.mockResolvedValue({ accounts: [] });
    mocks.getAccountsStatus.mockResolvedValue({ platforms: [] });
    mocks.startConnect.mockResolvedValue({});

    wrap(<SocialAccounts />, "/admin/social/accounts");
    const empty = await screen.findByTestId("social-empty-state");
    expect(within(empty).getByText("No accounts connected yet")).toBeInTheDocument();
    for (const label of ["Facebook", "Instagram", "LinkedIn", "YouTube"]) {
      expect(within(empty).getByRole("button", { name: `Connect ${label}` })).toBeInTheDocument();
    }
    fireEvent.click(within(empty).getByRole("button", { name: "Connect YouTube" }));
    await waitFor(() => expect(mocks.startConnect).toHaveBeenCalledWith("youtube"));
  });

  it("empty Posts page explains how to get data, and hides the connect link for non-admins", async () => {
    mocks.getAccounts.mockResolvedValue({ accounts: [] });
    mocks.getPosts.mockResolvedValue({ posts: [], pagination: { page: 1, totalPages: 1, total: 0 } });

    const { unmount } = wrap(<Routes><Route path="/admin/social/posts" element={<SocialPosts />} /></Routes>, "/admin/social/posts");
    expect(await screen.findByText(/No posts synced yet/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Connect an account/ })).toHaveAttribute("href", "/admin/social/accounts");
    expect(screen.getByRole("link", { name: /Open Sync Management/ })).toHaveAttribute("href", "/admin/social/sync");
    unmount();

    mocks.isAdmin.mockReturnValue(false);
    wrap(<Routes><Route path="/admin/social/posts" element={<SocialPosts />} /></Routes>, "/admin/social/posts");
    expect(await screen.findByText(/No posts synced yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Connect an account/ })).not.toBeInTheDocument();
  });

  it("shows an error state with Retry that refetches", async () => {
    mocks.getOverview.mockRejectedValueOnce(new Error("Network down")).mockResolvedValueOnce({
      totals: { totalAccounts: 0, connectedAccounts: 0 },
      accounts: [],
      recentActivities: [],
    });

    wrap(<SocialOverview />);
    expect(await screen.findByText("Network down")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Retry/ }));
    expect(await screen.findByText("No social accounts connected yet.")).toBeInTheDocument();
    expect(mocks.getOverview).toHaveBeenCalledTimes(2);
  });

  it("platform badges, overview tiles and analytics cards carry the brand logo", async () => {
    mocks.getAnalytics.mockResolvedValue({
      period: "daily",
      summary: { totalEngagement: 1200, views: null, likes: 1000, comments: 150, shares: 50, reach: null, impressions: null },
      platformPerformance: [
        { platform: "facebook", postsCount: 2, engagement: 700, views: null, likes: 600, comments: 80, shares: 20, reach: null, impressions: null, sources: [] },
        { platform: "youtube", postsCount: 3, engagement: 500, views: 9000, likes: 400, comments: 70, shares: 30, reach: null, impressions: null, sources: [] },
      ],
      trends: [],
    });

    wrap(<SocialAnalytics />, "/admin/social/analytics");
    const fbCard = await screen.findByTestId("analytics-platform-facebook");
    expect(within(fbCard).getByRole("img", { name: "Facebook" })).toBeInTheDocument();
    expect(within(screen.getByTestId("analytics-platform-youtube")).getByText("9,000")).toBeInTheDocument();
    expect(screen.getByText("1,200")).toBeInTheDocument();
    const legend = screen.getByTestId("platform-legend");
    expect(legend.querySelector("[data-platform='youtube']")).not.toBeNull();
  });
});
