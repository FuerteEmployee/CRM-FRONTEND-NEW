// WhatsApp-style message menu: a ⌄ button in the bubble's corner (or a long
// press / right-click on the bubble) opens quick reactions + Reply, Copy,
// Forward, Pin, Star, Select, [Create Task], Delete.
import { useEffect, useRef, useState } from "react";
import type React from "react";
import EmojiPicker from "emoji-picker-react";
import {
  CheckSquare,
  ChevronDown,
  ClipboardList,
  Copy,
  Forward,
  Pin,
  PinOff,
  Plus,
  Reply,
  Star,
  StarOff,
  Trash2,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { QUICK_REACTIONS } from "@/components/chat/MessageExtras";
import { tr } from "@/lib/i18nText";

export const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;

// After a long press opens the menu the finger / mouse button is still down;
// letting go over a menu row must not pick it (Radix picks rows on pointer-up).
const pressGuard = { active: false };
const armPressGuard = () => {
  pressGuard.active = true;
  const release = () => {
    window.removeEventListener("pointerup", release);
    window.removeEventListener("pointercancel", release);
    setTimeout(() => (pressGuard.active = false), 0);
  };
  window.addEventListener("pointerup", release);
  window.addEventListener("pointercancel", release);
};

/**
 * Long press (held 500 ms without moving more than 10 px, touch or mouse) and
 * right-click both call `onOpen`. The click that ends a long press is swallowed
 * so a link under the finger is not opened as well.
 */
export function useLongPress(onOpen: () => void, enabled = true) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const fired = useRef(false);
  const cancel = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    start.current = null;
  };
  useEffect(() => cancel, []);

  if (!enabled) return {};
  return {
    onPointerDown: (e: React.PointerEvent) => {
      fired.current = false;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      // Media controls (voice notes, videos) keep their own press behaviour.
      if ((e.target as HTMLElement).closest?.("audio, video, input, textarea")) return;
      cancel();
      start.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        timer.current = null;
        start.current = null;
        fired.current = true;
        armPressGuard();
        onOpen();
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: React.PointerEvent) => {
      if (!start.current) return;
      if (Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > MOVE_TOLERANCE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onClickCapture: (e: React.MouseEvent) => {
      if (!fired.current) return;
      fired.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
    onContextMenu: (e: React.MouseEvent) => {
      if ((e.target as HTMLElement).closest?.("audio, video")) return;
      e.preventDefault();
      cancel();
      onOpen();
    },
  };
}

/** A <div> (the message bubble) that calls `onLongPress` on a long press or right-click. */
export const LongPressDiv = ({
  onLongPress,
  enabled = true,
  ...rest
}: React.HTMLAttributes<HTMLDivElement> & { onLongPress: () => void; enabled?: boolean }) => {
  const handlers = useLongPress(onLongPress, enabled);
  return <div {...rest} {...handlers} />;
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Deleted for everyone: only Select and Delete. */
  deleted?: boolean;
  /** My current reaction (highlighted; picking it again removes it). */
  myReaction?: string | null;
  canCopy?: boolean;
  pinned?: boolean;
  starred?: boolean;
  canCreateTask?: boolean;
  /** Colours of the ⌄ button, so it sits on the bubble like WhatsApp's. */
  buttonClassName?: string;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onCopy: () => void;
  onForward: () => void;
  onPin: () => void;
  onStar: () => void;
  onSelect: () => void;
  onCreateTask?: () => void;
  onDelete: () => void;
};

const itemCls = "gap-3 rounded-md px-3 py-2 text-sm focus:bg-white/10 focus:text-inherit dark:focus:bg-white/10";
const iconCls = "h-4 w-4 opacity-80";

export const MessageMenu = ({
  open,
  onOpenChange,
  deleted = false,
  myReaction = null,
  canCopy = false,
  pinned = false,
  starred = false,
  canCreateTask = false,
  buttonClassName = "",
  onReact,
  onReply,
  onCopy,
  onForward,
  onPin,
  onStar,
  onSelect,
  onCreateTask,
  onDelete,
}: Props) => {
  const [more, setMore] = useState(false);
  useEffect(() => {
    if (!open) setMore(false);
  }, [open]);

  // The action decides where focus goes (message box, a dialog), not the menu.
  const keepFocus = useRef(false);
  const run = (fn: () => void) => (e: Event) => {
    if (pressGuard.active) {
      e.preventDefault(); // released over the menu right after a long press
      return;
    }
    keepFocus.current = true;
    fn();
  };
  const react = (emoji: string) => {
    onReact(emoji);
    onOpenChange(false);
  };

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onContextMenu={(e) => e.stopPropagation()}
          className={`absolute right-1 top-1 z-[1] rounded-full p-0.5 opacity-0 shadow-sm transition-opacity group-hover/bubble:opacity-100 focus-visible:opacity-100 data-[state=open]:opacity-100 [@media(pointer:coarse)]:opacity-100 ${buttonClassName}`}
          title={tr("Message options")}
          aria-label={tr("Message options")}
          data-testid="message-menu-button"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={4}
        collisionPadding={8}
        className="w-60 rounded-xl border-zinc-700 bg-zinc-900 p-1.5 text-zinc-100 shadow-xl"
        data-testid="message-menu"
        onCloseAutoFocus={(e) => {
          if (keepFocus.current) e.preventDefault();
          keepFocus.current = false;
        }}
      >
        {!deleted && (
          <>
            <div className="flex items-center justify-between gap-0.5 px-1 pb-1.5 pt-0.5" role="group" aria-label={tr("Reactions")}>
              {QUICK_REACTIONS.map((e) => (
                <button
                  key={e}
                  type="button"
                  onClick={() => react(e)}
                  className={`rounded-full px-1 py-0.5 text-xl leading-none transition-transform hover:scale-110 hover:bg-white/10 ${myReaction === e ? "bg-white/20" : ""}`}
                  aria-label={`React ${e}`}
                  aria-pressed={myReaction === e}
                >
                  {e}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setMore((v) => !v)}
                className="rounded-full bg-white/10 p-1.5 hover:bg-white/20"
                title={tr("More emojis")}
                aria-label={tr("More emojis")}
              >
                <Plus className="h-4 w-4" />
              </button>
            </div>
            {more && (
              // Typing in the emoji search must not move focus between menu rows.
              <div className="mb-1 text-foreground" onKeyDown={(e) => e.stopPropagation()}>
                <EmojiPicker onEmojiClick={(e: any) => react(e.emoji)} width="100%" height={320} />
              </div>
            )}
            <DropdownMenuSeparator className="bg-white/10" />
            <DropdownMenuItem className={itemCls} onSelect={run(onReply)}>
              <Reply className={iconCls} /> {tr("Reply")}
            </DropdownMenuItem>
            {canCopy && (
              <DropdownMenuItem className={itemCls} onSelect={run(onCopy)}>
                <Copy className={iconCls} /> {tr("Copy")}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem className={itemCls} onSelect={run(onForward)}>
              <Forward className={iconCls} /> {tr("Forward")}
            </DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onSelect={run(onPin)}>
              {pinned ? <PinOff className={iconCls} /> : <Pin className={iconCls} />} {pinned ? "Unpin" : "Pin"}
            </DropdownMenuItem>
            <DropdownMenuItem className={itemCls} onSelect={run(onStar)}>
              {starred ? <StarOff className={iconCls} /> : <Star className={iconCls} />} {starred ? "Unstar" : "Star"}
            </DropdownMenuItem>
          </>
        )}
        <DropdownMenuItem className={itemCls} onSelect={run(onSelect)}>
          <CheckSquare className={iconCls} /> {tr("Select")}
        </DropdownMenuItem>
        {!deleted && canCreateTask && onCreateTask && (
          <DropdownMenuItem className={itemCls} onSelect={run(onCreateTask)}>
            <ClipboardList className={iconCls} /> {tr("Create Task")}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator className="bg-white/10" />
        <DropdownMenuItem className={`${itemCls} text-red-400 focus:text-red-300`} onSelect={run(onDelete)}>
          <Trash2 className={iconCls} /> {tr("Delete")}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
};
