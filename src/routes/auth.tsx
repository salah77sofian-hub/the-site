import { APP_MODE } from "@/lib/app-mode";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { PublicLayout, AuthCard } from "@/components/layout/PublicLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FieldError, Spinner } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import { signInSchema } from "@/lib/schemas";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — 1S5 HUB" },
      { name: "description", content: "Sign in to your approved 1S5 HUB account." },
      { property: "og:title", content: "Sign in — 1S5 HUB" },
      { property: "og:description", content: "Sign in to your approved 1S5 HUB account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const { t } = useI18n();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => { if (data.session) void navigate({ to: APP_MODE === "admin" ? "/admin" : "/home", replace: true }); });
  }, [navigate]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = signInSchema.safeParse({ email, password });
    if (!p.success) return setErr(p.error.issues[0]?.message);
    setBusy(true);
    setErr(undefined);
    const { error } = await supabase.auth.signInWithPassword(p.data);
    setBusy(false);
    if (error) return setErr("auth.invalidCredentials");
    navigate({ to: APP_MODE === "admin" ? "/admin" : "/home" });
  };

  return (
    <PublicLayout>
      <AuthCard title={t("auth.signInTitle")}>
        <form onSubmit={submit} className="space-y-4" noValidate>
          <div>
            <Label htmlFor="email">{t("auth.email")}</Label>
            <Input
              id="email"
              type="email"
              dir="ltr"
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor="password">{t("auth.password")}</Label>
            <Input
              id="password"
              type="password"
              dir="ltr"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <FieldError message={err} />
          <Button type="submit" className="w-full" disabled={busy}>
            {busy && <Spinner />}
            {t("auth.submit")}
          </Button>
          <p className="text-center text-sm text-muted-foreground">
            {t("auth.noAccount")}{" "}
            <Link to="/register" className="text-primary underline-offset-4 hover:underline">
              {t("nav.register")}
            </Link>
          </p>
        </form>
      </AuthCard>
    </PublicLayout>
  );
}
