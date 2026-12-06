import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { Download, Eye, FileText, Image as ImageIcon, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

export async function signedUrl(path: string, download?: string): Promise<string> {
  const r = await supabase.storage.from("subject-files").createSignedUrl(path, 300, download ? { download } : undefined);
  if (r.error || !r.data?.signedUrl) throw new Error("url");
  return r.data.signedUrl;
}

export function FileButtons({ path, name, type }: { path: string; name: string; type: string }) {
  const [busy, setBusy] = useState(false);
  const go = async (dl: boolean) => {
    setBusy(true);
    try {
      const url = await signedUrl(path, dl ? name : undefined);
      if (dl) {
        const a = document.createElement("a");
        a.href = url;
        a.download = name;
        a.click();
      } else window.open(url, "_blank", "noopener,noreferrer");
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
    </span>
  );
}

const kb = (n: number) => (n >= 1048576 ? (n / 1048576).toFixed(1) + " MB" : Math.max(1, Math.round(n / 1024)) + " KB");

export function FileRow({
  title, description, path, name, type, size, badge, onDelete, viewId,
}: {
  title: string; description?: string | null; path: string; name: string; type: string; size: number;
  badge?: string; onDelete?: () => void; viewId?: string;
}) {
  const Icon = type === "application/pdf" ? FileText : ImageIcon;
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3">
      <div className="flex min-w-0 items-center gap-3">
        <Icon className="size-6 shrink-0 text-primary" aria-hidden />
        <div className="min-w-0">
          {viewId ? <Link to="/library" search={{ f: viewId }} className="block truncate font-medium text-primary hover:underline">{title}</Link> : <p className="truncate font-medium">{title}</p>}
          <p className="text-xs text-muted-foreground">
            {type === "application/pdf" ? "PDF" : "صورة"} · {kb(size)}
            {badge ? ` · ${badge}` : ""}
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
