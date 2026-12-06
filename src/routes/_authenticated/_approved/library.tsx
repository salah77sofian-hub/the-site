import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { BookOpen, ExternalLink, ChevronLeft, Upload } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { getStudyData } from "@/lib/study.functions";
import { pageHead } from "@/lib/page-head";
import { useStudyCopy } from "@/lib/study-copy";
import { useI18n } from "@/lib/i18n";
import { CATEGORIES, ACCEPT, okFile, safeName, styleFor, type Note, type SubjectFile } from "@/lib/subject-ui";
import { Md } from "@/components/study/Md";
import { NoteMap } from "@/components/study/NoteMap";
import { FileRow, FileButtons } from "@/components/study/FileRow";
import { FileViewer } from "@/components/study/FileViewer";

const options = queryOptions({ queryKey: ["study-data"], queryFn: () => getStudyData() });

export const Route = createFileRoute("/_authenticated/_approved/library")({
  validateSearch: (s: Record<string, unknown>): { s?: string; f?: string } => ({
    s: typeof s.s === "string" && s.s.length <= 30 ? s.s : undefined,
    f: typeof s.f === "string" && /^[0-9a-f-]{36}$/i.test(s.f) ? s.f : undefined,
  }),
  head: () => pageHead("Lesson library", "Subjects, lessons, summaries, assignments and exams for class 1S5."),
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  component: Library,
});

type Loose = {
  from: (t: string) => {
    select: (c: string) => {
      eq: (c: string, v: string) => { order: (c: string, o?: { ascending: boolean }) => Promise<{ data: unknown[] | null; error: unknown }> };
    };
  };
};
const db = supabase as unknown as Loose;

function Library() {
  const { s, f } = Route.useSearch();
  const { session } = Route.useRouteContext();
  const { data } = useSuspenseQuery(options);
  if (f) return <FileViewer id={f} roles={session.roles} groups={data.groups.map((g) => ({ id: g.id, name: g.name }))} />;
  return s ? <SubjectPage code={s.toUpperCase()} /> : <SubjectGrid />;
}

function useSubjectName() {
  const { locale } = useI18n();
  return (x: { name_ar: string; name_en: string; name_fr: string }) => (locale === "ar" ? x.name_ar : locale === "fr" ? x.name_fr : x.name_en);
}

function SubjectGrid() {
  const { data } = useSuspenseQuery(options);
  const x = useStudyCopy();
  const { t, formatDate } = useI18n();
  const name = useSubjectName();
  const [search, setSearch] = useState("");
  const subjects = data.subjects.filter((sub) => name(sub).toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="space-y-8">
      <h1 className="flex items-center gap-3 text-3xl font-bold"><BookOpen />{x.library}</h1>
      <Input aria-label={x.search} placeholder={x.search} value={search} onChange={(e) => setSearch(e.target.value)} />
      {data.subjects.length === 0 && <p className="border-y py-10 text-center text-muted-foreground">{x.empty}</p>}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
        {subjects.map((sub) => {
          const st = styleFor(sub.code);
          const Icon = st.icon;
          return (
            <Link key={sub.id} to="/library" search={{ s: sub.code }} className={`group flex flex-col items-center gap-3 rounded-2xl border p-6 text-center transition hover:-translate-y-1 hover:shadow-lg ${st.tone}`}>
              <span className="grid size-16 place-items-center rounded-2xl bg-background/60"><Icon className="size-9" aria-hidden /></span>
              <span className="text-lg font-bold text-foreground">{name(sub)}</span>
            </Link>
          );
        })}
      </div>
      {data.resources.length > 0 && (
        <section className="space-y-3 border-t pt-6">
          <h2 className="text-lg font-semibold">{x.sources}</h2>
          <div className="grid gap-4 md:grid-cols-2">
            {data.resources.map((r) => (
              <article key={r.id} className="rounded-lg border bg-card p-5">
                <h3 className="font-semibold">{r.title}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{r.source_institution} · {r.academic_year} · {r.original_language}</p>
                <p className="mt-2 text-xs text-muted-foreground">{r.license_status} {r.last_checked_at && formatDate(r.last_checked_at)}</p>
                {r.source_url && <a className="mt-4 inline-flex items-center gap-2 text-primary" href={r.source_url} target="_blank" rel="noopener noreferrer">{t("home.viewSource")}<ExternalLink className="size-4" /></a>}
              </article>
            ))}
          </div>
        </section>
      )}
      <section className="flex flex-wrap gap-6 border-t pt-6">
        <a href="https://www.education.gov.dz/" target="_blank" rel="noopener noreferrer" className="text-primary underline">education.gov.dz</a>
        <a href="https://www.onefd.edu.dz/" target="_blank" rel="noopener noreferrer" className="text-primary underline">onefd.edu.dz</a>
      </section>
    </div>
  );
}

function SubjectPage({ code }: { code: string }) {
  const { data } = useSuspenseQuery(options);
  const { session } = Route.useRouteContext();
  const name = useSubjectName();
  const { formatDate } = useI18n();
  const qc = useQueryClient();
  const subject = data.subjects.find((x) => x.code === code);
  const st = styleFor(code);
  const Icon = st.icon;

  const notes = useQuery({
    queryKey: ["notes", code],
    queryFn: async () => {
      const r = await db.from("study_notes").select("id,subject_code,unit_ar,title_ar,kind,body_md,origin,reviewed,attachment_path,attachment_name,attachment_type,sort_order").eq("subject_code", code).order("sort_order");
      if (r.error) throw new Error("notes");
      return (r.data ?? []) as Note[];
    },
  });
  const files = useQuery({
    queryKey: ["files", code],
    queryFn: async () => {
      const r = await db.from("subject_files").select("*").eq("subject_code", code).order("created_at", { ascending: false });
      if (r.error) throw new Error("files");
      return (r.data ?? []) as SubjectFile[];
    },
  });

  const homework = data.homework.filter((h) => subject && h.subject_id === subject.id);
  const byCat = (k: string) => (files.data ?? []).filter((f) => f.category === k && (k === "student" ? true : f.status === "published"));

  return (
    <div className="space-y-6">
      <Link to="/library" search={{}} className="inline-flex items-center gap-1 text-sm text-primary"><ChevronLeft className="size-4 rtl:-scale-x-100" />المواد</Link>
      <header className={`flex items-center gap-4 rounded-2xl border p-5 ${st.tone}`}>
        <span className="grid size-14 place-items-center rounded-xl bg-background/60"><Icon className="size-8" aria-hidden /></span>
        <h1 className="text-3xl font-bold text-foreground">{subject ? name(subject) : code}</h1>
      </header>
      {(files.isError || notes.isError) && <p role="alert" className="text-destructive">تعذر تحميل المحتوى. حدّث الصفحة.</p>}

      <ol className="space-y-3">
        {CATEGORIES.map((c, i) => {
          const list = byCat(c.key);
          const count = c.key === "lesson" ? list.length + (notes.data?.length ?? 0) : c.key === "homework" ? list.length + homework.length : list.length;
          return (
            <li key={c.key}>
              <details className="rounded-xl border bg-card" open={c.key === "lesson"}>
                <summary className="flex cursor-pointer items-center justify-between gap-3 p-4 font-semibold">
                  <span><span className="me-2 text-muted-foreground">{i + 1}.</span>{c.label}</span>
                  <span className="rounded-full bg-muted px-3 py-0.5 text-xs">{count}</span>
                </summary>
                <div className="space-y-3 border-t p-4">
                  {c.key === "lesson" && (notes.data ?? []).map((n) => (
                    <details key={n.id} className="rounded-lg border bg-background/40 p-4">
                      <summary className="cursor-pointer font-semibold">{n.title_ar}</summary>
                      <p className="mt-1 text-xs text-muted-foreground">{n.unit_ar} · {n.origin === "ai_draft" ? "مسودة ذكاء اصطناعي" : "من الأستاذ"}{n.reviewed ? " · روجع" : " · لم تتم مراجعته"}</p>
                      <div className="mt-3"><Md text={n.body_md} /></div>
                      {n.attachment_path && n.attachment_name && n.attachment_type && (
                        <div className="mt-3"><FileButtons path={n.attachment_path} name={n.attachment_name} type={n.attachment_type} /></div>
                      )}
                      <NoteMap title={n.title_ar} body={n.body_md} />
                    </details>
                  ))}
                  {c.key === "homework" && homework.map((h) => (
                    <article key={h.id} className="rounded-lg border bg-background/40 p-4">
                      <h3 className="font-semibold">{h.title}</h3>
                      <p className="mt-1 text-xs text-muted-foreground">{formatDate(h.due_at)}</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm">{h.instructions}</p>
                    </article>
                  ))}
                  {list.length > 0 && (
                    <ul className="space-y-2">
                      {list.map((f) => (
                        <FileRow key={f.id} viewId={f.status === "published" ? f.id : undefined} title={f.title} description={f.description} path={f.file_path} name={f.file_name} type={f.file_type} size={f.file_size}
                          badge={f.status === "pending" ? "بانتظار موافقة الأدمين" : f.status === "rejected" ? "مرفوض" : undefined} />
                      ))}
                    </ul>
                  )}
                  {count === 0 && c.key !== "student" && <p className="text-sm text-muted-foreground">لم يُضف شيء هنا بعد.</p>}
                  {c.key === "student" && (
                    <StudentUpload code={code} userId={session.userId} onDone={() => qc.invalidateQueries({ queryKey: ["files", code] })} empty={count === 0} />
                  )}
                </div>
              </details>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function StudentUpload({ code, userId, onDone, empty }: { code: string; userId: string; onDone: () => void; empty: boolean }) {
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const file = f.get("file");
    const title = String(f.get("title") ?? "").trim();
    if (!(file instanceof File) || !okFile(file)) return void toast.error("الملف يجب أن يكون صورة أو PDF بحد أقصى 10 ميغابايت");
    if (title.length < 2) return void toast.error("اكتب عنوانا للملف");
    setBusy(true);
    const path = `students/${userId}/${Date.now()}-${safeName(file.name)}`;
    try {
      const up = await supabase.storage.from("subject-files").upload(path, file, { contentType: file.type, upsert: false });
      if (up.error) throw up.error;
      const ins = await (supabase as unknown as { from: (t: string) => { insert: (v: object) => Promise<{ error: unknown }> } })
        .from("subject_files")
        .insert({ subject_code: code, category: "student", title, file_path: path, file_name: file.name.slice(0, 255), file_type: file.type, file_size: file.size, origin: "student", status: "pending", uploader_id: userId });
      if (ins.error) {
        await supabase.storage.from("subject-files").remove([path]);
        throw ins.error;
      }
      form.reset();
      toast.success("تم الرفع، سيظهر بعد موافقة الأدمين");
      onDone();
    } catch {
      toast.error("تعذر رفع الملف");
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="space-y-3">
      {empty && <p className="text-sm text-muted-foreground">لم يرفع أحد شيئا بعد. كن أول من يشارك.</p>}
      <form onSubmit={submit} className="space-y-3 rounded-lg border border-dashed p-4">
        <p className="text-sm font-semibold">شارك ملخصا أو اختبارا أو فرضا (صورة أو PDF)</p>
        <Input name="title" required minLength={2} maxLength={300} placeholder="العنوان" aria-label="العنوان" />
        <Input name="file" type="file" required accept={ACCEPT} aria-label="الملف" />
        <Button type="submit" disabled={busy}><Upload className="size-4" />{busy ? "جار الرفع..." : "رفع"}</Button>
        <p className="text-xs text-muted-foreground">لا يظهر لباقي التلاميذ إلا بعد مراجعة الأدمين.</p>
      </form>
    </div>
  );
}
