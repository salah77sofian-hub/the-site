import { createFileRoute, redirect, useNavigate, useRouter } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Clock, XCircle, Ban } from "lucide-react";
import { PublicLayout, AuthCard } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Ltr } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { pageHead } from "@/lib/page-head";

export const Route = createFileRoute("/_authenticated/pending")({
  head: () =>
    pageHead("Account status", "Check your registration approval and private request reference."),
  beforeLoad: ({ context }) => {
    if (context.session.profile?.status === "approved") throw redirect({ to: "/home" });
  },
  component: Pending,
});

function Pending() {
  const { t } = useI18n();
  const { session } = Route.useRouteContext();
  const router = useRouter();
  const navigate = useNavigate();
  const status = session.profile?.status ?? "pending";
  const { data: req } = useQuery({
    queryKey: ["my-request", session.userId],
    queryFn: async () =>
      (
        await supabase
          .from("registration_requests")
          .select("reference,status,admin_note")
          .eq("user_id", session.userId)
          .maybeSingle()
      ).data,
  });
  const Icon = status === "rejected" ? XCircle : status === "suspended" ? Ban : Clock;
  const title =
    status === "rejected"
      ? t("pending.rejectedTitle")
      : status === "suspended"
        ? t("pending.suspendedTitle")
        : t("pending.title");
  const body =
    status === "rejected"
      ? t("pending.rejectedBody")
      : status === "suspended"
        ? t("pending.suspendedBody")
        : t("pending.body");
  return (
    <PublicLayout>
      <AuthCard title={title}>
        <div className="space-y-4">
          <Icon className="h-10 w-10 text-primary" aria-hidden />
          <p className="text-muted-foreground">{body}</p>
          {req?.reference && (
            <div className="rounded-xl border bg-surface p-4">
              <p className="text-sm text-muted-foreground">{t("pending.reference")}</p>
              <p className="mt-1 font-mono text-lg font-semibold text-primary">
                <Ltr>{req.reference}</Ltr>
              </p>
            </div>
          )}
          {status === "rejected" && req?.admin_note && (
            <p className="text-sm">
              <span className="font-medium">{t("pending.adminNote")}:</span> {req.admin_note}
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => router.invalidate()}>{t("pending.refresh")}</Button>
            <Button
              variant="outline"
              onClick={async () => {
                await supabase.auth.signOut();
                navigate({ to: "/auth", replace: true });
              }}
            >
              {t("nav.signOut")}
            </Button>
          </div>
        </div>
      </AuthCard>
    </PublicLayout>
  );
}
