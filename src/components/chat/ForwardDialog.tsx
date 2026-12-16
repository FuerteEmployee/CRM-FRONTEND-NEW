// "Forward" from the message menu or the selection bar: pick up to 10 chats
// (people and groups) and send copies of the chosen messages there.
import { useEffect, useState } from "react";
import { Forward, Loader2, Search, Users as UsersIcon } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { ScrollArea } from "@/components/ui/scroll-area";
import { tr } from "@/lib/i18nText";

export const MAX_FORWARD_TARGETS = 10;

export interface ForwardContact {
  _id: string;
  firstname: string;
  lastname?: string;
  email?: string;
  isGroup?: boolean;
}

export interface ForwardTarget {
  id: string;
  isGroup: boolean;
}

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  contacts: ForwardContact[];
  /** How many messages are being forwarded (shown in the title). */
  count: number;
  onSend: (targets: ForwardTarget[]) => Promise<void>;
};

const nameOf = (c: ForwardContact) => (c.isGroup ? c.firstname : `${c.firstname} ${c.lastname || ""}`.trim());

export const ForwardDialog = ({ open, onOpenChange, contacts, count, onSend }: Props) => {
  const [search, setSearch] = useState("");
  const [picked, setPicked] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setSearch("");
      setPicked([]);
    }
  }, [open]);

  const term = search.trim().toLowerCase();
  const list = contacts.filter((c) => !term || nameOf(c).toLowerCase().includes(term) || (!c.isGroup && (c.email || "").toLowerCase().includes(term)));
  const full = picked.length >= MAX_FORWARD_TARGETS;

  const toggle = (id: string, on: boolean) =>
    setPicked((prev) => (on ? (prev.includes(id) || prev.length >= MAX_FORWARD_TARGETS ? prev : [...prev, id]) : prev.filter((x) => x !== id)));

  const send = async () => {
    if (!picked.length || sending) return;
    const targets = picked
      .map((id) => contacts.find((c) => c._id === id))
      .filter(Boolean)
      .map((c) => ({ id: c!._id, isGroup: !!c!.isGroup }));
    setSending(true);
    try {
      await onSend(targets);
    } finally {
      setSending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => !sending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{tr("Forward")} {count === 1 ? "message" : `${count} messages`} {tr("to…")}</DialogTitle>
          <DialogDescription>{tr("Choose up to")} {MAX_FORWARD_TARGETS} {tr("chats.")}</DialogDescription>
        </DialogHeader>
        <div className="relative">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr("Search people and groups...")}
            className="pl-9 h-9"
            aria-label={tr("Search chats to forward to")}
          />
        </div>
        <ScrollArea className="h-[280px] rounded-md border p-1">
          {list.length === 0 && <p className="p-4 text-center text-sm text-muted-foreground">{tr("No chats match \"")}{search.trim()}".</p>}
          {list.map((c) => {
            const checked = picked.includes(c._id);
            const id = `forward-${c._id}`;
            return (
              <label key={c._id} htmlFor={id} className="flex cursor-pointer items-center gap-3 rounded-md px-2 py-2 hover:bg-muted/60">
                <Checkbox
                  id={id}
                  checked={checked}
                  disabled={!checked && full}
                  onCheckedChange={(v) => toggle(c._id, v === true)}
                  aria-label={nameOf(c)}
                />
                {c.isGroup && <UsersIcon className="h-4 w-4 text-muted-foreground" />}
                <span className="truncate text-sm">{nameOf(c)}</span>
              </label>
            );
          })}
        </ScrollArea>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-muted-foreground">
            {picked.length} of {MAX_FORWARD_TARGETS} selected
          </span>
          <Button onClick={send} disabled={!picked.length || sending} className="gap-2">
            {sending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Forward className="h-4 w-4" />}
            {tr("Send")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
};
