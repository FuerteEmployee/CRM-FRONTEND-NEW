// Pinned messages bar (under the chat header) and the "Starred messages" list.
import { useEffect, useState } from "react";
import { format } from "date-fns";
import { Loader2, Pin, PinOff, Star } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chatService } from "@/api/services/chat.service";
import { attachmentSummary, type ChatPerson } from "@/components/chat/MessageExtras";
import type { ChatAttachment } from "@/components/chat/ChatAttachments";
import { tr } from "@/lib/i18nText";

export interface PinnedLike {
  _id: string;
  message: string;
  attachments?: ChatAttachment[];
  sender: ChatPerson;
  createdAt: string;
}

const senderName = (m: PinnedLike, meId?: string) =>
  m.sender?._id === meId ? "You" : [m.sender?.firstname, m.sender?.lastname].filter(Boolean).join(" ") || "Message";
const snippet = (m: PinnedLike) => m.message || attachmentSummary(m.attachments) || "";

/**
 * The current pin (newest first). Clicking jumps to it and moves on to the
 * next pin, like WhatsApp; the small button unpins it.
 */
export const PinnedBar = ({
  pins,
  meId,
  onJump,
  onUnpin,
}: {
  pins: PinnedLike[];
  meId?: string;
  onJump: (id: string) => void;
  onUnpin: (m: PinnedLike) => void;
}) => {
  const [index, setIndex] = useState(0);
  useEffect(() => {
    if (index >= pins.length) setIndex(0);
  }, [pins.length, index]);
  if (!pins.length) return null;
  const i = index < pins.length ? index : 0;
  const current = pins[i];
  return (
    <div className="flex items-center gap-2 border-b bg-card px-3 py-1.5" data-testid="pinned-bar">
      {pins.length > 1 && (
        <div className="flex h-8 flex-col justify-center gap-0.5" aria-hidden>
          {pins.map((p, j) => (
            <span key={p._id} className={`w-0.5 flex-1 rounded-full ${j === i ? "bg-primary" : "bg-muted-foreground/30"}`} />
          ))}
        </div>
      )}
      <button
        type="button"
        className="flex min-w-0 flex-1 items-center gap-2 text-left"
        onClick={() => {
          onJump(current._id);
          setIndex((i + 1) % pins.length);
        }}
        title={tr("Go to the pinned message")}
        aria-label={`Pinned message: ${snippet(current)}`}
      >
        <Pin className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 text-xs">
          <span className="block font-semibold text-primary">{senderName(current, meId)}</span>
          <span className="block truncate text-muted-foreground">{snippet(current)}</span>
        </span>
      </button>
      <button
        type="button"
        onClick={() => onUnpin(current)}
        className="flex shrink-0 items-center gap-1 rounded px-1.5 py-1 text-xs text-muted-foreground hover:bg-muted hover:text-foreground"
        title={tr("Unpin")}
        aria-label={tr("Unpin")}
      >
        <PinOff className="h-3.5 w-3.5" /> {tr("Unpin")}
      </button>
    </div>
  );
};

/** ⋮ > Starred messages: my starred messages in this chat; clicking one jumps to it. */
export const StarredMessagesDialog = ({
  open,
  onOpenChange,
  contactId,
  isGroup,
  meId,
  onJump,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contactId: string;
  isGroup: boolean;
  meId?: string;
  onJump: (id: string) => void;
}) => {
  const [list, setList] = useState<PinnedLike[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!open) return;
    let alive = true;
    setList(null);
    setError("");
    (async () => {
      try {
        const data = await chatService.getStarred(contactId, isGroup);
        if (alive) setList(Array.isArray(data) ? data : []);
      } catch (e) {
        if (alive) {
          setError(e instanceof Error ? e.message : "Could not load starred messages");
          setList([]);
        }
      }
    })();
    return () => {
      alive = false;
    };
  }, [open, contactId, isGroup]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Star className="h-4 w-4" /> {tr("Starred messages")}
          </DialogTitle>
          <DialogDescription>{tr("Only you can see what you starred.")}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[360px] overflow-y-auto">
          {list === null ? (
            <div className="flex justify-center p-6">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : error ? (
            <p className="p-4 text-center text-sm text-destructive">{error}</p>
          ) : list.length === 0 ? (
            <p className="p-4 text-center text-sm text-muted-foreground">{tr("No starred messages in this chat. Use Star in a message's menu.")}</p>
          ) : (
            <ul className="space-y-1 pr-2">
              {list.map((m) => (
                <li key={m._id}>
                  <button
                    type="button"
                    className="w-full rounded-md border px-3 py-2 text-left hover:bg-muted/60"
                    onClick={() => {
                      onOpenChange(false);
                      onJump(m._id);
                    }}
                    data-testid="starred-item"
                  >
                    <span className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-primary">{senderName(m, meId)}</span>
                      <span className="text-muted-foreground">{format(new Date(m.createdAt), "dd MMM, hh:mm a")}</span>
                    </span>
                    <span className="mt-0.5 line-clamp-3 block break-words text-sm">{snippet(m)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};
