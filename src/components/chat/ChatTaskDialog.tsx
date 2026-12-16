// Chat message → "Create Task": a short task form filled from the message.
// The task is saved with POST /tasks (same rules and notifications as the Tasks
// page), then POST /chat/message/:id/task copies the message's files to it and
// posts a "📋 Task created" note in the chat.
import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Loader2, Paperclip } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { staffService } from "@/api/services/staff.service";
import { projectService } from "@/api/services/project.service";
import { customerService } from "@/api/services/customer.service";
import { chatService } from "@/api/services/chat.service";
import { useToast } from "@/hooks/use-toast";
import { tr } from "@/lib/i18nText";

export type ChatTaskSource = {
  _id: string;
  message: string;
  createdAt: string;
  sender: { _id: string; firstname: string; lastname: string };
  attachments?: { _id: string; name: string }[];
};

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  source: ChatTaskSource | null;
  /** Chat name shown in the description ("Rahul Shah" or the group name). */
  chatName: string;
  /** Pre-selected assignee: the other person in a 1-to-1 chat, else me. */
  defaultAssignee?: string;
  /** Called after the task is saved, with the chat note (if one was posted). */
  onCreated: (task: { _id: string; name: string }, note: any | null) => void;
};

const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** The task form's description is HTML (rich text editor): plain text → paragraphs. */
export const plainToHtml = (text: string) =>
  text
    .split(/\n{2,}/)
    .map((para) => `<p>${escapeHtml(para).replace(/\n/g, "<br>")}</p>`)
    .join("");

/** Task name from a message: its first line, at most 120 characters. */
export const taskNameFrom = (message: string, fallback = "Task from chat") => {
  const first = (message || "").split("\n").map((l) => l.trim()).find(Boolean) || "";
  if (!first) return fallback;
  return first.length > 120 ? `${first.slice(0, 117).trimEnd()}...` : first;
};

const today = () => format(new Date(), "yyyy-MM-dd");

export function ChatTaskDialog({ open, onOpenChange, source, chatName, defaultAssignee, onCreated }: Props) {
  const { toast } = useToast();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [assignees, setAssignees] = useState<string[]>([]);
  const [priority, setPriority] = useState("2");
  const [startdate, setStartdate] = useState(today());
  const [duedate, setDuedate] = useState("");
  const [relatedTo, setRelatedTo] = useState<"" | "project" | "customer">("");
  const [relId, setRelId] = useState("");
  const [copyFiles, setCopyFiles] = useState(true);
  const [postNote, setPostNote] = useState(true);
  const [saving, setSaving] = useState(false);

  // Fill the form each time it opens for a message.
  useEffect(() => {
    if (!open || !source) return;
    const who = `${source.sender.firstname || ""} ${source.sender.lastname || ""}`.trim();
    const when = format(new Date(source.createdAt), "dd MMM yyyy, hh:mm a");
    setName(taskNameFrom(source.message, source.attachments?.[0]?.name ? `File: ${source.attachments[0].name}` : undefined));
    setDescription(`${source.message || ""}${source.message ? "\n\n" : ""}— From chat with ${chatName}, message by ${who} on ${when}`);
    setAssignees(defaultAssignee ? [defaultAssignee] : []);
    setPriority("2");
    setStartdate(today());
    setDuedate("");
    setRelatedTo("");
    setRelId("");
    setCopyFiles(true);
    setPostNote(true);
  }, [open, source, chatName, defaultAssignee]);

  const { data: staff = [] } = useQuery<any[]>({ queryKey: ["staff-assignable"], queryFn: staffService.getAssignable, enabled: open });
  const { data: projects = [] } = useQuery<any[]>({
    queryKey: ["projects"],
    queryFn: async () => {
      const res: any = await projectService.getAll();
      return Array.isArray(res) ? res : res?.data || [];
    },
    enabled: open && relatedTo === "project",
  });
  const { data: customers = [] } = useQuery<any[]>({
    queryKey: ["customers"],
    queryFn: customerService.getAll,
    enabled: open && relatedTo === "customer",
  });

  const staffOptions = (Array.isArray(staff) ? staff : [])
    .filter((s: any) => s.active !== false)
    .map((s: any) => ({ label: `${s.firstname || ""} ${s.lastname || ""}`.trim() || s.email, value: s._id }));
  const projectOptions = (Array.isArray(projects) ? projects : []).map((p: any) => ({ label: p.name || "Project", value: p._id }));
  const customerList: any[] = Array.isArray(customers) ? customers : (customers as any)?.data || [];
  const customerOptions = customerList.map((c: any) => ({
    label: c.company || `${c.firstname || ""} ${c.lastname || ""}`.trim() || c.email,
    value: c._id,
  }));

  const fileCount = source?.attachments?.length || 0;

  const save = async () => {
    if (!source || saving) return;
    const title = name.trim();
    if (!title) return toast({ title: tr("Task name is required"), variant: "destructive" });
    if (title.length > 255) return toast({ title: tr("Task name must be at most 255 characters"), variant: "destructive" });
    if (duedate && startdate && duedate < startdate) return toast({ title: tr("Due date cannot be before the start date"), variant: "destructive" });
    if (relatedTo && !relId) return toast({ title: `Please choose the ${relatedTo}`, variant: "destructive" });

    setSaving(true);
    try {
      const task: any = await projectService.createTask({
        name: title,
        description: plainToHtml(description.trim()),
        assignees,
        priority: Number(priority),
        startdate,
        duedate,
        category: "To-Do",
        ...(relatedTo ? { related_to: relatedTo, rel_id: relId } : {}),
      });
      let note = null;
      try {
        const linked: any = await chatService.messageToTask(source._id, task._id, { copyFiles, postNote });
        note = linked?.note || null;
      } catch (err: any) {
        // The task exists; only the files / chat note failed.
        toast({ title: tr("Task created, but files or the chat note could not be added"), description: err?.message, variant: "destructive" });
      }
      toast({ title: tr("Task created"), description: title });
      onCreated({ _id: task._id, name: task.name || title }, note);
      onOpenChange(false);
    } catch (err: any) {
      toast({ title: tr("Could not create the task"), description: err?.message || "Please try again.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr("Create Task from message")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="chat-task-name" required>{tr("Task name")}</Label>
            <Input id="chat-task-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={255} />
          </div>
          <div className="space-y-1">
            <Label htmlFor="chat-task-desc">{tr("Description")}</Label>
            <Textarea id="chat-task-desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={5} />
          </div>
          <div className="space-y-1">
            <Label>{tr("Assign to")}</Label>
            <SearchableSelect options={staffOptions} value={assignees} onValueChange={setAssignees} multiple placeholder={tr("Select assignees")} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1">
              <Label>{tr("Priority")}</Label>
              <Select value={priority} onValueChange={setPriority}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">{tr("Low")}</SelectItem>
                  <SelectItem value="2">{tr("Medium")}</SelectItem>
                  <SelectItem value="3">{tr("High")}</SelectItem>
                  <SelectItem value="4">{tr("Urgent")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="chat-task-start">{tr("Start date")}</Label>
              <Input id="chat-task-start" type="date" value={startdate} onChange={(e) => setStartdate(e.target.value)} />
            </div>
            <div className="space-y-1">
              <Label htmlFor="chat-task-due">{tr("Due date")}</Label>
              <Input id="chat-task-due" type="date" value={duedate} min={startdate || undefined} onChange={(e) => setDuedate(e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label>{tr("Related to")}</Label>
              <Select value={relatedTo || "none"} onValueChange={(v) => { setRelatedTo(v === "none" ? "" : (v as any)); setRelId(""); }}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{tr("Nothing")}</SelectItem>
                  <SelectItem value="project">{tr("Project")}</SelectItem>
                  <SelectItem value="customer">{tr("Customer")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {relatedTo && (
              <div className="space-y-1">
                <Label required>{relatedTo === "project" ? "Project" : "Customer"}</Label>
                <SearchableSelect
                  options={relatedTo === "project" ? projectOptions : customerOptions}
                  value={relId}
                  onValueChange={setRelId}
                  placeholder={`Search ${relatedTo}...`}
                />
              </div>
            )}
          </div>
          {fileCount > 0 && (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={copyFiles} onCheckedChange={(v) => setCopyFiles(!!v)} />
              <Paperclip className="h-3.5 w-3.5 text-muted-foreground" />
              {tr("Attach the message's")} {fileCount === 1 ? "file" : `${fileCount} files`} {tr("to the task")}
            </label>
          )}
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox checked={postNote} onCheckedChange={(v) => setPostNote(!!v)} />
            {tr("Post \"📋 Task created\" in this chat")}
          </label>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>{tr("Cancel")}</Button>
          <Button onClick={save} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}{tr("Create Task")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
