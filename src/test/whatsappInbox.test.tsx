/** WhatsApp > Inbox: search, unread, reply box, chats kept apart, messages that never left. The API is mocked. */
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import React from "react";

const api = vi.hoisted(() => ({ getConversations: vi.fn(), getConversationMessages: vi.fn(), getWindowStatus: vi.fn(), getUnreadCount: vi.fn(), replyToConversation: vi.fn(), sendTemplateToConversation: vi.fn() }));
vi.mock("@/api/services/whatsappInbox.service", () => ({ whatsappInboxService: api }));
vi.mock("@/api/services/whatsappCampaign.service", () => ({ whatsappCampaignService: { getTemplates: vi.fn(async () => ({ data: [] })) } }));

import { WhatsAppChat } from "@/components/whatsapp/WhatsAppChat";

const now = new Date().toISOString();
const show = () => render(<QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><WhatsAppChat /></QueryClientProvider>);
const chat = (name: RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
  vi.clearAllMocks();
  api.getConversations.mockResolvedValue({ data: [
    { _id: "9800000001", senderName: "Asha", lastMessage: "Price?", lastDirection: "in", lastMessageAt: now, unreadCount: 2 },
    { _id: "9800000002", senderName: "", lastMessage: "", lastType: "image", lastDirection: "in", lastMessageAt: now, unreadCount: 0 },
  ] });
  api.getConversationMessages.mockImplementation(async (m: string) => ({ data: m === "9800000001" ? [
    { _id: "1", direction: "in", message: "Price?", msg_type: "text", received_at: now },
    { _id: "2", direction: "out", message: "Ok one", msg_type: "text", wa_message_id: "wamid.1", delivery_status: "read", received_at: now },
    { _id: "3", direction: "out", message: "Lost one", msg_type: "text", wa_message_id: null, delivery_status: "sent", auto_replied: true, received_at: now },
  ] : [] }));
  api.getWindowStatus.mockResolvedValue({ withinWindow: true });
  api.replyToConversation.mockResolvedValue({});
});

describe("WhatsApp inbox", () => {
  it("finds people by name or by number typed any way, and filters unread", async () => {
    show();
    await screen.findByText("Asha");
    expect(screen.getByText("Photo")).toBeInTheDocument();
    const box = screen.getByLabelText("Search name or number");
    fireEvent.change(box, { target: { value: "ash" } });
    expect(screen.queryByText("98000 00002")).toBeNull();
    fireEvent.change(box, { target: { value: "+91 98000 00002" } });
    expect(screen.getByText("98000 00002")).toBeInTheDocument();
    expect(screen.queryByText("Asha")).toBeNull();
    fireEvent.change(box, { target: { value: "zzz" } });
    expect(screen.getByText("No chat matches.")).toBeInTheDocument();
    fireEvent.change(box, { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Unread" }));
    expect(screen.queryByText("98000 00002")).toBeNull();
  });

  it("shows what was read and what never left, and refreshes the badges on opening", async () => {
    show();
    await screen.findByText("Asha");
    fireEvent.click(chat(/Asha/));
    const list = within(await screen.findByTestId("wa-messages"));
    await list.findByText("Lost one");
    expect(list.getByLabelText("Read")).toBeInTheDocument();
    expect(list.getAllByText("Not sent")).toHaveLength(1);
    await waitFor(() => expect(api.getConversations.mock.calls.length).toBeGreaterThan(1));
  });

  it("Enter sends, Shift+Enter does not, and a draft never moves to another person", async () => {
    show();
    await screen.findByText("Asha");
    fireEvent.click(chat(/Asha/));
    const box = () => screen.findByLabelText("Message");
    fireEvent.change(await box(), { target: { value: "For Asha" } });
    fireEvent.keyDown(await box(), { key: "Enter", shiftKey: true });
    expect(api.replyToConversation).not.toHaveBeenCalled();
    fireEvent.click(chat(/98000 00002/));
    expect(await box()).toHaveValue("");
    fireEvent.change(await box(), { target: { value: "Hello" } });
    fireEvent.keyDown(await box(), { key: "Enter" });
    await waitFor(() => expect(api.replyToConversation).toHaveBeenCalledWith("9800000002", { text: "Hello" }));
    await waitFor(async () => expect(await box()).toHaveValue(""));
  });

  it("after 24 hours offers a template instead of the box", async () => {
    api.getWindowStatus.mockResolvedValue({ withinWindow: false });
    show();
    await screen.findByText("Asha");
    fireEvent.click(chat(/Asha/));
    expect(await screen.findByRole("button", { name: "Send template" })).toBeInTheDocument();
    expect(screen.queryByLabelText("Message")).toBeNull();
  });
});
