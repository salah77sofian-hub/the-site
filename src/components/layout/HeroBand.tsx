import { Sigma, Dna, Atom, Globe, Cpu, MoonStar, BookText, PenLine, Languages, FileText, Network, Users } from "lucide-react";
import { useI18n } from "@/lib/i18n";

const SUBJECTS = [
  { icon: Sigma, ar: "الرياضيات", en: "Mathematics", fr: "Mathématiques" },
  { icon: Dna, ar: "علوم الطبيعة والحياة", en: "Natural Sciences", fr: "Sciences naturelles" },
  { icon: Atom, ar: "الفيزياء", en: "Physics", fr: "Physique" },
  { icon: Globe, ar: "التاريخ والجغرافيا", en: "History & Geography", fr: "Histoire-Géo" },
  { icon: Cpu, ar: "التكنولوجيا", en: "Technology", fr: "Technologie" },
  { icon: MoonStar, ar: "العلوم الإسلامية", en: "Islamic Studies", fr: "Sciences islamiques" },
  { icon: BookText, ar: "الفرنسية", en: "French", fr: "Français" },
  { icon: PenLine, ar: "العربية", en: "Arabic", fr: "Arabe" },
  { icon: Languages, ar: "الإنجليزية", en: "English", fr: "Anglais" },
] as const;

const COPY = {
  ar: { title: "كل مادة في مكان واحد", sub: "فروض واختبارات كل فصل، دروس وملخصات بمخططات، واجبات، ومشاركات التلاميذ.", f: ["ملخصات بمخططات", "فروض واختبارات", "مجموعات دراسة"] },
  en: { title: "Every subject in one place", sub: "Term assignments and exams, lessons and summaries with diagrams, homework, and student contributions.", f: ["Summaries with diagrams", "Assignments and exams", "Study groups"] },
  fr: { title: "Chaque matière au même endroit", sub: "Devoirs et examens de chaque trimestre, cours et résumés avec schémas, devoirs maison et partages des élèves.", f: ["Résumés avec schémas", "Devoirs et examens", "Groupes d'étude"] },
} as const;

export function HeroBand() {
  const { locale } = useI18n();
  const c = COPY[locale as keyof typeof COPY] ?? COPY.ar;
  const loop = [...SUBJECTS, ...SUBJECTS];
  const feats = [FileText, Network, Users];
  return (
    <div className="hero-band relative overflow-hidden p-6 md:p-8" style={{ height: "auto", minHeight: 220 }}>
      <div className="relative z-10 max-w-xl text-white">
        <h2 className="text-2xl font-extrabold md:text-3xl">{c.title}</h2>
        <p className="mt-2 text-sm text-white/85 md:text-base">{c.sub}</p>
        <ul className="mt-4 flex flex-wrap gap-2">
          {c.f.map((t, i) => {
            const Icon = feats[i];
            return (
              <li key={t} className="flex items-center gap-2 rounded-full bg-black/25 px-3 py-1 text-xs backdrop-blur">
                <Icon className="size-4" aria-hidden />{t}
              </li>
            );
          })}
        </ul>
      </div>
      <div className="relative z-10 mt-6 overflow-hidden" aria-hidden dir="ltr">
        <div className="band-marquee flex w-max gap-3">
          {loop.map((s, i) => {
            const Icon = s.icon;
            return (
              <span key={i} className="flex items-center gap-2 whitespace-nowrap rounded-xl bg-white/15 px-4 py-2 text-sm font-semibold text-white backdrop-blur">
                <Icon className="size-5" />{s[locale as "ar" | "en" | "fr"] ?? s.ar}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}
