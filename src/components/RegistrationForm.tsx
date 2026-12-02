import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { FieldError, Ltr, Spinner } from "@/components/common";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dictionaries";
import { registrationSchema } from "@/lib/schemas";
import { submitRegistration } from "@/lib/registration.functions";

export function RegistrationForm({ role }: { role: "student" | "teacher" }) {
  const { t } = useI18n();
  const submit = useServerFn(submitRegistration);
  const today = new Date().toISOString().slice(0, 10);
  const [f, setF] = useState({
    firstName: "", lastName: "", dateOfBirth: "", level: "1AS", className: "1S5",
    email: "", password: "", subject: "", verificationInfo: "", website: "", privacyAccepted: false,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formErr, setFormErr] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [reference, setReference] = useState<string>();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setF((s) => ({ ...s, [k]: e.target.value }));

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const payload = { ...f, role };
    const p = registrationSchema.safeParse(payload);
    if (!p.success) {
      const map: Record<string, string> = {};
      for (const i of p.error.issues) map[String(i.path[0])] ??= i.message;
      return setErrors(map);
    }
    setErrors({});
    setFormErr(undefined);
    setBusy(true);
    try {
      const res = await submit({ data: payload });
      if (res.ok) setReference(res.reference);
      else setFormErr(res.error);
    } catch {
      setFormErr("common.error");
    } finally {
      setBusy(false);
    }
  };

  if (reference)
    return (
      <div className="space-y-4 text-center">
        <Clock className="mx-auto h-10 w-10 text-primary" aria-hidden />
        <h2 className="text-xl font-semibold">{t("pending.title")}</h2>
        <p className="text-muted-foreground">{t("pending.body")}</p>
        <div className="rounded-xl border bg-surface p-4">
          <p className="text-sm text-muted-foreground">{t("pending.reference")}</p>
          <p className="mt-1 font-mono text-lg font-semibold text-primary"><Ltr>{reference}</Ltr></p>
        </div>
        <p className="text-sm text-muted-foreground">{t("reg.checkEmail")}</p>
        <p className="text-sm text-muted-foreground">{t("pending.keep")}</p>
      </div>
    );

  const field = (k: keyof typeof f, label: DictKey, props: React.ComponentProps<typeof Input> = {}) => (
    <div>
      <Label htmlFor={k}>{t(label)}</Label>
      <Input id={k} value={String(f[k])} onChange={set(k)} aria-invalid={!!errors[k]} {...props} />
      <FieldError message={errors[k]} />
    </div>
  );

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("firstName", "reg.firstName", { autoComplete: "given-name" })}
        {field("lastName", "reg.lastName", { autoComplete: "family-name" })}
      </div>
      <div>
        {field("dateOfBirth", "reg.dob", { type: "date", max: today, dir: "ltr" })}
        <p className="mt-1 text-xs text-muted-foreground">{t("reg.dobHint")}</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {field("level", "reg.level", { dir: "ltr" })}
        {field("className", "reg.class", { dir: "ltr" })}
      </div>
      {role === "teacher" && (
        <>
          {field("subject", "reg.subject")}
          <div>
            <Label htmlFor="verificationInfo">{t("reg.verification")}</Label>
            <Textarea id="verificationInfo" value={f.verificationInfo} onChange={set("verificationInfo")} maxLength={1000} />
            <p className="mt-1 text-xs text-muted-foreground">{t("reg.verificationHint")}</p>
            <FieldError message={errors["verificationInfo"]} />
          </div>
        </>
      )}
      {field("email", "auth.email", { type: "email", dir: "ltr", autoComplete: "email" })}
      <div>
        {field("password", "auth.password", { type: "password", dir: "ltr", autoComplete: "new-password" })}
        <p className="mt-1 text-xs text-muted-foreground">{t("reg.passwordHint")}</p>
      </div>
      {/* Honeypot (hidden from humans) */}
      <div aria-hidden className="absolute -start-[9999px] h-0 w-0 overflow-hidden">
        <label htmlFor="website">Website</label>
        <input id="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set("website")} />
      </div>
      <div>
        <div className="flex items-start gap-2">
          <Checkbox id="privacy" checked={f.privacyAccepted} onCheckedChange={(v) => setF((s) => ({ ...s, privacyAccepted: v === true }))} />
          <Label htmlFor="privacy" className="text-sm font-normal leading-snug">
            {t("reg.privacyAccept")} <Link to="/privacy" className="text-primary underline">{t("nav.privacy")}</Link>
          </Label>
        </div>
        <FieldError message={errors["privacyAccepted"]} />
      </div>
      <FieldError message={formErr} />
      <Button type="submit" className="w-full" disabled={busy}>
        {busy && <Spinner />}
        {t("reg.submit")}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {t("reg.haveAccount")} <Link to="/auth" className="text-primary hover:underline">{t("nav.signIn")}</Link>
      </p>
    </form>
  );
}
