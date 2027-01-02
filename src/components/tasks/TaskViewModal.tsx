import { useState, useRef, useEffect, useMemo } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from "@/components/ui/dialog";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { RichTextContent } from "@/components/shared/RichTextContent";
import { Linkify } from "@/components/chat/LinkifiedText";
import {
  Check,
  List,
  Timer,
  Plus,
  HelpCircle,
  Bell,
  Users,
  Paperclip,
  ChevronDown,
  ChevronUp,
  X,
  Edit2,
  Copy,
  Loader2
} from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { formatDate } from "@/lib/dateFormat";
import { useMutation, useQueryClient, useQuery } from "@tanstack/react-query";
import { taskService } from "@/api/services/task.service";
import { utilityService } from "@/api/services/utility.service";
import { timeEntryService } from "@/api/services/time_entry.service";
import { reminderService } from "@/api/services/reminder.service";
import { fileService } from "@/api/services/file.service";
import { useToast } from "@/hooks/use-toast";
import { useCurrency } from "@/context/CurrencyContext";
import { usePermissions } from "@/hooks/usePermissions";
import { useSettings } from "@/context/SettingsContext";
import { useTick, useWorkTimer } from "@/context/WorkTimerContext";
import { isTrinetraPilotUser } from "@/lib/trinetraPilot";
import { InquiryOutcomeDialog } from "@/components/tasks/InquiryOutcomeDialog";
import { TaskAttachments } from "@/components/tasks/TaskAttachments";
import { TaskVoiceNotes, isAudioFile } from "@/components/tasks/TaskVoiceNotes";
import { useReminderSettings } from "@/lib/reminderSettings";
import { ReminderQuickTimes, ReminderReadyText } from "@/components/reminders/ReminderQuickFill";
import { formatDuration, formatHours } from "@/lib/duration";
import { uploadFileUrl } from "@/lib/uploadUrl";
import { newestStaffFirst } from "@/lib/staffOrder";
import { tr } from "@/lib/i18nText";

interface TaskViewModalProps {
  isOpen: boolean;
  onClose: () => void;
  task: any;
  staffOptions: any[]; // active staff — offered in pickers
  allStaffOptions?: any[]; // every staff incl. inactive — used only to show names
  allTasks?: any[]; // for references if needed
  /** "⋯" menu → Edit. Given by the Tasks page (opens its Edit Task form);
   *  elsewhere the menu opens the Tasks page with that form. */
  onEdit?: (task: any) => void;
  /** "⋯" menu → Copy: a new task pre-filled from this one. */
  onCopy?: (task: any) => void;
}

const taskStatusConfig = [
  { id: 1, label: "Not Started", bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
  { id: 2, label: "In Progress", bg: "bg-blue-50", text: "text-blue-700", border: "border-blue-200" },
  { id: 3, label: "Testing", bg: "bg-purple-50", text: "text-purple-700", border: "border-purple-200" },
  { id: 4, label: "Awaiting Feedback", bg: "bg-yellow-50", text: "text-yellow-700", border: "border-yellow-200" },
  { id: 5, label: "Complete", bg: "bg-green-50", text: "text-green-700", border: "border-green-200" },
];

const priorityLabels: Record<number, string> = {
  1: "Low",
  2: "Medium",
  3: "High",
  4: "Urgent",
};

export const TaskViewModal = ({ isOpen, onClose, task, staffOptions, allStaffOptions, onEdit, onCopy }: TaskViewModalProps) => {
  // Assign / follower pickers: newest staff first.
  const pickerStaff = useMemo(() => newestStaffFirst(staffOptions, (s: any) => s.value), [staffOptions]);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const { symbol } = useCurrency();
  const { user, isAdmin, isModuleEnabled, can } = usePermissions();
  const navigate = useNavigate();
  const location = useLocation();
  // "⋯" menu next to Task Info — same rights as the Actions column on the Tasks page.
  const canEditTask = isAdmin || !!can?.("Tasks", "Edit");
  const canCopyTask = !task?.isTodo && (isAdmin || !!can?.("Tasks", "Create"));
  const runMenuAction = (action: "edit" | "copy") => {
    const handler = action === "edit" ? onEdit : onCopy;
    onClose();
    if (handler) return handler(task);
    // Opened outside the Tasks page (project / lead / overview): the Tasks page
    // opens the same form from ?taskId=…&action=edit|copy.
    const prefix = location.pathname.startsWith("/staff") ? "/staff" : "/admin";
    navigate(`${prefix}/tasks?taskId=${task._id}&action=${action}`);
  };
  // Which project / customer / lead the task belongs to (rel_name comes from the API).
  const related = (() => {
    if (!task?.rel_type || !task?.rel_id) return null;
    const relObj = typeof task.rel_id === "object" ? task.rel_id : null;
    const relId = String(relObj?._id ?? task.rel_id);
    const name = task.rel_name || relObj?.name || relObj?.company;
    const prefix = location.pathname.startsWith("/staff") ? "/staff" : "/admin";
    const kinds: Record<string, { label: string; path: string }> = {
      project: { label: "Project", path: `${prefix}/projects/view/${relId}` },
      customer: { label: "Customer", path: `${prefix}/customers/${relId}` },
      lead: { label: "Lead", path: `${prefix}/leads/${relId}` },
    };
    const kind = kinds[task.rel_type];
    if (!kind) return null;
    // Record deleted or not readable: still say what it was linked to, without a link.
    return name ? { ...kind, name } : { label: kind.label, name: tr("(not found)"), path: "" };
  })();
  // "Every 1 Week · next 24 Dec · 2 / 5 done" for a repeating task; copies say where they came from.
  const repeatText = (() => {
    if (task?.recurring_from) return tr("Created by a recurring task");
    if (!task?.repeat_every || task.repeat_every === "none") return "";
    const presets: Record<string, string> = { "1_week": "1 Week", "2_weeks": "2 Weeks", "1_month": "1 Month", "2_months": "2 Months", "3_months": "3 Months", "6_months": "6 Months", "1_year": "1 Year" };
    const units: Record<string, string> = { day: "Day(s)", week: "Week(s)", month: "Month(s)", year: "Year(s)" };
    const every = task.repeat_every === "custom" ? `${task.repeat_every_custom || 1} ${tr(units[task.repeat_type_custom] || "Day(s)")}` : tr(presets[task.repeat_every] || task.repeat_every);
    const parts = [`${tr("Every")} ${every}`];
    if (task.next_recurring_date) parts.push(`${tr("next")} ${new Date(task.next_recurring_date).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" })}`);
    parts.push(Number(task.cycles) > 0 ? `${task.total_cycles || 0} / ${task.cycles} ${tr("done")}` : tr("no end"));
    return parts.join(" · ");
  })();
  const isPilot = isTrinetraPilotUser(user?.email);
  // Branch is sourced from the HRMS module — only show it when the
  // tenant's plan actually includes HRMS, even for a pilot-flagged user.
  const canUseBranch = isPilot && isModuleEnabled("hrms");
  const [newChecklist, setNewChecklist] = useState("");
  const [newComment, setNewComment] = useState("");
  const [isEditingDesc, setIsEditingDesc] = useState(false);
  const [descText, setDescText] = useState(task?.description || "");
  const [showReminders, setShowReminders] = useState(true);
  const [showAssignees, setShowAssignees] = useState(true);
  const [showFollowers, setShowFollowers] = useState(true);
  const [isEditingAssignees, setIsEditingAssignees] = useState(false);
  const [isEditingFollowers, setIsEditingFollowers] = useState(false);

  const [isAddReminderOpen, setIsAddReminderOpen] = useState(false);
  const [editingReminderId, setEditingReminderId] = useState<string | null>(null);
  const [reminderDate, setReminderDate] = useState("");
  const [reminderStaffId, setReminderStaffId] = useState("");
  const [reminderDescription, setReminderDescription] = useState("");
  const [reminderNotifyEmail, setReminderNotifyEmail] = useState(false);
  // Setup > Settings > Reminders: quick times, ready texts, default staff.
  const reminderDefaults = useReminderSettings();

  const [isOutcomeOpen, setIsOutcomeOpen] = useState(false);
  const [dragOver, setDragOver] = useState(false); // file drop box highlight
  const [isAddChecklistOpen, setIsAddChecklistOpen] = useState(false);
  const [checklistTitle, setChecklistTitle] = useState("");
  const [checklistAssignedTo, setChecklistAssignedTo] = useState("");

  // Task timer: real tasks use the server timer (context/WorkTimerContext) so it
  // keeps running when this popup closes or the page reloads, and shows in the
  // top bar. To-do items (not real tasks) keep the old popup-only timer.
  const work = useWorkTimer();
  const [localTimerRunning, setIsTimerRunning] = useState(false);
  const { getSetting } = useSettings();
  // Setup > Settings > Tasks > "Modal Width Class".
  const modalWidthClass = ({ "modal-lg": "max-w-[1000px]", "modal-xl": "max-w-[1200px]", "modal-xxl": "max-w-[1400px]" } as Record<string, string>)[
    String(getSetting("taskModalWidthClass", "modal-lg") || "modal-lg").trim()
  ] || "max-w-[1000px]";
  const [localStartMs, setTimerStartMs] = useState<number | null>(null);
  const [localElapsed, setElapsedSeconds] = useState(0);
  const serverTimerHere = !!task && !task.isTodo && work.enabled && work.status?.taskTimer?.taskId === String(task?._id);
  const useServerTimer = !!task && !task.isTodo && work.enabled;
  const isTimerRunning = useServerTimer ? serverTimerHere : localTimerRunning;
  const timerStartMs = useServerTimer ? (serverTimerHere ? new Date(work.status!.taskTimer!.start).getTime() : null) : localStartMs;
  useTick(useServerTimer && serverTimerHere);
  const elapsedSeconds = useServerTimer ? (timerStartMs ? Math.max(0, Math.floor((work.now() - timerStartMs) / 1000)) : 0) : localElapsed;
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { data: timesheets = [] } = useQuery({
    queryKey: ["timesheets", task?._id],
    queryFn: async () => {
      if (!task) return [];
      const res = await timeEntryService.getTimeEntries();
      const allEntries = Array.isArray(res) ? res : res?.data || [];
      return allEntries.filter((te: any) => te.task === task._id);
    },
    enabled: !!task && isOpen
  });

  const { data: reminders = [] } = useQuery({
    queryKey: ["task-reminders", task?._id],
    queryFn: () => reminderService.getReminders(task._id, "task"),
    enabled: !!task && isOpen,
  });

  const { data: taskFiles = [] } = useQuery({
    queryKey: ["task-files", task?._id],
    queryFn: () => fileService.getFiles(task._id, "task"),
    enabled: !!task && isOpen,
  });

  const closeReminderModal = () => {
    setIsAddReminderOpen(false);
    setEditingReminderId(null);
    setReminderDate("");
    setReminderDescription("");
    setReminderNotifyEmail(false);
  };

  const createReminderMutation = useMutation({
    mutationFn: (data: any) => reminderService.createReminder(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-reminders", task._id] });
      toast({ title: tr("Success"), description: tr("Reminder created successfully.") });
      closeReminderModal();
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    }
  });

  const updateReminderMutation = useMutation({
    mutationFn: ({ id, data }: { id: string; data: any }) => reminderService.updateReminder(id, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-reminders", task._id] });
      toast({ title: tr("Success"), description: tr("Reminder updated successfully.") });
      closeReminderModal();
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    }
  });

  const deleteReminderMutation = useMutation({
    mutationFn: (id: string) => reminderService.deleteReminder(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-reminders", task._id] });
      toast({ title: tr("Success"), description: tr("Reminder deleted successfully.") });
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    }
  });

  const uploadFileMutation = useMutation({
    mutationFn: (files: File[]) => fileService.uploadFiles(task._id, "task", files),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-files", task._id] });
      toast({ title: tr("Success"), description: tr("File uploaded successfully.") });
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err?.message || "Failed to upload file.", variant: "destructive" });
    }
  });

  const deleteFileMutation = useMutation({
    mutationFn: (fileId: string) => fileService.deleteFile(fileId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["task-files", task._id] });
      toast({ title: tr("Success"), description: tr("File deleted successfully.") });
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    }
  });

  useEffect(() => {
    let interval: any;
    if (!useServerTimer && isTimerRunning && timerStartMs) {
      interval = setInterval(() => {
        setElapsedSeconds(Math.floor((Date.now() - timerStartMs) / 1000));
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [useServerTimer, isTimerRunning, timerStartMs]);

  // Drop unsaved description/comment/checklist drafts when the modal is (re)opened or switches task.
  useEffect(() => {
    if (!isOpen) return;
    setDescText(task?.description || "");
    setIsEditingDesc(false);
    setNewComment("");
    setNewChecklist("");
  }, [isOpen, task?._id]);

  const updateMutation = useMutation({
    mutationFn: ({ id, isTodo, data }: { id: string; isTodo: boolean; data: any }) => 
      isTodo ? utilityService.updateTodo(id, data) : taskService.update(id, data),
    onSuccess: () => {
      // ["tasks"] also covers the Project > Tasks list (key ["tasks", "project", id]).
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      queryClient.invalidateQueries({ queryKey: ["todos"] });
      queryClient.invalidateQueries({ queryKey: ["lead-tasks"] });
      queryClient.invalidateQueries({ queryKey: ["project-activity"] });
      toast({ title: tr("Saved") });
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err.response?.data?.message || err.message, variant: "destructive" });
    }
  });

  if (!task) return null;

  const currentStatus = taskStatusConfig.find(s => s.id === task.displayStatus) || taskStatusConfig[0];
  const priorityText = priorityLabels[task.displayPriority] || "Medium";

  const handleAddChecklist = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter" && newChecklist.trim()) {
      if (task.isTodo) return; // Simple todos don't have nested checklists right now
      const currentChecklists = task.checklists || [];
      const updatedTask = {
        checklists: [...currentChecklists, { title: newChecklist.trim(), completed: false }]
      };
      updateMutation.mutate({ id: task._id, isTodo: false, data: updatedTask });
      setNewChecklist("");
    }
  };

  const handleToggleChecklist = (index: number, completed: boolean) => {
    if (task.isTodo) return;
    const updatedChecklists = [...(task.checklists || [])];
    updatedChecklists[index].completed = completed;
    updateMutation.mutate({ id: task._id, isTodo: false, data: { checklists: updatedChecklists } });
  };

  const handleOpenAddChecklist = () => {
    if (task.isTodo) return; // Simple todos don't have nested checklists
    setChecklistTitle("");
    setChecklistAssignedTo("");
    setIsAddChecklistOpen(true);
  };

  const handleAddChecklistItem = () => {
    if (!checklistTitle.trim()) {
      toast({ title: tr("Error"), description: tr("Title is required."), variant: "destructive" });
      return;
    }
    const currentChecklists = task.checklists || [];
    const newItem: any = { title: checklistTitle.trim(), completed: false };
    if (isAdmin && checklistAssignedTo) newItem.assigned_to = checklistAssignedTo;
    updateMutation.mutate({ id: task._id, isTodo: false, data: { checklists: [...currentChecklists, newItem] } });
    setIsAddChecklistOpen(false);
    setChecklistTitle("");
    setChecklistAssignedTo("");
  };

  const handleAddComment = () => {
    if (!newComment.trim() || task.isTodo) return;
    const currentComments = task.comments || [];
    const updatedTask = {
      comments: [...currentComments, { text: newComment.trim() }]
    };
    updateMutation.mutate({ id: task._id, isTodo: false, data: updatedTask });
    setNewComment("");
  };

  const handleSaveDescription = () => {
    if (task.isTodo) return;
    updateMutation.mutate({ id: task._id, isTodo: false, data: { description: descText } });
    setIsEditingDesc(false);
  };

  const toggleStatus = () => {
    const nextStatus = task.displayStatus === 5 ? 1 : 5; // toggle between not started and complete
    // Closing an Inquiry task requires a Won/Lost outcome first
    if (nextStatus === 5 && !task.isTodo && task.category === "Inquiry") {
      setIsOutcomeOpen(true);
      return;
    }
    updateMutation.mutate({
      id: task._id,
      isTodo: task.isTodo,
      data: task.isTodo ? { finished: nextStatus === 5 } : { status: nextStatus }
    });
  };

  const handleOutcomeSelect = (outcome: "Won" | "Lost") => {
    setIsOutcomeOpen(false);
    updateMutation.mutate({
      id: task._id,
      isTodo: false,
      data: { status: 5, inquiry_outcome: outcome },
    });
  };

  const getStaffName = (id: string) => {
    const staff = (allStaffOptions || staffOptions).find(s => s.value === id);
    return staff ? staff.label : "Unknown";
  };

  // Who created the task: the backend sends created_by_name; fall back to the staff list.
  const creatorId = task.created_by && typeof task.created_by === "object" ? task.created_by._id : task.created_by;
  const creatorName: string =
    task.created_by_name ||
    (creatorId ? (allStaffOptions || staffOptions).find(s => String(s.value) === String(creatorId))?.label : "") ||
    "";

  // Setup > Settings > Tasks: timer round off + "Change task status to In Progress on timer started".
  const roundTimerHours = (seconds: number) => {
    const mode = String(getSetting("taskRoundOffTimer", "no") || "no");
    const step = Math.max(parseInt(String(getSetting("taskRoundOffMultiplier", "5") ?? "5"), 10) || 0, 0);
    if (mode === "no" || !step) return seconds / 3600;
    const minutes = seconds / 60;
    const fn = mode === "up" ? Math.ceil : mode === "down" ? Math.floor : Math.round;
    return (fn(minutes / step) * step) / 60;
  };

  const handleToggleTimer = () => {
    if (useServerTimer) {
      const on = (v: any) => v === true || v === 1 || v === "1" || v === "true";
      if (isTimerRunning) {
        work.stopTask().then((r: any) => {
          const h = Number(r?.entry?.hours || 0);
          toast({ title: tr("Timer Stopped"), description: h > 0 ? `Time entry saved: ${formatHours(h)}` : "Less than the rounding step — nothing saved" });
          queryClient.invalidateQueries({ queryKey: ["timesheets", task._id] });
        }).catch((err: any) => toast({ title: tr("Error"), description: err?.response?.data?.message || err.message, variant: "destructive" }));
      } else {
        const other = work.status?.taskTimer;
        work.startTask(String(task._id)).then(() => {
          toast({ title: tr("Timer started"), description: other ? `"${other.taskName}" timer was stopped and saved.` : "It keeps running in the top bar." });
          if (other) queryClient.invalidateQueries({ queryKey: ["timesheets", other.taskId] });
        }).catch((err: any) => toast({ title: tr("Error"), description: err?.response?.data?.message || err.message, variant: "destructive" }));
        if (on(getSetting("taskStatusInProgressOnTimer", false)) && Number(task.status) !== 2 && Number(task.status) !== 5) {
          updateMutation.mutate({ id: task._id, isTodo: false, data: { status: 2 } });
        }
      }
      return;
    }
    if (isTimerRunning) {
      setIsTimerRunning(false);
      const hours = roundTimerHours(elapsedSeconds);
      if (hours > 0) {
        // start_time / end_time: when the work was done (Reports > Staff Work / Project Work).
        const relId = task.rel_id && typeof task.rel_id === "object" ? task.rel_id._id : task.rel_id;
        timeEntryService.createTimeEntry({
          task: task._id,
          hours,
          date: new Date(),
          start_time: timerStartMs ? new Date(timerStartMs) : undefined,
          end_time: new Date(),
          ...(task.rel_type === "project" && relId ? { project: String(relId) } : {}),
        }).then(() => {
          toast({ title: tr("Timer Stopped"), description: `Time entry saved: ${formatHours(hours)}` });
          setElapsedSeconds(0);
          setTimerStartMs(null);
          queryClient.invalidateQueries({ queryKey: ["timesheets", task._id] });
        }).catch((err: any) => {
          toast({ title: tr("Error"), description: err.message, variant: "destructive" });
        });
      } else {
        setElapsedSeconds(0);
        setTimerStartMs(null);
      }
    } else {
      setIsTimerRunning(true);
      setTimerStartMs(Date.now());
      setElapsedSeconds(0);
      const on = (v: any) => v === true || v === 1 || v === "1" || v === "true";
      if (!task.isTodo && on(getSetting("taskStatusInProgressOnTimer", false)) && Number(task.status) !== 2 && Number(task.status) !== 5) {
        updateMutation.mutate({ id: task._id, isTodo: false, data: { status: 2 } });
      }
    }
  };

  const formatTimer = (totalSeconds: number) => formatDuration(totalSeconds);

  const handleFileClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length) uploadFileMutation.mutate(picked);
    e.target.value = "";
  };
  // The dashed box really takes dropped files (it only opened the picker before).
  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = Array.from(e.dataTransfer?.files || []);
    if (dropped.length) uploadFileMutation.mutate(dropped);
  };
  const attachmentFiles = (taskFiles as any[]).filter((f) => !isAudioFile(f));

  // Key encoded: an old file named "Bill #12.pdf" must still open.
  const getFileUrl = uploadFileUrl;

  // Converts an ISO date string to the "YYYY-MM-DDTHH:mm" value a datetime-local input expects,
  // in the browser's local time (so editing a reminder shows the same wall-clock time it was set to).
  const toDatetimeLocalValue = (isoDate: string) => {
    const d = new Date(isoDate);
    if (isNaN(d.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };

  const handleOpenAddReminder = () => {
    setEditingReminderId(null);
    setReminderDate("");
    setReminderDescription("");
    setReminderNotifyEmail(false);
    // Me, or the task's first assignee (Setup > Settings > Reminders).
    const firstAssignee = task?.assignees?.[0];
    setReminderStaffId(reminderDefaults.defaultStaff(firstAssignee?._id || firstAssignee) || user?._id || "");
    setIsAddReminderOpen(true);
  };

  const handleOpenEditReminder = (reminder: any) => {
    setEditingReminderId(reminder._id);
    setReminderDate(toDatetimeLocalValue(reminder.date));
    setReminderDescription(reminder.description || "");
    setReminderNotifyEmail(!!reminder.notify_by_email);
    setReminderStaffId(reminder.staff?._id || reminder.staff || user?._id || "");
    setIsAddReminderOpen(true);
  };

  const handleSaveReminder = () => {
    if (!reminderDate || !reminderDescription.trim()) {
      toast({ title: tr("Error"), description: tr("Date and description are required."), variant: "destructive" });
      return;
    }
    const payload = {
      rel_id: task._id,
      rel_type: "task",
      staff: isAdmin ? reminderStaffId : user?._id,
      description: reminderDescription.trim(),
      // The browser's local time as a real moment (the server may run in another time zone).
      date: new Date(reminderDate).toISOString(),
      notify_by_email: reminderNotifyEmail,
    };
    if (editingReminderId) {
      updateReminderMutation.mutate({ id: editingReminderId, data: payload });
    } else {
      createReminderMutation.mutate(payload);
    }
  };

  const handleToggleAssignee = (newIds: string[]) => {
    updateMutation.mutate({ id: task._id, isTodo: false, data: { assignees: newIds } });
  };

  const handleToggleFollower = (newIds: string[]) => {
    updateMutation.mutate({ id: task._id, isTodo: false, data: { followers: newIds } });
  };

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogContent className={`${modalWidthClass} h-[85vh] p-0 overflow-hidden flex flex-col bg-white rounded-2xl gap-0 [&>button]:hidden`}>
        
        {/* Header - Fixed Height */}
        <div className="h-20 border-b border-slate-200 flex items-center justify-between px-6 flex-shrink-0 bg-slate-50/50">
          <div className="flex items-center gap-4">
            <h2 className="text-xl font-bold text-slate-800">{task.name}</h2>
            <Badge variant="outline" className={`${currentStatus.bg} ${currentStatus.text} ${currentStatus.border} font-bold rounded-lg px-2.5 py-0.5`}>
              {currentStatus.label}
            </Badge>
            {task.public ? (
              <span className="text-xs font-semibold text-slate-500">{tr("Public Task")}</span>
            ) : (
              <div className="flex items-center gap-1 text-xs font-semibold text-slate-500">
                {tr("Private Task -")} <span className="text-primary hover:underline cursor-pointer">{tr("Make public")}</span>
              </div>
            )}
          </div>
          <Button variant="ghost" size="icon" onClick={onClose} className="rounded-full h-8 w-8 hover:bg-slate-200">
            <X className="h-5 w-5 opacity-50" />
          </Button>
        </div>

        {/* Main Body - Flex Row */}
        <div className="flex flex-1 overflow-hidden">
          
          {/* Left Column - Main Content (Scrollable) */}
          <div className="flex-1 overflow-y-auto p-6 space-y-8 bg-white">
            
            {/* Top Info & Actions */}
            <div className="space-y-4">
              <div className="text-xs font-bold text-slate-500 uppercase tracking-wider">
                {tr("Created at")} {task.dateadded ? formatDate(task.dateadded) : (task.createdAt ? formatDate(task.createdAt) : "Unknown Date")}
                {creatorName && (
                  <>
                    {" "}by <span className="text-slate-700 normal-case">{creatorName}</span>
                  </>
                )}
              </div>
              <div className="flex items-center gap-3">
                <Button 
                  onClick={toggleStatus}
                  className={`h-10 w-12 rounded-xl transition-all shadow-none ${task.displayStatus === 5 ? 'bg-green-600 hover:bg-green-700 text-white' : 'bg-slate-800 hover:bg-slate-900 text-white'}`}
                >
                  <Check className="h-5 w-5" />
                </Button>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="outline" className="h-10 w-12 rounded-xl border-slate-200 hover:bg-slate-100">
                      <List className="h-5 w-5 text-slate-600" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start" className="w-64 p-2">
                    <div className="text-xs font-bold text-slate-500 uppercase tracking-widest px-2 py-1.5 mb-1 border-b">{tr("Timesheets")}</div>
                    {timesheets.length > 0 ? (
                      timesheets.map((te: any) => (
                        <div key={te._id} className="flex justify-between items-center px-2 py-2 text-sm border-b last:border-0">
                          <span className="font-medium text-slate-700">{formatDate(te.date)}</span>
                          <Badge variant="secondary" className="font-bold">{formatHours(te.hours)}</Badge>
                        </div>
                      ))
                    ) : (
                      <div className="px-2 py-3 text-sm text-slate-500 italic text-center">{tr("No timesheets logged")}</div>
                    )}
                  </DropdownMenuContent>
                </DropdownMenu>
                <Button 
                  onClick={handleToggleTimer}
                  className={`h-10 rounded-xl px-5 gap-2 text-white font-bold tracking-wide shadow-lg transition-all
                    ${isTimerRunning ? 'bg-red-500 hover:bg-red-600 shadow-red-500/20' : 'bg-emerald-500 hover:bg-emerald-600 shadow-emerald-500/20'}`}
                >
                  <Timer className="h-4 w-4" />
                  {isTimerRunning ? `Stop Timer (${formatTimer(elapsedSeconds)})` : "Start Timer"}
                </Button>
              </div>
            </div>

            {/* Description */}
            <div className="space-y-3">
              <div className="flex items-center gap-2 group cursor-pointer w-fit" onClick={() => setIsEditingDesc(true)}>
                <h3 className="font-bold text-slate-800 text-lg">{tr("Description")}</h3>
                <Edit2 className="h-3.5 w-3.5 opacity-0 group-hover:opacity-50 transition-opacity" />
              </div>
              
              {isEditingDesc ? (
                <div className="space-y-2 animate-in fade-in zoom-in-95 duration-200">
                  <RichTextEditor
                    value={descText}
                    onChange={setDescText}
                    placeholder={tr("Add task description...")}
                    minHeight={160}
                  />
                  <div className="flex gap-2">
                    <Button onClick={handleSaveDescription} size="sm" className="rounded-lg font-bold">{tr("Save")}</Button>
                    <Button variant="ghost" size="sm" onClick={() => { setIsEditingDesc(false); setDescText(task.description || ""); }} className="rounded-lg font-bold">{tr("Cancel")}</Button>
                  </div>
                </div>
              ) : (
                <RichTextContent
                  value={task.description}
                  className="text-sm font-medium text-slate-600 leading-relaxed"
                  empty={<div className="text-sm text-slate-400 italic font-normal">{tr("No description for this task")}</div>}
                />
              )}
            </div>

            <div className="w-full h-px bg-slate-100" />

            {/* Checklist Items */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-800 text-lg">{tr("Checklist Items")}</h3>
                <Button variant="ghost" size="icon" className="h-8 w-8 rounded-full hover:bg-slate-100" onClick={handleOpenAddChecklist}>
                  <Plus className="h-4 w-4 text-slate-500" />
                </Button>
              </div>

              <div className="space-y-3">
                {task.checklists && task.checklists.length > 0 ? (
                  task.checklists.map((check: any, idx: number) => (
                    <div key={check._id || idx} className="flex items-start gap-3 group">
                      <Checkbox
                        checked={check.completed}
                        onCheckedChange={(c) => handleToggleChecklist(idx, !!c)}
                        className="mt-0.5 data-[state=checked]:bg-emerald-500 data-[state=checked]:border-emerald-500 rounded-md"
                      />
                      <div className="flex flex-col">
                        <span className={`text-sm font-medium ${check.completed ? 'line-through text-slate-400' : 'text-slate-700'}`}>
                          {check.title}
                        </span>
                        {check.assigned_to && (
                          <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                            {tr("Assigned to")} {getStaffName(check.assigned_to)}
                          </span>
                        )}
                      </div>
                    </div>
                  ))
                ) : (
                  <div className="text-sm text-slate-400 font-medium">{tr("Checklist items not found for this task")}</div>
                )}
                
                {!task.isTodo && (
                  <Input 
                    placeholder={tr("Add checklist item... (Press Enter)")} 
                    value={newChecklist}
                    onChange={(e) => setNewChecklist(e.target.value)}
                    onKeyDown={handleAddChecklist}
                    className="h-10 rounded-xl border-slate-200 text-sm font-medium bg-slate-50 focus-visible:ring-primary/20 focus-visible:bg-white transition-colors"
                  />
                )}
              </div>
            </div>

            <div className="w-full h-px bg-slate-100" />

            {/* Voice Notes Section */}
            <TaskVoiceNotes
              taskId={task._id}
              files={taskFiles}
              onUpload={async (file: File) => {
                await uploadFileMutation.mutateAsync([file]);
              }}
              onDelete={(fileId: string) => {
                deleteFileMutation.mutate(fileId);
              }}
              isUploading={uploadFileMutation.isPending}
              staffOptions={pickerStaff}
              getFileUrl={getFileUrl}
            />

            <div className="w-full h-px bg-slate-100" />

            {/* Attachments (voice notes have their own section above) */}
            {attachmentFiles.length > 0 && (
              <>
                <TaskAttachments
                  taskId={task._id}
                  files={attachmentFiles}
                  getFileUrl={getFileUrl}
                  onDelete={(fileId) => deleteFileMutation.mutate(fileId)}
                  staffOptions={allStaffOptions?.length ? allStaffOptions : staffOptions}
                />
                <div className="w-full h-px bg-slate-100" />
              </>
            )}

            {/* Comments */}
            <div className="space-y-6">
              <h3 className="font-bold text-primary text-lg flex items-center gap-2">
                {tr("Comments")}
                {task.comments && task.comments.length > 0 && (
                  <Badge variant="secondary" className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-xs">
                    {task.comments.length}
                  </Badge>
                )}
              </h3>
              
              <div className="space-y-5">
                {task.comments && task.comments.map((comment: any, idx: number) => (
                  <div key={comment._id || idx} className="flex gap-4">
                    <Avatar className="h-10 w-10 border border-slate-200 shrink-0">
                      <AvatarFallback className="bg-primary/10 text-primary font-bold">
                        {getStaffName(comment.added_by).charAt(0).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                    <div className="space-y-1 bg-slate-50 p-4 rounded-2xl rounded-tl-none w-full border border-slate-100">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-sm text-slate-800">{getStaffName(comment.added_by)}</span>
                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">{formatDate(comment.dateadded)}</span>
                      </div>
                      <p className="text-sm text-slate-600 font-medium whitespace-pre-wrap break-words"><Linkify text={comment.text} /></p>
                    </div>
                  </div>
                ))}
              </div>

              {!task.isTodo && (
                <div className="flex flex-col gap-3">
                  <Textarea 
                    placeholder={tr("Write a comment...")} 
                    value={newComment}
                    onChange={(e) => setNewComment(e.target.value)}
                    className="min-h-[100px] rounded-xl border-slate-200 text-sm font-medium resize-none bg-slate-50 focus-visible:ring-primary/20 focus-visible:bg-white transition-colors"
                  />
                  <div className="flex justify-end">
                    <Button onClick={handleAddComment} className="rounded-lg font-bold shadow-md shadow-primary/20 px-6">{tr("Post Comment")}</Button>
                  </div>
                </div>
              )}
            </div>

          </div>

          {/* Right Column - Sidebar (Scrollable) */}
          <div className="w-[340px] border-l border-slate-200 bg-slate-50 overflow-y-auto flex-shrink-0">
            
            {/* Task Info */}
            <div className="p-6 border-b border-slate-200 space-y-4">
              <div className="flex items-center justify-between text-slate-800">
                <div className="flex items-center gap-2 font-bold">
                  <HelpCircle className="h-4 w-4 opacity-50" />
                  {tr("Task Info")}
                </div>
                {(canEditTask || canCopyTask) && (
                  <DropdownMenu modal={false}>
                    <DropdownMenuTrigger asChild>
                      <button
                        type="button"
                        aria-label={tr("Task actions")}
                        className="flex gap-1 rounded-md px-1.5 py-1.5 hover:bg-slate-200/70 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                      >
                        <span className="h-1.5 w-1.5 rounded-full border border-slate-400" />
                        <span className="h-1.5 w-1.5 rounded-full border border-slate-400" />
                        <span className="h-1.5 w-1.5 rounded-full border border-slate-400" />
                      </button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-36">
                      {canEditTask && (
                        <DropdownMenuItem onSelect={() => runMenuAction("edit")} className="gap-2 cursor-pointer">
                          <Edit2 className="h-3.5 w-3.5" /> {tr("Edit")}
                        </DropdownMenuItem>
                      )}
                      {canCopyTask && (
                        <DropdownMenuItem onSelect={() => runMenuAction("copy")} className="gap-2 cursor-pointer">
                          <Copy className="h-3.5 w-3.5" /> {tr("Copy")}
                        </DropdownMenuItem>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">✧</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Status:")}</span>
                  <span className="font-bold text-slate-800">{currentStatus.label}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">🏷️</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Category:")}</span>
                  <span className="font-bold text-slate-800">
                    {task.category || "To-Do"}
                    {task.category === "Inquiry" && task.inquiry_outcome && (
                      <span className={`ml-1 ${task.inquiry_outcome === 'Won' ? 'text-green-600' : 'text-red-600'}`}>
                        ({task.inquiry_outcome})
                      </span>
                    )}
                  </span>
                </div>
                {related && (
                  <div className="flex items-center gap-3" data-testid="task-related">
                    <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">📁</div></div>
                    <span className="text-slate-500 font-medium w-24">{tr("Related To:")}</span>
                    <span className="min-w-0 font-bold text-slate-800">
                      <span className="mr-1 text-xs font-medium text-slate-500">{tr(related.label)}:</span>
                      {related.path ? (
                        <button
                          type="button"
                          onClick={() => {
                            onClose();
                            navigate(related.path!);
                          }}
                          className="text-blue-600 hover:underline break-words text-left"
                          title={tr("Open")}
                        >
                          {related.name}
                        </button>
                      ) : (
                        related.name
                      )}
                    </span>
                  </div>
                )}
                {repeatText && (
                  <div className="flex items-center gap-3" data-testid="task-repeat">
                    <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">🔁</div></div>
                    <span className="text-slate-500 font-medium w-24">{tr("Repeat:")}</span>
                    <span className="font-bold text-slate-800">{repeatText}</span>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">📅</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Start Date:")}</span>
                  <span className="font-bold text-slate-800">{task.startdate ? formatDate(task.startdate) : "-"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-300">📅</div></div>
                  <span className="text-slate-400 font-medium w-24">{tr("Due Date:")}</span>
                  <span className="font-bold text-slate-400">{task.duedate ? formatDate(task.duedate) : "-"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">⚡</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Priority:")}</span>
                  <span className="font-bold text-cyan-500">{priorityText}</span>
                </div>
                {canUseBranch && task?.branch && (
                  <div className="flex items-center gap-3">
                    <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">🏢</div></div>
                    <span className="text-slate-500 font-medium w-24">{tr("Branch:")}</span>
                    <span className="font-bold text-slate-800">{typeof task.branch === "object" ? (task.branch?.name || "-") : task.branch}</span>
                  </div>
                )}
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">⏱</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Hourly Rate:")}</span>
                  <span className="font-bold text-slate-800">{task.hourly_rate ? task.hourly_rate.toFixed(2) : "0.00"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">{symbol}</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Billable:")}</span>
                  <span className="font-bold text-slate-800">{task.billable ? "Billable" : "Billable (Not Billed)"}</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">📄</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Billed Amount:")}</span>
                  <span className="font-bold text-slate-800">0.00</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">✱</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Your time:")}</span>
                  <span className="font-bold text-slate-800">00:00</span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="w-6 flex justify-center"><div className="h-4 w-4 text-slate-400">🕒</div></div>
                  <span className="text-slate-500 font-medium w-24">{tr("Total logged:")}</span>
                  <span className="font-bold text-green-600">00:00</span>
                </div>
                <div className="flex items-center gap-3 pt-2">
                  <div className="w-px h-5 bg-slate-300 ml-3 mr-3" />
                  <span className="text-slate-400 font-medium text-xs">{tr("Tag")}</span>
                </div>
              </div>
            </div>

            {/* Reminders Section */}
            <div className="p-6 border-b border-slate-200">
              <div
                className="flex items-center justify-between cursor-pointer group"
                onClick={() => setShowReminders(!showReminders)}
              >
                <div className="flex items-center gap-2 font-bold text-slate-800">
                  <Bell className="h-4 w-4 opacity-70" />
                  {tr("Reminders")}
                </div>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 rounded-full group-hover:bg-slate-200"
                  onClick={(e) => { e.stopPropagation(); handleOpenAddReminder(); }}
                >
                  <Plus className="h-3.5 w-3.5 opacity-50" />
                </Button>
              </div>
              {showReminders && (
                <div className="mt-4 space-y-2 animate-in fade-in duration-200">
                  {reminders.length > 0 ? (
                    reminders.map((r: any) => (
                      <div key={r._id} className="flex items-start justify-between gap-2 bg-white rounded-xl border border-slate-200 p-3">
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-bold text-slate-700">{formatDate(r.date)}</div>
                          <div className="text-sm text-slate-600 font-medium break-words"><Linkify text={r.description} /></div>
                          <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wide">
                            {tr("For")} {r.staff?.firstname} {r.staff?.lastname}{r.notify_by_email ? " · Email" : ""}
                          </div>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 rounded-full hover:bg-slate-100"
                            onClick={() => handleOpenEditReminder(r)}
                          >
                            <Edit2 className="h-3 w-3" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 rounded-full hover:bg-red-50 hover:text-red-500"
                            onClick={() => {
                              if (window.confirm("Delete this reminder?")) deleteReminderMutation.mutate(r._id);
                            }}
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="text-sm font-medium text-slate-500">{tr("No reminders for this task")}</div>
                  )}
                </div>
              )}
            </div>

            {/* Assignees Section */}
            <div className="p-6 border-b border-slate-200 space-y-4">
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <Users className="h-4 w-4 opacity-70" />
                {tr("Assignees")}
              </div>
              <div
                className="flex items-center justify-between text-sm font-medium text-slate-500 cursor-pointer hover:text-slate-800 transition-colors"
                onClick={() => setIsEditingAssignees(!isEditingAssignees)}
              >
                {tr("Assign task to")}
                <ChevronDown className={`h-4 w-4 transition-transform ${isEditingAssignees ? "rotate-180" : ""}`} />
              </div>
              {isEditingAssignees && (
                <SearchableSelect
                  options={pickerStaff}
                  value={task.assignees || []}
                  onValueChange={handleToggleAssignee}
                  multiple
                  placeholder={tr("Select Assignees")}
                  className="h-10 rounded-xl border-slate-200 shadow-none bg-white"
                />
              )}
              <div className="flex flex-wrap gap-2 pt-2">
                {task.assignees && task.assignees.length > 0 ? (
                  task.assignees.map((id: string) => (
                    <Avatar key={id} className="h-10 w-10 border-2 border-white shadow-sm cursor-pointer hover:-translate-y-1 transition-transform" onClick={() => setIsEditingAssignees(true)}>
                      <AvatarFallback className="bg-primary/10 text-primary font-bold text-xs">
                        {getStaffName(id).substring(0, 2).toUpperCase()}
                      </AvatarFallback>
                    </Avatar>
                  ))
                ) : (
                  <Avatar className="h-10 w-10 border-2 border-slate-200 border-dashed bg-transparent cursor-pointer hover:border-primary/50 transition-colors" onClick={() => setIsEditingAssignees(true)}>
                    <AvatarFallback className="bg-transparent text-slate-400 font-black">
                      <Plus className="h-4 w-4" />
                    </AvatarFallback>
                  </Avatar>
                )}
              </div>
            </div>

            {/* Followers Section */}
            <div className="p-6 border-b border-slate-200 space-y-4">
              <div className="flex items-center gap-2 font-bold text-slate-800">
                <Users className="h-4 w-4 opacity-70" />
                {tr("Followers")}
              </div>
              <div
                className="flex items-center justify-between text-sm font-medium text-slate-500 cursor-pointer hover:text-slate-800 transition-colors"
                onClick={() => setIsEditingFollowers(!isEditingFollowers)}
              >
                {tr("Add Followers")}
                <ChevronDown className={`h-4 w-4 transition-transform ${isEditingFollowers ? "rotate-180" : ""}`} />
              </div>
              {isEditingFollowers && (
                <SearchableSelect
                  options={pickerStaff}
                  value={task.followers || []}
                  onValueChange={handleToggleFollower}
                  multiple
                  placeholder={tr("Select Followers")}
                  className="h-10 rounded-xl border-slate-200 shadow-none bg-white"
                />
              )}
              <div className="mt-2 text-sm font-medium text-slate-500">
                {task.followers && task.followers.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                     {task.followers.map((id: string) => (
                      <Badge key={id} variant="outline" className="font-bold bg-white">{getStaffName(id)}</Badge>
                     ))}
                  </div>
                ) : (
                  "No followers for this task"
                )}
              </div>
            </div>

            {/* File Upload Dropzone */}
            <div className="p-6 space-y-3">
              <input type="file" multiple ref={fileInputRef} onChange={handleFileUpload} className="hidden" data-testid="task-file-input" />
              <div
                role="button"
                tabIndex={0}
                aria-label={tr("Upload files")}
                onClick={handleFileClick}
                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); handleFileClick(); } }}
                onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                onDragLeave={() => setDragOver(false)}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center gap-2 cursor-pointer transition-all ${dragOver ? "border-primary bg-primary/5" : "border-slate-200 bg-white hover:border-primary/50 hover:bg-slate-50"}`}
              >
                {uploadFileMutation.isPending ? <Loader2 className="h-5 w-5 text-primary animate-spin" /> : <Paperclip className="h-5 w-5 text-slate-400" />}
                <span className="font-bold text-slate-600 text-sm text-center">
                  {uploadFileMutation.isPending ? "Uploading..." : "Drop files here to upload"}
                </span>
                <span className="text-xs text-slate-400">{tr("or click to choose")}</span>
              </div>
            </div>

          </div>
        </div>

        {/* Inquiry Won/Lost Outcome Modal */}
        <InquiryOutcomeDialog
          isOpen={isOutcomeOpen}
          onClose={() => setIsOutcomeOpen(false)}
          taskName={task.name}
          onSelect={handleOutcomeSelect}
        />

        {/* Add / Edit Reminder Modal */}
        <Dialog open={isAddReminderOpen} onOpenChange={(open) => { if (!open) closeReminderModal(); else setIsAddReminderOpen(true); }}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{editingReminderId ? "Edit Reminder" : "Create Reminder"}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              {!reminderDefaults.moduleOn("task") && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
                  Task reminder notifications are turned off in Setup &gt; Settings &gt; Reminders. It will be saved, but nobody will be notified.
                </div>
              )}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{tr("Date to be notified")}</label>
                <ReminderQuickTimes onPick={setReminderDate} />
                <Input
                  type="datetime-local"
                  value={reminderDate}
                  onChange={(e) => setReminderDate(e.target.value)}
                  className="h-11 rounded-xl border-slate-200"
                />
              </div>

              {isAdmin && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{tr("Set reminder to")}</label>
                  <SearchableSelect
                    options={pickerStaff}
                    value={reminderStaffId}
                    onValueChange={(v: string) => setReminderStaffId(v)}
                    placeholder={tr("Select staff member")}
                    className="h-11 rounded-xl border-slate-200"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{tr("Description")}</label>
                  <ReminderReadyText onPick={setReminderDescription} />
                </div>
                <Textarea
                  value={reminderDescription}
                  onChange={(e) => setReminderDescription(e.target.value)}
                  placeholder={tr("What should this reminder be about?")}
                  className="min-h-[90px] rounded-xl border-slate-200 resize-none"
                />
              </div>

              <div className="flex items-center gap-2">
                <Checkbox
                  id="notify-by-email"
                  checked={reminderNotifyEmail}
                  onCheckedChange={(c) => setReminderNotifyEmail(!!c)}
                />
                <label htmlFor="notify-by-email" className="text-sm font-medium text-slate-600 cursor-pointer">
                  {tr("Send also an email for this reminder")}
                </label>
              </div>
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={closeReminderModal} className="font-bold">{tr("Cancel")}</Button>
              <Button onClick={handleSaveReminder} disabled={createReminderMutation.isPending || updateReminderMutation.isPending} className="font-bold">
                {editingReminderId
                  ? (updateReminderMutation.isPending ? "Saving..." : "Save Changes")
                  : (createReminderMutation.isPending ? "Creating..." : "Create Reminder")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Add Checklist Item Modal */}
        <Dialog open={isAddChecklistOpen} onOpenChange={setIsAddChecklistOpen}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle>{tr("Add Checklist Item")}</DialogTitle>
            </DialogHeader>
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{tr("Title")}</label>
                <Input
                  value={checklistTitle}
                  onChange={(e) => setChecklistTitle(e.target.value)}
                  placeholder={tr("Checklist item title")}
                  className="h-11 rounded-xl border-slate-200"
                  onKeyDown={(e) => { if (e.key === "Enter") handleAddChecklistItem(); }}
                />
              </div>

              {isAdmin && (
                <div className="space-y-1.5">
                  <label className="text-xs font-bold text-slate-500 uppercase tracking-widest">{tr("Assign to")}</label>
                  <SearchableSelect
                    options={pickerStaff}
                    value={checklistAssignedTo}
                    onValueChange={(v: string) => setChecklistAssignedTo(v)}
                    placeholder={tr("Select staff member (optional)")}
                    className="h-11 rounded-xl border-slate-200"
                  />
                </div>
              )}
            </div>
            <DialogFooter>
              <Button variant="ghost" onClick={() => setIsAddChecklistOpen(false)} className="font-bold">{tr("Cancel")}</Button>
              <Button onClick={handleAddChecklistItem} disabled={updateMutation.isPending} className="font-bold">
                {updateMutation.isPending ? "Adding..." : "Add Item"}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </DialogContent>
    </Dialog>
  );
};
