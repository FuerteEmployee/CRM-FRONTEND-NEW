// "New post" / "Edit post" window: choose accounts, write text, hashtags,
// photos / videos, see a preview per platform, then save as draft, submit for
// approval, publish now or schedule. Platform rules are checked here and again
// on the server (services/publishers/*.validate).
import { useMemo, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle, Bookmark, CalendarClock, Check, FileText, Globe, Hash, Heart, ImagePlus, Link2, Loader2,
  MessageCircle, MoreHorizontal, Repeat2, Save, Send, Share2, Smile, ThumbsUp, Video, X,
} from "lucide-react";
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
  /** Page / channel id on the platform. */
  externalId?: string;
  /** Instagram only: the Facebook Page it is linked to. */
  linkedFacebookPageId?: string | null;
};

/** One row per business: a Facebook Page with its linked Instagram, or a single account. */
type AccountGroup = { key: string; main: PublishAccount; members: PublishAccount[] };
export const groupAccounts = (accounts: PublishAccount[]): AccountGroup[] => {
  const used = new Set<string>();
  const groups: AccountGroup[] = [];
  for (const page of accounts.filter((a) => a.platform === "facebook")) {
    const igs = accounts.filter((a) => a.platform === "instagram" && a.linkedFacebookPageId && a.linkedFacebookPageId === page.externalId);
    [page, ...igs].forEach((a) => used.add(a._id));
    groups.push({ key: page._id, main: page, members: [page, ...igs] });
  }
  for (const a of accounts) if (!used.has(a._id)) groups.push({ key: a._id, main: a, members: [a] });
  return groups;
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

const initials = (name?: string) =>
  (name || "?").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("");

function Avatar({ account, platform, size = 40 }: { account?: PublishAccount; platform: string; size?: number }) {
  return account?.profileImage ? (
    <img src={account.profileImage} alt="" className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  ) : (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold text-muted-foreground"
      style={{ width: size, height: size }}
    >
      {account ? initials(account.accountName) : <PlatformLogo platform={platform} size={size * 0.6} decorative />}
    </span>
  );
}

function MediaGrid({ media, square }: { media: PublishMedia[]; square?: boolean }) {
  if (!media.length) return null;
  const shown = media.slice(0, 4);
  const extra = media.length - shown.length;
  return (
    <div className={cn("grid gap-0.5 bg-muted", shown.length > 1 ? "grid-cols-2" : "grid-cols-1")}>
      {shown.map((m, i) => (
        <div key={i} className="relative">
          {m.type === "video" ? (
            <video src={m.url} className={cn("w-full bg-black object-cover", square ? "aspect-square" : "aspect-video")} muted />
          ) : (
            <img src={m.url} alt="" className={cn("w-full object-cover", square || shown.length > 1 ? "aspect-square" : "max-h-80")} />
          )}
          {extra > 0 && i === shown.length - 1 && (
            <span className="absolute inset-0 flex items-center justify-center bg-black/50 text-2xl font-semibold text-white">+{extra}</span>
          )}
        </div>
      ))}
    </div>
  );
}

/** Feed-style preview per platform (how the post will roughly look). */
function Preview({ platform, account, text, media, ytTitle }: { platform: string; account?: PublishAccount; text: string; media: PublishMedia[]; ytTitle: string }) {
  const name = account?.accountName || platformLabel(platform);
  if (platform === "instagram") {
    return (
      <div className="overflow-hidden rounded-xl border bg-card text-sm shadow-sm" data-testid={`preview-${platform}`}>
        <div className="flex items-center gap-2 px-3 py-2.5">
          <Avatar account={account} platform={platform} size={32} />
          <p className="truncate font-semibold">{account?.accountHandle || name}</p>
          <MoreHorizontal className="ml-auto h-4 w-4 text-muted-foreground" />
        </div>
        {media.length ? (
          <MediaGrid media={media.slice(0, 1)} square />
        ) : (
          <div className="flex aspect-square items-center justify-center bg-muted text-xs text-muted-foreground">{tr("Add a photo or video")}</div>
        )}
        <div className="flex items-center gap-3 px-3 pt-2.5 text-foreground">
          <Heart className="h-5 w-5" /><MessageCircle className="h-5 w-5" /><Send className="h-5 w-5" />
          <Bookmark className="ml-auto h-5 w-5" />
        </div>
        {text && (
          <p className="whitespace-pre-wrap break-words px-3 pb-3 pt-1.5">
            <span className="font-semibold">{account?.accountHandle || name} </span>
            {text}
          </p>
        )}
      </div>
    );
  }
  if (platform === "youtube") {
    return (
      <div className="overflow-hidden rounded-xl border bg-card text-sm shadow-sm" data-testid={`preview-${platform}`}>
        {media[0]?.type === "video" ? (
          <video src={media[0].url} className="aspect-video w-full bg-black object-cover" muted />
        ) : (
          <div className="flex aspect-video items-center justify-center bg-muted text-xs text-muted-foreground">{tr("Add one video")}</div>
        )}
        <div className="flex gap-3 p-3">
          <Avatar account={account} platform={platform} size={36} />
          <div className="min-w-0">
            <p className="line-clamp-2 font-semibold">{ytTitle || text.split("\n")[0] || tr("Video title")}</p>
            <p className="text-xs text-muted-foreground">{name} · {tr("Just now")}</p>
          </div>
        </div>
      </div>
    );
  }
  // Facebook and LinkedIn: page name, time, text, media, action bar.
  const actions = platform === "linkedin"
    ? [[ThumbsUp, tr("Like")], [MessageCircle, tr("Comment")], [Repeat2, tr("Repost")], [Send, tr("Send")]]
    : [[ThumbsUp, tr("Like")], [MessageCircle, tr("Comment")], [Share2, tr("Share")]];
  return (
    <div className="overflow-hidden rounded-xl border bg-card text-sm shadow-sm" data-testid={`preview-${platform}`}>
      <div className="flex items-start gap-2.5 p-3">
        <Avatar account={account} platform={platform} size={40} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold leading-tight">{name}</p>
          <p className="flex items-center gap-1 text-[11px] text-muted-foreground">
            {tr("Just now")} · <Globe className="h-3 w-3" />
          </p>
        </div>
        <MoreHorizontal className="h-4 w-4 text-muted-foreground" />
      </div>
      {text ? (
        <p className="whitespace-pre-wrap break-words px-3 pb-3">{text}</p>
      ) : !media.length ? (
        <p className="px-3 pb-3 text-muted-foreground">{tr("Your text will appear here.")}</p>
      ) : null}
      <MediaGrid media={media} />
      <div className="mx-3 flex border-t py-1">
        {actions.map(([Icon, label]: any) => (
          <span key={label} className="flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium text-muted-foreground">
            <Icon className="h-4 w-4" /> {label}
          </span>
        ))}
      </div>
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
  // Scheduling options, like the platform's own composer: publish now / schedule / draft.
  const [when, setWhen] = useState<"now" | "schedule" | "draft">(post?.scheduledAt ? "schedule" : "now");
  const [showTags, setShowTags] = useState(!!post?.hashtags?.length);
  const [showLink, setShowLink] = useState(!!post?.link);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const EMOJIS = ["😀", "😍", "🎉", "🔥", "👍", "🙏", "❤️", "✨", "📣", "✅", "🎁", "🪔"];
  const [showEmoji, setShowEmoji] = useState(false);
  const addEmoji = (e: string) => {
    const el = textRef.current;
    const at = el ? el.selectionStart : text.length;
    setText((t) => t.slice(0, at) + e + t.slice(at));
    setShowEmoji(false);
    requestAnimationFrame(() => el?.focus());
  };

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
    scheduledAt: when === "schedule" && scheduleAt ? new Date(scheduleAt).toISOString() : null,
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

  const allProblems = [...problems, ...serverProblems.filter((p) => !problems.includes(p))];
  const section = "rounded-xl border bg-card p-4 shadow-sm";

  return (
    <Dialog open={open} onOpenChange={(o) => !o && !busy && onClose()}>
      <DialogContent className="flex max-h-[94vh] max-w-6xl flex-col gap-0 overflow-hidden p-0" data-testid="social-composer">
        <DialogHeader className="border-b px-6 py-4">
          <DialogTitle>{post?._id ? tr("Edit post") : tr("Create post")}</DialogTitle>
          <DialogDescription>
            {approvalOn ? tr("Approval is on: your post goes to an approver before it is published.") : tr("Write once, publish to every account you choose.")}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(0,1fr)_400px]">
          {/* Left: the form */}
          <div className="min-h-0 space-y-4 overflow-y-auto bg-muted/30 p-5">
            {/* Post to */}
            <section className={section}>
              <h3 className="mb-3 text-sm font-semibold">{tr("Post to")}</h3>
              {accounts.length === 0 ? (
                <p className="text-sm text-muted-foreground">{tr("No connected accounts. An admin can connect them in Connected Accounts.")}</p>
              ) : (
                <div className="space-y-2">
                  {groupAccounts(accounts).map((g) => {
                    const anyOn = g.members.some((a) => accountIds.includes(a._id));
                    return (
                      <div
                        key={g.key}
                        className={cn("flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2.5", anyOn ? "border-primary bg-primary/5" : "")}
                        data-testid="post-to-group"
                      >
                        <Avatar account={g.main} platform={g.main.platform} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium">{g.main.accountName}</p>
                          {g.members.length > 1 && (
                            <p className="truncate text-xs text-muted-foreground">
                              {tr("Facebook Page + linked Instagram")} {g.members.find((m) => m.platform === "instagram")?.accountHandle || ""}
                            </p>
                          )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {g.members.map((a) => {
                            const on = accountIds.includes(a._id);
                            const warn = !a.canPublish || a.connectionStatus !== "connected";
                            return (
                              <button
                                key={a._id}
                                type="button"
                                onClick={() => toggle(a._id)}
                                aria-pressed={on}
                                aria-label={`${platformLabel(a.platform)}: ${a.accountName}`}
                                title={warn ? tr("Reconnect this account to allow posting") : a.accountName}
                                className={cn(
                                  "flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                                  on ? "border-primary bg-primary text-primary-foreground" : "hover:bg-muted"
                                )}
                              >
                                {on ? <Check className="h-3.5 w-3.5" /> : <PlatformLogo platform={a.platform} size={14} decorative />}
                                {platformLabel(a.platform)}
                                {warn && <AlertTriangle className={cn("h-3.5 w-3.5", on ? "text-amber-200" : "text-amber-500")} />}
                              </button>
                            );
                          })}
                        </div>
                      </div>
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
            </section>

            {/* Media */}
            <section className={section}>
              <h3 className="mb-1 text-sm font-semibold">{tr("Media")}</h3>
              <p className="mb-3 text-xs text-muted-foreground">{tr("Share photos or a video. Instagram posts need at least one.")}</p>
              {media.length > 0 && (
                <div className="mb-3 flex flex-wrap gap-2">
                  {media.map((m, i) => (
                    <div key={m.url + i} className="group relative h-24 w-24 overflow-hidden rounded-lg border bg-muted">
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
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button type="button" variant="outline" size="sm" className="gap-1.5" onClick={() => fileRef.current?.click()} disabled={uploading > 0}>
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4 text-emerald-600" />}
                  {uploading ? tr("Uploading") : tr("Add photo / video")}
                </Button>
              </div>
              <input
                ref={fileRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/quicktime,video/webm"
                className="hidden"
                onChange={(e) => onFiles(e.target.files)}
                data-testid="sc-file"
              />
            </section>

            {/* Post details */}
            <section className={section}>
              <h3 className="mb-3 text-sm font-semibold">{tr("Post details")}</h3>
              <div className="mb-1 flex items-center justify-between">
                <Label htmlFor="sc-text" className="text-xs text-muted-foreground">{tr("Caption / description")}</Label>
                <span className="flex gap-2 text-[11px] text-muted-foreground">
                  {platforms.filter((p) => LIMIT[p] < 10000).map((p) => (
                    <span key={p} className={cn(finalText.length > LIMIT[p] && "font-semibold text-destructive")}>
                      {platformLabel(p)} {finalText.length}/{LIMIT[p]}
                    </span>
                  ))}
                </span>
              </div>
              <div className="rounded-lg border focus-within:ring-2 focus-within:ring-ring">
                <Textarea
                  id="sc-text"
                  ref={textRef}
                  rows={6}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  placeholder={tr("What do you want to share?")}
                  className="resize-none border-0 shadow-none focus-visible:ring-0"
                />
                <div className="relative flex items-center gap-1 border-t px-2 py-1.5">
                  <button type="button" title={tr("Emoji")} onClick={() => setShowEmoji((v) => !v)} className="rounded p-1.5 text-muted-foreground hover:bg-muted"><Smile className="h-4 w-4" /></button>
                  <button type="button" title={tr("Hashtags")} onClick={() => setShowTags((v) => !v)} className={cn("rounded p-1.5 hover:bg-muted", showTags ? "text-primary" : "text-muted-foreground")}><Hash className="h-4 w-4" /></button>
                  <button type="button" title={tr("Link")} onClick={() => setShowLink((v) => !v)} className={cn("rounded p-1.5 hover:bg-muted", showLink ? "text-primary" : "text-muted-foreground")}><Link2 className="h-4 w-4" /></button>
                  {showEmoji && (
                    <div className="absolute bottom-full left-2 z-10 mb-1 grid grid-cols-6 gap-1 rounded-lg border bg-popover p-2 shadow-md">
                      {EMOJIS.map((e) => (
                        <button key={e} type="button" className="rounded p-1 text-lg hover:bg-muted" onClick={() => addEmoji(e)}>{e}</button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
              {(showTags || showLink) && (
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {showTags && (
                    <div>
                      <Label htmlFor="sc-tags" className="text-xs text-muted-foreground">{tr("Hashtags")}</Label>
                      <Input id="sc-tags" value={tagInput} onChange={(e) => setTagInput(e.target.value)} placeholder="#offer #newlaunch" />
                    </div>
                  )}
                  {showLink && (
                    <div>
                      <Label htmlFor="sc-link" className="text-xs text-muted-foreground">{tr("Link (optional)")}</Label>
                      <Input id="sc-link" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />
                    </div>
                  )}
                </div>
              )}

              {platforms.includes("youtube") && (
                <div className="mt-3 grid gap-3 rounded-lg border p-3 sm:grid-cols-[1fr_160px]">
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
            </section>

            {/* Scheduling options */}
            {canPublishNow && (
              <section className={section}>
                <h3 className="mb-3 text-sm font-semibold">{tr("Scheduling options")}</h3>
                <div className="space-y-2" role="radiogroup" aria-label={tr("Scheduling options")}>
                  {([
                    ["now", Send, tr("Publish right away"), tr("Your post goes live as soon as you press Publish.")],
                    ["schedule", CalendarClock, tr("Schedule"), tr("Pick a date and time; the CRM publishes it then.")],
                    ["draft", FileText, tr("Save as draft"), tr("Keep it here and finish later.")],
                  ] as const).map(([key, Icon, title, hint]) => (
                    <label key={key} className={cn("flex cursor-pointer items-start gap-3 rounded-lg border p-3", when === key ? "border-primary bg-primary/5" : "hover:bg-muted")}>
                      <input type="radio" name="sc-when" className="mt-1 accent-primary" checked={when === key} onChange={() => setWhen(key)} />
                      <Icon className="mt-0.5 h-4 w-4 text-muted-foreground" />
                      <span className="min-w-0">
                        <span className="block text-sm font-medium">{title}</span>
                        <span className="block text-xs text-muted-foreground">{hint}</span>
                      </span>
                    </label>
                  ))}
                </div>
                {when === "schedule" && (
                  <div className="mt-3 max-w-xs">
                    <Label htmlFor="sc-when" className="text-xs text-muted-foreground">{tr("Date and time")}</Label>
                    <Input id="sc-when" type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} />
                  </div>
                )}
              </section>
            )}

            {allProblems.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300" data-testid="sc-problems">
                {allProblems.map((p) => (
                  <li key={p} className="flex gap-1.5"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {p}</li>
                ))}
              </ul>
            )}
          </div>

          {/* Right: feed preview */}
          <div className="min-h-0 overflow-y-auto border-t bg-muted/60 p-5 lg:border-l lg:border-t-0">
            {platforms.length === 0 ? (
              <>
                <h3 className="mb-3 text-sm font-semibold">{tr("Preview")}</h3>
                <p className="rounded-lg border border-dashed bg-card p-8 text-center text-xs text-muted-foreground">{tr("Choose an account to see the preview.")}</p>
              </>
            ) : (
              <Tabs defaultValue={platforms[0]} key={platforms.join(",")}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold">{tr("Feed preview")}</h3>
                  <TabsList className="h-8">
                    {platforms.map((p) => (
                      <TabsTrigger key={p} value={p} className="h-6 gap-1 px-2 text-xs" title={platformLabel(p)}>
                        <PlatformLogo platform={p} size={14} decorative />
                        <span className="sr-only sm:not-sr-only">{platformLabel(p)}</span>
                      </TabsTrigger>
                    ))}
                  </TabsList>
                </div>
                {platforms.map((p) => (
                  <TabsContent key={p} value={p} className="mt-0">
                    <Preview platform={p} account={chosen.find((a) => a.platform === p)} text={finalText} media={media} ytTitle={ytTitle} />
                  </TabsContent>
                ))}
                <p className="mt-3 text-[11px] text-muted-foreground">{tr("Preview is approximate; each platform may show it slightly differently.")}</p>
              </Tabs>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t bg-background px-6 py-3">
          <Button variant="ghost" onClick={onClose} disabled={busy}>{tr("Cancel")}</Button>
          {(!canPublishNow || when !== "draft") && (
            <Button variant="outline" onClick={() => save.mutate("draft")} disabled={busy} className="gap-1.5">
              <Save className="h-4 w-4" /> {tr("Save draft")}
            </Button>
          )}
          {approvalOn && !approvedAlready && (
            <Button onClick={() => save.mutate("submit")} disabled={busy || problems.length > 0} className="gap-1.5">
              <Send className="h-4 w-4" /> {tr("Submit for approval")}
            </Button>
          )}
          {canPublishNow && when === "draft" && (
            <Button onClick={() => save.mutate("draft")} disabled={busy} className="gap-1.5">
              <Save className="h-4 w-4" /> {tr("Save draft")}
            </Button>
          )}
          {canPublishNow && when === "schedule" && (
            <Button onClick={() => save.mutate("schedule")} disabled={busy || problems.length > 0 || !scheduleValid} className="gap-1.5" title={scheduleValid ? "" : tr("Pick a future date and time")}>
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarClock className="h-4 w-4" />} {tr("Schedule")}
            </Button>
          )}
          {canPublishNow && when === "now" && (
            <Button onClick={() => save.mutate("publish")} disabled={busy || problems.length > 0} className="gap-1.5">
              {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />} {tr("Publish now")}
            </Button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
