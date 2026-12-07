import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, X, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { BulkUpload } from "./BulkUpload";
import { ImportFromLink } from "./ImportFromLink";
import { LinksManager, EventsManager } from "./LinksEventsManager";
import { CATEGORIES, ACCEPT, okFile, safeName, type SubjectFile } from "@/lib/subject-ui";
import { FileRow } from "@/components/study/FileRow";

type Sub = { code: string; name_ar: string };
type Rpc = { rpc: (n: string, a: object) => Promise<{ data: unknown; error: { message: string } | null }> };
type Tbl = { from: (t: string) => { insert: (v: object) => Promise<{ error: unknown }>; select: (c: string) => { order: (c: string, o?: { ascending: boolean }) => Promise<{ data: unknown[] | null; error: unknown }> } } };
const rpc = supabase as unknown as Rpc;
const tbl = supabase as unknown as Tbl;
const label = (k: string) => CATEGORIES.find((c) => c.key === k)?.label ?? k;

export function ContentManager({ userId }: { userId: string }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [mode, setMode] = useState<string>("fr1");

  const subjects = useQuery({
    queryKey: ["admin-subjects"],
    queryFn: async () => {
      const r = await tbl.from("subjects").select("code,name_ar").order("code");
      if (r.error) throw new Error("subjects");
      return (r.data ?? []) as Sub[];
    },
  });
  const files = useQuery({
    queryKey: ["admin-files"],
    queryFn: async () => {
      const r = await tbl.from("subject_files").select("*").order("created_at", { ascending: false });
      if (r.error) throw new Error("files");
      return (r.data ?? []) as SubjectFile[];
    },
  });
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: ["admin-files"] });
    void qc.invalidateQueries({ queryKey: ["files"] });
    void qc.invalidateQueries({ queryKey: ["notes"] });
  };

  const upload = async (code: string, file: File) => {
    const path = `official/${code}/${Date.now()}-${safeName(file.name)}`;
    const up = await supabase.storage.from("subject-files").upload(path, file, { contentType: file.type, upsert: false });
    if (up.error) throw up.error;
    return path;
  };

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const code = String(f.get("subject") ?? "");
    const title = String(f.get("title") ?? "").trim();
    const raw = f.get("file");
    const file = raw instanceof File && raw.size > 0 ? raw : null;
    if (!code) return void toast.error("اختر المادة");
    if (file && !okFile(file)) return void toast.error("الملف يجب أن يكون صورة أو PDF بحد أقصى 10 ميغابايت");
    setBusy(true);
    let path: string | null = null;
    try {
      if (mode === "note") {
        const body = String(f.get("body") ?? "").trim();
        if (!body) throw new Error("body");
        if (file) path = await upload(code, file);
        const r = await rpc.rpc("admin_save_note", {
          _subject: code, _unit: String(f.get("unit") || "عام"), _title: title, _kind: String(f.get("kind") || "summary"), _body: body,
          _att_path: path, _att_name: file?.name.slice(0, 255) ?? null, _att_type: file?.type ?? null,
        });
        if (r.error) throw r.error;
      } else {
        if (!file) return void toast.error("اختر ملفا");
        path = await upload(code, file);
        const r = await tbl.from("subject_files").insert({
          subject_code: code, category: mode, title, description: String(f.get("description") ?? "").trim() || null,
          file_path: path, file_name: file.name.slice(0, 255), file_type: file.type, file_size: file.size, origin: "admin", status: "published", uploader_id: userId,
        });
        if (r.error) throw r.error;
      }
      form.reset();
      toast.success("تم النشر");
      refresh();
    } catch {
      if (path) await supabase.storage.from("subject-files").remove([path]);
      toast.error("تعذر النشر. تحقق من الحقول والملف.");
    } finally {
      setBusy(false);
    }
  };

  const setStatus = async (id: string, status: string) => {
    const r = await rpc.rpc("admin_set_file_status", { _id: id, _status: status });
    if (r.error) toast.error("تعذر التنفيذ");
    else refresh();
  };
  const remove = async (f: SubjectFile) => {
    if (!window.confirm("حذف هذا الملف نهائيا؟")) return;
    await supabase.storage.from("subject-files").remove([f.file_path]);
    const r = await rpc.rpc("admin_delete_file", { _id: f.id });
    if (r.error) toast.error("تعذر الحذف");
    else refresh();
  };

  const all = files.data ?? [];
  const pending = all.filter((x) => x.status === "pending");
  const rest = all.filter((x) => x.status !== "pending");

  return (
    <div className="space-y-8">
      <ImportFromLink subjects={subjects.data ?? []} />
      <BulkUpload userId={userId} subjects={subjects.data ?? []} />
      <EventsManager subjects={subjects.data ?? []} />
      <LinksManager subjects={subjects.data ?? []} />
      <form onSubmit={submit} className="max-w-xl space-y-3 rounded-xl border p-5">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><Upload className="size-5" />نشر محتوى جديد</h2>
        <Label htmlFor="cm-subject">المادة</Label>
        <select id="cm-subject" name="subject" required defaultValue="" className="w-full rounded-md border bg-background p-2">
          <option value="" disabled>اختر المادة</option>
          {(subjects.data ?? []).map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}
        </select>
        <Label htmlFor="cm-cat">القسم</Label>
        <select id="cm-cat" value={mode} onChange={(e) => setMode(e.target.value)} className="w-full rounded-md border bg-background p-2">
          {CATEGORIES.filter((c) => c.key !== "student").map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
          <option value="note">ملخص أو درس مكتوب (يظهر في دروس وملخصات مع مخطط)</option>
        </select>
        <Label htmlFor="cm-title">العنوان</Label>
        <Input id="cm-title" name="title" required minLength={2} maxLength={300} />
        {mode === "note" ? (
          <>
            <Label htmlFor="cm-unit">الوحدة</Label>
            <Input id="cm-unit" name="unit" maxLength={200} placeholder="مثال: الدوال" />
            <Label htmlFor="cm-kind">النوع</Label>
            <select id="cm-kind" name="kind" className="w-full rounded-md border bg-background p-2" defaultValue="summary">
              <option value="summary">ملخص</option><option value="definitions">تعاريف</option><option value="lesson">درس</option><option value="method">طريقة</option>
            </select>
            <Label htmlFor="cm-body">النص (استعمل - في بداية كل نقطة ليولّد المخطط فروعه)</Label>
            <Textarea id="cm-body" name="body" required rows={8} maxLength={20000} />
          </>
        ) : (
          <>
            <Label htmlFor="cm-desc">وصف (اختياري)</Label>
            <Input id="cm-desc" name="description" maxLength={2000} />
          </>
        )}
        <Label htmlFor="cm-file">{mode === "note" ? "ملف مرفق (اختياري، صورة أو PDF)" : "الملف (صورة أو PDF، حتى 10 ميغابايت)"}</Label>
        <Input id="cm-file" name="file" type="file" accept={ACCEPT} required={mode !== "note"} />
        <Button type="submit" disabled={busy}>{busy ? "جار الرفع..." : "نشر"}</Button>
      </form>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">ملفات التلاميذ بانتظار الموافقة ({pending.length})</h2>
        {pending.length === 0 && <p className="text-muted-foreground">لا توجد ملفات معلقة.</p>}
        <div className="space-y-4">
          {pending.map((f) => (
            <div key={f.id} className="space-y-2">
              <ul><FileRow title={f.title} description={f.description} path={f.file_path} name={f.file_name} type={f.file_type} size={f.file_size} badge={f.subject_code} /></ul>
              <div className="flex gap-2">
                <Button size="sm" onClick={() => setStatus(f.id, "published")}><Check className="size-4" />موافقة</Button>
                <Button size="sm" variant="outline" onClick={() => setStatus(f.id, "rejected")}><X className="size-4" />رفض</Button>
                <Button size="sm" variant="ghost" onClick={() => remove(f)}>حذف</Button>
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">كل الملفات ({rest.length})</h2>
        <ul className="space-y-2">
          {rest.map((f) => (
            <FileRow key={f.id} title={f.title} description={f.description} path={f.file_path} name={f.file_name} type={f.file_type} size={f.file_size}
              badge={`${f.subject_code} · ${label(f.category)}${f.status === "rejected" ? " · مرفوض" : ""}`} onDelete={() => remove(f)} />
          ))}
        </ul>
      </section>
    </div>
  );
}
