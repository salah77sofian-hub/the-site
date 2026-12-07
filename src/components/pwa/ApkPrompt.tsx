import { useCallback, useEffect, useState } from "react";
import { Download, X, Smartphone, Zap, BookOpen, Bell, ShieldCheck, ChevronDown } from "lucide-react";
import { APP_MODE } from "@/lib/app-mode";
import { useI18n } from "@/lib/i18n";

const APK_URL = "https://github.com/salah77sofian-hub/the-site/releases/download/apk-latest/1S5-HUB.apk";

type InstallEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

const COPY = {
  ar: {
    badge: "جديد", title: "تطبيق 1S5 HUB صار على هاتفك", sub: "كل دروسك وملخصاتك ودردشة زملائك بنقرة واحدة من الشاشة الرئيسية.",
    f1: "سريع وبملء الشاشة", f2: "دروس وملخصات", f3: "إشعارات المنصة",
    install: "تثبيت التطبيق الآن", installNote: "بدون رسائل تحذير، ويُحدَّث تلقائيا", apk: "تحميل ملف APK", apkNote: "لأندرويد، تثبيت يدوي",
    help: "ظهرت لي رسالة حماية عند التثبيت؟", s1: "اضغط «مزيد من التفاصيل»", s2: "ثم «التثبيت على أي حال»", s3: "التطبيق آمن، لكنه غير منشور في Google Play بعد.",
    close: "إغلاق", bar: "حمّل تطبيق 1S5 HUB", barBtn: "تحميل",
  },
  en: {
    badge: "New", title: "1S5 HUB is now on your phone", sub: "Your lessons, summaries and class chat in one tap from the home screen.",
    f1: "Fast and full screen", f2: "Lessons and summaries", f3: "Platform alerts",
    install: "Install the app now", installNote: "No warnings, updates itself", apk: "Download APK file", apkNote: "Android, manual install",
    help: "Saw a protection warning while installing?", s1: "Tap “More details”", s2: "Then “Install anyway”", s3: "The app is safe, it just is not on Google Play yet.",
    close: "Close", bar: "Get the 1S5 HUB app", barBtn: "Get",
  },
  fr: {
    badge: "Nouveau", title: "1S5 HUB est maintenant sur votre téléphone", sub: "Vos cours, résumés et le chat de classe en un clic depuis l'écran d'accueil.",
    f1: "Rapide, plein écran", f2: "Cours et résumés", f3: "Alertes de la plateforme",
    install: "Installer l'application", installNote: "Sans avertissement, mise à jour automatique", apk: "Télécharger l'APK", apkNote: "Android, installation manuelle",
    help: "Un avertissement de protection s'affiche ?", s1: "Touchez « Plus de détails »", s2: "Puis « Installer quand même »", s3: "L'application est sûre, mais pas encore sur Google Play.",
    close: "Fermer", bar: "Téléchargez l'application 1S5 HUB", barBtn: "Obtenir",
  },
} as const;

const CSS = `
@keyframes ap-float{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(-10px) rotate(2deg)}}
@keyframes ap-pop{from{opacity:0;transform:translateY(24px) scale(.94)}to{opacity:1;transform:none}}
@keyframes ap-spin{to{transform:rotate(360deg)}}
@keyframes ap-shine{0%{transform:translateX(-120%) skewX(-18deg)}60%,100%{transform:translateX(260%) skewX(-18deg)}}
@keyframes ap-pulse{0%{box-shadow:0 0 0 0 rgba(56,189,248,.55)}100%{box-shadow:0 0 0 18px rgba(56,189,248,0)}}
@keyframes ap-rise{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:none}}
.ap-card{animation:ap-pop .55s cubic-bezier(.2,.9,.3,1) both}
.ap-logo{animation:ap-float 4s ease-in-out infinite}
.ap-glow{animation:ap-spin 12s linear infinite}
.ap-cta{position:relative;overflow:hidden;animation:ap-pulse 2s infinite}
.ap-cta::after{content:"";position:absolute;inset:0;width:40%;background:linear-gradient(100deg,transparent,rgba(255,255,255,.55),transparent);animation:ap-shine 2.6s ease-in-out infinite}
.ap-f{animation:ap-rise .5s ease both}
@media (prefers-reduced-motion:reduce){.ap-card,.ap-logo,.ap-glow,.ap-cta,.ap-cta::after,.ap-f{animation:none!important}}
`;

/** Shown on each page load (nothing is stored, so a refresh shows it again). */
export function ApkPrompt() {
  const { locale } = useI18n();
  const [eligible, setEligible] = useState(false);
  const [modal, setModal] = useState(true);
  const [bar, setBar] = useState(true);
  const [help, setHelp] = useState(false);
  const [ev, setEv] = useState<InstallEvent | null>(null);

  useEffect(() => {
    const ua = navigator.userAgent;
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const ok = APP_MODE !== "admin" && !ua.includes("1S5HubApp") && !/iPhone|iPad|iPod/i.test(ua) && !standalone;
    setEligible(ok);
    if (!ok) return;
    if ("serviceWorker" in navigator) void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    const h = (e: Event) => { e.preventDefault(); setEv(e as InstallEvent); };
    window.addEventListener("beforeinstallprompt", h);
    const done = () => { setModal(false); setBar(false); };
    window.addEventListener("appinstalled", done);
    return () => { window.removeEventListener("beforeinstallprompt", h); window.removeEventListener("appinstalled", done); };
  }, []);

  useEffect(() => {
    if (!modal || !eligible) return;
    const h = (e: KeyboardEvent) => { if (e.key === "Escape") setModal(false); };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [modal, eligible]);

  const install = useCallback(async () => {
    if (!ev) return;
    await ev.prompt();
    const r = await ev.userChoice.catch(() => null);
    setEv(null);
    if (r?.outcome === "accepted") { setModal(false); setBar(false); }
  }, [ev]);

  if (!eligible) return null;
  const c = COPY[locale as keyof typeof COPY] ?? COPY.ar;
  const feats = [{ I: Zap, t: c.f1 }, { I: BookOpen, t: c.f2 }, { I: Bell, t: c.f3 }];

  return (
    <>
      <style>{CSS}</style>
      {!modal && bar && (
        <div className="sticky top-0 z-[60] flex items-center gap-2 px-3 py-2 text-white" style={{ backgroundImage: "linear-gradient(90deg,#0b2a5c,#0e6a78)" }} role="region" aria-label={c.bar}>
          <img src="/icons/app-logo.png" alt="" width={28} height={28} className="size-7 shrink-0 rounded-lg" />
          <p className="min-w-0 flex-1 truncate text-sm font-semibold">{c.bar}</p>
          {ev ? (
            <button type="button" onClick={install} className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-slate-900"><Download className="size-4" />{c.barBtn}</button>
          ) : (
            <a href={APK_URL} download className="inline-flex items-center gap-1 rounded-lg bg-white px-3 py-1.5 text-sm font-bold text-slate-900"><Download className="size-4" />{c.barBtn}</a>
          )}
          <button type="button" aria-label={c.close} onClick={() => setBar(false)} className="rounded p-1 hover:bg-white/15"><X className="size-4" /></button>
        </div>
      )}
      {modal && (
        <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/70 p-4 backdrop-blur-md" onClick={() => setModal(false)}>
          <div role="dialog" aria-modal="true" aria-label={c.title} onClick={(e) => e.stopPropagation()}
            className="ap-card relative w-full max-w-md overflow-hidden rounded-3xl border border-white/15 text-center text-white shadow-[0_30px_80px_rgba(14,165,233,.35)]"
            style={{ backgroundImage: "radial-gradient(120% 80% at 50% 0%,#14408f 0%,#0b1a3d 55%,#06201f 100%)" }}>
            <div className="ap-glow pointer-events-none absolute -top-24 left-1/2 size-80 -translate-x-1/2 rounded-full opacity-60 blur-3xl" style={{ backgroundImage: "conic-gradient(from 0deg,#38bdf8,#34d399,#6366f1,#38bdf8)" }} aria-hidden />
            <button type="button" aria-label={c.close} onClick={() => setModal(false)} className="absolute end-3 top-3 z-10 grid size-9 place-items-center rounded-full bg-white/10 hover:bg-white/20"><X className="size-5" /></button>

            <div className="relative space-y-5 p-6 pt-9">
              <span className="absolute start-5 top-5 rounded-full bg-emerald-400 px-3 py-0.5 text-xs font-extrabold text-emerald-950">{c.badge}</span>
              <div className="ap-logo mx-auto size-28 drop-shadow-[0_18px_30px_rgba(56,189,248,.5)]">
                <img src="/icons/app-logo.png" alt="1S5 HUB" width={112} height={112} className="size-full rounded-[26px] ring-1 ring-white/25" />
              </div>
              <div className="space-y-2">
                <h2 className="text-2xl font-extrabold leading-tight">{c.title}</h2>
                <p className="text-sm leading-6 text-sky-100/80">{c.sub}</p>
              </div>
              <ul className="grid grid-cols-3 gap-2">
                {feats.map(({ I, t }, i) => (
                  <li key={t} className="ap-f rounded-2xl border border-white/10 bg-white/5 p-3 text-xs font-medium" style={{ animationDelay: `${0.25 + i * 0.12}s` }}>
                    <I className="mx-auto mb-1.5 size-5 text-sky-300" aria-hidden />{t}
                  </li>
                ))}
              </ul>

              <div className="space-y-2.5">
                {ev && (
                  <button type="button" onClick={install} className="ap-cta flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold text-slate-950" style={{ backgroundImage: "linear-gradient(90deg,#38bdf8,#34d399)" }}>
                    <Smartphone className="size-5" />{c.install}
                  </button>
                )}
                {ev && <p className="flex items-center justify-center gap-1.5 text-xs text-emerald-300"><ShieldCheck className="size-4" />{c.installNote}</p>}
                <a href={APK_URL} download
                  className={ev ? "flex w-full items-center justify-center gap-2 rounded-2xl border border-white/20 bg-white/5 px-5 py-3 text-sm font-semibold hover:bg-white/10" : "ap-cta flex w-full items-center justify-center gap-2 rounded-2xl px-5 py-3.5 text-base font-extrabold text-slate-950"}
                  style={ev ? undefined : { backgroundImage: "linear-gradient(90deg,#38bdf8,#34d399)" }}>
                  <Download className="size-5" />{c.apk}<span className="text-xs font-normal opacity-70">· {c.apkNote}</span>
                </a>
              </div>

              <div className="rounded-2xl border border-white/10 bg-black/20 text-start">
                <button type="button" onClick={() => setHelp(!help)} aria-expanded={help} className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-xs font-medium text-sky-100/90">
                  {c.help}<ChevronDown className={`size-4 shrink-0 transition ${help ? "rotate-180" : ""}`} />
                </button>
                {help && (
                  <ol className="space-y-1 px-4 pb-3 text-xs text-sky-100/80">
                    <li>1. {c.s1}</li><li>2. {c.s2}</li><li className="pt-1 text-sky-100/60">{c.s3}</li>
                  </ol>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
