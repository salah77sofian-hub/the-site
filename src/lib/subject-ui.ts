import {
  Sigma, Dna, Atom, Globe, Cpu, MoonStar, BookText, PenLine, Languages, BookOpen,
  type LucideIcon,
} from "lucide-react";

export type SubjectStyle = { icon: LucideIcon; tone: string };

/** Icon and accent colour for each subject code. */
export const SUBJECT_STYLE: Record<string, SubjectStyle> = {
  MATH: { icon: Sigma, tone: "text-sky-400 bg-sky-500/10 border-sky-500/30" },
  SVT: { icon: Dna, tone: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" },
  PHYS: { icon: Atom, tone: "text-violet-400 bg-violet-500/10 border-violet-500/30" },
  HISTGEO: { icon: Globe, tone: "text-amber-400 bg-amber-500/10 border-amber-500/30" },
  TECH: { icon: Cpu, tone: "text-cyan-400 bg-cyan-500/10 border-cyan-500/30" },
  ISLAMIC: { icon: MoonStar, tone: "text-teal-400 bg-teal-500/10 border-teal-500/30" },
  FRENCH: { icon: BookText, tone: "text-rose-400 bg-rose-500/10 border-rose-500/30" },
  ARABIC: { icon: PenLine, tone: "text-orange-400 bg-orange-500/10 border-orange-500/30" },
  ENGLISH: { icon: Languages, tone: "text-indigo-400 bg-indigo-500/10 border-indigo-500/30" },
};
export const DEFAULT_STYLE: SubjectStyle = { icon: BookOpen, tone: "text-primary bg-primary/10 border-primary/30" };
export const styleFor = (code: string): SubjectStyle => SUBJECT_STYLE[code.toUpperCase()] ?? DEFAULT_STYLE;

/** Fixed order of the sections inside every subject page. */
export const CATEGORIES = [
  { key: "fr1", label: "فروض الفصل الأول" },
  { key: "ex1", label: "اختبارات الفصل الأول" },
  { key: "fr2", label: "فروض الفصل الثاني" },
  { key: "ex2", label: "اختبارات الفصل الثاني" },
  { key: "fr3", label: "فروض الفصل الثالث" },
  { key: "ex3", label: "اختبارات الفصل الثالث" },
  { key: "lesson", label: "دروس وملخصات" },
  { key: "homework", label: "واجبات منزلية" },
  { key: "student", label: "ملخصات واختبارات وفروض مرفوعة من التلاميذ" },
] as const;
export type CategoryKey = (typeof CATEGORIES)[number]["key"];

export type SubjectFile = {
  id: string; subject_code: string; category: CategoryKey; title: string; description: string | null;
  file_path: string; file_name: string; file_type: string; file_size: number;
  origin: "admin" | "student"; status: "pending" | "published" | "rejected";
  uploader_id: string | null; created_at: string;
};
export type Note = {
  id: string; subject_code: string; unit_ar: string; title_ar: string; kind: string; body_md: string;
  origin: string; reviewed: boolean; attachment_path: string | null; attachment_name: string | null;
  attachment_type: string | null; sort_order: number;
};

export const ACCEPT = "application/pdf,image/png,image/jpeg,image/webp";
export const MAX_BYTES = 10 * 1024 * 1024;
export const okFile = (f: File) => f.size > 0 && f.size <= MAX_BYTES && ACCEPT.split(",").includes(f.type);
export const safeName = (n: string) => n.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";
