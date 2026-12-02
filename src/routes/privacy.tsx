import { createFileRoute } from "@tanstack/react-router";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/privacy")({
  head: () => ({
    meta: [
      { title: "Privacy — 1S5 HUB" },
      { name: "description", content: "How 1S5 HUB collects, protects and deletes your data." },
      { property: "og:title", content: "Privacy — 1S5 HUB" },
      {
        property: "og:description",
        content: "How 1S5 HUB collects, protects and deletes your data.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => {
    const { t } = useI18n();
    const s = ["1", "2", "3", "4", "5"] as const;
    return (
      <PublicLayout>
        <article className="mx-auto max-w-3xl px-4 py-12">
          <h1 className="text-3xl font-bold">{t("privacy.title")}</h1>
          <p className="mt-2 text-muted-foreground">{t("privacy.updated")}</p>
          {s.map((n) => (
            <section key={n} className="mt-8">
              <h2 className="text-lg font-semibold">{t(`privacy.s${n}.t`)}</h2>
              <p className="mt-2 text-muted-foreground">{t(`privacy.s${n}.b`, { days: 90 })}</p>
            </section>
          ))}
        </article>
      </PublicLayout>
    );
  },
});
