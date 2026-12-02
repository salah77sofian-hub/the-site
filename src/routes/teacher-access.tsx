import { APP_MODE } from "@/lib/app-mode";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { PublicLayout, AuthCard } from "@/components/layout/PublicLayout";
import { RegistrationForm } from "@/components/RegistrationForm";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/teacher-access")({
  beforeLoad: () => {
    if (APP_MODE === "admin") throw redirect({ to: "/auth" });
  },
  head: () => ({
    meta: [
      { title: "Teacher access — 1S5 HUB" },
      { name: "description", content: "Request a verified teacher account for class 1S5." },
      { property: "og:title", content: "Teacher access — 1S5 HUB" },
      { property: "og:description", content: "Request a verified teacher account for class 1S5." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => {
    const { t } = useI18n();
    return (
      <PublicLayout>
        <AuthCard title={t("reg.teacherTitle")} intro={t("reg.teacherIntro")}>
          <RegistrationForm role="teacher" />
        </AuthCard>
      </PublicLayout>
    );
  },
});
