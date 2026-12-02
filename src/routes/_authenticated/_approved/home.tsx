import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { BookOpen, ExternalLink, Library } from "lucide-react";
import { EmptyState, Ltr, StatusBadge } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/page-head";
import { isPublishedResource } from "@/lib/resource-policy";

export const Route = createFileRoute("/_authenticated/_approved/home")({
  head: () => pageHead("Home", "Your class subjects and published educational resources."),
  component: HomePage,
});

function HomePage() {
  const { t, locale } = useI18n();
  const { session } = Route.useRouteContext();
  const p = session.profile;
  const role = session.roles.includes("admin")
    ? "admin"
    : session.roles.includes("teacher")
      ? "teacher"
      : "student";
  const { data, isLoading, error } = useQuery({
    queryKey: ["home-data"],
    queryFn: async () => {
      const [s, r, st] = await Promise.all([
        supabase.from("subjects").select("*").eq("active", true).order("code"),
        supabase
          .from("resources")
          .select("*")
          .eq("verification_status", "published")
          .order("created_at", { ascending: false })
          .limit(20),
        supabase.from("site_settings").select("academic_year").eq("id", 1).single(),
      ]);
      if (s.error || r.error) throw s.error ?? r.error;
      return {
        subjects: s.data,
        resources: r.data?.filter(isPublishedResource),
        year: st.data?.academic_year ?? "",
      };
    },
  });
  if (!p) return null;
  return (
    <div className="space-y-8">
      <div>
        <p className="text-sm text-primary">{t(`home.${role}`)}</p>
        <h1 className="mt-1 text-3xl font-bold">{t("home.welcome", { name: p.first_name })}</h1>
      </div>
      <section className="grid gap-4 sm:grid-cols-3">
        <Info label={t("home.classInfo")} value={<Ltr>{`${p.level} · ${p.class_name}`}</Ltr>} />
        <Info label={t("home.year")} value={<Ltr>{data?.year ?? "…"}</Ltr>} />
        {p.subject && <Info label={t("home.yourSubject")} value={p.subject} />}
      </section>
      {error && <p className="text-destructive">{t("common.error")}</p>}
      {isLoading && <p className="text-muted-foreground">{t("common.loading")}</p>}
      {data && (
        <>
          <section>
            <h2 className="mb-3 text-lg font-semibold">{t("home.subjects")}</h2>
            {data.subjects.length === 0 ? (
              <EmptyState icon={<BookOpen className="h-6 w-6" />} text={t("home.subjectsEmpty")} />
            ) : (
              <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.subjects.map((s) => (
                  <li key={s.id} className="rounded-xl border bg-card p-4">
                    {locale === "ar" ? s.name_ar : locale === "fr" ? s.name_fr : s.name_en}
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section>
            <h2 className="mb-3 text-lg font-semibold">{t("home.resources")}</h2>
            {data.resources.length === 0 ? (
              <EmptyState icon={<Library className="h-6 w-6" />} text={t("home.resourcesEmpty")} />
            ) : (
              <ul className="space-y-3">
                {data.resources.map((r) => (
                  <li
                    key={r.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-card p-4"
                  >
                    <span className="font-medium">{r.title}</span>
                    <span className="flex items-center gap-3">
                      <StatusBadge kind="vs" status={r.verification_status} />
                      {r.source_url && (
                        <a
                          href={r.source_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                        >
                          {t("home.viewSource")}{" "}
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
                        </a>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function Info({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="rounded-xl border bg-card p-4 shadow-soft">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-lg font-semibold">{value}</p>
    </div>
  );
}
