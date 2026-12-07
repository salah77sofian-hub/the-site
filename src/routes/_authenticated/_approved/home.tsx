/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { EventsStrip } from "@/components/study/SubjectExtras";
import { ExternalLink, Library, Target, Sparkles, MessagesSquare, Users, FileText, ArrowLeft, Flame, UserPlus } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/page-head";
import { isPublishedResource } from "@/lib/resource-policy";
import { styleFor, CATEGORIES } from "@/lib/subject-ui";

const sb = supabase as any;

export const Route = createFileRoute("/_authenticated/_approved/home")({
  head: () => pageHead("Home", "Your class subjects and published educational resources."),
  component: HomePage,
});

const daysLeft = (d: string) => Math.ceil((new Date(d + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);

function HomePage() {
  const { t, locale } = useI18n();
  const { session } = Route.useRouteContext();
  const p = session.profile;
  const role = session.roles.includes("admin") ? "admin" : session.roles.includes("teacher") ? "teacher" : "student";
  const { data, isLoading, error } = useQuery({
    queryKey: ["home-data"],
    queryFn: async () => {
      const today = new Date().toLocaleDateString("en-CA");
      const [s, r, st, files, goal, due] = await Promise.all([
        supabase.from("subjects").select("*").eq("active", true).order("code"),
        supabase.from("resources").select("*").eq("verification_status", "published").order("created_at", { ascending: false }).limit(20),
        supabase.from("site_settings").select("academic_year").eq("id", 1).single(),
        sb.from("subject_files").select("id,title,subject_code,category,created_at").eq("status", "published").order("created_at", { ascending: false }).limit(5),
        sb.from("exam_goals").select("title,subject_code,exam_date").gte("exam_date", today).order("exam_date").limit(1),
        sb.from("review_cards").select("id", { count: "exact", head: true }).lte("due_at", new Date().toISOString()),
      ]);
      if (s.error || r.error) throw s.error ?? r.error;
      return {
        subjects: s.data,
        resources: r.data?.filter(isPublishedResource) ?? [],
        year: st.data?.academic_year ?? "",
        files: (files.data ?? []) as { id: string; title: string; subject_code: string; category: string }[],
        goal: (goal.data?.[0] ?? null) as { title: string; subject_code: string; exam_date: string } | null,
        due: (due.count ?? 0) as number,
      };
    },
  });
  if (!p) return null;
  const name = (s: { name_ar: string; name_fr: string; name_en: string }) => (locale === "ar" ? s.name_ar : locale === "fr" ? s.name_fr : s.name_en);
  const catLabel = (k: string) => CATEGORIES.find((c) => c.key === k)?.label ?? "";
  const subjName = (code: string) => { const s = data?.subjects.find((x) => x.code === code); return s ? name(s) : code; };

  const actions = [
    { to: "/exam" as const, icon: Target, label: "وضع الاختبار", tone: "from-rose-500/30 to-rose-500/5 text-rose-300" },
    { to: "/assistant" as const, icon: Sparkles, label: "اسأل المساعد", tone: "from-violet-500/30 to-violet-500/5 text-violet-300" },
    { to: "/chat" as const, icon: MessagesSquare, label: "الدردشة", tone: "from-emerald-500/30 to-emerald-500/5 text-emerald-300" },
    { to: "/groups" as const, icon: Users, label: "مجموعات الدراسة", tone: "from-sky-500/30 to-sky-500/5 text-sky-300" },
    { to: "/people" as const, icon: UserPlus, label: "الأصدقاء", tone: "from-pink-500/30 to-pink-500/5 text-pink-300" },
  ];

  return (
    <div className="space-y-8">
      <section className="reveal relative overflow-hidden rounded-3xl border bg-gradient-to-br from-primary/25 via-card to-card p-6 md:p-8">
        <div className="hero-glow" aria-hidden />
        <div className="relative">
          <p className="text-sm font-medium text-primary">{t(`home.${role}`)}</p>
          <h1 className="mt-2 text-3xl font-extrabold md:text-5xl">{t("home.welcome", { name: p.first_name })}</h1>
          <p className="mt-2 text-muted-foreground" dir="ltr">{p.level} · {p.class_name}{data?.year ? ` · ${data.year}` : ""}</p>
          {data?.goal ? (
            <Link to="/exam" className="mt-5 inline-flex items-center gap-3 rounded-2xl bg-background/60 px-4 py-3 backdrop-blur transition hover:bg-background/80">
              <Flame className="size-6 text-orange-400" />
              <span><span className="block text-xs text-muted-foreground">اختبارك القادم · {subjName(data.goal.subject_code)}</span><span className="font-bold">{data.goal.title}: {daysLeft(data.goal.exam_date) === 0 ? "اليوم!" : `بعد ${daysLeft(data.goal.exam_date)} يوم`}</span></span>
            </Link>
          ) : (
            <Link to="/exam" className="mt-5 inline-flex items-center gap-2 rounded-full border px-4 py-2 text-sm hover:bg-background/40">أضف موعد اختبارك القادم ونظّم مراجعتك <ArrowLeft className="size-4 rtl:rotate-0 ltr:rotate-180" /></Link>
          )}
          {data && data.due > 0 && <p className="mt-3 text-sm text-orange-300">لديك {data.due} بطاقة مراجعة تنتظرك اليوم.</p>}
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {actions.map((a) => (
          <Link key={a.to} to={a.to} className={`reveal flex flex-col items-center gap-2 rounded-2xl border bg-gradient-to-b p-4 text-center transition hover:-translate-y-1 ${a.tone}`}>
            <a.icon className="size-7" aria-hidden />
            <span className="text-sm font-semibold text-foreground">{a.label}</span>
          </Link>
        ))}
      </section>

      <EventsStrip nameOf={subjName} />

      {error && <p className="text-destructive">{t("common.error")}</p>}
      {isLoading && <p className="text-muted-foreground">{t("common.loading")}</p>}

      {data && (
        <>
          <section>
            <h2 className="mb-3 text-xl font-bold">موادك</h2>
            <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
              {data.subjects.map((s) => {
                const st = styleFor(s.code);
                const Icon = st.icon;
                return (
                  <li key={s.id}>
                    <Link to="/library" search={{ s: s.code }} className={`group flex h-full items-center gap-3 rounded-2xl border p-4 transition hover:-translate-y-1 hover:shadow-lg ${st.tone}`}>
                      <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-background/60 transition group-hover:scale-110"><Icon className="size-7" aria-hidden /></span>
                      <span className="font-bold text-foreground">{name(s)}</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          {data.files.length > 0 && (
            <section>
              <h2 className="mb-3 text-xl font-bold">أحدث الملفات</h2>
              <ul className="space-y-2">
                {data.files.map((f) => (
                  <li key={f.id}>
                    <Link to="/library" search={{ f: f.id }} className="flex items-center gap-3 rounded-xl border bg-card p-3 transition hover:border-primary">
                      <FileText className="size-5 shrink-0 text-primary" />
                      <span className="min-w-0 flex-1"><span className="block truncate font-medium">{f.title}</span><span className="text-xs text-muted-foreground">{subjName(f.subject_code)} · {catLabel(f.category)}</span></span>
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {data.resources.length > 0 && (
            <details className="rounded-xl border bg-card p-4">
              <summary className="flex cursor-pointer items-center gap-2 font-semibold"><Library className="size-4" />{t("home.resources")}</summary>
              <ul className="mt-3 space-y-2">
                {data.resources.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <span>{r.title}</span>
                    {r.source_url && <a href={r.source_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">{t("home.viewSource")}<ExternalLink className="size-3.5" aria-hidden /></a>}
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      )}
    </div>
  );
}
