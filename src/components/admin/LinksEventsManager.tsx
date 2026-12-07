/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, CalendarPlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { LinkRow, EventRow } from "@/components/study/SubjectExtras";

const sb = supabase as any;
type Sub = { code: string; name_ar: string };

export function LinksManager({ subjects }: { subjects: Sub[] }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ["admin-links"],
    queryFn: async (): Promise<LinkRow[]> => { const r = await sb.from("subject_links").select("*").order("created_at", { ascending: false }); if (r.error) throw new Error("l"); return r.data; },
  });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin-links"] }); void qc.invalidateQueries({ queryKey: ["links"] }); };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    const url = String(f.get("url") ?? "").trim();
    if (!/^https:\/\/\S{4,}$/.test(url)) return void toast.error("الرابط يجب أن يبدأ بـ https://");
    setBusy(true);
    const r = await sb.rpc("admin_add_link", { _subject: f.get("subject"), _title: String(f.get("title") ?? ""), _url: url, _kind: f.get("kind"), _desc: String(f.get("desc") ?? "") });
    setBusy(false);
    if (r.error) return void toast.error("تعذر الحفظ");
    form.reset(); toast.success("أضيف الرابط"); refresh();
  };
  const del = async (id: string) => {
    if (!window.confirm("حذف هذا الرابط؟")) return;
    const r = await sb.rpc("admin_delete_link", { _id: id });
    if (r.error) toast.error("تعذر الحذف"); else refresh();
  };
  const nameOf = (c: string) => subjects.find((s) => s.code === c)?.name_ar ?? c;
  return (
    <section className="max-w-xl space-y-3 rounded-xl border p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Link2 className="size-5" />روابط أفضل الأساتذة</h2>
      <form onSubmit={add} className="space-y-3">
        <Label htmlFor="lk-subject">المادة</Label>
        <select id="lk-subject" name="subject" required defaultValue="" className="w-full rounded-md border bg-background p-2">
          <option value="" disabled>اختر المادة</option>
          {subjects.map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}
        </select>
        <Input name="title" required minLength={2} maxLength={120} placeholder="اسم الأستاذ أو القناة" aria-label="العنوان" />
        <Input name="url" required type="url" dir="ltr" placeholder="https://..." aria-label="الرابط" />
        <select name="kind" defaultValue="youtube" className="w-full rounded-md border bg-background p-2" aria-label="النوع">
          <option value="youtube">يوتيوب</option><option value="telegram">تيليجرام</option><option value="website">موقع</option><option value="facebook">فيسبوك</option>
        </select>
        <Input name="desc" maxLength={300} placeholder="وصف قصير (اختياري)" aria-label="الوصف" />
        <Button disabled={busy}>إضافة</Button>
      </form>
      <ul className="space-y-1 text-sm">
        {(list.data ?? []).map((l) => (
          <li key={l.id} className="flex items-center gap-2 border-b py-2">
            <span className="min-w-0 flex-1 truncate"><b>{nameOf(l.subject_code)}</b> · {l.title}</span>
            <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => del(l.id)}><Trash2 className="size-4" /></Button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function EventsManager({ subjects }: { subjects: Sub[] }) {
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ["admin-events"],
    queryFn: async (): Promise<EventRow[]> => { const r = await sb.from("exam_events").select("*").order("event_date"); if (r.error) throw new Error("e"); return r.data; },
  });
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["admin-events"] }); void qc.invalidateQueries({ queryKey: ["events"] }); };
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget; const f = new FormData(form);
    setBusy(true);
    const r = await sb.rpc("admin_add_event", { _subject: f.get("subject") || null, _title: String(f.get("title") ?? ""), _kind: f.get("kind"), _date: f.get("date") });
    setBusy(false);
    if (r.error) return void toast.error("تعذر الحفظ");
    form.reset(); toast.success("أضيف الموعد"); refresh();
  };
  const del = async (id: string) => {
    const r = await sb.rpc("admin_delete_event", { _id: id });
    if (r.error) toast.error("تعذر الحذف"); else refresh();
  };
  return (
    <section className="max-w-xl space-y-3 rounded-xl border p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><CalendarPlus className="size-5" />مواعيد الفروض والاختبارات</h2>
      <form onSubmit={add} className="space-y-3">
        <select name="subject" defaultValue="" className="w-full rounded-md border bg-background p-2" aria-label="المادة">
          <option value="">كل المواد</option>
          {subjects.map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}
        </select>
        <Label htmlFor="ev-title">العنوان</Label>
        <Input id="ev-title" name="title" required minLength={2} maxLength={120} placeholder="مثال: فرض الفصل الأول، الدوال" />
        <select name="kind" defaultValue="homework" className="w-full rounded-md border bg-background p-2" aria-label="النوع">
          <option value="homework">فرض</option><option value="exam">اختبار</option><option value="test">اختبار قصير</option>
        </select>
        <Input name="date" type="date" required aria-label="التاريخ" />
        <Button disabled={busy}>إضافة</Button>
      </form>
      <ul className="space-y-1 text-sm">
        {(list.data ?? []).map((e) => (
          <li key={e.id} className="flex items-center gap-2 border-b py-2">
            <span className="min-w-0 flex-1 truncate"><b>{e.event_date}</b> · {e.title}{e.subject_code ? ` (${e.subject_code})` : ""}</span>
            <Button size="icon" variant="ghost" aria-label="حذف" onClick={() => del(e.id)}><Trash2 className="size-4" /></Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
