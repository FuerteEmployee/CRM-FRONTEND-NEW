import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor, fireEvent } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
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

vi.mock("recharts", () => ({
  ResponsiveContainer: ({ children }: any) => <div>{children}</div>,
  AreaChart: ({ children }: any) => <div data-testid="area-chart">{children}</div>,
  BarChart: ({ children }: any) => <div data-testid="bar-chart">{children}</div>,
  Area: () => null,
  Bar: () => null,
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
  });
});
