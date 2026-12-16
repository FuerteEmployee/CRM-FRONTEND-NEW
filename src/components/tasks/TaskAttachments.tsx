// Task view → "Attachments": one card per file — who added it and when,
// a picture preview (or a file-type tile), the file name, and "Download All (.zip)".
import { useState } from "react";
import { formatDistanceToNow } from "date-fns";
import { Download, FileText, FileSpreadsheet, FileArchive, File as FileIcon, Loader2, Trash2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { fileService } from "@/api/services/file.service";
import { formatDateTime } from "@/lib/dateFormat";
import { useToast } from "@/hooks/use-toast";
import { tr } from "@/lib/i18nText";

type Props = {
  taskId: string;
  files: any[];
  getFileUrl: (key: string) => string;
  onDelete?: (fileId: string) => void;
  staffOptions?: { label: string; value: string }[];
};

const extOf = (name = "") => (name.includes(".") ? name.split(".").pop()!.toUpperCase().slice(0, 5) : "FILE");

const sizeText = (bytes?: number) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
};

/** Who added the file: populated staff, else the staff list, else "Unknown". */
export const uploaderName = (f: any, staffOptions: { label: string; value: string }[] = []) => {
  const a = f?.addedfrom;
  if (a && typeof a === "object") {
    const n = `${a.firstname || ""} ${a.lastname || ""}`.trim();
    if (n) return n;
  }
  const id = typeof a === "object" ? a?._id : a;
  return staffOptions.find((s) => String(s.value) === String(id))?.label || "Unknown";
};

const isImage = (f: any) => String(f.filetype || "").startsWith("image/") || /\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(f.file_name || "");

function FileTile({ f }: { f: any }) {
  const ext = extOf(f.file_name);
  const t = String(f.filetype || "");
  const tone =
    ext === "PDF" || t.includes("pdf") ? "bg-red-50 text-red-600 border-red-100"
    : /XLSX?|CSV/.test(ext) ? "bg-green-50 text-green-700 border-green-100"
    : /DOCX?|TXT|RTF/.test(ext) ? "bg-blue-50 text-blue-700 border-blue-100"
    : "bg-slate-50 text-slate-500 border-slate-200";
  const Icon = /XLSX?|CSV/.test(ext) ? FileSpreadsheet : /ZIP|RAR|7Z/.test(ext) ? FileArchive : /PDF|DOCX?|TXT|RTF/.test(ext) ? FileText : FileIcon;
  return (
    <div className={`h-40 w-full rounded-md border flex flex-col items-center justify-center gap-2 ${tone}`}>
      <Icon className="h-10 w-10" />
      <span className="text-xs font-black tracking-wider">{ext}</span>
    </div>
  );
}

export function TaskAttachments({ taskId, files, getFileUrl, onDelete, staffOptions = [] }: Props) {
  const { toast } = useToast();
  const [zipping, setZipping] = useState(false);
  if (!files.length) return null;

  const downloadAll = async () => {
    setZipping(true);
    try {
      const blob = await fileService.downloadZip(taskId, "task");
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `task-attachments.zip`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e: any) {
      toast({ title: tr("Download failed"), description: e?.message || "Could not create the zip file.", variant: "destructive" });
    } finally {
      setZipping(false);
    }
  };

  return (
    <section className="space-y-4" aria-label={tr("Attachments")}>
      <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
        {tr("Attachments")}
        <Badge variant="secondary" className="bg-primary/10 text-primary rounded-full px-2 py-0.5 text-xs">{files.length}</Badge>
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {files.map((f) => {
          const url = getFileUrl(f.attachment_key);
          const when = f.dateadded || f.createdAt;
          return (
            <div key={f._id} data-testid="attachment-card" className="group rounded-lg border border-slate-200 bg-white p-3 shadow-sm hover:shadow-md transition-shadow">
              <div className="flex items-start justify-between gap-2 pb-2 mb-3 border-b border-slate-100">
                <p className="text-sm min-w-0 leading-snug break-words">
                  <span className="text-primary font-medium">{uploaderName(f, staffOptions)}</span>
                  {when && (
                    <>
                      <span className="text-slate-400"> - </span>
                      <span className="text-slate-500 border-b border-dotted border-slate-300 cursor-help" title={formatDateTime(when)}>
                        {formatDistanceToNow(new Date(when), { addSuffix: true })}
                      </span>
                    </>
                  )}
                </p>
                <div className="flex items-center gap-0.5 shrink-0">
                  <a href={url} download={f.file_name} target="_blank" rel="noopener noreferrer" aria-label={`Download ${f.file_name}`}
                    className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-primary hover:bg-primary/5">
                    <Download className="h-3.5 w-3.5" />
                  </a>
                  {onDelete && (
                    <button type="button" aria-label={`Delete ${f.file_name}`}
                      onClick={() => { if (window.confirm("Delete this file?")) onDelete(f._id); }}
                      className="h-7 w-7 rounded-md flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              <a href={url} target="_blank" rel="noopener noreferrer" className="block" title={`Open ${f.file_name}`}>
                {isImage(f) ? (
                  <img src={url} alt={f.file_name} loading="lazy" className="h-40 w-full rounded-md object-cover object-top border border-slate-100 bg-slate-50" />
                ) : (
                  <FileTile f={f} />
                )}
              </a>
              <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                <a href={url} target="_blank" rel="noopener noreferrer" className="font-medium text-slate-700 hover:text-primary hover:underline truncate">{f.file_name}</a>
                <span className="text-slate-400 shrink-0">{sizeText(f.size)}</span>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-slate-100 pt-4 text-center">
        <button type="button" onClick={downloadAll} disabled={zipping}
          className="inline-flex items-center gap-2 text-primary font-medium hover:underline disabled:opacity-60">
          {zipping && <Loader2 className="h-4 w-4 animate-spin" />}
          {tr("Download All (.zip)")}
        </button>
      </div>
    </section>
  );
}
