/** WhatsApp > Sent Messages: in plain words, what was sent and which reminder it was. */
import { it, expect, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const api = vi.hoisted(() => ({ getLogs: vi.fn() }));
vi.mock("@/api/services/whatsappCampaign.service", () => ({ whatsappCampaignService: api }));
import { WhatsAppLogs } from "@/components/whatsapp/WhatsAppLogs";

it("names the message and numbers cart reminders", async () => {
  const log = (mobile: string, more = {}) => ({ _id: mobile, mobile, template_id: "t", status: "Delivered", sent_at: "2026-12-29T05:35:43Z", ...more });
  api.getLogs.mockResolvedValue({ total: 5, data: [
    log("1", { auto_trigger: "cart_reminder", reminder_day: 3, reminder_no: 2 }), log("2", { auto_trigger: "cart_reminder" }), log("3", { auto_trigger: "cart_reminder", reminder_no: 7 }), log("4", { auto_trigger: "shipped" }), log("5"), log("6", { is_test: true }),
  ] });
  render(<QueryClientProvider client={new QueryClient()}><WhatsAppLogs /></QueryClientProvider>);
  await screen.findByText("Day 3 · Second message");
  const row = (mobile: string) => screen.getByRole("cell", { name: mobile }).closest("tr")!.textContent;
  expect(row("1")).toContain("Cart reminder");
  expect(row("2")).toContain("Day 1 · First message");
  expect(row("3")).toContain("Message 7");
  expect(row("4")).toContain("Order shipped");
  expect(row("5")).toContain("Campaign");
  expect(row("6")).toContain("Test message");
  expect(row("4")).not.toContain("message");
});
