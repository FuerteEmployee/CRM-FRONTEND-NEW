import { useState, useEffect, useRef } from "react";
import { useSettings } from "@/context/SettingsContext";
import { usePermissions } from "@/hooks/usePermissions";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { RichTextEditor } from "@/components/shared/RichTextEditor";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ArrowLeft,
  Save,
  Paperclip,
  Trash2,
  X,
  Mic
} from "lucide-react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { taskService } from "@/api/services/task.service";
import { fileService } from "@/api/services/file.service";
import { InlineVoiceRecorder, AttachedVoicePreview } from "@/components/tasks/TaskVoiceNotes";
import { customerService } from "@/api/services/customer.service";
import { staffService } from "@/api/services/staff.service";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { TagInput } from "@/components/shared/TagInput";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { useCurrency } from "@/context/CurrencyContext";
import { newestStaffFirst } from "@/lib/staffOrder";
import { tr } from "@/lib/i18nText";

const TaskCreate = () => {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const relId = searchParams.get("rel_id");
  const relType = searchParams.get("rel_type") || "customer";
  const navigate = useNavigate();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isEditing = !!id;
  const { symbol } = useCurrency();

  const [formData, setFormData] = useState<any>({
    name: "",
    status: 1,
    priority: 2,
    category: "To-Do",
    inquiry_outcome: null,
    startdate: (() => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; })(), // today, local date
    duedate: "",
    billable: false,
    visible_to_client: false,
    hourly_rate: 0,
    rel_id: relId || "",
    rel_type: relType,
    description: "",
    assignees: [] as string[],
    followers: [] as string[],
    tags: [] as string[],
    repeat_every: "0",
  });

  // Setup > Settings > Tasks defaults for a NEW task.
  const { getSetting } = useSettings();
  const { user: currentUser } = usePermissions();
  useEffect(() => {
    if (isEditing) return;
    const on = (v: any) => v === true || v === 1 || v === "1" || v === "true";
    const statusKey = String(getSetting("taskDefaultStatus", "not_started") || "not_started");
    const statusMap: Record<string, number> = { not_started: 1, in_progress: 2, testing: 3, awaiting_feedback: 4, complete: 5 };
    const priorityMap: Record<string, number> = { low: 1, medium: 2, high: 3, urgent: 4 };
    const me = currentUser?._id ? String(currentUser._id) : "";
    setFormData((p: any) => {
      const start = p.startdate ? new Date(p.startdate) : new Date();
      const status = statusKey === "auto" ? (start.getTime() <= Date.now() ? 2 : 1) : statusMap[statusKey] || 1;
      return {
        ...p,
        status,
        priority: priorityMap[String(getSetting("taskDefaultPriority", "medium"))] || 2,
        billable: on(getSetting("taskBillableDefault", false)),
        assignees: me && on(getSetting("taskAutoAssignCreator", false)) && !p.assignees?.length ? [me] : p.assignees,
        followers: me && on(getSetting("taskAutoAddFollower", false)) && !p.followers?.includes(me) ? [...(p.followers || []), me] : p.followers,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEditing, currentUser?._id]);

  const [files, setFiles] = useState<File[]>([]);

  // Queries
  const { data: customers = [] } = useQuery({
    queryKey: ["customers"],
    queryFn: customerService.getAll,
  });

  const { data: staff = [] } = useQuery({
    queryKey: ["staff", "assignable"],
    queryFn: staffService.getAssignable,
  });

  const { data: task } = useQuery({
    queryKey: ["task", id],
    queryFn: () => taskService.getById(id!),
    enabled: isEditing,
  });

  useEffect(() => {
    if (task) {
      setFormData({
        ...task,
        startdate: task.startdate ? new Date(task.startdate).toISOString().split('T')[0] : "",
        duedate: task.duedate ? new Date(task.duedate).toISOString().split('T')[0] : "",
      });
    }
  }, [task]);

  const saveInFlight = useRef(false);
  const mutation = useMutation({
    mutationFn: async (data: any) => {
      const res = isEditing
        ? await taskService.update(id!, data)
        : await taskService.create(data);
      const taskId = isEditing ? id! : res?._id || res?.data?._id;
      if (taskId && files.length > 0) {
        try {
          await fileService.uploadFiles(taskId, "task", files);
        } catch (uploadErr: any) {
          console.error("Failed to upload attached files:", uploadErr);
          toast({ title: tr("Task saved, attachments not uploaded"), description: uploadErr?.message || "Failed to upload files.", variant: "destructive" });
        }
      }
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["tasks"] });
      toast({ title: tr("Success"), description: `Task ${isEditing ? 'updated' : 'created'} successfully.` });
      navigate(-1);
    },
    onError: (error: any) => {
      toast({ title: tr("Error"), description: error.message, variant: "destructive" });
    }
  });

  const handleInputChange = (e: any) => {
    const { name, value, type, checked } = e.target;
    setFormData((prev: any) => ({
      ...prev,
      [name]: type === "checkbox" ? checked : value
    }));
  };

  const handleSelectChange = (name: string, value: any) => {
    setFormData((prev: any) => ({ ...prev, [name]: value }));
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setFiles(prev => [...prev, ...Array.from(e.target.files!)]);
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    // Double click / Enter while saving must not create the task twice.
    if (saveInFlight.current || mutation.isPending) return;
    if (!formData.name?.trim() || !formData.startdate || !formData.rel_id) {
      toast({ title: tr("Error"), description: tr("Please fill all required fields."), variant: "destructive" });
      return;
    }
    if (formData.duedate && formData.startdate && formData.duedate < formData.startdate) {
      toast({ title: tr("Error"), description: tr("Due date cannot be before the start date"), variant: "destructive" });
      return;
    }
    if (String(formData.hourly_rate ?? "").trim() !== "" && !(Number(formData.hourly_rate) >= 0)) {
      toast({ title: tr("Error"), description: tr("Hourly rate must be a number, 0 or more"), variant: "destructive" });
      return;
    }
    if (formData.category === "Inquiry" && formData.status === 5 && !formData.inquiry_outcome) {
      toast({ title: tr("Error"), description: tr("Please select Won or Lost for the closed inquiry.") });
      return;
    }
    saveInFlight.current = true;
    mutation.mutate(formData, { onSettled: () => { saveInFlight.current = false; } });
  };

  // Only active staff can be picked as assignees / followers.
  const staffOptions = newestStaffFirst(staff.filter((s: any) => s.active !== false)).map((s: any) => ({ value: s._id, label: `${s.firstname} ${s.lastname}` }));

  return (
    <DashboardLayout>
      <div className="max-w-3xl mx-auto space-y-6 animate-in fade-in duration-700 pb-20">
        {/* Header */}
        <div className="flex items-center gap-4 bg-white/50 backdrop-blur-md p-4 rounded-2xl border border-slate-100 shadow-sm">
          <Button
            variant="ghost"
            size="icon"
            className="rounded-full h-10 w-10 hover:bg-slate-100 transition-all group"
            onClick={() => navigate(-1)}
          >
            <ArrowLeft className="h-5 w-5 text-slate-500 group-hover:text-primary transition-colors" />
          </Button>
          <div>
            <h1 className="text-xl font-black text-foreground tracking-tight">
              {isEditing ? "Edit Task" : "New Task"}
            </h1>
            <p className="text-[10px] text-muted-foreground font-bold uppercase tracking-widest mt-0.5 italic">
              {tr("Task initialization & assignment")}
            </p>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6">
          <Card className="border-none shadow-2xl shadow-primary/5 rounded-[2.5rem] bg-background/80 backdrop-blur-xl overflow-hidden border border-slate-50">
            <CardContent className="p-10 space-y-8">

              {/* Toggles */}
              <div className="flex flex-wrap gap-8 items-center bg-slate-50/50 p-6 rounded-3xl border border-slate-100">
                <div className="flex items-center space-x-3">
                  <Checkbox
                    id="visible_to_client"
                    checked={formData.visible_to_client}
                    onCheckedChange={(checked) => handleSelectChange("visible_to_client", checked)}
                    className="h-5 w-5 rounded-md"
                  />
                  <Label htmlFor="visible_to_client" className="text-[10px] font-black uppercase tracking-widest text-slate-600 cursor-pointer">{tr("Public")}</Label>
                </div>
                <div className="flex items-center space-x-3">
                  <Checkbox
                    id="billable"
                    checked={formData.billable}
                    onCheckedChange={(checked) => handleSelectChange("billable", checked)}
                    className="h-5 w-5 rounded-md"
                  />
                  <Label htmlFor="billable" className="text-[10px] font-black uppercase tracking-widest text-slate-600 cursor-pointer">{tr("Billable")}</Label>
                </div>
              </div>

              {/* Attach Files & Voice Notes */}
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Attach Files & Voice Notes")}</Label>
                  <InlineVoiceRecorder
                    onRecorded={(voiceFile) => {
                      setFiles((prev) => [...prev, voiceFile]);
                      toast({ title: tr("Voice Note Recorded"), description: tr("Voice note attached to this task.") });
                    }}
                  />
                </div>
                <div className="flex flex-col gap-4">
                  <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-50 transition-all group">
                    <div className="flex flex-col items-center justify-center pt-5 pb-6">
                      <Paperclip className="h-6 w-6 text-slate-400 group-hover:text-primary transition-colors mb-2" />
                      <p className="text-xs font-bold text-slate-500">{tr("Click to upload files or drag and drop")}</p>
                    </div>
                    <input type="file" multiple className="hidden" onChange={handleFileChange} />
                  </label>
                  {files.length > 0 && (
                    <div className="grid grid-cols-1 gap-2">
                      {files.map((file, index) => {
                        const isAudio = file.type.startsWith("audio/") || file.name.includes("voice-note");
                        if (isAudio) {
                          return (
                            <AttachedVoicePreview
                              key={index}
                              file={file}
                              onRemove={() => removeFile(index)}
                            />
                          );
                        }
                        return (
                          <div key={index} className="flex items-center justify-between p-3 rounded-xl border bg-slate-50 border-slate-100">
                            <div className="flex items-center gap-3">
                              <Paperclip className="h-4 w-4 text-primary" />
                              <span className="text-xs font-bold text-slate-700">{file.name}</span>
                            </div>
                            <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-rose-500 hover:bg-rose-50 rounded-lg" onClick={() => removeFile(index)}>
                              <X className="h-4 w-4" />
                            </Button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Form Grid */}
              <div className="grid grid-cols-1 gap-8">
                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("* Subject")}</Label>
                  <Input
                    name="name"
                    value={formData.name}
                    onChange={handleInputChange}
                    className="rounded-xl h-12 text-sm font-bold border-slate-200 shadow-none"
                    placeholder={tr("Enter task subject...")}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Hourly Rate")}</Label>
                  <div className="relative">
                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">{symbol}</span>
                    <Input
                      type="number"
                      name="hourly_rate"
                      min={0}
                      value={formData.hourly_rate}
                      onChange={handleInputChange}
                      className="rounded-xl h-12 pl-8 text-sm font-black border-slate-200 shadow-none"
                      placeholder="0.00"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("* Start Date")}</Label>
                  <Input
                    type="date"
                    name="startdate"
                    value={formData.startdate}
                    onChange={handleInputChange}
                    className="rounded-xl h-12 text-sm font-bold border-slate-200 shadow-none"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Due Date")}</Label>
                  <Input
                    type="date"
                    name="duedate"
                    min={formData.startdate || undefined}
                    value={formData.duedate}
                    onChange={handleInputChange}
                    className="rounded-xl h-12 text-sm font-bold border-slate-200 shadow-none"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("* Category")}</Label>
                  <Select value={formData.category || "To-Do"} onValueChange={(val) => handleSelectChange("category", val)}>
                    <SelectTrigger className="rounded-xl h-12 text-sm font-bold border-slate-200 bg-white">
                      <SelectValue placeholder={tr("Select category")} />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="Visit">{tr("Visit")}</SelectItem>
                      <SelectItem value="Unique Visit">{tr("Unique Visits")}</SelectItem>
                      <SelectItem value="Trial">{tr("Trial")}</SelectItem>
                      <SelectItem value="Query">{tr("Query")}</SelectItem>
                      <SelectItem value="Inquiry">{tr("Inquiry")}</SelectItem>
                      <SelectItem value="To-Do">{tr("To-Do")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formData.category === "Inquiry" && formData.status === 5 && (
                  <div className="space-y-2">
                    <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("* Inquiry Outcome")}</Label>
                    <Select value={formData.inquiry_outcome || ""} onValueChange={(val) => handleSelectChange("inquiry_outcome", val)}>
                      <SelectTrigger className="rounded-xl h-12 text-sm font-bold border-slate-200 bg-white">
                        <SelectValue placeholder={tr("Won or Lost?")} />
                      </SelectTrigger>
                      <SelectContent className="rounded-xl">
                        <SelectItem value="Won">{tr("Won")}</SelectItem>
                        <SelectItem value="Lost">{tr("Lost")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                )}

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Priority")}</Label>
                  <Select value={formData.priority.toString()} onValueChange={(val) => handleSelectChange("priority", parseInt(val))}>
                    <SelectTrigger className="rounded-xl h-12 text-sm font-bold border-slate-200 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="1">{tr("Low")}</SelectItem>
                      <SelectItem value="2">{tr("Medium")}</SelectItem>
                      <SelectItem value="3">{tr("High")}</SelectItem>
                      <SelectItem value="4">{tr("Urgent")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Repeat every")}</Label>
                  <Select value={formData.repeat_every} onValueChange={(val) => handleSelectChange("repeat_every", val)}>
                    <SelectTrigger className="rounded-xl h-12 text-sm font-bold border-slate-200 bg-white">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent className="rounded-xl">
                      <SelectItem value="0">{tr("No Repeat")}</SelectItem>
                      <SelectItem value="1w">{tr("1 Week")}</SelectItem>
                      <SelectItem value="2w">{tr("2 Weeks")}</SelectItem>
                      <SelectItem value="1m">{tr("1 Month")}</SelectItem>
                      <SelectItem value="3m">{tr("3 Months")}</SelectItem>
                      <SelectItem value="6m">{tr("6 Months")}</SelectItem>
                      <SelectItem value="1y">{tr("1 Year")}</SelectItem>
                      <SelectItem value="custom">{tr("Custom")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("* Related To")}</Label>
                  <SearchableSelect
                    options={customers.map((c: any) => ({ value: c._id, label: c.company }))}
                    value={formData.rel_id}
                    onValueChange={(val) => handleSelectChange("rel_id", val)}
                    placeholder={tr("Search for customer...")}
                    className="rounded-xl h-12 text-sm font-bold border-slate-200 shadow-none bg-white"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Assignees")}</Label>
                  <SearchableSelect
                    options={staffOptions}
                    value={formData.assignees}
                    onValueChange={(val) => handleSelectChange("assignees", val)}
                    placeholder={tr("Select assignees...")}
                    multiple
                    className="rounded-xl h-12 text-sm font-bold border-slate-200 shadow-none bg-white"
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Followers")}</Label>
                  <SearchableSelect
                    options={staffOptions}
                    value={formData.followers}
                    onValueChange={(val) => handleSelectChange("followers", val)}
                    placeholder={tr("Select followers...")}
                    multiple
                    className="rounded-xl h-12 text-sm font-bold border-slate-200 shadow-none bg-white"
                  />
                </div>

                <div className="space-y-4">
                  <TagInput
                    value={formData.tags}
                    onChange={(tags) => handleSelectChange("tags", tags)}
                  />
                </div>

                <div className="space-y-2">
                  <Label className="text-[10px] font-black uppercase tracking-widest text-slate-500 ml-1">{tr("Task Description")}</Label>
                  <RichTextEditor
                    value={formData.description}
                    onChange={(html) => setFormData((prev: any) => ({ ...prev, description: html }))}
                    placeholder={tr("Describe the task in detail...")}
                    minHeight={150}
                  />
                </div>
              </div>

            </CardContent>
          </Card>

          {/* Action Footer */}
          <div className="flex justify-center items-center gap-4 pt-4">
            <Button
              type="button"
              variant="ghost"
              onClick={() => navigate(-1)}
              className="h-10 px-8 rounded-xl font-black uppercase tracking-widest text-[10px] text-slate-500 hover:bg-slate-100 transition-all"
            >
              {tr("Cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              className="h-10 px-12 rounded-xl shadow-lg shadow-primary/20 font-black uppercase tracking-widest text-[10px] gap-2 transition-all hover:scale-[1.02] active:scale-95 bg-primary hover:bg-primary/90"
              disabled={mutation.isPending}
            >
              <Save className="h-4 w-4" />
              {mutation.isPending ? "Saving..." : "Save Task"}
            </Button>
          </div>
        </form>
      </div>
    </DashboardLayout>
  );
};

export default TaskCreate;
