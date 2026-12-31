import { Fragment, useState, useEffect, useRef } from "react";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Send,
  Search,
  Paperclip,
  Smile,
  Phone,
  Video,
  MoreVertical,
  Loader2,
  Trash2,
  Check,
  CheckCheck,
  Plus,
  Users as UsersIcon,
  UserPlus,
  X,
  FileText,
  UserRound,
  FolderOpen,
  Eraser,
  Mail,
  ShieldCheck,
  ArrowLeft,
  AlertCircle,
  RotateCw,
  Mic,
  MicOff,
  ClipboardList,
  Upload,
  Copy,
  Forward,
  Pin,
  Star,
  StarOff,
} from "lucide-react";
import {
  ReplyQuote,
  ReplyBar,
  ReactionChips,
  ReactionPicker,
  attachmentSummary,
  deletedText,
  DELETED_PLACEHOLDER,
  type ChatPerson,
  type ChatReplyTo,
  type ChatReaction,
} from "@/components/chat/MessageExtras";
import { dayKey, dayLabel } from "@/components/chat/chatDates";
import { MessageMenu, LongPressDiv } from "@/components/chat/MessageMenu";
import { ForwardDialog, type ForwardTarget } from "@/components/chat/ForwardDialog";
import { PinnedBar, StarredMessagesDialog } from "@/components/chat/ChatPins";
import { useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useDictation } from "@/lib/dictation";
import { LinkifiedText } from "@/components/chat/LinkifiedText";
import { ChatTaskDialog, type ChatTaskSource } from "@/components/chat/ChatTaskDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { ChatAttachments, formatFileSize, type ChatAttachment } from "@/components/chat/ChatAttachments";
import { SharedFilesDialog } from "@/components/chat/SharedFilesDialog";
import { Skeleton } from "@/components/ui/skeleton";
import { chatService } from "@/api/services/chat.service";
import { usePermissionContext } from "@/context/PermissionContext";
import { format } from "date-fns";
import type { Socket } from "socket.io-client";
import { createAppSocket } from "@/lib/appSocket";
import EmojiPicker from "emoji-picker-react";
import { useNotificationContext } from "@/context/NotificationContext";
import { useCall } from "@/context/CallContext";
import { tr } from "@/lib/i18nText";

interface ChatContact {
  _id: string;
  firstname: string;
  lastname: string;
  email: string;
  admin: boolean;
  lastMessage?: string;
  lastMessageTime?: string;
  unreadCount: number;
  isGroup?: boolean;
  groupAdmin?: string;
  participants?: string[];
  online?: boolean; // live: has the CRM open right now
  lastSeen?: string | null; // when their last CRM tab closed
}

type Presence = Record<string, { online: boolean; lastSeen?: string | null }>;

/** "Last seen today at 10:30 AM" / "Last seen 12 Nov at 6:05 PM". */
const lastSeenText = (lastSeen?: string | null) => {
  if (!lastSeen) return "Offline";
  const d = new Date(lastSeen);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const time = format(d, "hh:mm a");
  if (d.toDateString() === today.toDateString()) return `Last seen today at ${time}`;
  if (d.toDateString() === yesterday.toDateString()) return `Last seen yesterday at ${time}`;
  return `Last seen ${format(d, "dd MMM")} at ${time}`;
};

interface ChatMessage {
  _id: string;
  sender: {
    _id: string;
    firstname: string;
    lastname: string;
  };
  receiver: string;
  message: string;
  attachments?: ChatAttachment[];
  kind?: "text" | "call" | "task"; // "call" = note the server writes when a call ends
  call?: { type: "voice" | "video"; status: string; durationSec?: number };
  task?: { taskId: string; name: string }; // kind "task": a task was made from a message
  // Deleted for everyone: a placeholder that says who deleted it.
  deleted?: { by?: ChatPerson | null; at?: string } | null;
  replyTo?: ChatReplyTo | null; // the quoted message
  reactions?: ChatReaction[];
  forwarded?: boolean; // sent with "Forward"
  pinned?: { by?: ChatPerson | null; at?: string } | null; // pinned for everyone in the chat
  starred?: boolean; // starred by me (private)

  createdAt: string;
  read?: boolean;
  conversationId?: string;
  isGroup?: boolean;
}

// How many files can be picked for one message (the server also applies
// Setup > Settings > Misc limits and the allowed file types).
const MAX_PENDING_FILES = 10;

// 🎤 voice typing languages (Chrome / Edge speech recognition).
const VOICE_LANGS = [
  { value: "en-IN", short: "EN", label: "English" },
  { value: "gu-IN", short: "ગુ", label: "ગુજરાતી (Gujarati)" },
  { value: "hi-IN", short: "हि", label: "हिन्दी (Hindi)" },
];
const VOICE_LANG_KEY = "chatVoiceLang";

/** A pasted screenshot arrives as "image.png": give it a readable, unique name. */
const namePastedFile = (f: File) => {
  if (!/^image\.(png|jpe?g|gif|webp)$/i.test(f.name)) return f;
  const ext = f.name.split(".").pop();
  return new File([f], `screenshot-${format(new Date(), "yyyyMMdd-HHmmss")}.${ext}`, { type: f.type });
};

/** True when something being dragged over the page contains files (not text). */
const isFileDrag = (e: React.DragEvent | DragEvent) => Array.from(e.dataTransfer?.types || []).includes("Files");

/** Contact-list preview for a message that may be only files. */
const messagePreview = (msg: ChatMessage) => {
  if (msg.deleted?.by) return DELETED_PLACEHOLDER;
  if (msg.message) return msg.message;
  const files = msg.attachments || [];
  if (files.length === 1) return `📎 ${files[0].name}`;
  return files.length ? `📎 ${files.length} files` : "";
};

const Chat = () => {
  const { user: currentUser, can, isAdmin } = usePermissionContext();
  const { setChatUnreadCount } = useNotificationContext();
  const [contacts, setContacts] = useState<ChatContact[]>([]);
  const [selectedContact, setSelectedContact] = useState<ChatContact | null>(
    null,
  );
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [message, setMessage] = useState("");
  const [searchContacts, setSearchContacts] = useState("");
  const [loading, setLoading] = useState(true);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(true);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [isCreateGroupOpen, setIsCreateGroupOpen] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [selectedParticipants, setSelectedParticipants] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState(""); // Create Group > search staff
  const [memberSearch, setMemberSearch] = useState(""); // Add Member > search staff
  const [isAddMemberOpen, setIsAddMemberOpen] = useState(false);
  const [isViewMembersOpen, setIsViewMembersOpen] = useState(false);
  const call = useCall();
  // Attachments (📎) and the chat's ⋮ menu
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [sending, setSending] = useState(false);
  const [chatSearchOpen, setChatSearchOpen] = useState(false);
  const [chatSearch, setChatSearch] = useState("");
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSharedFilesOpen, setIsSharedFilesOpen] = useState(false);
  const [isClearOpen, setIsClearOpen] = useState(false);
  // Asked before anything is deleted / left for good.
  const [deleteMsgId, setDeleteMsgId] = useState<string | null>(null);
  // Reply (quote): the message shown above the message box until sent / cancelled.
  const [replyingTo, setReplyingTo] = useState<ChatMessage | null>(null);
  // Clicking a quote briefly highlights the original.
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const [groupAction, setGroupAction] = useState<"delete" | "exit" | null>(null);
  // Last send failed: the text stays in the box and a "Failed — Retry" line shows.
  const [sendFailed, setSendFailed] = useState(false);
  const messageBoxRef = useRef<HTMLTextAreaElement>(null);
  // Live online status; the contact list (refreshed every 10 s) fills it too.
  const [presence, setPresence] = useState<Presence>({});
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const navigate = useNavigate();
  const routeBase = useLocation().pathname.startsWith("/staff") ? "/staff" : "/admin";
  const canCreateTask = isAdmin || can("Tasks", "Create");
  // Message → "Create Task"
  const [taskSource, setTaskSource] = useState<ChatTaskSource | null>(null);
  // Files dragged over the chat: shows the "Drop files here" layer.
  const [dragActive, setDragActive] = useState(false);
  const dragDepth = useRef(0);
  // Message menu (⌄ / long press / right-click): which message's menu is open.
  const [menuFor, setMenuFor] = useState<string | null>(null);
  // "Select": tick several messages, then Copy / Forward / Star / Delete them together.
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false);
  // Forward dialog: the ids being forwarded (null = closed).
  const [forwardIds, setForwardIds] = useState<string[] | null>(null);
  // Pinned messages of the open chat (newest pin first) and ⋮ > Starred messages.
  const [pins, setPins] = useState<ChatMessage[]>([]);
  const [isStarredOpen, setIsStarredOpen] = useState(false);

  // 🎤 voice typing: spoken text is added to the message box (never sent by itself).
  const [voiceLang, setVoiceLang] = useState(() => {
    const saved = typeof localStorage !== "undefined" ? localStorage.getItem(VOICE_LANG_KEY) : null;
    return VOICE_LANGS.some((l) => l.value === saved) ? (saved as string) : "en-IN";
  });
  const dictation = useDictation(
    (text) => setMessage((prev) => (prev && !/\s$/.test(prev) ? `${prev} ` : prev) + text),
    { lang: voiceLang },
  );
  const changeVoiceLang = (value: string) => {
    if (dictation.isRecording) dictation.stop(); // the new language is used from the next start
    setVoiceLang(value);
    try { localStorage.setItem(VOICE_LANG_KEY, value); } catch { /* private mode */ }
  };
  const currentVoiceLang = VOICE_LANGS.find((l) => l.value === voiceLang) || VOICE_LANGS[0];

  const scrollRef = useRef<HTMLDivElement>(null);
  const socketRef = useRef<Socket | null>(null);
  const selectedContactRef = useRef<ChatContact | null>(null);
  const messagesRef = useRef<ChatMessage[]>([]);
  messagesRef.current = messages;

  // A new chat starts clean: no files waiting to be sent, no search.
  useEffect(() => {
    setPendingFiles([]);
    setChatSearch("");
    setChatSearchOpen(false);
    setSendFailed(false);
    setReplyingTo(null);
    setMenuFor(null);
    setSelectMode(false);
    setSelectedIds([]);
    setPins([]);
  }, [selectedContact?._id]);

  // The message box grows with the text (Shift+Enter = new line), up to ~5 lines.
  useEffect(() => {
    const box = messageBoxRef.current;
    if (!box) return;
    box.style.height = "auto";
    box.style.height = `${Math.min(box.scrollHeight, 128)}px`;
  }, [message]);

  useEffect(() => {
    selectedContactRef.current = selectedContact;
    if (selectedContact) {
      sessionStorage.setItem("activeChatId", selectedContact._id);
    } else {
      sessionStorage.removeItem("activeChatId");
    }
    return () => sessionStorage.removeItem("activeChatId");
  }, [selectedContact]);

  // Pinned messages of the open chat (used on open, after pin changes and live events).
  const refreshPins = async () => {
    const open = selectedContactRef.current;
    if (!open) return;
    try {
      const list = await chatService.getPins(open._id, open.isGroup);
      if (selectedContactRef.current?._id === open._id) setPins(Array.isArray(list) ? list : []);
    } catch {
      /* the bar just stays as it was */
    }
  };

  // A pin change (my own answer or the live "messagePinned" event): update the bubbles' pin icons.
  type PinEvent = { messageId: string; pinned: boolean; pin?: ChatMessage["pinned"]; unpinnedId?: string; unpinnedIds?: string[] };
  const applyPinEvent = (ev: PinEvent) => {
    if (!ev?.messageId) return;
    const unpinned = ev.unpinnedIds || (ev.unpinnedId ? [ev.unpinnedId] : []);
    setMessages((prev) =>
      prev.map((m) => {
        if (m._id === ev.messageId) return { ...m, pinned: ev.pinned ? ev.pin || m.pinned || { at: new Date().toISOString() } : null };
        if (unpinned.includes(m._id)) return { ...m, pinned: null };
        return m;
      }),
    );
  };

  // Connect to WebSocket on mount
  useEffect(() => {
    // Logged-in connection; the server puts it in this user's own rooms.
    socketRef.current = createAppSocket();

    if (currentUser?._id) {
      socketRef.current.emit("join", currentUser._id); // kept for an older backend
    }

    // Who is online: the full list on connect, then live changes.
    socketRef.current.on("presence:state", ({ online }: { online: string[] }) => {
      setPresence((prev) => {
        const next: Presence = {};
        // Anyone not in the list is offline now (keep their last-seen time).
        Object.entries(prev).forEach(([id, p]) => (next[id] = { ...p, online: false }));
        (online || []).forEach((id) => (next[id] = { ...next[id], online: true }));
        return next;
      });
    });
    socketRef.current.on("presence:update", ({ userId, online, lastSeen }: { userId: string; online: boolean; lastSeen?: string }) => {
      setPresence((prev) => ({
        ...prev,
        [userId]: { online, lastSeen: online ? prev[userId]?.lastSeen : lastSeen || prev[userId]?.lastSeen },
      }));
    });

    socketRef.current.on("newMessage", (msg: ChatMessage) => {
      // Update contacts unread count / last message
      setContacts((prev) =>
        prev.map((c) => {
          const isMatch = msg.isGroup ? c._id === msg.conversationId : c._id === msg.sender._id;
          if (isMatch) {
            return {
                ...c,
                lastMessage: messagePreview(msg),
                unreadCount:
                  selectedContactRef.current?._id === c._id
                    ? c.unreadCount
                    : c.unreadCount + 1,
              };
          }
          return c;
        })
      );

      // Append message if looking at the correct contact
      const isLookingAtMatch = msg.isGroup ? selectedContactRef.current?._id === msg.conversationId : selectedContactRef.current?._id === msg.sender._id;
      
      if (isLookingAtMatch) {
        setMessages((prev) => {
          if (prev.some((m) => m._id === msg._id)) return prev;
          return [...prev, { ...msg, read: true }];
        });
        chatService.markAsRead(msg.isGroup ? msg.conversationId! : msg.sender._id, msg.isGroup).catch(console.error);
        setTimeout(() => {
          if (scrollRef.current) {
            scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }
        }, 50);
      }
    });

    socketRef.current.on("messagesRead", (readByUserId: string) => {
      if (selectedContactRef.current?._id === readByUserId) {
        setMessages((prev) => prev.map((m) => ({ ...m, read: m.sender._id === currentUser?._id ? true : m.read })));
      }
    });

    // "Delete for me" (only my tabs get this).
    socketRef.current.on("messageDeleted", (msgId: string) => {
      setMessages((prev) => prev.filter((m) => m._id !== msgId));
      setReplyingTo((r) => (r?._id === msgId ? null : r));
      setPins((prev) => prev.filter((p) => p._id !== msgId));
      setSelectedIds((prev) => prev.filter((id) => id !== msgId));
    });

    // "Delete for everyone": the bubble becomes the placeholder; quotes of it say so.
    socketRef.current.on("messageUpdated", (upd: ChatMessage) => {
      if (!upd?._id) return;
      const gone = !!upd.deleted?.by;
      setMessages((prev) =>
        prev.map((m) => {
          if (m._id === upd._id) return { ...m, ...upd, sender: m.sender || upd.sender };
          if (gone && m.replyTo?.messageId === upd._id) return { ...m, replyTo: { ...m.replyTo, deleted: true, content: "", attachments: "" } };
          return m;
        }),
      );
      if (gone) {
        setReplyingTo((r) => (r?._id === upd._id ? null : r));
        setPins((prev) => prev.filter((p) => p._id !== upd._id));
      }
    });

    socketRef.current.on("messageReactions", ({ messageId, reactions }: { messageId: string; reactions: ChatReaction[] }) => {
      setMessages((prev) => prev.map((m) => (m._id === messageId ? { ...m, reactions } : m)));
    });

    // Someone in a chat pinned / unpinned a message (also sent when a pinned message is deleted).
    socketRef.current.on("messagePinned", (ev: PinEvent) => {
      applyPinEvent(ev);
      refreshPins();
    });

    // Starred / unstarred in another of my tabs.
    socketRef.current.on("messageStarred", ({ messageId, starred }: { messageId: string; starred: boolean }) => {
      setMessages((prev) => prev.map((m) => (m._id === messageId ? { ...m, starred } : m)));
    });

    // Back online after the connection dropped (Wi-Fi change, laptop sleep):
    // re-join and fetch whatever arrived in the open chat while offline.
    // (On the very first connect no chat is open yet, so only the join happens.)
    socketRef.current.on("connect", () => {
      if (currentUser?._id) socketRef.current?.emit("join", currentUser._id); // kept for an older backend
      const open = selectedContactRef.current;
      const last = messagesRef.current[messagesRef.current.length - 1]?.createdAt;
      if (!open || !last) return;
      chatService
        .getHistory(open._id, undefined, last, open.isGroup)
        .then((missed: ChatMessage[]) => {
          if (!Array.isArray(missed) || missed.length === 0 || selectedContactRef.current?._id !== open._id) return;
          setMessages((prev) => {
            const seen = new Set(prev.map((m) => m._id));
            return [...prev, ...missed.filter((m) => !seen.has(m._id))];
          });
          if (missed.some((m) => m.sender?._id !== currentUser?._id)) {
            chatService.markAsRead(open._id, open.isGroup).catch(() => {});
          }
          setTimeout(() => {
            if (scrollRef.current) scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
          }, 50);
        })
        .catch(() => { /* the next reconnect or reopening the chat tries again */ });
    });

    return () => {
      socketRef.current?.disconnect();
    };
  }, [currentUser]);

  // Fetch contacts on mount — polls every 10 s so newly added staff appear automatically.
  useEffect(() => {
    const fetchContacts = async () => {
      try {
        const data = await chatService.getContacts();
        // Dedup by _id in case the backend somehow returns the same person twice.
        const seen = new Set<string>();
        const unique = (data || []).filter((c: ChatContact) => {
          if (seen.has(c._id)) return false;
          seen.add(c._id);
          return true;
        });
        setContacts(unique);
        // The server's own online list, so the dots stay right even if a live update was missed.
        setPresence((prev) => {
          const next = { ...prev };
          unique.forEach((c: ChatContact) => {
            if (!c.isGroup && typeof c.online === "boolean") next[c._id] = { online: c.online, lastSeen: c.lastSeen };
          });
          return next;
        });
      } catch (error) {
        console.error("Failed to fetch contacts:", error);
      } finally {
        setLoading(false);
      }
    };
    fetchContacts();
    const interval = setInterval(fetchContacts, 10000);
    return () => clearInterval(interval);
  }, []);

  // /chat?open=<staff id or group id> (a chat / call notification) opens that chat.
  // &reply=1 ("Reply" on a push notification) also puts the cursor in the message box.
  const [searchParams, setSearchParams] = useSearchParams();
  const openParam = searchParams.get("open");
  const replyParam = searchParams.get("reply") === "1";
  const [focusComposerFor, setFocusComposerFor] = useState<string | null>(null);
  useEffect(() => {
    if (!openParam || contacts.length === 0) return;
    const target = contacts.find((c) => c._id === openParam);
    if (target && selectedContactRef.current?._id !== target._id) setSelectedContact(target);
    if (target && replyParam) setFocusComposerFor(target._id);
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete("open");
        next.delete("reply");
        return next;
      },
      { replace: true },
    );
  }, [openParam, replyParam, contacts, setSearchParams]);

  // The message box is there once that chat is open.
  useEffect(() => {
    if (!focusComposerFor || selectedContact?._id !== focusComposerFor) return;
    const t = setTimeout(() => {
      messageBoxRef.current?.focus();
      setFocusComposerFor(null);
    }, 50);
    return () => clearTimeout(t);
  }, [focusComposerFor, selectedContact?._id, loadingHistory]);

  const scrollToBottom = () => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  };

  // Fetch history when contact is selected
  useEffect(() => {
    if (!selectedContact) return;

    let isMounted = true;

    const fetchHistory = async () => {
      try {
        setLoadingHistory(true);
        const data = await chatService.getHistory(selectedContact._id, undefined, undefined, selectedContact.isGroup);
        if (isMounted) {
          setMessages(data || []);
          setHasMore(data.length === 50); // Initial limit is 50
          setTimeout(scrollToBottom, 50); // Scroll to bottom on initial load

          if (selectedContact.unreadCount > 0) {
            setChatUnreadCount(prev => Math.max(0, prev - selectedContact.unreadCount));
            setContacts(prev => prev.map(c => c._id === selectedContact._id ? { ...c, unreadCount: 0 } : c));
          }
        }
      } catch (error) {
        console.error("Failed to fetch history:", error);
      } finally {
        if (isMounted) setLoadingHistory(false);
      }
    };

    fetchHistory();
  }, [selectedContact]);

  // The pinned bar of the chat being opened.
  useEffect(() => {
    if (!selectedContact?._id) return;
    refreshPins();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact?._id]);

  const loadMore = async () => {
    if (!selectedContact || loadingMore || !hasMore) return;
    try {
      setLoadingMore(true);
      const before = messages[0]?.createdAt;
      const data = await chatService.getHistory(selectedContact._id, before, undefined, selectedContact.isGroup);

      if (data && data.length > 0) {
        const scrollNode = scrollRef.current;
        const previousScrollHeight = scrollNode?.scrollHeight || 0;
        const previousScrollTop = scrollNode?.scrollTop || 0;

        setMessages((prev) => [...data, ...prev]);
        if (data.length < 50) setHasMore(false);

        // Restore scroll position without jumping
        setTimeout(() => {
          if (scrollRef.current) {
            const newScrollHeight = scrollRef.current.scrollHeight;
            scrollRef.current.scrollTop =
              newScrollHeight - previousScrollHeight + previousScrollTop;
          }
        }, 0);
      } else {
        setHasMore(false);
      }
    } catch (error) {
      console.error("Failed to load more:", error);
    } finally {
      setLoadingMore(false);
    }
  };

  // The list shows only chats you have (people you talked with, your groups, and
  // the chat open now). Searching also finds every other colleague, listed
  // under "Other staff", so a new chat can be started from the search box.
  const contactTerm = searchContacts.trim().toLowerCase();
  const matchesSearch = (c: ChatContact) =>
    `${c.firstname} ${c.lastname}`.toLowerCase().includes(contactTerm) || (c.email || "").toLowerCase().includes(contactTerm);
  const hasChat = (c: ChatContact) =>
    !!c.isGroup || !!c.lastMessageTime || !!c.lastMessage || c.unreadCount > 0 || c._id === selectedContact?._id;
  const filteredContacts = contacts.filter((c) => hasChat(c) && (!contactTerm || matchesSearch(c)));
  const otherStaffMatches = contactTerm ? contacts.filter((c) => !hasChat(c) && matchesSearch(c)) : [];
  const contactRows: (ChatContact | "other-header")[] = [
    ...filteredContacts,
    ...(otherStaffMatches.length ? (["other-header"] as const) : []),
    ...otherStaffMatches,
  ];

  // Create Group: staff (not groups, not me) matching the search by name or e-mail.
  const groupTerm = groupSearch.trim().toLowerCase();
  const groupCandidates = contacts.filter(
    (c) =>
      !c.isGroup &&
      c._id !== currentUser?._id &&
      (!groupTerm ||
        `${c.firstname} ${c.lastname}`.toLowerCase().includes(groupTerm) ||
        (c.email || "").toLowerCase().includes(groupTerm)),
  );

  // Add Member: staff not yet in the open group, then those matching the search.
  const addableMembers = contacts.filter(
    (c) => !c.isGroup && c._id !== currentUser?._id && !selectedContact?.participants?.includes(c._id),
  );
  const memberTerm = memberSearch.trim().toLowerCase();
  const memberMatches = memberTerm
    ? addableMembers.filter(
        (c) =>
          `${c.firstname} ${c.lastname}`.toLowerCase().includes(memberTerm) ||
          (c.email || "").toLowerCase().includes(memberTerm),
      )
    : addableMembers;

  const showError = (error: unknown) =>
    toast({
      title: tr("Something went wrong"),
      description: error instanceof Error ? error.message : "Please try again.",
      variant: "destructive",
    });

  const addPendingFiles = (list: FileList | File[] | null) => {
    if (!list?.length) return;
    const picked = Array.from(list);
    setPendingFiles((prev) => {
      const next = [...prev, ...picked];
      if (next.length > MAX_PENDING_FILES) {
        toast({ title: `You can send up to ${MAX_PENDING_FILES} files at once`, variant: "destructive" });
      }
      return next.slice(0, MAX_PENDING_FILES);
    });
  };

  // Ctrl+V of a screenshot / copied file in the message box attaches it.
  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const files = Array.from(e.clipboardData?.files || []);
    if (!files.length) return; // plain text: normal paste
    e.preventDefault();
    addPendingFiles(files.map(namePastedFile));
  };

  // Drag files anywhere on the chat (search box, messages, message box) to attach them.
  const handleDragEnter = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth.current += 1;
    setDragActive(true);
  };
  const handleDragOver = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault(); // allows the drop (and stops a search box taking the file)
    e.dataTransfer.dropEffect = selectedContact ? "copy" : "none";
  };
  const handleDragLeave = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    dragDepth.current = Math.max(0, dragDepth.current - 1);
    if (dragDepth.current === 0) setDragActive(false);
  };
  const handleDrop = (e: React.DragEvent) => {
    if (!isFileDrag(e)) return;
    e.preventDefault();
    dragDepth.current = 0;
    setDragActive(false);
    if (!selectedContact) {
      toast({ title: tr("Open a chat first"), description: tr("Choose who to send the files to, then drop them again.") });
      return;
    }
    addPendingFiles(e.dataTransfer.files);
    messageBoxRef.current?.focus();
  };

  // A file dropped just outside the chat must not open in the browser tab
  // (that would leave the CRM and lose what was typed).
  useEffect(() => {
    const stop = (e: DragEvent) => {
      if (isFileDrag(e)) e.preventDefault();
    };
    window.addEventListener("dragover", stop);
    window.addEventListener("drop", stop);
    return () => {
      window.removeEventListener("dragover", stop);
      window.removeEventListener("drop", stop);
    };
  }, []);

  // Voice typing stops when another chat is opened.
  useEffect(() => {
    if (dictation.isRecording) dictation.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedContact?._id]);

  // "Create Task" saved: show the "📋 Task created" note at once (the other person gets it live).
  const handleTaskCreated = (_task: { _id: string; name: string }, note: any | null) => {
    if (!note || !selectedContact) return;
    const withSender: ChatMessage = {
      ...note,
      sender: { _id: currentUser?._id || "", firstname: currentUser?.firstname || "", lastname: currentUser?.lastname || "" },
    };
    setMessages((prev) => (prev.some((m) => m._id === note._id) ? prev : [...prev, withSender]));
    setContacts((prev) => prev.map((c) => (c._id === selectedContact._id ? { ...c, lastMessage: note.message, lastMessageTime: note.createdAt } : c)));
    setTimeout(scrollToBottom, 50);
  };
  const openTask = (taskId: string) => navigate(`${routeBase}/tasks?taskId=${taskId}`);

  const handleSend = async () => {
    if (!selectedContact || sending) return;
    if (dictation.isRecording) dictation.stop();
    const text = message.trim();
    const files = pendingFiles;
    if (!text && files.length === 0) return;

    setSendFailed(false);
    const quoteId = replyingTo?._id;
    if (files.length > 0) {
      // Files (with the typed text as caption) go in one message.
      setSending(true);
      try {
        const sentMsg = quoteId
          ? await chatService.sendFiles(selectedContact._id, files, text, selectedContact.isGroup, quoteId)
          : await chatService.sendFiles(selectedContact._id, files, text, selectedContact.isGroup);
        setPendingFiles([]);
        setMessage("");
        setReplyingTo(null);
        setMessages((prev) => [
          ...prev,
          {
            ...sentMsg,
            sender: {
              _id: currentUser?._id || "",
              firstname: currentUser?.firstname || "",
              lastname: currentUser?.lastname || "",
            },
          },
        ]);
        setContacts((prev) => prev.map((c) => (c._id === selectedContact._id ? { ...c, lastMessage: messagePreview(sentMsg), lastMessageTime: sentMsg.createdAt } : c)));
        setTimeout(scrollToBottom, 50);
      } catch (error) {
        showError(error); // files stay in the list so the user can retry or remove one
        setSendFailed(true);
      } finally {
        setSending(false);
      }
      return;
    }

    const msgToSend = message;
    setMessage(""); // clear optimistic
    try {
      const sentMsg = quoteId
        ? await chatService.sendMessage(selectedContact._id, msgToSend, selectedContact.isGroup, quoteId)
        : await chatService.sendMessage(selectedContact._id, msgToSend, selectedContact.isGroup);
      setReplyingTo(null);
      setMessages((prev) => [
        ...prev,
        {
          ...sentMsg,
          sender: {
            _id: currentUser?._id || "",
            firstname: currentUser?.firstname || "",
            lastname: currentUser?.lastname || "",
          },
        },
      ]);
      setTimeout(scrollToBottom, 50); // User sent message, scroll all the way down
    } catch (error) {
      console.error("Failed to send message:", error);
      setMessage(msgToSend); // the text comes back so nothing is lost
      setSendFailed(true);
    }
  };

  // "Delete for everyone": the sender, or a group's admin (not a placeholder twice).
  const canDeleteForEveryone = (m: ChatMessage) =>
    !m.deleted?.by &&
    (m.sender._id === currentUser?._id || (!!selectedContact?.isGroup && selectedContact.groupAdmin === currentUser?._id));

  // Runs only after "Delete this message?" is answered with "for me" / "for everyone".
  const handleDeleteMessage = async (msgId: string, mode: "me" | "everyone") => {
    try {
      await deleteOne(msgId, mode);
    } catch (error) {
      showError(error);
    } finally {
      setDeleteMsgId(null);
    }
  };

  // One delete (API + what the chat shows). Used by the dialog and by "Select" > Delete.
  const deleteOne = async (msgId: string, mode: "me" | "everyone") => {
    const res = await chatService.deleteMessage(msgId, mode);
    if (mode === "me") {
      setMessages((prev) => prev.filter((m) => m._id !== msgId));
    } else {
      const tomb = res?.tombstone;
      const by = tomb?.deleted?.by || { _id: currentUser?._id || "", firstname: currentUser?.firstname, lastname: currentUser?.lastname };
      setMessages((prev) =>
        prev.map((m) => {
          if (m._id === msgId) return { ...m, message: "", attachments: [], reactions: [], replyTo: null, forwarded: false, pinned: null, starred: false, deleted: { by, at: tomb?.deleted?.at } };
          if (m.replyTo?.messageId === msgId) return { ...m, replyTo: { ...m.replyTo, deleted: true, content: "", attachments: "" } };
          return m;
        }),
      );
    }
    setPins((prev) => prev.filter((p) => p._id !== msgId));
    setReplyingTo((r) => (r?._id === msgId ? null : r));
  };

  // ---- Message menu: Pin / Star / Forward / Select ----

  const handlePin = async (m: { _id: string }, pin: boolean) => {
    try {
      const res = await chatService.pinMessage(m._id, pin);
      applyPinEvent({ ...res, messageId: m._id, pinned: pin });
      if (Array.isArray(res?.pins)) setPins(res.pins);
      else refreshPins();
      if (pin && res?.unpinnedId) toast({ title: tr("Message pinned"), description: tr("Only 3 messages can be pinned, so the oldest pin was removed.") });
    } catch (error) {
      showError(error);
    }
  };

  /** Star / unstar several messages (private to me). */
  const handleStar = async (list: ChatMessage[], star: boolean) => {
    if (!list.length) return;
    const results = await Promise.allSettled(list.map((m) => chatService.starMessage(m._id, star)));
    const done = list.filter((_, i) => results[i].status === "fulfilled").map((m) => m._id);
    if (done.length) {
      setMessages((prev) => prev.map((m) => (done.includes(m._id) ? { ...m, starred: star } : m)));
      const what = done.length === 1 ? "Message" : `${done.length} messages`;
      toast({ title: `${what} ${star ? "starred" : "unstarred"}` });
    }
    const failed = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
    if (failed) showError(failed.reason);
  };

  // What can be forwarded: not deleted, not a call / task note, and has text or files.
  const canForward = (m: ChatMessage) =>
    !m.deleted?.by && (!m.kind || m.kind === "text") && (!!m.message || !!m.attachments?.length);
  const canStar = (m: ChatMessage) => !m.deleted?.by && m.kind !== "call";

  const handleForward = async (targets: ForwardTarget[]) => {
    if (!forwardIds?.length || !targets.length) return;
    try {
      const res = await chatService.forwardMessages(forwardIds, targets);
      const sent: (ChatMessage & { targetId?: string })[] = Array.isArray(res?.messages) ? res.messages : [];
      const n = targets.length;
      toast({
        title: `Forwarded to ${n} chat${n === 1 ? "" : "s"}`,
        ...(res?.skipped ? { description: `${res.skipped} message${res.skipped === 1 ? "" : "s"} could not be forwarded.` } : {}),
      });
      // Each chat's last message / time in the list.
      setContacts((prev) =>
        prev.map((c) => {
          const last = [...sent].reverse().find((m) => m.targetId === c._id && !!m.isGroup === !!c.isGroup);
          return last ? { ...c, lastMessage: messagePreview(last), lastMessageTime: last.createdAt } : c;
        }),
      );
      // Forwarded into the open chat: show them now.
      const open = selectedContactRef.current;
      const here = open ? sent.filter((m) => m.targetId === open._id && !!m.isGroup === !!open.isGroup) : [];
      if (here.length) {
        setMessages((prev) => [...prev, ...here.filter((m) => !prev.some((p) => p._id === m._id))]);
        setTimeout(scrollToBottom, 50);
      }
      setForwardIds(null);
      exitSelect();
    } catch (error) {
      showError(error);
    }
  };

  const exitSelect = () => {
    setSelectMode(false);
    setSelectedIds([]);
    setBulkDeleteOpen(false);
  };
  const enterSelect = (id: string) => {
    setSelectMode(true);
    setSelectedIds([id]);
  };
  const toggleSelect = (id: string) =>
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  // Esc leaves "Select" (not while one of its dialogs is open).
  useEffect(() => {
    if (!selectMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !forwardIds && !bulkDeleteOpen) exitSelect();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectMode, forwardIds, bulkDeleteOpen]);

  // The ticked messages, in chat order.
  const selectedMessages = messages.filter((m) => selectedIds.includes(m._id));
  const selectedStarrable = selectedMessages.filter(canStar);
  const selectedAllStarred = selectedStarrable.length > 0 && selectedStarrable.every((m) => m.starred);
  const selectedForwardable = selectedMessages.filter(canForward);
  const selectedCopyable = selectedMessages.filter((m) => !m.deleted?.by && !!m.message);

  const copySelected = () => {
    if (!selectedCopyable.length) return;
    const fullName = (m: ChatMessage) => `${m.sender.firstname || ""} ${m.sender.lastname || ""}`.trim();
    const text =
      selectedCopyable.length === 1
        ? selectedCopyable[0].message
        : selectedCopyable.map((m) => `[${format(new Date(m.createdAt), "hh:mm a")}] ${fullName(m)}: ${m.message}`).join("\n");
    navigator.clipboard?.writeText(text).then(
      () => {
        toast({ title: selectedCopyable.length === 1 ? "Message copied" : `${selectedCopyable.length} messages copied` });
        exitSelect();
      },
      () => showError(new Error("Could not copy the messages")),
    );
  };

  const forwardSelected = () => {
    if (!selectedForwardable.length) return;
    if (selectedForwardable.length > 20) {
      toast({ title: tr("You can forward up to 20 messages at once"), variant: "destructive" });
      return;
    }
    setForwardIds(selectedForwardable.map((m) => m._id));
  };

  const handleBulkDelete = async (mode: "me" | "everyone") => {
    const ids = selectedMessages.map((m) => m._id);
    let failed: unknown = null;
    for (const id of ids) {
      try {
        await deleteOne(id, mode);
      } catch (error) {
        failed = failed || error;
      }
    }
    if (failed) showError(failed);
    exitSelect();
  };

  // Emoji reaction: the server answers with the message's reactions (others get them live).
  const handleReact = async (msgId: string, emoji: string) => {
    try {
      const res = await chatService.react(msgId, emoji);
      if (Array.isArray(res?.reactions)) {
        setMessages((prev) => prev.map((m) => (m._id === msgId ? { ...m, reactions: res.reactions } : m)));
      }
    } catch (error) {
      showError(error);
    }
  };

  const startReply = (m: ChatMessage) => {
    setReplyingTo(m);
    setTimeout(() => messageBoxRef.current?.focus(), 0);
  };

  const copyMessage = (m: ChatMessage) => {
    navigator.clipboard?.writeText(m.message).then(
      () => toast({ title: tr("Message copied") }),
      () => showError(new Error("Could not copy the message")),
    );
  };

  // Clicking a quote: scroll to the original and flash it, if it is loaded.
  const jumpToMessage = (id: string) => {
    const el = scrollRef.current?.querySelector(`[data-message-id="${id}"]`) as HTMLElement | null;
    if (!el) {
      toast({ title: tr("Original message not loaded"), description: tr("Use \"Load previous messages\" to see older messages.") });
      return;
    }
    el.scrollIntoView?.({ behavior: "smooth", block: "center" });
    setHighlightId(id);
    setTimeout(() => setHighlightId((h) => (h === id ? null : h)), 1600);
  };

  const replyName = (m: ChatMessage) => (m.sender._id === currentUser?._id ? "You" : `${m.sender.firstname || ""} ${m.sender.lastname || ""}`.trim());
  const replySnippet = (m: ChatMessage) => m.message || attachmentSummary(m.attachments);

  // ⋮ > Clear chat — hides the messages for me only.
  const handleClearChat = async () => {
    if (!selectedContact) return;
    try {
      await chatService.clearChat(selectedContact._id, selectedContact.isGroup);
      setMessages([]);
      setHasMore(false);
      // The server marked the hidden messages read: take them off the Chat badge too.
      const wasUnread = contacts.find((c) => c._id === selectedContact._id)?.unreadCount || 0;
      if (wasUnread > 0) setChatUnreadCount((prev) => Math.max(0, prev - wasUnread));
      setContacts((prev) => prev.map((c) => (c._id === selectedContact._id ? { ...c, unreadCount: 0 } : c)));
      toast({ title: tr("Chat cleared"), description: tr("Messages are hidden for you. The other person still sees them.") });
    } catch (error) {
      showError(error);
    } finally {
      setIsClearOpen(false);
    }
  };

  // Both run only after the "Delete group?" / "Exit group?" question is confirmed.
  const handleExitGroup = async () => {
    if (!selectedContact) return;
    try {
      await chatService.exitGroup(selectedContact._id);
      setSelectedContact(null);
      const data = await chatService.getContacts();
      setContacts(data || []);
    } catch (error) {
      showError(error);
    } finally {
      setGroupAction(null);
    }
  };

  const handleDeleteGroup = async () => {
    if (!selectedContact) return;
    try {
      await chatService.deleteGroup(selectedContact._id);
      setSelectedContact(null);
      const data = await chatService.getContacts();
      setContacts(data || []);
    } catch (error) {
      showError(error);
    } finally {
      setGroupAction(null);
    }
  };

  // 📞 / 🎥: our own WebRTC call (context/CallContext.tsx) — rings the other
  // person on any CRM page; the call window floats over the CRM.
  const handleStartCall = (type: "video" | "voice") => {
    if (!selectedContact) return;
    // The buttons stay clickable so a click always says why a call can't start.
    if (callDisabledReason) {
      toast({ title: callDisabledReason, description: call.inCall ? undefined : tr("A call can only ring someone who has the CRM open.") });
      return;
    }
    call.startCall({
      to: selectedContact._id,
      isGroup: !!selectedContact.isGroup,
      type,
      title: selectedContact.isGroup ? selectedContact.firstname : `${selectedContact.firstname} ${selectedContact.lastname}`,
    });
  };

  const onEmojiClick = (emojiObject: any) => {
    setMessage((prev) => prev + emojiObject.emoji);
    setShowEmojiPicker(false);
  };

  const getInitials = (f: string, l: string) =>
    `${f?.[0] || ""}${l?.[0] || ""}`.toUpperCase();

  // ⋮ > Search in chat: filters the loaded messages by text or file name.
  const searchTerm = chatSearch.trim().toLowerCase();
  const visibleMessages = searchTerm
    ? messages.filter(
        (m) =>
          (m.message || "").toLowerCase().includes(searchTerm) ||
          (m.attachments || []).some((a) => a.name.toLowerCase().includes(searchTerm))
      )
    : messages;
  const contactTitle = selectedContact
    ? selectedContact.isGroup
      ? selectedContact.firstname
      : `${selectedContact.firstname} ${selectedContact.lastname}`
    : "";

  // 📞 / 🎥 are off while you are already in a call, or the colleague is offline
  // (a call can only ring someone who has the CRM open).
  const callDisabledReason = !selectedContact
    ? "Select a chat"
    : call.inCall
      ? "You are already in a call"
      : !selectedContact.isGroup && !presence[selectedContact._id]?.online
        ? `${contactTitle} is offline`
        : "";
  const canCall = !callDisabledReason;

  // Small buttons next to a bubble, shown on hover.
  const hoverBtn = "opacity-0 group-hover:opacity-100 focus:opacity-100 data-[state=open]:opacity-100 transition-opacity p-1.5 rounded-full shrink-0";

  /** One message: a call / task line, or a bubble (with quote, reactions and its actions). */
  const renderMessage = (msg: ChatMessage, idx: number, newDay: boolean) => {
    const isGroup = !!selectedContact?.isGroup;
    const isSequential = !newDay && idx > 0 && visibleMessages[idx - 1].sender._id === msg.sender._id;
    const isMe = msg.sender._id === currentUser?._id;
    const isDeleted = !!msg.deleted?.by;

    const isSelected = selectMode && selectedIds.includes(msg._id);
    const isNote = !isDeleted && ((msg.kind === "call" && !!msg.call) || (msg.kind === "task" && !!msg.task));
    // "Select" mode: a round tick on the left; clicking anywhere on the row toggles it
    // (links and files in it do not open). Call / task notes can't be selected.
    const selectBox = selectMode ? (
      <span
        role="checkbox"
        aria-checked={isSelected}
        aria-label={tr("Select message")}
        className={`mr-2 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
          isSelected ? "border-primary bg-primary text-primary-foreground" : "border-muted-foreground/50"
        } ${isNote ? "invisible" : ""}`}
      >
        {isSelected && <Check className="h-3 w-3" />}
      </span>
    ) : null;
    const rowProps = {
      "data-message-id": msg._id,
      ...(selectMode
        ? {
            "data-selected": isSelected ? "true" : undefined,
            onClickCapture: (e: React.MouseEvent) => {
              e.preventDefault();
              e.stopPropagation();
              if (!isNote) toggleSelect(msg._id);
            },
          }
        : {}),
    };
    const rowSelectCls = selectMode ? ` -mx-2 cursor-pointer rounded-md px-2 py-0.5${isSelected ? " bg-primary/10" : ""}` : "";

    // A finished call: a small centred line instead of a bubble.
    if (!isDeleted && msg.kind === "call" && msg.call) {
      const { type, status } = msg.call;
      const label = type === "video" ? "video call" : "voice call";
      const missedForMe = !isMe && (status === "missed" || status === "cancelled");
      const text =
        status === "completed"
          ? msg.message
          : isMe
            ? `${type === "video" ? "🎥" : "📞"} ${status === "rejected" ? "Call declined" : status === "cancelled" ? "Call cancelled" : "No answer"}`
            : status === "rejected"
              ? `${type === "video" ? "🎥" : "📞"} You declined a ${label}`
              : `${type === "video" ? "🎥" : "📞"} Missed ${label}`;
      return (
        <div key={msg._id} {...rowProps} className={`flex items-center mt-4${rowSelectCls}`}>
          {selectBox}
          <div className="flex flex-1 justify-center">
            <span
              className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs border ${missedForMe ? "border-destructive/30 bg-destructive/10 text-destructive" : "bg-muted text-muted-foreground"}`}
            >
              {isGroup && <span className="font-semibold">{msg.sender.firstname}:</span>}
              {text}
              <span className="opacity-70">{format(new Date(msg.createdAt), "hh:mm a")}</span>
            </span>
          </div>
        </div>
      );
    }

    // A task was made from a message: centred line with a link to the task.
    if (!isDeleted && msg.kind === "task" && msg.task) {
      const taskId = msg.task.taskId;
      return (
        <div key={msg._id} {...rowProps} className={`flex items-center mt-4${rowSelectCls}`}>
          {selectBox}
          <div className="flex flex-1 justify-center">
          <span className="inline-flex flex-wrap items-center justify-center gap-1.5 rounded-full border bg-muted px-3 py-1 text-xs text-muted-foreground">
            <ClipboardList className="h-3.5 w-3.5 text-primary" />
            <span>{isMe ? "You" : msg.sender.firstname} {tr("created a task:")}</span>
            <button
              type="button"
              onClick={() => openTask(taskId)}
              className="font-semibold text-primary underline underline-offset-2 hover:opacity-80"
              title={tr("Open task")}
            >
              {msg.task.name}
            </button>
            <span className="opacity-70">{format(new Date(msg.createdAt), "hh:mm a")}</span>
          </span>
          </div>
        </div>
      );
    }

    // A deleted message can only be deleted for me — no reply, reaction, copy or task.
    const myReaction = (msg.reactions || []).find((r) => r.user?._id === currentUser?._id)?.emoji || null;
    // Hover smiley next to the bubble (quick react, like WhatsApp desktop).
    const actions =
      !isDeleted && !selectMode ? (
        <div className={`inline-flex items-center ${isMe ? "mr-1" : "ml-1"}`}>
          <ReactionPicker
            current={myReaction}
            onPick={(emoji) => handleReact(msg._id, emoji)}
            className={`${hoverBtn} text-muted-foreground hover:bg-muted`}
          />
        </div>
      ) : null;
    const canTask = !isDeleted && canCreateTask && (!!msg.message || !!msg.attachments?.length);
    const menu = selectMode ? null : (
      <MessageMenu
        open={menuFor === msg._id}
        onOpenChange={(o) => setMenuFor(o ? msg._id : null)}
        deleted={isDeleted}
        myReaction={myReaction}
        canCopy={!isDeleted && !!msg.message}
        pinned={!!msg.pinned}
        starred={!!msg.starred}
        canCreateTask={canTask}
        buttonClassName={isDeleted ? "bg-muted text-muted-foreground" : isMe ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"}
        onReact={(emoji) => handleReact(msg._id, emoji)}
        onReply={() => startReply(msg)}
        onCopy={() => copyMessage(msg)}
        onForward={() => setForwardIds([msg._id])}
        onPin={() => handlePin(msg, !msg.pinned)}
        onStar={() => handleStar([msg], !msg.starred)}
        onSelect={() => enterSelect(msg._id)}
        onCreateTask={() => setTaskSource(msg)}
        onDelete={() => setDeleteMsgId(msg._id)}
      />
    );

    let roundedClass = "rounded-2xl";
    if (isMe) {
      roundedClass += isSequential ? " rounded-tr-sm" : " rounded-tl-xl rounded-bl-sm";
    } else {
      roundedClass += isSequential ? " rounded-tl-sm" : " rounded-tr-xl rounded-br-sm";
    }
    const colors = isDeleted ? "bg-muted text-muted-foreground" : isMe ? "bg-primary text-primary-foreground" : "bg-muted";
    const highlight = highlightId === msg._id ? " ring-2 ring-amber-400" : "";

    return (
      <div key={msg._id} {...rowProps} className={`flex items-center ${isSequential ? "mt-1" : "mt-4"}${rowSelectCls}`}>
        {selectBox}
      <div className={`flex flex-1 min-w-0 group items-center ${isMe ? "justify-end" : "justify-start"}`}>
        {isMe && actions}
        <div className={`inline-flex max-w-[70%] min-w-0 flex-col ${isMe ? "items-end" : "items-start"}`}>
          {/* Long press / right-click opens the same menu as the ⌄ button. */}
          <LongPressDiv
            onLongPress={() => setMenuFor(msg._id)}
            enabled={!selectMode}
            className={`group/bubble relative max-w-full px-3 py-1.5 ${roundedClass} shadow-sm transition-shadow ${colors}${highlight} [-webkit-touch-callout:none] [@media(pointer:coarse)]:select-none`}
          >
            {menu}
            {!isMe && isGroup && <span className="text-[10px] font-bold block text-primary mb-0.5 pr-5">{msg.sender.firstname}</span>}
            {isDeleted ? (
              <p className="text-sm italic pr-5" data-testid="deleted-message">
                {deletedText(msg, currentUser?._id, isGroup)}
              </p>
            ) : (
              <>
                {msg.forwarded && (
                  <span className="mb-0.5 flex items-center gap-1 pr-5 text-[11px] italic opacity-75" data-testid="forwarded-label">
                    <Forward className="h-3 w-3" /> {tr("Forwarded")}
                  </span>
                )}
                {msg.replyTo && <ReplyQuote replyTo={msg.replyTo} meId={currentUser?._id} mine={isMe} onOpen={jumpToMessage} />}
                {msg.attachments && msg.attachments.length > 0 && (
                  <ChatAttachments messageId={msg._id} attachments={msg.attachments} onError={showError} />
                )}
                {msg.message && (
                  <LinkifiedText
                    text={msg.message}
                    // overflow-wrap:anywhere (not break-words) so a long unbroken
                    // token (API key, URL) wraps instead of widening the column.
                    className="text-sm [overflow-wrap:anywhere] whitespace-pre-wrap"
                    linkClassName={`underline underline-offset-2 font-medium ${isMe ? "text-primary-foreground" : "text-primary"}`}
                  />
                )}
              </>
            )}
            <p
              className={`flex items-center justify-end gap-1 text-[10px] mt-0.5 ${isMe && !isDeleted ? "text-primary-foreground/80" : "text-muted-foreground"}`}
            >
              {!isDeleted && msg.starred && <Star className="h-3 w-3 fill-current" aria-label={tr("Starred")} data-testid="starred-icon" />}
              {!isDeleted && msg.pinned && <Pin className="h-3 w-3" aria-label={tr("Pinned")} data-testid="pinned-icon" />}
              {format(new Date(msg.createdAt), "hh:mm a")}
              {isMe && !isDeleted && (
                msg.read ? <CheckCheck className="h-3.5 w-3.5 text-[#34B7F1]" /> : <Check className="h-3.5 w-3.5 text-primary-foreground/50" />
              )}
            </p>
          </LongPressDiv>
          {!isDeleted && (
            <ReactionChips reactions={msg.reactions || []} meId={currentUser?._id} onRemoveMine={(emoji) => handleReact(msg._id, emoji)} />
          )}
        </div>
        {!isMe && actions}
      </div>
      </div>
    );
  };

  const deleteTarget = deleteMsgId ? messages.find((m) => m._id === deleteMsgId) || null : null;

  return (
    <DashboardLayout>
      <div className="h-[calc(100vh-8rem)]">
        <div
          className="relative flex h-full gap-0 border rounded-lg overflow-hidden"
          onDragEnter={handleDragEnter}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
        >
          {dragActive && (
            <div
              className="pointer-events-none absolute inset-0 z-40 m-2 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-primary bg-background/85 backdrop-blur-sm"
              data-testid="chat-drop-overlay"
            >
              <Upload className="h-10 w-10 text-primary" />
              <p className="text-base font-semibold">
                {selectedContact ? `Drop files to send to ${contactTitle}` : "Open a chat first, then drop files here"}
              </p>
              {selectedContact && <p className="text-xs text-muted-foreground">{tr("Up to")} {MAX_PENDING_FILES} {tr("files · you can add a caption before sending")}</p>}
            </div>
          )}
          {/* Contacts sidebar — on a phone it is the whole screen until a chat is opened */}
          <div className={`w-full md:w-80 md:shrink-0 min-w-0 border-r flex-col bg-card overflow-hidden ${selectedContact ? "hidden md:flex" : "flex"}`}>
            <div className="p-3 border-b">
              <div className="flex items-center justify-between mb-2">
                <h2 className="font-semibold">
                  {tr("Messages")}
                </h2>
                <Button variant="outline" size="sm" className="h-7 text-xs px-2" onClick={() => setIsCreateGroupOpen(true)}>
                  {tr("Create Group")}
                </Button>
              </div>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder={tr("Search contacts...")}
                  className="pl-9 h-9"
                  value={searchContacts}
                  onChange={(e) => setSearchContacts(e.target.value)}
                />
              </div>
            </div>
            <ScrollArea className="flex-1 min-w-0 [&_[data-radix-scroll-area-viewport]>div]:!block [&_[data-radix-scroll-area-viewport]>div]:w-full">
              {loading ? (
                <div className="flex flex-col gap-2 p-3">
                  {[1, 2, 3, 4, 5, 6].map((i) => (
                    <div key={i} className="flex items-center gap-3 w-full p-2">
                      <Skeleton className="h-10 w-10 rounded-full shrink-0" />
                      <div className="flex-1 space-y-2">
                        <Skeleton className="h-4 w-2/3" />
                        <Skeleton className="h-3 w-full" />
                      </div>
                    </div>
                  ))}
                </div>
              ) : contactRows.length === 0 ? (
                <div className="flex flex-col items-center gap-2 p-8 text-center text-sm text-muted-foreground">
                  <UsersIcon className="h-8 w-8 opacity-40" />
                  {contacts.length === 0
                    ? "No contacts yet. Staff of your company will appear here."
                    : contactTerm
                      ? `No contacts match "${searchContacts.trim()}".`
                      : "No chats yet. Search a colleague's name above to start a chat."}
                </div>
              ) : (
                contactRows.map((contact) =>
                  contact === "other-header" ? (
                    <div key="other-staff-header" className="px-3 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground border-t">
                      {tr("Other staff")}
                    </div>
                  ) : (
                  <button
                    key={contact._id}
                    onClick={() => setSelectedContact(contact)}
                    className={`w-full min-w-0 flex items-center gap-3 p-3 hover:bg-muted/50 transition-colors text-left overflow-hidden ${selectedContact?._id === contact._id ? "bg-muted" : ""}`}
                  >
                    <div className="relative shrink-0">
                      <Avatar className="h-10 w-10">
                        <AvatarFallback className="bg-primary/10 text-primary text-sm">
                          {contact.isGroup ? <UsersIcon className="h-5 w-5" /> : getInitials(contact.firstname, contact.lastname)}
                        </AvatarFallback>
                      </Avatar>
                      {!contact.isGroup && (
                        <span
                          className={`absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card ${presence[contact._id]?.online ? "bg-success" : "bg-muted-foreground/40"}`}
                          title={presence[contact._id]?.online ? "Online" : lastSeenText(presence[contact._id]?.lastSeen)}
                          aria-label={presence[contact._id]?.online ? "Online" : "Offline"}
                        />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2 overflow-hidden">
                          <span className="text-sm font-medium truncate">
                            {contact.isGroup ? contact.firstname : `${contact.firstname} ${contact.lastname}`}
                          </span>
                          {contact.unreadCount > 0 && selectedContact?._id !== contact._id && (
                            <Badge variant="destructive" className="h-4 min-w-[16px] px-1 rounded-full p-0 flex items-center justify-center text-[10px] shrink-0">
                              {contact.unreadCount}
                            </Badge>
                          )}
                        </div>
                        {contact.lastMessageTime && (
                          <span className="text-[10px] text-muted-foreground shrink-0 ml-2">
                            {format(new Date(contact.lastMessageTime), "HH:mm")}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {contact.lastMessage || contact.email}
                      </p>
                    </div>
                  </button>
                  ),
                )
              )}
            </ScrollArea>
          </div>

          {/* Chat area — on a phone it shows only once a chat is opened */}
          <div className={`flex-1 flex-col bg-background min-w-0 ${selectedContact ? "flex" : "hidden md:flex"}`}>
            {selectedContact ? (
              <>
                {/* Chat header */}
                <div className="flex items-center justify-between p-3 border-b">
                  <div className="flex items-center gap-3 min-w-0">
                    {/* Phone: back to the contacts list */}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 md:hidden"
                      onClick={() => setSelectedContact(null)}
                      title="Back to contacts"
                      aria-label={tr("Back to contacts")}
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                    <Avatar className="h-9 w-9">
                      <AvatarFallback className="bg-primary/10 text-primary text-sm">
                        {selectedContact.isGroup ? <UsersIcon className="h-5 w-5" /> : getInitials(
                          selectedContact.firstname,
                          selectedContact.lastname,
                        )}
                      </AvatarFallback>
                    </Avatar>
                    <div>
                      <h3 className="text-sm font-semibold">
                        {selectedContact.isGroup ? selectedContact.firstname : `${selectedContact.firstname} ${selectedContact.lastname}`}
                      </h3>
                      <p className={`text-xs ${!selectedContact.isGroup && presence[selectedContact._id]?.online ? "text-success" : "text-muted-foreground"}`}>
                        {selectedContact.isGroup
                          ? `${selectedContact.participants?.length || 0} members`
                          : presence[selectedContact._id]?.online
                            ? "Online"
                            : lastSeenText(presence[selectedContact._id]?.lastSeen)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {selectedContact.isGroup && selectedContact.groupAdmin === currentUser?._id && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setIsAddMemberOpen(true)} title="Add Member">
                        <UserPlus className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`h-9 w-9 rounded-full transition-colors ${canCall ? "text-success hover:bg-success/15 hover:text-success" : "text-muted-foreground/60"}`}
                      onClick={() => handleStartCall("voice")}
                      aria-disabled={!canCall}
                      title={callDisabledReason || "Voice call"}
                      aria-label={tr("Voice call")}
                    >
                      <Phone className="h-[18px] w-[18px]" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={`h-9 w-9 rounded-full transition-colors ${canCall ? "text-primary hover:bg-primary/15 hover:text-primary" : "text-muted-foreground/60"}`}
                      onClick={() => handleStartCall("video")}
                      aria-disabled={!canCall}
                      title={callDisabledReason || "Video call"}
                      aria-label={tr("Video call")}
                    >
                      <Video className="h-5 w-5" />
                    </Button>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button variant="ghost" size="icon" className="h-8 w-8" title="More options" aria-label={tr("More options")}>
                          <MoreVertical className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end" className="w-48">
                        {selectedContact.isGroup ? (
                          <DropdownMenuItem onClick={() => setIsViewMembersOpen(true)}>
                            <UsersIcon className="h-4 w-4 mr-2" /> {tr("View Members")}
                          </DropdownMenuItem>
                        ) : (
                          <DropdownMenuItem onClick={() => setIsProfileOpen(true)}>
                            <UserRound className="h-4 w-4 mr-2" /> {tr("View Profile")}
                          </DropdownMenuItem>
                        )}
                        <DropdownMenuItem onClick={() => setChatSearchOpen(true)}>
                          <Search className="h-4 w-4 mr-2" /> {tr("Search in chat")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setIsSharedFilesOpen(true)}>
                          <FolderOpen className="h-4 w-4 mr-2" /> {tr("Shared files")}
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setIsStarredOpen(true)}>
                          <Star className="h-4 w-4 mr-2" /> {tr("Starred messages")}
                        </DropdownMenuItem>
                        <DropdownMenuSeparator />
                        <DropdownMenuItem onClick={() => setIsClearOpen(true)}>
                          <Eraser className="h-4 w-4 mr-2" /> {tr("Clear chat")}
                        </DropdownMenuItem>
                        {selectedContact.isGroup &&
                          (selectedContact.groupAdmin === currentUser?._id ? (
                            <DropdownMenuItem className="text-destructive" onClick={() => setGroupAction("delete")}>
                              <Trash2 className="h-4 w-4 mr-2" /> {tr("Delete Group")}
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem className="text-destructive" onClick={() => setGroupAction("exit")}>
                              <X className="h-4 w-4 mr-2" /> {tr("Exit Group")}
                            </DropdownMenuItem>
                          ))}
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </div>

                {/* Pinned messages (newest pin first): click = go to it, then the next pin */}
                <PinnedBar pins={pins} meId={currentUser?._id} onJump={jumpToMessage} onUnpin={(m) => handlePin(m, false)} />

                {/* ⋮ > Search in chat */}
                {chatSearchOpen && (
                  <div className="flex items-center gap-2 px-3 py-2 border-b bg-card">
                    <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                    <Input
                      autoFocus
                      value={chatSearch}
                      onChange={(e) => setChatSearch(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && (setChatSearch(""), setChatSearchOpen(false))}
                      placeholder={tr("Search messages and file names...")}
                      className="h-8"
                      aria-label={tr("Search in chat")}
                    />
                    {searchTerm && (
                      <span className="text-xs text-muted-foreground whitespace-nowrap">
                        {visibleMessages.length} found
                      </span>
                    )}
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0"
                      onClick={() => {
                        setChatSearch("");
                        setChatSearchOpen(false);
                      }}
                      title="Close search"
                      aria-label={tr("Close search")}
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                )}

                {/* Messages */}
                <ScrollArea className="flex-1 p-4" viewportRef={scrollRef}>
                  <div className="flex flex-col pb-4">
                    {loadingHistory ? (
                      <div className="flex flex-col gap-6 p-2">
                        {[1, 2, 3, 4, 5].map((i) => (
                          <div
                            key={i}
                            className={`flex ${i % 2 === 0 ? "justify-end" : "justify-start"}`}
                          >
                            <Skeleton
                              className={`h-14 w-64 rounded-xl ${i % 2 === 0 ? "rounded-br-sm bg-primary/20" : "rounded-bl-sm"}`}
                            />
                          </div>
                        ))}
                      </div>
                    ) : (
                      <>
                        {hasMore && (
                          <div className="flex justify-center mb-4">
                            <Button
                              variant="ghost"
                              size="sm"
                              className="text-xs text-muted-foreground"
                              onClick={loadMore}
                              disabled={loadingMore}
                            >
                              {loadingMore ? (
                                <Loader2 className="h-3 w-3 animate-spin mr-1" />
                              ) : null}
                              {tr("Load previous messages")}
                            </Button>
                          </div>
                        )}
                        {searchTerm && visibleMessages.length === 0 && (
                          <div className="text-center text-sm text-muted-foreground py-8">
                            {tr("No messages match \"")}{chatSearch.trim()}{tr("\". Only loaded messages are searched — use \"Load previous messages\" to search older ones.")}
                          </div>
                        )}
                        {visibleMessages.map((msg, idx) => {
                          // A centred date pill above the first message of each day.
                          const newDay = idx === 0 || dayKey(visibleMessages[idx - 1].createdAt) !== dayKey(msg.createdAt);
                          return (
                            <Fragment key={msg._id}>
                              {newDay && (
                                <div className="flex justify-center mt-4 mb-1" role="separator" aria-label={dayLabel(msg.createdAt)}>
                                  <span className="rounded-full bg-muted px-3 py-0.5 text-[11px] font-medium text-muted-foreground shadow-sm" data-testid="chat-day">
                                    {dayLabel(msg.createdAt)}
                                  </span>
                                </div>
                              )}
                              {renderMessage(msg, idx, newDay)}
                            </Fragment>
                          );
                        })}
                      </>
                    )}
                  </div>
                </ScrollArea>

                {/* "Select" mode: this bar replaces the message box */}
                {selectMode ? (
                  <div className="flex items-center gap-1 border-t p-3" data-testid="select-bar">
                    <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0" onClick={exitSelect} title="Cancel" aria-label={tr("Cancel selection")}>
                      <X className="h-4 w-4" />
                    </Button>
                    <span className="flex-1 text-sm font-medium">{selectedIds.length} selected</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9"
                      onClick={copySelected}
                      disabled={!selectedCopyable.length}
                      title="Copy"
                      aria-label={tr("Copy selected")}
                    >
                      <Copy className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9"
                      onClick={() => handleStar(selectedStarrable.filter((m) => !!m.starred === selectedAllStarred), !selectedAllStarred)}
                      disabled={!selectedStarrable.length}
                      title={selectedAllStarred ? "Unstar" : "Star"}
                      aria-label={selectedAllStarred ? "Unstar selected" : "Star selected"}
                    >
                      {selectedAllStarred ? <StarOff className="h-4 w-4" /> : <Star className="h-4 w-4" />}
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9"
                      onClick={forwardSelected}
                      disabled={!selectedForwardable.length}
                      title="Forward"
                      aria-label={tr("Forward selected")}
                    >
                      <Forward className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-destructive hover:text-destructive"
                      onClick={() => setBulkDeleteOpen(true)}
                      disabled={!selectedIds.length}
                      title="Delete"
                      aria-label={tr("Delete selected")}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                <>
                {/* Message input */}
                <div className="p-3 border-t">
                  {/* Replying to a message: shown until sent or ✕ */}
                  {replyingTo && (
                    <ReplyBar name={replyName(replyingTo)} text={replySnippet(replyingTo)} onCancel={() => setReplyingTo(null)} />
                  )}
                  {/* Files picked with 📎, waiting to be sent */}
                  {pendingFiles.length > 0 && (
                    <div className="flex flex-wrap gap-2 mb-2">
                      {pendingFiles.map((f, i) => (
                        <div
                          key={`${f.name}-${f.size}-${i}`}
                          className="flex items-center gap-1.5 rounded-md border bg-muted/50 pl-2 pr-1 py-1 max-w-[240px]"
                        >
                          <FileText className="h-4 w-4 text-primary shrink-0" />
                          <span className="text-xs truncate" title={f.name}>{f.name}</span>
                          <span className="text-[10px] text-muted-foreground shrink-0">{formatFileSize(f.size)}</span>
                          <button
                            type="button"
                            onClick={() => setPendingFiles((prev) => prev.filter((_, j) => j !== i))}
                            className="p-0.5 rounded hover:bg-muted shrink-0"
                            title={tr("Remove")}
                            aria-label={`Remove ${f.name}`}
                            disabled={sending}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {sendFailed && (
                    <div className="flex items-center gap-2 mb-2 text-xs text-destructive" role="alert">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span className="flex-1">{tr("Message not sent. Check your connection — your text is kept.")}</span>
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1 text-destructive" onClick={handleSend} disabled={sending}>
                        <RotateCw className="h-3 w-3" /> {tr("Retry")}
                      </Button>
                    </div>
                  )}
                  <div className="flex items-end gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        addPendingFiles(e.target.files);
                        e.target.value = ""; // allow picking the same file again
                      }}
                    />
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 shrink-0"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={sending}
                      title="Attach files"
                      aria-label={tr("Attach files")}
                    >
                      <Paperclip className="h-4 w-4" />
                    </Button>
                    {/* Enter sends; Shift+Enter starts a new line. */}
                    <textarea
                      ref={messageBoxRef}
                      rows={1}
                      placeholder={pendingFiles.length ? "Add a caption (optional)..." : "Type a message..."}
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Escape" && replyingTo) {
                          setReplyingTo(null);
                          return;
                        }
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          handleSend();
                        }
                      }}
                      onPaste={handlePaste}
                      aria-label={tr("Message")}
                      className="flex-1 min-h-9 max-h-32 resize-none rounded-md border border-input bg-background px-3 py-2 text-sm leading-5 ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                    />
                    {/* 🎤 voice typing + its language */}
                    <div className="flex items-center shrink-0">
                      <Button
                        variant={dictation.isRecording ? "destructive" : "ghost"}
                        size="icon"
                        className="h-9 w-9"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => dictation.toggle()}
                        title={dictation.isRecording ? "Stop voice typing" : `Voice typing (${currentVoiceLang.label})`}
                        aria-label={dictation.isRecording ? "Stop voice typing" : "Voice typing"}
                        aria-pressed={dictation.isRecording}
                      >
                        {dictation.isRecording ? <MicOff className="h-4 w-4 animate-pulse" /> : <Mic className="h-4 w-4" />}
                      </Button>
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <button
                            type="button"
                            className="h-9 px-1 text-[11px] font-semibold text-muted-foreground hover:text-foreground rounded"
                            title={tr("Voice typing language")}
                            aria-label={tr("Voice typing language")}
                          >
                            {currentVoiceLang.short}
                          </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" side="top">
                          {VOICE_LANGS.map((l) => (
                            <DropdownMenuItem key={l.value} onClick={() => changeVoiceLang(l.value)}>
                              <Check className={`h-4 w-4 mr-2 ${l.value === voiceLang ? "opacity-100" : "opacity-0"}`} />
                              {l.label}
                            </DropdownMenuItem>
                          ))}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    </div>
                    <div className="relative">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 shrink-0"
                        onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                      >
                        <Smile className="h-4 w-4" />
                      </Button>
                      {showEmojiPicker && (
                        <div className="absolute bottom-12 right-0 z-50 drop-shadow-lg">
                          <EmojiPicker onEmojiClick={onEmojiClick} />
                        </div>
                      )}
                    </div>
                    <Button
                      size="icon"
                      className="h-9 w-9 shrink-0"
                      onClick={handleSend}
                      disabled={sending || (!message.trim() && pendingFiles.length === 0)}
                      title="Send"
                      aria-label={tr("Send")}
                    >
                      {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                  </div>
                </div>
                </>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-muted-foreground p-8 text-center italic">
                {tr("Select a staff member from the list to start chatting.")}
              </div>
            )}
          </div>
        </div>
      </div>
      {/* Message → Create Task (mounted only while open: it loads the staff list) */}
      {taskSource && (
      <ChatTaskDialog
        open
        onOpenChange={(open) => !open && setTaskSource(null)}
        source={taskSource}
        chatName={contactTitle}
        defaultAssignee={selectedContact && !selectedContact.isGroup ? selectedContact._id : currentUser?._id}
        onCreated={handleTaskCreated}
      />
      )}

      {/* ⋮ > View Profile (1-to-1 chat) */}
      <Dialog open={isProfileOpen} onOpenChange={setIsProfileOpen}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>{tr("Profile")}</DialogTitle>
          </DialogHeader>
          {selectedContact && !selectedContact.isGroup && (
            <div className="flex flex-col items-center gap-3 py-2 text-center">
              <Avatar className="h-16 w-16">
                <AvatarFallback className="bg-primary/10 text-primary text-xl">
                  {getInitials(selectedContact.firstname, selectedContact.lastname)}
                </AvatarFallback>
              </Avatar>
              <div>
                <p className="text-lg font-semibold">{contactTitle}</p>
                <Badge variant="secondary" className="mt-1">
                  <ShieldCheck className="h-3 w-3 mr-1" />
                  {selectedContact.admin ? "Administrator" : "Staff"}
                </Badge>
              </div>
              {selectedContact.email && (
                <a href={`mailto:${selectedContact.email}`} className="flex items-center gap-2 text-sm text-primary hover:underline break-all">
                  <Mail className="h-4 w-4 shrink-0" /> {selectedContact.email}
                </a>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* ⋮ > Shared files */}
      {selectedContact && (
        <SharedFilesDialog
          open={isSharedFilesOpen}
          onOpenChange={setIsSharedFilesOpen}
          contactId={selectedContact._id}
          isGroup={!!selectedContact.isGroup}
          title={contactTitle}
          onError={showError}
        />
      )}

      {/* ⋮ > Clear chat */}
      <AlertDialog open={isClearOpen} onOpenChange={setIsClearOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("Clear this chat?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {tr("All messages with")} {contactTitle} {tr("will be hidden for you.")} {selectedContact?.isGroup ? "Other members" : "They"} {tr("will still see them. This cannot be undone.")}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={handleClearChat} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              {tr("Clear chat")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete a message — for me (anyone), or for everyone (sender / group admin) */}
      <AlertDialog open={!!deleteMsgId} onOpenChange={(open) => !open && setDeleteMsgId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{tr("Delete this message?")}</AlertDialogTitle>
            <AlertDialogDescription>
              {deleteTarget && canDeleteForEveryone(deleteTarget)
                ? '"Delete for everyone" leaves "This message was deleted" in the chat for all. "Delete for me" hides it only for you.'
                : "It will be hidden for you only. Others in this chat still see it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => deleteMsgId && handleDeleteMessage(deleteMsgId, "me")}
              className="bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              {tr("Delete for me")}
            </AlertDialogAction>
            {deleteTarget && canDeleteForEveryone(deleteTarget) && (
              <AlertDialogAction
                onClick={() => deleteMsgId && handleDeleteMessage(deleteMsgId, "everyone")}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {tr("Delete for everyone")}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* "Select" > Delete: for me, or for everyone when every ticked message allows it */}
      <AlertDialog open={bulkDeleteOpen} onOpenChange={setBulkDeleteOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {tr("Delete")} {selectedMessages.length === 1 ? "this message" : `${selectedMessages.length} messages`}?
            </AlertDialogTitle>
            <AlertDialogDescription>
              {selectedMessages.length > 0 && selectedMessages.every(canDeleteForEveryone)
                ? '"Delete for everyone" leaves "This message was deleted" in the chat for all. "Delete for me" hides them only for you.'
                : "They will be hidden for you only. Others in this chat still see them."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => handleBulkDelete("me")}
              className="bg-secondary text-secondary-foreground hover:bg-secondary/80"
            >
              {tr("Delete for me")}
            </AlertDialogAction>
            {selectedMessages.length > 0 && selectedMessages.every(canDeleteForEveryone) && (
              <AlertDialogAction
                onClick={() => handleBulkDelete("everyone")}
                className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              >
                {tr("Delete for everyone")}
              </AlertDialogAction>
            )}
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Message menu / "Select" > Forward */}
      <ForwardDialog
        open={!!forwardIds}
        onOpenChange={(open) => !open && setForwardIds(null)}
        contacts={contacts}
        count={forwardIds?.length || 0}
        onSend={handleForward}
      />

      {/* ⋮ > Starred messages */}
      {selectedContact && (
        <StarredMessagesDialog
          open={isStarredOpen}
          onOpenChange={setIsStarredOpen}
          contactId={selectedContact._id}
          isGroup={!!selectedContact.isGroup}
          meId={currentUser?._id}
          onJump={jumpToMessage}
        />
      )}

      {/* ⋮ > Delete Group / Exit Group — asked first */}
      <AlertDialog open={!!groupAction} onOpenChange={(open) => !open && setGroupAction(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{groupAction === "delete" ? `Delete the group "${contactTitle}"?` : `Exit the group "${contactTitle}"?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {groupAction === "delete"
                ? "The group and its messages will be deleted for all members. This cannot be undone."
                : "You will stop getting its messages. A group admin has to add you again to come back."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{tr("Cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={groupAction === "delete" ? handleDeleteGroup : handleExitGroup}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {groupAction === "delete" ? "Delete Group" : "Exit Group"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Create Group Modal */}
      <Dialog open={isCreateGroupOpen} onOpenChange={(open) => {
        setIsCreateGroupOpen(open);
        if (!open) { setGroupName(""); setSelectedParticipants([]); setGroupSearch(""); } // discard unsaved group draft
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("Create Group")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <label className="text-sm font-medium">{tr("Group Name")}</label>
              <Input value={groupName} onChange={(e) => setGroupName(e.target.value)} placeholder={tr("Enter group name")} />
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-sm font-medium">{tr("Select Participants")}</label>
                {selectedParticipants.length > 0 && (
                  <span className="text-xs text-muted-foreground">{selectedParticipants.length} selected</span>
                )}
              </div>
              {/* Search by name or e-mail; ticked people stay ticked while searching. */}
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  value={groupSearch}
                  onChange={(e) => setGroupSearch(e.target.value)}
                  placeholder={tr("Search staff...")}
                  className="pl-9 h-9"
                  aria-label={tr("Search staff")}
                />
              </div>
              <ScrollArea className="h-[200px] border rounded-md p-2">
                {groupCandidates.length === 0 && (
                  <div className="p-3 text-center text-sm text-muted-foreground">
                    {groupSearch.trim() ? `No staff match "${groupSearch.trim()}".` : "No staff to add."}
                  </div>
                )}
                {groupCandidates.map((contact) => (
                  <div key={contact._id} className="flex items-center space-x-2 py-2">
                    <Checkbox
                      id={`participant-${contact._id}`}
                      checked={selectedParticipants.includes(contact._id)}
                      onCheckedChange={(checked) => {
                        if (checked) {
                          setSelectedParticipants((prev) => [...prev, contact._id]);
                        } else {
                          setSelectedParticipants((prev) => prev.filter((id) => id !== contact._id));
                        }
                      }}
                    />
                    <label htmlFor={`participant-${contact._id}`} className="text-sm cursor-pointer">
                      {contact.firstname} {contact.lastname}
                    </label>
                  </div>
                ))}
              </ScrollArea>
            </div>
            <Button
              className="w-full"
              onClick={async () => {
                if (!groupName.trim() || selectedParticipants.length === 0) return;
                try {
                  await chatService.createGroup(groupName.trim(), selectedParticipants);
                  setIsCreateGroupOpen(false);
                  setGroupName("");
                  setSelectedParticipants([]);
                  setGroupSearch("");
                  const data = await chatService.getContacts();
                  setContacts(data || []);
                } catch (e) {
                  console.error(e);
                }
              }}
              disabled={!groupName.trim() || selectedParticipants.length === 0}
            >
              {tr("Create Group")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Add Member Modal */}
      <Dialog open={isAddMemberOpen} onOpenChange={(open) => { setIsAddMemberOpen(open); if (!open) setMemberSearch(""); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("Add Member")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-4">
            {/* Search by name or e-mail */}
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={memberSearch}
                onChange={(e) => setMemberSearch(e.target.value)}
                placeholder={tr("Search staff...")}
                className="pl-9 h-9"
                aria-label={tr("Search staff to add")}
              />
            </div>
            <ScrollArea className="h-[300px] border rounded-md p-2">
              {memberMatches.map((contact) => (
                <div key={contact._id} className="flex items-center justify-between py-2 border-b last:border-0">
                  <span className="text-sm">{contact.firstname} {contact.lastname}</span>
                  <Button
                    size="sm"
                    onClick={async () => {
                      if (!selectedContact) return;
                      try {
                        await chatService.addGroupMember(selectedContact._id, contact._id);
                        setIsAddMemberOpen(false);
                        setMemberSearch("");
                        const data = await chatService.getContacts();
                        setContacts(data || []);
                        setSelectedContact((prev) => {
                          if (prev && prev._id === selectedContact._id) {
                            return { ...prev, participants: [...(prev.participants || []), contact._id] };
                          }
                          return prev;
                        });
                      } catch (e) {
                        console.error(e);
                      }
                    }}
                  >
                    {tr("Add")}
                  </Button>
                </div>
              ))}
              {memberMatches.length === 0 && (
                <div className="text-center text-sm text-muted-foreground p-4">
                  {addableMembers.length === 0
                    ? "All available staff are already in this group."
                    : `No staff match "${memberSearch.trim()}".`}
                </div>
              )}
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>

      {/* View Members Modal */}
      <Dialog open={isViewMembersOpen} onOpenChange={setIsViewMembersOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{tr("Group Members")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <ScrollArea className="h-[300px] border rounded-md p-2">
              {[...(contacts.filter(c => !c.isGroup && selectedContact?.participants?.includes(c._id))), 
                ...(selectedContact?.participants?.includes(currentUser?._id || "") ? [{ _id: currentUser?._id || "", firstname: "You", lastname: "", email: "" }] : [])
              ].map((contact: any) => {
                const isAdmin = String(selectedContact?.groupAdmin) === String(contact._id);
                return (
                  <div key={contact._id} className="flex items-center justify-between py-2 border-b last:border-0">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-8 w-8">
                        <AvatarFallback className="bg-primary/10 text-primary text-xs">
                          {getInitials(contact.firstname, contact.lastname)}
                        </AvatarFallback>
                      </Avatar>
                      <span className="text-sm font-medium">
                        {contact.firstname} {contact.lastname} {isAdmin && <span className="text-xs text-muted-foreground ml-1">{tr("(Admin)")}</span>}
                      </span>
                    </div>
                  </div>
                );
              })}
            </ScrollArea>
          </div>
        </DialogContent>
      </Dialog>
    </DashboardLayout>
  );
};

export default Chat;
