import { useEffect, useState } from "react";
import { Download, X, Smartphone } from "lucide-react";
import { Button } from "@/components/ui/button";
import { APP_MODE } from "@/lib/app-mode";
import { useI18n } from "@/lib/i18n";

const APK_URL = "https://github.com/salah77sofian-hub/the-site/releases/download/apk-latest/1S5-HUB.apk";
const COPY = {
  ar: { title: "حمّل تطبيق 1S5 HUB", body: "ادخل إلى منصتك بنقرة واحدة من شاشة هاتفك الرئيسية، بنفس الحساب وبنفس المحتوى.", dl: "تحميل التطبيق", close: "إغلاق", bar: "حمّل تطبيق 1S5 HUB لأندرويد" },
  en: { title: "Get the 1S5 HUB app", body: "Open your platform in one tap from your home screen, with the same account and content.", dl: "Download the app", close: "Close", bar: "Get the 1S5 HUB Android app" },
  fr: { title: "Téléchargez l'application 1S5 HUB", body: "Accédez à la plateforme en un clic depuis l'écran d'accueil, avec le même compte.", dl: "Télécharger l'application", close: "Fermer", bar: "Téléchargez l'application Android 1S5 HUB" },
} as const;

/** Shown to every visitor on each page load (nothing is stored, so a refresh shows it again). */
export function ApkPrompt() {
  const { locale } = useI18n();
  const [eligible, setEligible] = useState(false);
  const [modal, setModal] = useState(true);
  const [bar, setBar] = useState(true);
  useEffect(() => {
    const ua = navigator.userAgent;
    const inApp = ua.includes("1S5HubApp");
    const ios = /iPhone|iPad|iPod/i.test(ua);
    setEligible(APP_MODE !== "admin" && !inApp && !ios);
  }, []);
  useEffect(() => {
    if (!modal || !eligible) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setModal(false); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [modal, eligible]);
  if (!eligible) return null;
  const c = COPY[locale as keyof typeof COPY] ?? COPY.ar;
  return (
    <>
      {!modal && bar && (
        <div className="sticky top-0 z-[60] flex items-center gap-2 bg-primary px-3 py-2 text-primary-foreground" role="region" aria-label={c.bar}>
          <Smartphone className="size-4 shrink-0" aria-hidden />
          <p className="min-w-0 flex-1 truncate text-sm font-medium">{c.bar}</p>
          <Button asChild size="sm" variant="secondary"><a href={APK_URL} download><Download className="size-4" />{c.dl}</a></Button>
          <button type="button" aria-label={c.close} onClick={() => setBar(false)} className="rounded p-1 hover:bg-black/10"><X className="size-4" /></button>
        </div>
      )}
      {modal && (
        <div className="fixed inset-0 z-[100] grid place-items-center bg-black/60 p-4 backdrop-blur-sm" onClick={() => setModal(false)}>
          <div role="dialog" aria-modal="true" aria-label={c.title} onClick={(e) => e.stopPropagation()} className="relative w-full max-w-sm space-y-4 rounded-2xl border bg-card p-6 text-center text-card-foreground shadow-2xl">
            <button type="button" aria-label={c.close} onClick={() => setModal(false)} className="absolute end-3 top-3 rounded-full p-1.5 hover:bg-muted"><X className="size-5" /></button>
            <span className="mx-auto grid size-16 place-items-center rounded-2xl text-primary-foreground" style={{ backgroundImage: "var(--gradient-brand)" }}><Smartphone className="size-8" aria-hidden /></span>
            <h2 className="text-xl font-bold">{c.title}</h2>
            <p className="text-sm text-muted-foreground">{c.body}</p>
            <Button asChild size="lg" className="w-full"><a href={APK_URL} download><Download className="size-5" />{c.dl}</a></Button>
          </div>
        </div>
      )}
    </>
  );
}
