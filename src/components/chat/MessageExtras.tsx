// WhatsApp-style extras for chat bubbles: the "deleted" placeholder, reply
// quotes (in a bubble and above the message box) and emoji reactions.
import { useState } from "react";
import { Plus, SmilePlus, X } from "lucide-react";
import EmojiPicker from "emoji-picker-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { ChatAttachment } from "@/components/chat/ChatAttachments";
import { tr } from "@/lib/i18nText";

export interface ChatPerson {
  _id: string;
  firstname?: string;
  lastname?: string;
}

export interface ChatReplyTo {
  messageId: string;
  sender?: string;
  senderName?: string;
  content?: string;
  attachments?: string; // "📎 file.pdf" / "🎤 Voice message" / "📎 3 files"
  deleted?: boolean;
}

export interface ChatReaction {
  user: ChatPerson;
  emoji: string;
}

export const QUICK_REACTIONS = ["👍", "❤️", "😂", "😮", "😢", "🙏"];
export const DELETED_PLACEHOLDER = "🚫 This message was deleted";

const nameOf = (p?: ChatPerson | null) => [p?.firstname, p?.lastname].filter(Boolean).join(" ");

/** What a quote shows for files. */
export const attachmentSummary = (attachments: ChatAttachment[] = []) => {
  if (!attachments.length) return "";
  if (attachments.some((a) => /^audio\//i.test(a.mimetype || ""))) return "🎤 Voice message";
  return attachments.length === 1 ? `📎 ${attachments[0].name}` : `📎 ${attachments.length} files`;
};

/**
 * Placeholder text of a message deleted for everyone: "You deleted this message"
 * for the deleter; others see who did it when it was not the sender (group
 * admin) — in groups always.
 */
export const deletedText = (
  msg: { sender: ChatPerson; deleted?: { by?: ChatPerson | null } | null },
  meId: string | undefined,
  isGroup: boolean,
) => {
  const by = msg.deleted?.by;
  if (!by) return "";
  if (meId && by._id === meId) return "🚫 You deleted this message";
  const name = nameOf(by);
  const byOther = by._id !== msg.sender?._id;
  return `${DELETED_PLACEHOLDER}${name && (isGroup || byOther) ? ` by ${name}` : ""}`;
};

/** The quoted message inside a reply bubble. Clicking it jumps to the original. */
export const ReplyQuote = ({
  replyTo,
  meId,
  mine,
  onOpen,
}: {
  replyTo: ChatReplyTo;
  meId?: string;
  mine: boolean;
  onOpen: (messageId: string) => void;
}) => {
  const who = replyTo.sender && replyTo.sender === meId ? "You" : replyTo.senderName || "Message";
  const text = replyTo.deleted ? DELETED_PLACEHOLDER : replyTo.content || replyTo.attachments || "";
  return (
    <button
      type="button"
      onClick={() => onOpen(replyTo.messageId)}
      className={`mb-1 block w-full rounded-md border-l-4 px-2 py-1 text-left text-xs ${
        mine ? "border-primary-foreground/70 bg-primary-foreground/15" : "border-primary bg-background/60"
      }`}
      title={tr("Go to the original message")}
      data-testid="reply-quote"
    >
      <span className={`block font-semibold ${mine ? "" : "text-primary"}`}>{who}</span>
      <span className={`line-clamp-2 break-words ${replyTo.deleted ? "italic opacity-80" : "opacity-90"}`}>{text}</span>
    </button>
  );
};

/** Above the message box while replying: who + what, ✕ cancels. */
export const ReplyBar = ({ name, text, onCancel }: { name: string; text: string; onCancel: () => void }) => (
  <div className="mb-2 flex items-start gap-2 rounded-md border-l-4 border-primary bg-muted/60 px-3 py-1.5" data-testid="reply-bar">
    <div className="min-w-0 flex-1 text-xs">
      <span className="block font-semibold text-primary">{tr("Replying to")} {name}</span>
      <span className="block truncate text-muted-foreground">{text}</span>
    </div>
    <button type="button" onClick={onCancel} className="rounded p-0.5 hover:bg-muted" title={tr("Cancel reply")} aria-label={tr("Cancel reply")}>
      <X className="h-3.5 w-3.5" />
    </button>
  </div>
);

/** Smiley button on a bubble: 6 quick reactions + "+" for any emoji. */
export const ReactionPicker = ({ current, onPick, className = "" }: { current?: string | null; onPick: (emoji: string) => void; className?: string }) => {
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const pick = (emoji: string) => {
    onPick(emoji);
    setOpen(false);
    setMore(false);
  };
  return (
    <Popover open={open} onOpenChange={(o) => { setOpen(o); if (!o) setMore(false); }}>
      <PopoverTrigger asChild>
        <button type="button" className={className} title={tr("React")} aria-label={tr("React")}>
          <SmilePlus className="h-4 w-4" />
        </button>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-auto p-1.5">
        <div className="flex items-center gap-0.5">
          {QUICK_REACTIONS.map((e) => (
            <button
              key={e}
              type="button"
              onClick={() => pick(e)}
              className={`rounded-full px-1.5 py-0.5 text-xl leading-none hover:bg-muted ${current === e ? "bg-primary/15" : ""}`}
              aria-label={`React ${e}`}
            >
              {e}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMore((v) => !v)}
            className="ml-0.5 rounded-full p-1.5 hover:bg-muted"
            title={tr("More emojis")}
            aria-label={tr("More emojis")}
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
        {more && (
          <div className="mt-1">
            <EmojiPicker onEmojiClick={(e: any) => pick(e.emoji)} width={300} height={350} />
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};

/** Chips under a bubble: each emoji with its count; click shows who reacted. */
export const ReactionChips = ({
  reactions,
  meId,
  onRemoveMine,
}: {
  reactions: ChatReaction[];
  meId?: string;
  onRemoveMine: (emoji: string) => void;
}) => {
  if (!reactions?.length) return null;
  const groups: { emoji: string; people: ChatPerson[] }[] = [];
  reactions.forEach((r) => {
    const g = groups.find((x) => x.emoji === r.emoji);
    if (g) g.people.push(r.user);
    else groups.push({ emoji: r.emoji, people: [r.user] });
  });
  groups.sort((a, b) => b.people.length - a.people.length);
  const label = (p: ChatPerson) => (p?._id === meId ? "You" : nameOf(p) || "Someone");
  const mine = reactions.find((r) => r.user?._id === meId);
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button
          type="button"
          className="-mt-1.5 flex items-center gap-1 rounded-full border bg-background px-1.5 py-0.5 text-xs shadow-sm hover:bg-muted"
          title={groups.map((g) => `${g.emoji} ${g.people.map(label).join(", ")}`).join("\n")}
          aria-label={tr("Reactions")}
          data-testid="reaction-chips"
        >
          {groups.map((g) => (
            <span key={g.emoji} className="inline-flex items-center gap-0.5">
              <span>{g.emoji}</span>
              {g.people.length > 1 && <span className="text-muted-foreground">{g.people.length}</span>}
            </span>
          ))}
          {groups.length > 1 && <span className="text-muted-foreground">{reactions.length}</span>}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-56 p-2" side="top">
        <p className="mb-1 text-xs font-semibold text-muted-foreground">{tr("Reactions")}</p>
        <ul className="space-y-1">
          {reactions.map((r) => (
            <li key={`${r.user?._id}-${r.emoji}`} className="flex items-center justify-between gap-2 text-sm">
              <span className="truncate">{label(r.user)}</span>
              <span className="text-lg leading-none">{r.emoji}</span>
            </li>
          ))}
        </ul>
        {mine && (
          <button
            type="button"
            onClick={() => onRemoveMine(mine.emoji)}
            className="mt-2 w-full rounded border px-2 py-1 text-xs hover:bg-muted"
          >
            {tr("Remove my reaction")}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
};
