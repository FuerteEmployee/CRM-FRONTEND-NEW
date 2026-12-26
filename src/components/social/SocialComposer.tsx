// "New post" / "Edit post" window: choose accounts, write text, hashtags,
// photos / videos, see a preview per platform, then save as draft, submit for
// approval, publish now or schedule. Platform rules are checked here and again
// on the server (services/publishers/*.validate).
import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, CalendarClock, ImagePlus, Loader2, Send, Save, Video, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { socialService } from "@/api/services/social.service";
import { useToast } from "@/hooks/use-toast";
import { PlatformLogo, platformLabel } from "./SocialShared";
import { tr } from "@/lib/i18nText";
import { cn } from "@/lib/utils";

export type PublishMedia = {
  url: string;
  type: "image" | "video";
  mimeType?: string;
  fileName?: string;
  size?: number;
  storage?: string;
  publicId?: string;
};
export type PublishAccount = {
  _id: string;
  platform: string;
  accountName: string;
  accountHandle?: string;
  profileImage?: string;
  connectionStatus: string;
  canPublish: boolean;
};
export type PublishMeta = {
  requireApproval: boolean;
  can: { create: boolean; publish: boolean; approve: boolean; reply: boolean };
  accounts: PublishAccount[];
};
export type PublishPost = {
  _id: string;
  text: string;
  hashtags: string[];
  link: string;
  media: PublishMedia[];
  youtube?: { title: string; privacy: "public" | "unlisted" | "private" };
  targets: {
    socialAccountId: string;
    platform: string;
    accountName: string;
    status: string;
    permalink?: string;
    error?: string;
    externalPostId?: string;
  }[];
  status: string;
  scheduledAt?: string | null;
  approvedAt?: string | null;
  createdBy?: string;
  createdByName?: string;
  approvedByName?: string;
  rejectedByName?: string;
  rejectionReason?: string;
  publishedByName?: string;
  publishedAt?: string | null;
  updatedAt?: string;
  createdAt?: string;
};

/** Same text the server sends: caption, then new hashtags, then the link. */
export const composeText = (text: string, hashtags: string[], link: string) => {
  const t = text.trim();
  const tags = hashtags
    .map((h) => h.replace(/^#+/, "").trim())
    .filter(Boolean)
    .filter((h) => !new RegExp(`#${h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(t))
    .map((h) => `#${h}`);
  return [t, tags.join(" "), link && !t.includes(link) ? link : ""].filter(Boolean).join("\n\n");
};
const hashtagCount = (s: string) => (s.match(/(^|\s)#[^\s#]+/g) || []).length;
const isJpeg = (m: PublishMedia) =>
  m.type === "image" && (m.storage === "cloudinary" || /jpe?g/i.test(m.mimeType || "") || /\.jpe?g($|\?)/i.test(m.url));

/** Platform rules (mirror of the server's publishers). */
export const problemsFor = (platforms: string[], text: string, media: PublishMedia[]) => {
  const out: string[] = [];
  const images = media.filter((m) => m.type === "image");
  const videos = media.filter((m) => m.type === "video");
  for (const p of new Set(platforms)) {
    if (p === "facebook") {
      if (!text && !media.length) out.push(tr("Facebook: write some text or add a photo / video."));
      if (videos.length > 1) out.push(tr("Facebook: only one video per post."));
      if (videos.length && images.length) out.push(tr("Facebook: photos or one video, not both."));
      if (images.length > 10) out.push(tr("Facebook: at most 10 photos."));
    }
    if (p === "instagram") {
      if (!media.length) out.push(tr("Instagram: add at least one photo or video."));
      if (media.length > 10) out.push(tr("Instagram: at most 10 photos / videos."));
      if (text.length > 2200) out.push(tr("Instagram: caption at most 2,200 characters."));
      if (hashtagCount(text) > 30) out.push(tr("Instagram: at most 30 hashtags."));
      if (images.some((m) => !isJpeg(m))) out.push(tr("Instagram: photos must be JPEG (.jpg)."));
    }
    if (p === "linkedin") {
      if (!text && !media.length) out.push(tr("LinkedIn: write some text or add a photo / video."));
      if (videos.length > 1) out.push(tr("LinkedIn: only one video per post."));
      if (videos.length && images.length) out.push(tr("LinkedIn: photos or one video, not both."));
      if (text.length > 3000) out.push(tr("LinkedIn: text at most 3,000 characters."));
    }
    if (p === "youtube") {
      if (videos.length !== 1 || media.length !== 1) out.push(tr("YouTube: add exactly one video (no photo or text-only posts)."));
      if (text.length > 5000) out.push(tr("YouTube: description at most 5,000 characters."));
    }
  }
  return out;
};

const LIMIT: Record<string, number> = { instagram: 2200, linkedin: 3000, youtube: 5000, facebook: 63206 };

const toLocalInput = (iso?: string | null) => {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function Preview({ platform, account, text, media, ytTitle }: { platform: string; account?: PublishAccount; text: string; media: PublishMedia[]; ytTitle: string }) {
  const first = media[0];
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-sm shadow-sm" data-testid={`preview-${platform}`}>
      <div className="flex items-center gap-2 p-3">
        <PlatformLogo platform={platform} size={22} />
        <div className="min-w-0">
          <p className="truncate font-semibold">{account?.accountName || platformLabel(platform)}</p>
          <p className="text-[11px] text-muted-foreground">{tr("Just now")}</p>
        </div>
      </div>
      {platform === "youtube" && <p className="px-3 pb-1 font-semibold">{ytTitle || text.split("\n")[0] || tr("Video title")}</p>}
      {platform !== "instagram" && text && <p className="whitespace-pre-wrap break-words px-3 pb-3">{text}</p>}
      {first && (
        <div className={cn("grid gap-0.5 bg-muted", media.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
          {media.slice(0, 4).map((m, i) =>
            m.type === "video" ? (
              <video key={i} src={m.url} className="aspect-video w-full bg-black object-cover" muted />
            ) : (
              <img key={i} src={m.url} alt="" className={cn("w-full object-cover", platform === "instagram" ? "aspect-square" : "max-h-72")} />
            )
          )}
        </div>
      )}
      {platform === "instagram" && text && (
        <p className="whitespace-pre-wrap break-words p-3">
          <span className="font-semibold">{account?.accountHandle || account?.accountName} </span>
          {text}
        </p>
      )}
    </div>
  );
}

export function SocialComposer({
  open,
  onClose,
  meta,
  post,
}: {
  open: boolean;
  onClose: () => void;
  meta: PublishMeta;
  post?: PublishPost | null;
}) {
  const { toast } = useToast();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [accountIds, setAccountIds] = useState<string[]>(post?.targets.map((t) => String(t.socialAccountId)) || []);
  const [text, setText] = useState(post?.text || "");
  const [tagInput, setTagInput] = useState((post?.hashtags || []).map((h) => `#${h}`).join(" "));
  const [link, setLink] = useState(post?.link || "");
  const [media, setMedia] = useState<PublishMedia[]>(post?.media || []);
  const [ytTitle, setYtTitle] = useState(post?.youtube?.title || "");
  const [ytPrivacy, setYtPrivacy] = useState<"public" | "unlisted" | "private">(post?.youtube?.privacy || "public");
  const [scheduleAt, setScheduleAt] = useState(toLocalInput(post?.scheduledAt));
  const [uploading, setUploading] = useState(0);
  const [serverProblems, setServerProblems] = useState<string[]>([]);

  const accounts = meta.accounts;
  const chosen = accounts.filter((a) => accountIds.includes(a._id));
  const platforms = [...new Set(chosen.map((a) => a.platform))];
  const hashtags = tagInput.split(/[\s,]+/).map((t) => t.replace(/^#+/, "")).filter(Boolean);
  const finalText = composeText(text, hashtags, link.trim());
  const problems = useMemo(() => [...(chosen.length ? [] : [tr("Choose at least one account.")]), ...problemsFor(platforms, finalText, media)], [chosen.length, platforms, finalText, media]);
  const needsReconnect = chosen.filter((a) => !a.canPublish || a.connectionStatus !== "connected");

  const approvalOn = meta.requireApproval && !meta.can.approve;
  const approvedAlready = !!post?.approvedAt && ["approved", "scheduled", "failed", "partially_published"].includes(post?.status || "");
  const canPublishNow = meta.can.publish && (!approvalOn || approvedAlready);

  const body = () => ({
    text,
    hashtags,
    link: link.trim(),
    media,
    youtube: { title: ytTitle, privacy: ytPrivacy },
    accountIds,
    scheduledAt: scheduleAt ? new Date(scheduleAt).toISOString() : null,
  });

  const save = useMutation({
    mutationFn: async (action: "draft" | "submit" | "publish" | "schedule") => {
      const saved: any = post?._id ? await socialService.updatePublishPost(post._id, body()) : await socialService.createPublishPost(body());
      const id = saved.post._id;
      if (action === "submit") await socialService.publishPostAction(id, "submit");
      if (action === "publish") await socialService.publishPostAction(id, "publish");
      if (action === "schedule") await socialService.publishPostAction(id, "schedule", { scheduledAt: new Date(scheduleAt).toISOString() });
      return action;
    },
    onSuccess: (action) => {
      qc.invalidateQueries({ queryKey: ["social-publish"] });
      const msg = {
        draft: tr("Draft saved"),
        submit: tr("Sent for approval"),
        publish: tr("Publishing started"),
        schedule: tr("Post scheduled"),
      }[action];
      toast({ title: msg });
      onClose();
    },
    onError: (err: any) => {
      setServerProblems(err?.response?.data?.problems || []);
      toast({ title: err?.message || tr("Could not save the post"), variant: "destructive" });
      qc.invalidateQueries({ queryKey: ["social-publish"] });
    },
  });

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    for (const file of Array.from(files)) {
      setUploading((n) => n + 1);
      try {
        const res: any = await socialService.uploadPublishMedia(file);
        setMedia((m) => [...m, res.media]);
      } catch (err: any) {
        toast({ title: `${file.name}: ${err?.message || tr("Upload failed")}`, variant: "destructive" });
      } finally {
        setUploading((n) => n - 1);
      }
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const toggle = (id: string) => setAccountIds((ids) => (ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id]));
  const busy = save.isPending || uploading > 0;
  const scheduleValid = !!scheduleAt && new Date(scheduleAt).getTime() > Date.now() + 60_000;

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="max-h-[92vh] max-w-5xl overflow-y-auto" data-testid="social-composer">
        <DialogHeader>
          <DialogTitle>{post?._id ? tr("Edit post") : tr("New post")}</DialogTitle>
          <DialogDescription>
            {approvalOn ? tr("Approval is on: your post goes to an approver before it is published.") : tr("Write once, publish to every account you choose.")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="space-y-4">
            {/* Accounts */}
            <div>
              <Label className="mb-2 block">{tr("Post to")}</Label>
              {accounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{tr("No connected accounts. An admin can connect them in Connected Accounts.")}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {accounts.map((a) => {
                    const on = accountIds.includes(a._id);
                    return (
                      <button
                        key={a._id}
                        type="button"
                        onClick={() => toggle(a._id)}
                        aria-pressed={on}
                        className={cn(
                          "flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs transition-colors",
                          on ? "border-primary bg-primary/10 font-medium" : "hover:bg-muted"
                        )}
                      >
                        <PlatformLogo platform={a.platform} size={16} decorative />
                        <span className="max-w-[160px] truncate">{a.accountName}</span>
                        {(!a.canPublish || a.connectionStatus !== "connected") && <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
                      </button>
                    );
                  })}
                </div>
              )}
              {needsReconnect.length > 0 && (
                <p className="mt-2 flex items-start gap-1.5 text-xs text-amber-600">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                  {tr("Reconnect these accounts in Connected Accounts to allow posting:")} {needsReconnect.map((a) => a.accountName).join(", ")}
                </p>
              )}
            </div>

            {/* Text */}
            <div>
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="sc-text">{tr("Caption / description")}</Label>
                <span className="flex gap-2 text-[11px] text-muted-foreground">
                  {platforms.filter((p) => LIMIT[p] < 10000).map((p) => (
                    <span key={p} className={cn(finalText.length > LIMIT[p] && "font-semibold text-destructive")}>
                      {platformLabel(p)} {finalText.length}/{LIMIT[p]}
                    </span>
                  ))}
                </span>
              </div>
              <Textarea id="sc-text" rows={6} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr("What do you want to share?")} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <Label htmlFor="sc-tags">{tr("Hashtags")}</Label>
                <Input id="sc-tags" value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="#offer #newlaunch" />
              </div>
              <div>
                <Label htmlFor="sc-link">{tr("Link (optional)")}</Label>
                <Input id="sc-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
              </div>
            </div>

            {/* Media */}
            <div>
              <Label className="mb-2 block">{tr("Photos / videos")}</Label>
              <div className="flex flex-wrap gap-2">
                {media.map((m, i) => (
                  <div key={m.url + i} className="group relative h-20 w-20 overflow-hidden rounded-lg border bg-muted">
                    {m.type === "video" ? (
                      <div className="flex h-full w-full items-center justify-center text-muted-foreground"><Video className="h-6 w-6" /></div>
                    ) : (
                      <img src={m.url} alt={m.fileName || ""} className="h-full w-full object-cover" />
                    )}
                    <button
                      type="button"
                      onClick={() => setMedia((list) => list.filter((_, j) => j !== i))}
                      className="absolute right-1 top-1 rounded-full bg-black/60 p-0.5 text-white"
                      aria-label={tr("Remove")}
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border border-dashed text-[11px] text-muted-foreground hover:bg-muted"
                >
                  {uploading ? <Loader2 className="h-5 w-5 animate-spin" /> : <ImagePlus className="h-5 w-5" />}
                  {uploading ? tr("Uploading") : tr("Add")}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
                  className="hidden"
                  onChange={(e) => onFiles(e.target.files)}
                  data-testid="sc-file"
                />
              </div>
            </div>

            {platforms.includes("youtube") && (
              <div className="grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_160px]">
                <div>
                  <Label htmlFor="sc-yt">{tr("YouTube title")}</Label>
                  <Input id="sc-yt" maxLength={100} value={ytTitle} onChange={(e) => setYtTitle(e.target.value)} />
                </div>
                <div>
                  <Label>{tr("Visibility")}</Label>
                  <Select value={ytPrivacy} onValueChange={(v: any) => setYtPrivacy(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="public">{tr("Public")}</SelectItem>
                      <SelectItem value="unlisted">{tr("Unlisted")}</SelectItem>
                      <SelectItem value="private">{tr("Private")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}

            <div className="max-w-xs">
              <Label htmlFor="sc-when" className="flex items-center gap-1.5"><CalendarClock className="h-3.5 w-3.5" /> {tr("Schedule (optional)")}</Label>
              <Input id="sc-when" type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
            </div>

            {[...problems, ...serverProblems.filter((p) => !problems.includes(p))].length > 0 && (
              <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300" data-testid="sc-problems">
                {[...problems, ...serverProblems.filter((p) => !problems.includes(p))].map((p) => (
                  <li key={p} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Preview */}
          <div className="space-y-2">
            <Label>{tr("Preview")}</Label>
            {platforms.length === 0 ? (
              <p className="rounded-lg border border-dashed p-6 text-center text-xs text-muted-foreground">{tr("Choose an account to see the preview.")}</p>
            ) : (
              <Tabs defaultValue={platforms[0]} key={platforms.join(",")}>
                <TabsList className="w-full">
                  {platforms.map((p) => (
                    <TabsTrigger key={p} value={p} className="flex-1 gap-1 text-xs">
                      <PlatformLogo platform={p} size={14} decorative /> {platformLabel(p)}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {platforms.map((p) => (
                  <TabsContent key={p} value={p}>
                    <Preview platform={p} account={chosen.find((a) => a.platform === p)} text={finalText} media={media} ytTitle={ytTitle} />
                  </TabsContent>
                ))}
              </Tabs>
            )}
          </div>
        </div>

        <div className="mt-2 flex flex-wrap justify-end gap-2 border-t pt-4">
          <Button variant="ghost" onClick={onClose} disabled={busy}>{tr("Cancel")}</Button>
          <Button variant="outline" onClick={() => save.mutate("draft")} disabled={busy} className="gap-1.5">
            <Save className="h-4 w-4" /> {tr("Save draft")}
          </Button>
          {approvalOn && !approvedAlready && (
            <Button onClick={() => save.mutate("submit")} disabled={busy || problems.length > 0} className="gap-1.5">
              <Send className="h-4 w-4" /> {tr("Submit for approval")}
            </Button>
          )}
          {canPublishNow && (
            <>
              <Button variant="outline" onClick={() => save.mutate("schedule")} disabled={busy || problems.length > 0 || !scheduleValid} className="gap-1.5" title={scheduleValid ? "" : tr("Pick a future date and time")}>
                <CalendarClock className="h-4 w-4" /> {tr("Schedule")}
              </Button>
              <Button onClick={() => save.mutate("publish")} disabled={busy || problems.length > 0} className="gap-1.5">
                {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {tr("Publish now")}
              </Button>
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

