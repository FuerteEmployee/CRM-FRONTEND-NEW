import { useParams, useNavigate } from "react-router-dom";
import { DashboardLayout } from "@/components/layout/DashboardLayout";
import { JitsiMeeting } from "@jitsi/react-sdk";
import { usePermissionContext } from "@/context/PermissionContext";
import { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Copy, ArrowLeft, Mic, MicOff, Save, FileText, PanelRightClose, PanelRightOpen } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { Textarea } from "@/components/ui/textarea";
import { useQuery, useMutation } from "@tanstack/react-query";
import { meetingService } from "@/api/services/meeting.service";
import { useDictation } from "@/lib/dictation";
import { SCRIBE_LANGUAGES, getDefaultScribeLanguage, rememberScribeLanguage } from "@/lib/meetingScribe";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { tr } from "@/lib/i18nText";

export default function MeetingRoom() {
  const { roomId } = useParams();
  const navigate = useNavigate();
  const { user, isStaff } = usePermissionContext();
  // Staff log in under /staff, admins under /admin.
  const meetingsPath = isStaff ? "/staff/meetings" : "/admin/meetings";
  const [meetingLeft, setMeetingLeft] = useState(false);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  // Dictation here is the meeting TRANSCRIPT (saved to `transcript`), never the
  // AI summary — Summarize on the Meetings page turns it into the summary.
  const [summary, setSummary] = useState("");
  const summaryRef = useRef("");
  const [language, setLanguage] = useState(getDefaultScribeLanguage);
  const { toast } = useToast();

  const { data: meeting } = useQuery({
    queryKey: ["meeting", roomId],
    queryFn: () => meetingService.getMeeting(roomId),
    enabled: !!roomId,
  });

  // apiClient returns the meeting itself (not { data }): load its saved
  // transcript, otherwise "Save" would overwrite it with only the new text.
  const loadedRef = useRef(false);
  useEffect(() => {
    const m = meeting as any;
    if (!loadedRef.current && m && typeof m === "object") {
      loadedRef.current = true;
      const saved = typeof m.transcript === "string" ? m.transcript : "";
      setSummary(saved);
      summaryRef.current = saved;
      if (SCRIBE_LANGUAGES.some((l) => l.value === m.scribe_language)) setLanguage(m.scribe_language);
    }
  }, [meeting]);

  const updateSummary = (newSummary: string | ((prev: string) => string)) => {
    setSummary((prev) => {
      const updated = typeof newSummary === 'function' ? newSummary(prev) : newSummary;
      summaryRef.current = updated;
      return updated;
    });
  };

  const updateMutation = useMutation({
    mutationFn: (text: string) => meetingService.saveTranscript(roomId, { transcript: text, scribe_language: language }),
    onSuccess: () => {
      toast({ title: tr("Saved"), description: tr("Meeting transcript saved."), className: "bg-emerald-600 text-white border-none" });
    },
    onError: (err: any) => {
      toast({ title: tr("Error"), description: err?.message || "Failed to save the transcript.", variant: "destructive" });
    }
  });

  const handleCopyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    toast({ title: tr("Copied!"), description: tr("Meeting link copied to clipboard.") });
  };

  // The hook restarts the mic whenever Chrome ends the session on its own, and
  // stops it when this page unmounts (back arrow, sidebar link), not only on Leave.
  const transcription = useDictation((text) => updateSummary((prev) => prev + (prev ? '\n' : '') + text), { lang: language });
  const isListening = transcription.isRecording;

  const toggleListening = () => {
    if (isListening) {
      transcription.stop();
      toast({ title: tr("Auto-Transcribe Stopped"), description: tr("Background transcription has been stopped.") });
      return;
    }
    transcription.start();
    toast({ title: tr("Auto-Transcribe Started"), description: tr("Running in background. It will auto-save when you leave.") });
  };

  const handleSaveSummary = () => {
    updateMutation.mutate(summaryRef.current);
  };

  const handleLeaveMeeting = () => {
    transcription.stop();
    // Auto-save the transcription text when leaving using ref to avoid stale closures
    if (summaryRef.current.trim()) {
      updateMutation.mutate(summaryRef.current);
    }
    setMeetingLeft(true);
  };

  if (meetingLeft) {
    return (
      <DashboardLayout>
        <div className="flex flex-col items-center justify-center h-[calc(100vh-8rem)] text-center gap-4 bg-card rounded-lg border">
          <h2 className="text-3xl font-bold mb-2">{tr("You left the meeting")}</h2>
          <p className="text-muted-foreground mb-4">{tr("Hope it was productive!")}</p>
          <div className="flex gap-4">
            <Button variant="outline" onClick={() => setMeetingLeft(false)}>{tr("Rejoin")}</Button>
            <Button onClick={() => navigate(meetingsPath)}>{tr("Return to Meetings")}</Button>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="flex h-[calc(100vh-8rem)] border rounded-lg overflow-hidden bg-background">
        <div className="flex flex-col flex-1 min-w-0">
          <div className="flex items-center justify-between p-3 border-b bg-card">
            <div className="flex items-center gap-4">
              <Button variant="ghost" size="icon" onClick={() => navigate(meetingsPath)} aria-label={tr("Back to Meetings")}>
                <ArrowLeft className="h-4 w-4" />
              </Button>
              <div>
                <h3 className="font-semibold text-sm">{tr("Meeting Room")}</h3>
                <p className="text-xs text-muted-foreground font-mono">{tr("ID:")} {roomId}</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setIsSidebarOpen(!isSidebarOpen)} className="gap-2 font-bold bg-accent/10">
                {isSidebarOpen ? <PanelRightClose className="h-4 w-4" /> : <PanelRightOpen className="h-4 w-4" />}
                {tr("Notes")}
              </Button>
              <Button variant="outline" size="sm" onClick={handleCopyLink} className="gap-2">
                <Copy className="h-3 w-3" />
                {tr("Copy Link")}
              </Button>
              <Button variant="destructive" size="sm" onClick={handleLeaveMeeting}>
                {tr("Leave")}
              </Button>
            </div>
          </div>
          <div className="flex-1 bg-black">
            <JitsiMeeting
              roomName={`CRM_Meeting_${roomId}`}
              configOverwrite={{
                startWithAudioMuted: false,
                startWithVideoMuted: false,
                prejoinPageEnabled: true,
              }}
              interfaceConfigOverwrite={{
                DISABLE_JOIN_LEAVE_NOTIFICATIONS: true,
              }}
              userInfo={{
                displayName: `${user?.firstname} ${user?.lastname}`,
                email: "", // not sent to the public Jitsi server
              }}
              onApiReady={(externalApi) => {
                externalApi.addListener('readyToClose', () => {
                  handleLeaveMeeting();
                });
              }}
              getIFrameRef={(iframeRef) => {
                iframeRef.style.height = '100%';
                iframeRef.style.width = '100%';
              }}
            />
          </div>
        </div>

        {/* Sidebar for Summary */}
        {isSidebarOpen && (
          <div className="w-80 border-l bg-card flex flex-col transition-all duration-300 shadow-xl z-10">
            <div className="p-4 border-b flex items-center gap-2 bg-gradient-to-r from-accent/10 to-transparent">
              <FileText className="h-5 w-5 text-primary" />
              <h3 className="font-bold text-sm tracking-tight">{tr("Meeting Transcript & Notes")}</h3>
            </div>
            <div className="flex-1 p-4 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <p className="text-[10px] text-muted-foreground font-black uppercase tracking-widest">{tr("Transcript")}</p>
                <Select
                  value={language}
                  onValueChange={(v) => {
                    setLanguage(v);
                    rememberScribeLanguage(v);
                  }}
                  disabled={isListening}
                >
                  <SelectTrigger className="h-8 w-[110px] text-[10px]" aria-label={tr("Transcript language")}><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SCRIBE_LANGUAGES.map((l) => (
                      <SelectItem key={l.value} value={l.value}>{l.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button 
                  size="sm" 
                  variant={isListening ? "destructive" : "secondary"} 
                  className={`h-8 gap-2 text-[10px] font-black uppercase tracking-widest ${isListening ? 'animate-pulse' : ''}`}
                  onClick={toggleListening}
                >
                  {isListening ? (
                    <>
                      <MicOff className="h-3 w-3" />
                      {tr("Stop Dictation")}
                    </>
                  ) : (
                    <>
                      <Mic className="h-3 w-3 text-primary" />
                      {tr("Auto-Transcribe")}
                    </>
                  )}
                </Button>
              </div>
              
              <Textarea 
                className="flex-1 resize-none bg-background border-border/50 p-4 text-sm font-medium focus-visible:ring-primary/20 leading-relaxed custom-scrollbar shadow-inner"
                placeholder="Type or dictate notes here...&#10;&#10;Saved as the meeting transcript — use AI Scribe → Summarize on the Meetings page for the summary."
                value={summary}
                onChange={(e) => updateSummary(e.target.value)}
                disableVoice
              />
              
              <Button 
                className="w-full gap-2 font-black uppercase tracking-widest text-xs h-11 shadow-lg shadow-primary/20 rounded-xl" 
                onClick={handleSaveSummary}
                disabled={updateMutation.isPending}
              >
                <Save className="h-4 w-4" />
                {updateMutation.isPending ? "Saving..." : "Save Transcript"}
              </Button>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
