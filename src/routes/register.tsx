import { APP_MODE } from "@/lib/app-mode";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { PublicLayout, AuthCard } from "@/components/layout/PublicLayout";
import { RegistrationForm } from "@/components/RegistrationForm";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/register")({
  beforeLoad: () => {
    if (APP_MODE === "admin") throw redirect({ to: "/auth" });
  },
  head: () => ({
    meta: [
      { title: "Student registration — 1S5 HUB" },
      { name: "description", content: "Request a student account for class 1S5." },
      { property: "og:title", content: "Student registration — 1S5 HUB" },
      { property: "og:description", content: "Request a student account for class 1S5." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => {
    const { t } = useI18n();
    return (
      <PublicLayout>
        <AuthCard title={t("reg.studentTitle")} intro={t("reg.studentIntro")}>
          <RegistrationForm role="student" />
        </AuthCard>
      </PublicLayout>
    );
  },
});
