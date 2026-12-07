import { createFileRoute, Link } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { BookOpen, ExternalLink, ChevronLeft, Upload, Search } from "lucide-react";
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
import { TeacherLinks, EventsStrip } from "@/components/study/SubjectExtras";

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
  const published = (files.data ?? []).filter((f) => f.status === "published");
  const byCat = (k: string) => (files.data ?? []).filter((f) => f.category === k && (k === "student" ? true : f.status === "published"));
  const [tab, setTab] = useState<string>("lesson");
  const [q, setQ] = useState("");
  const match = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());
  const links = useQuery({ queryKey: ["links", code], queryFn: async () => ((await db.from("subject_links").select("id").eq("subject_code", code)).data ?? []) as unknown[] });

  const TABS: { key: string; label: string; count: number; cats: string[] }[] = [
    { key: "lesson", label: "دروس وملخصات", count: (notes.data?.length ?? 0) + byCat("lesson").length, cats: ["lesson"] },
    { key: "t1", label: "الفصل الأول", count: byCat("fr1").length + byCat("ex1").length, cats: ["fr1", "ex1"] },
    { key: "t2", label: "الفصل الثاني", count: byCat("fr2").length + byCat("ex2").length, cats: ["fr2", "ex2"] },
    { key: "t3", label: "الفصل الثالث", count: byCat("fr3").length + byCat("ex3").length, cats: ["fr3", "ex3"] },
    { key: "homework", label: "واجبات", count: byCat("homework").length + homework.length, cats: ["homework"] },
    { key: "teachers", label: "أفضل الأساتذة", count: links.data?.length ?? 0, cats: [] },
    { key: "student", label: "من التلاميذ", count: byCat("student").length, cats: ["student"] },
  ];
  const cur = TABS.find((x) => x.key === tab) ?? TABS[0];
  const fileList = (cat: string) => byCat(cat).filter((f) => match(f.title + " " + (f.description ?? "")));

  return (
    <div className="min-w-0 max-w-full space-y-6">
      <Link to="/library" search={{}} className="inline-flex items-center gap-1 text-sm text-primary"><ChevronLeft className="size-4 rtl:-scale-x-100" />المواد</Link>
      <header className={`relative overflow-hidden rounded-2xl border p-5 ${st.tone}`}>
        <div className="flex items-center gap-4">
          <span className="grid size-16 place-items-center rounded-2xl bg-background/60 shadow-inner"><Icon className="size-9" aria-hidden /></span>
          <div>
            <h1 className="text-3xl font-bold text-foreground">{subject ? name(subject) : code}</h1>
            <p className="mt-1 text-sm text-muted-foreground">{published.length} ملف · {notes.data?.length ?? 0} ملخص ودرس</p>
          </div>
        </div>
      </header>

      <EventsStrip code={code} />
      {(files.isError || notes.isError) && <p role="alert" className="text-destructive">تعذر تحميل المحتوى. حدّث الصفحة.</p>}

      <div className="relative">
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث في هذه المادة..." aria-label="بحث في المادة" className="ps-9" maxLength={80} />
      </div>

      <div role="tablist" aria-label="أقسام المادة" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
        {TABS.map((t) => (
          <button key={t.key} role="tab" type="button" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
            className={`flex shrink-0 items-center gap-2 rounded-full border px-4 py-2 text-sm font-medium transition ${tab === t.key ? "border-primary bg-primary text-primary-foreground shadow-lg" : "bg-card hover:bg-muted"}`}>
            {t.label}<span className={`rounded-full px-2 text-xs ${tab === t.key ? "bg-black/20" : "bg-muted"}`}>{t.count}</span>
          </button>
        ))}
      </div>

      <div role="tabpanel" className="min-w-0 space-y-5">
        {cur.key === "lesson" && (
          <>
            {(notes.data ?? []).filter((n) => match(n.title_ar + " " + n.unit_ar)).map((n) => (
              <details key={n.id} className="rounded-xl border bg-card p-4">
                <summary className="cursor-pointer font-semibold">{n.title_ar}</summary>
                <p className="mt-1 text-xs text-muted-foreground">{n.unit_ar} · {n.origin === "ai_draft" ? "مسودة ذكاء اصطناعي" : "من الأستاذ"}{n.reviewed ? " · روجع" : " · لم تتم مراجعته"}</p>
                <div className="mt-3"><Md text={n.body_md} /></div>
                {n.attachment_path && n.attachment_name && n.attachment_type && (
                  <div className="mt-3"><FileButtons path={n.attachment_path} name={n.attachment_name} type={n.attachment_type} /></div>
                )}
                <NoteMap title={n.title_ar} body={n.body_md} />
              </details>
            ))}
            <FileGroup title="ملفات الدروس" files={fileList("lesson")} />
          </>
        )}
        {(cur.key === "t1" || cur.key === "t2" || cur.key === "t3") && (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <FileGroup title="الفروض" files={fileList(cur.cats[0])} />
            <FileGroup title="الاختبارات" files={fileList(cur.cats[1])} />
          </div>
        )}
        {cur.key === "homework" && (
          <>
            {homework.filter((h) => match(h.title)).map((h) => (
              <article key={h.id} className="rounded-xl border bg-card p-4">
                <h3 className="font-semibold">{h.title}</h3>
                <p className="mt-1 text-xs text-muted-foreground">{formatDate(h.due_at)}</p>
                <p className="mt-2 whitespace-pre-wrap text-sm">{h.instructions}</p>
              </article>
            ))}
            <FileGroup title="ملفات الواجبات" files={fileList("homework")} />
          </>
        )}
        {cur.key === "teachers" && <TeacherLinks code={code} />}
        {cur.key === "student" && (
          <>
            <FileGroup title="مساهمات التلاميذ" files={fileList("student")} hideEmpty />
            <StudentUpload code={code} userId={session.userId} onDone={() => qc.invalidateQueries({ queryKey: ["files", code] })} empty={byCat("student").length === 0} />
          </>
        )}
      </div>
    </div>
  );
}

function FileGroup({ title, files, hideEmpty }: { title: string; files: SubjectFile[]; hideEmpty?: boolean }) {
  if (!files.length && hideEmpty) return null;
  return (
    <section className="min-w-0 space-y-2">
      <h3 className="flex items-center justify-between font-bold">{title}<span className="rounded-full bg-muted px-2.5 py-0.5 text-xs font-medium">{files.length}</span></h3>
      {files.length === 0 ? <p className="rounded-xl border border-dashed p-5 text-center text-sm text-muted-foreground">لم يُضف شيء هنا بعد.</p> : (
        <ul className="space-y-2">
          {files.map((f) => (
            <FileRow key={f.id} viewId={f.status === "published" ? f.id : undefined} title={f.title} description={f.description} path={f.file_path} name={f.file_name} type={f.file_type} size={f.file_size} createdAt={f.created_at}
              badge={f.status === "pending" ? "بانتظار موافقة الأدمين" : f.status === "rejected" ? "مرفوض" : undefined} />
          ))}
        </ul>
      )}
    </section>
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
