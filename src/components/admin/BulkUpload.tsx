/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FolderUp } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CATEGORIES, ACCEPT, okFile, safeName } from "@/lib/subject-ui";

const sb = supabase as any;
const titleOf = (name: string) => name.replace(/\.[^.]+$/, "").replace(/[_\-+]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 300);

/** Publishes many files at once into one subject and section; the title comes from each file name. */
export function BulkUpload({ userId, subjects }: { userId: string; subjects: { code: string; name_ar: string }[] }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<{ name: string; ok: boolean }[]>([]);
  const [progress, setProgress] = useState("");

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const code = String(f.get("subject") ?? "");
    const category = String(f.get("category") ?? "");
    const files = (f.getAll("files") as File[]).filter((x) => x.size > 0);
    if (!code || !files.length) return void toast.error("اختر المادة والملفات");
    setBusy(true); setLog([]);
    const done: { name: string; ok: boolean }[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setProgress(`${i + 1} / ${files.length}`);
      let ok = false; let path: string | null = null;
      try {
        if (!okFile(file) || titleOf(file.name).length < 2) throw new Error("bad file");
        path = `official/${code}/${Date.now()}-${i}-${safeName(file.name)}`;
        const up = await supabase.storage.from("subject-files").upload(path, file, { contentType: file.type, upsert: false });
        if (up.error) throw up.error;
        const r = await sb.from("subject_files").insert({
          subject_code: code, category, title: titleOf(file.name), description: null, file_path: path, file_name: file.name.slice(0, 255),
          file_type: file.type, file_size: file.size, origin: "admin", status: "published", uploader_id: userId,
        });
        if (r.error) throw r.error;
        ok = true;
      } catch {
        if (path) await supabase.storage.from("subject-files").remove([path]);
      }
      done.push({ name: file.name, ok }); setLog([...done]);
    }
    setBusy(false); setProgress("");
    const n = done.filter((d) => d.ok).length;
    toast[n === done.length ? "success" : "warning"](`تم نشر ${n} من ${done.length}`);
    if (n === done.length) form.reset();
    void qc.invalidateQueries({ queryKey: ["admin-files"] });
    void qc.invalidateQueries({ queryKey: ["files"] });
  };

  return (
    <form onSubmit={submit} className="max-w-xl space-y-3 rounded-xl border border-primary/30 p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><FolderUp className="size-5" />رفع جماعي لعدة ملفات</h2>
      <p className="text-sm text-muted-foreground">اختر المادة والقسم ثم حدد كل الملفات دفعة واحدة. يؤخذ عنوان كل ملف من اسمه. الحد 10 ميغابايت للملف.</p>
      <Label htmlFor="bu-subject">المادة</Label>
      <select id="bu-subject" name="subject" required defaultValue="" className="w-full rounded-md border bg-background p-2">
        <option value="" disabled>اختر المادة</option>
        {subjects.map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}
      </select>
      <Label htmlFor="bu-cat">القسم</Label>
      <select id="bu-cat" name="category" defaultValue="fr1" className="w-full rounded-md border bg-background p-2">
        {CATEGORIES.filter((c) => c.key !== "student").map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
      </select>
      <Label htmlFor="bu-files">الملفات</Label>
      <input id="bu-files" name="files" type="file" multiple accept={ACCEPT} required className="w-full rounded-md border bg-background p-2 text-sm" />
      <Button disabled={busy}>{busy ? `جار الرفع ${progress}` : "رفع ونشر الكل"}</Button>
      {log.length > 0 && (
        <ul className="max-h-48 space-y-1 overflow-y-auto text-sm" aria-live="polite">
          {log.map((l, i) => <li key={i} className={l.ok ? "text-emerald-400" : "text-destructive"} dir="ltr">{l.ok ? "OK" : "FAILED"} · {l.name}</li>)}
        </ul>
      )}
    </form>
  );
}
