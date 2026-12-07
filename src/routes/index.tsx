import { APP_MODE } from "@/lib/app-mode";
import { createFileRoute, Link, redirect, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { supabase } from "@/integrations/supabase/client";
import { ShieldCheck, Languages, BookCheck } from "lucide-react";
import { PublicLayout } from "@/components/layout/PublicLayout";
import { useI18n } from "@/lib/i18n";
import { HeroBand } from "@/components/layout/HeroBand";

export const Route = createFileRoute("/")({
  beforeLoad: () => {
    if (APP_MODE === "admin") throw redirect({ to: "/admin" });
  },
  head: () => ({
    meta: [
      { title: "1S5 HUB — Class 1S5 space" },
      { name: "description", content: "Private, approval-based class space for 1AS class 1S5 students and teachers." },
      { property: "og:title", content: "1S5 HUB — Class 1S5 space" },
      { property: "og:description", content: "Your Class. Your Space. Your Success." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Index,
});

function Index() {
  const { t } = useI18n();
  const navigate = useNavigate();
  // Signed-in visitors (including the Android app) go straight to their home.
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => { if (data.session) void navigate({ to: "/home", replace: true }); });
  }, [navigate]);
  const features = [
    { icon: ShieldCheck, title: t("landing.f1.title"), body: t("landing.f1.body") },
    { icon: Languages, title: t("landing.f2.title"), body: t("landing.f2.body") },
    { icon: BookCheck, title: t("landing.f3.title"), body: t("landing.f3.body") },
  ];
  return (
    <PublicLayout>
      <section className="relative mx-auto max-w-6xl overflow-hidden px-4 py-16 md:py-28">
        <div className="hero-glow" aria-hidden />
        <p className="reveal relative text-sm font-medium tracking-wide text-primary">{t("landing.kicker", { year: "2026-2027" })}</p>
        <h1 className="reveal reveal-2 relative mt-5 max-w-4xl text-5xl font-extrabold leading-[1.1] tracking-tight md:text-7xl">
          {t("landing.title")} <span className="font-accent text-primary" dir="ltr">1S5</span>
        </h1>
        <p className="reveal reveal-3 relative mt-6 max-w-2xl text-lg text-muted-foreground">{t("landing.body")}</p>
        <div className="reveal reveal-4 relative mt-10 flex flex-wrap gap-4">
          <Link to="/register" className="pill-cta">{t("landing.ctaStudent")} <span aria-hidden className="rtl:-scale-x-100">→</span></Link>
          <Link to="/teacher-access" className="pill-cta opacity-80">{t("landing.ctaTeacher")} <span aria-hidden className="rtl:-scale-x-100">→</span></Link>
        </div>
        <HeroBand />
        <ul className="relative mt-16 grid gap-8 md:grid-cols-3">
          {features.map((f) => (
            <li key={f.title} className="border-t pt-6">
              <f.icon className="h-6 w-6 text-primary" aria-hidden />
              <h2 className="mt-4 font-semibold">{f.title}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{f.body}</p>
            </li>
          ))}
        </ul>
      </section>
    </PublicLayout>
  );
}
