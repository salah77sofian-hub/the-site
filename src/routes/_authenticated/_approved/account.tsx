import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { supabase } from "@/integrations/supabase/client";
import { AvatarUploader } from "@/components/study/UserAvatar";
import { SocialSettings } from "@/components/social/SocialSettings";
import { useI18n } from "@/lib/i18n";
import { pageHead } from "@/lib/page-head";
import { toast } from "sonner";
const options = queryOptions({
  queryKey: ["my-deletion"],
  queryFn: async () => {
    const r = await supabase.from("deletion_requests").select("id,status").eq("status", "open");
    if (r.error) throw r.error;
    return r.data;
  },
});
export const Route = createFileRoute("/_authenticated/_approved/account")({
  head: () =>
    pageHead("Account", "Private profile, language preference, and account deletion requests."),
  loader: ({ context }) => context.queryClient.ensureQueryData(options),
  component: Account,
});
function Account() {
  const { session } = Route.useRouteContext();
  const { t } = useI18n();
  const { data } = useSuspenseQuery(options);
  const qc = useQueryClient();
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <div className="max-w-xl space-y-8">
      <h1 className="text-3xl font-bold">{t("account.title")}</h1>
      <section className="space-y-3 border-b pb-6">
        <h2 className="text-xl font-semibold">{t("account.profile")}</h2>
        <AvatarUploader uid={session.userId} name={session.profile?.first_name ?? "?"} />
        <p>
          {session.profile?.first_name} {session.profile?.last_name}
        </p>
        <p dir="ltr" className="break-all">
          {session.email}
        </p>
        <p>
          {session.profile?.level} · {session.profile?.class_name}
        </p>
      </section>
      <SocialSettings uid={session.userId} />
      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("account.languagePref")}</h2>
        <LanguageSwitcher persist />
      </section>
      <section className="space-y-3 border-t pt-6">
        <h2 className="text-xl font-semibold">{t("account.deleteTitle")}</h2>
        <p className="text-sm text-muted-foreground">{t("account.deleteBody")}</p>
        {data.length > 0 ? (
          <p>{t("account.deletePending")}</p>
        ) : (
          <form
            className="space-y-3"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!window.confirm(t("account.deleteConfirm"))) return;
              setBusy(true);
              try {
                const r = await supabase
                  .from("deletion_requests")
                  .insert({ user_id: session.userId, reason });
                if (r.error) throw r.error;
                await qc.invalidateQueries({ queryKey: ["my-deletion"] });
              } catch {
                toast.error(t("common.error"));
              } finally {
                setBusy(false);
              }
            }}
          >
            <Label htmlFor="reason">{t("account.deleteReason")}</Label>
            <Textarea
              id="reason"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              maxLength={1000}
            />
            <Button variant="destructive" disabled={busy}>
              {t("account.deleteSubmit")}
            </Button>
          </form>
        )}
      </section>
    </div>
  );
}
