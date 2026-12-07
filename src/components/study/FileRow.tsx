import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, Eye, FileText, Image as ImageIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { signedUrl } from "@/lib/signed-url";
import { ViewerModal } from "@/components/study/ViewerModal";

export { signedUrl };

export function FileButtons({ path, name, type }: { path: string; name: string; type: string }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const go = async (dl: boolean) => {
    if (!dl) return setOpen(true);
    setBusy(true);
    try {
      const url = await signedUrl(path, name);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
    } catch {
      toast.error("تعذر فتح الملف");
    } finally {
      setBusy(false);
    }
  };
  return (
    <span className="flex flex-wrap items-center gap-2" data-type={type}>
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => go(false)}><Eye className="size-4" />عرض</Button>
      <Button type="button" size="sm" disabled={busy} onClick={() => go(true)}><Download className="size-4" />تحميل</Button>
      {open && <ViewerModal path={path} name={name} type={type} onClose={() => setOpen(false)} />}
    </span>
  );
}

const kb = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

export function FileRow({
  title, description, path, name, type, size, badge, onDelete, viewId, createdAt,
}: {
  title: string; description?: string | null; path: string; name: string; type: string; size: number;
  badge?: string; onDelete?: () => void; viewId?: string; createdAt?: string;
}) {
  const pdf = type === "application/pdf";
  const Icon = pdf ? FileText : ImageIcon;
  const isNew = createdAt ? Date.now() - new Date(createdAt).getTime() < 7 * 86400000 : false;
  return (
    <li className="group relative flex min-w-0 max-w-full flex-wrap items-center justify-between gap-3 overflow-hidden rounded-xl border bg-card p-3 transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg">
      <div className="flex min-w-0 max-w-full flex-1 items-center gap-3">
        <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${pdf ? "bg-red-500/15 text-red-400" : "bg-sky-500/15 text-sky-400"}`}><Icon className="size-6" aria-hidden /></span>
        <div className="min-w-0">
          {viewId ? <Link to="/library" search={{ f: viewId }} className="line-clamp-2 break-words font-semibold hover:text-primary">{title}</Link> : <p className="line-clamp-2 break-words font-semibold">{title}</p>}
          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="rounded bg-muted px-1.5 py-0.5">{pdf ? "PDF" : "صورة"}</span>
            <span>{kb(size)}</span>
            {createdAt && <span>· {new Date(createdAt).toLocaleDateString("ar-DZ", { day: "numeric", month: "short" })}</span>}
            {isNew && <span className="rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-bold text-emerald-950">جديد</span>}
            {badge && <span className="rounded-full bg-amber-500/20 px-2 py-0.5 text-amber-300">{badge}</span>}
          </p>
          {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <FileButtons path={path} name={name} type={type} />
        {onDelete && (
          <Button type="button" size="icon" variant="ghost" aria-label="حذف" onClick={onDelete}><Trash2 className="size-4" /></Button>
        )}
      </div>
    </li>
  );
}
