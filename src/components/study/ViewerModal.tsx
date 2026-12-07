import { useEffect, useState } from "react";
import { X, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PdfReader } from "@/components/study/PdfReader";
import { signedUrl } from "@/lib/signed-url";

/** Shows a PDF or image inside the site, so nothing is downloaded or handed to another app. */
export function ViewerModal({ path, name, type, bucket = "subject-files", onClose }: { path: string; name: string; type: string; bucket?: string; onClose: () => void }) {
  const [img, setImg] = useState<string | null>(null);
  const [err, setErr] = useState(false);
  const isPdf = type === "application/pdf";
  useEffect(() => {
    if (isPdf) return;
    signedUrl(path, undefined, bucket).then(setImg).catch(() => setErr(true));
  }, [path, bucket, isPdf]);
  useEffect(() => {
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", h);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", h); document.body.style.overflow = prev; };
  }, [onClose]);
  const download = async () => {
    const url = await signedUrl(path, name, bucket);
    const a = document.createElement("a"); a.href = url; a.download = name; a.click();
  };
  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-background" role="dialog" aria-modal="true" aria-label={name}>
      <div className="flex items-center gap-2 border-b px-3 py-2">
        <p className="min-w-0 flex-1 truncate text-sm font-semibold" dir="auto">{name}</p>
        <Button type="button" size="sm" variant="outline" onClick={download}><Download className="size-4" />تحميل</Button>
        <Button type="button" size="icon" variant="ghost" aria-label="إغلاق" onClick={onClose}><X className="size-5" /></Button>
      </div>
      <div className="min-h-0 flex-1 overflow-hidden p-2">
        {isPdf ? <PdfReader path={path} bucket={bucket} tall /> : err ? <p role="alert" className="py-10 text-center text-destructive">تعذر عرض الملف.</p> : img ? <img src={img} alt={name} className="mx-auto max-h-full max-w-full object-contain" /> : <p className="py-10 text-center text-muted-foreground">جار التحميل...</p>}
      </div>
    </div>
  );
}
