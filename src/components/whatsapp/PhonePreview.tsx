import { useEffect, useState, type ReactNode } from "react";
import { ChevronLeft, Copy, ExternalLink, FileText, Image as ImageIcon, Mic, Phone, Reply, Smile, Video } from "lucide-react";
import { tr } from "@/lib/i18nText";

export interface TemplateButton { type: string; text: string; url?: string; phone_number?: string; example?: string }
export interface PreviewMessage { headerFormat?: string | null; headerText?: string; image?: string; body: string; footer?: string; buttons?: TemplateButton[] }

/** WhatsApp shows *bold* and _italic_. */
const styled = (text: string): ReactNode[] =>
  text.split(/(\*[^*\n]+\*|(?<!\w)_[^_\n]+_(?!\w))/).map((part, i) =>
    /^\*[^*]+\*$/.test(part) ? <b key={i}>{part.slice(1, -1)}</b> : /^_[^_]+_$/.test(part) ? <i key={i}>{part.slice(1, -1)}</i> : part);

const ICONS: Record<string, typeof Reply> = { URL: ExternalLink, PHONE_NUMBER: Phone, COPY_CODE: Copy };

const MediaHeader = ({ format, image }: { format?: string | null; image?: string }) => {
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [image]);
  if (format === "IMAGE" && image && !broken) return <img src={image} alt="" className="w-full max-h-40 rounded object-cover" onError={() => setBroken(true)} />;
  const Icon = format === "VIDEO" ? Video : format === "DOCUMENT" ? FileText : ImageIcon;
  return <div className="grid h-28 place-items-center rounded bg-slate-200 text-slate-500"><Icon className="h-8 w-8" /></div>;
};

/** A message as the customer sees it on the phone. No message = an empty chat. */
export const PhonePreview = ({ message, title }: { message?: PreviewMessage | null; title?: string }) => (
  <div aria-label={tr("Preview")} role="img" className="mx-auto w-[250px] rounded-[2.2rem] border-[7px] border-slate-900 bg-slate-900 shadow-xl dark:border-slate-700">
    <div className="flex h-[470px] flex-col overflow-hidden rounded-[1.7rem] bg-[#efeae2] text-slate-900">
      <div className="relative flex justify-between bg-slate-100 px-5 pt-2 text-[10px] font-semibold"><span>9:41</span><span className="absolute left-1/2 top-1.5 h-4 w-16 -translate-x-1/2 rounded-full bg-slate-900" /><span>5G</span></div>
      <div className="flex items-center gap-2 border-b bg-slate-100 px-2 pb-2 pt-3 text-xs font-medium">
        <ChevronLeft className="h-4 w-4 text-blue-600" /><span className="grid h-6 w-6 place-items-center rounded-full bg-emerald-600 text-[10px] text-white">{(title || "W").charAt(0).toUpperCase()}</span>
        <span className="flex-1 truncate">{title || tr("Your business")}</span><Video className="h-4 w-4 text-blue-600" />
      </div>
      <div className="flex-1 overflow-y-auto p-2.5">
        {message && (
          <div className="mr-3 rounded-lg rounded-tl-none bg-white p-1.5 text-xs shadow-sm">
            {message.headerFormat && message.headerFormat !== "TEXT" && <MediaHeader format={message.headerFormat} image={message.image} />}
            <div className="space-y-1 px-1 pt-1">
              {message.headerFormat === "TEXT" && message.headerText && <p className="font-bold break-words">{message.headerText}</p>}
              <p className="whitespace-pre-wrap break-words">{message.body ? styled(message.body) : <span className="text-slate-400">{tr("Your message text")}</span>}</p>
              {message.footer && <p className="text-[11px] text-slate-500 break-words">{message.footer}</p>}
              <p className="text-right text-[9px] text-slate-400">9:41</p>
            </div>
            {(message.buttons || []).map((b, i) => {
              const Icon = ICONS[b.type] || Reply;
              return <div key={i} className="flex items-center justify-center gap-1.5 border-t py-2 font-medium text-sky-600"><Icon className="h-3.5 w-3.5 shrink-0" /><span className="truncate">{b.text || tr(b.type === "COPY_CODE" ? "Copy offer code" : "Button")}</span></div>;
            })}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2 bg-slate-100 px-2.5 py-2"><span className="flex flex-1 items-center gap-1.5 rounded-full bg-white px-2.5 py-1.5 text-[11px] text-slate-400"><Smile className="h-3.5 w-3.5" />{tr("Message")}</span><Mic className="h-4 w-4 text-slate-500" /></div>
    </div>
  </div>
);
