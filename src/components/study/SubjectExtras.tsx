/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery } from "@tanstack/react-query";
import { Youtube, Send, Globe, Facebook, ExternalLink, CalendarClock, Flame } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

const sb = supabase as any;
export type LinkRow = { id: string; subject_code: string; title: string; url: string; kind: "youtube" | "telegram" | "website" | "facebook"; description: string | null };
export type EventRow = { id: string; subject_code: string | null; title: string; kind: "exam" | "homework" | "test"; event_date: string };

const KIND = {
  youtube: { icon: Youtube, label: "يوتيوب", tone: "text-red-400 bg-red-500/10 border-red-500/30" },
  telegram: { icon: Send, label: "تيليجرام", tone: "text-sky-400 bg-sky-500/10 border-sky-500/30" },
  website: { icon: Globe, label: "موقع", tone: "text-emerald-400 bg-emerald-500/10 border-emerald-500/30" },
  facebook: { icon: Facebook, label: "فيسبوك", tone: "text-blue-400 bg-blue-500/10 border-blue-500/30" },
} as const;

export function TeacherLinks({ code }: { code: string }) {
  const q = useQuery({
    queryKey: ["links", code],
    queryFn: async (): Promise<LinkRow[]> => {
      const r = await sb.from("subject_links").select("id,subject_code,title,url,kind,description").eq("subject_code", code).order("created_at", { ascending: false });
      if (r.error) throw new Error("links");
      return r.data ?? [];
    },
  });
  if (q.isLoading) return <p className="text-sm text-muted-foreground">جار التحميل...</p>;
  if (q.isError) return <p role="alert" className="text-destructive">تعذر تحميل الروابط.</p>;
  if (!q.data?.length) return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">لم تُضف روابط أساتذة لهذه المادة بعد. سيضيفها الأدمين قريبا.</p>;
  return (
    <ul className="grid gap-3 sm:grid-cols-2">
      {q.data.map((l) => {
        const k = KIND[l.kind] ?? KIND.website;
        const I = k.icon;
        return (
          <li key={l.id}>
            <a href={l.url} target="_blank" rel="noopener noreferrer" className={`group flex h-full items-start gap-3 rounded-xl border p-4 transition hover:-translate-y-0.5 hover:shadow-lg ${k.tone}`}>
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-background/60"><I className="size-6" aria-hidden /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-foreground">{l.title}</span>
                <span className="text-xs opacity-80">{k.label}</span>
                {l.description && <span className="mt-1 block text-sm text-muted-foreground">{l.description}</span>}
              </span>
              <ExternalLink className="size-4 shrink-0 opacity-60 transition group-hover:opacity-100" aria-hidden />
            </a>
          </li>
        );
      })}
    </ul>
  );
}

const KIND_LABEL = { exam: "اختبار", homework: "فرض", test: "اختبار قصير" } as const;
const dayDiff = (d: string) => {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const e = new Date(d + "T00:00:00");
  return Math.round((e.getTime() - t.getTime()) / 86400000);
};

/** Upcoming exams and homework with a day countdown. Pass a subject code to limit it to one subject. */
export function EventsStrip({ code, nameOf }: { code?: string; nameOf?: (code: string) => string }) {
  const q = useQuery({
    queryKey: ["events", code ?? "all"],
    queryFn: async (): Promise<EventRow[]> => {
      let b = sb.from("exam_events").select("id,subject_code,title,kind,event_date").order("event_date");
      if (code) b = b.eq("subject_code", code);
      const r = await b;
      if (r.error) throw new Error("events");
      return r.data ?? [];
    },
  });
  const list = (q.data ?? []).filter((e) => dayDiff(e.event_date) >= 0).slice(0, 6);
  if (!list.length) return null;
  return (
    <section aria-label="المواعيد القادمة" className="space-y-2">
      <h2 className="flex items-center gap-2 text-lg font-bold"><CalendarClock className="size-5 text-primary" />المواعيد القادمة</h2>
      <ul className="flex gap-3 overflow-x-auto pb-2">
        {list.map((e) => {
          const n = dayDiff(e.event_date);
          const hot = n <= 3;
          return (
            <li key={e.id} className={`min-w-44 shrink-0 rounded-xl border p-3 ${hot ? "border-orange-500/50 bg-orange-500/10" : "bg-card"}`}>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">{hot && <Flame className="size-3.5 text-orange-400" aria-hidden />}{KIND_LABEL[e.kind]}{e.subject_code && nameOf ? ` · ${nameOf(e.subject_code)}` : ""}</p>
              <p className="mt-1 truncate font-semibold">{e.title}</p>
              <p className={`mt-2 text-2xl font-extrabold ${hot ? "text-orange-400" : "text-primary"}`}>{n === 0 ? "اليوم" : n === 1 ? "غدا" : `بعد ${n} يوم`}</p>
              <p className="text-xs text-muted-foreground">{new Date(e.event_date + "T00:00:00").toLocaleDateString("ar-DZ", { weekday: "long", day: "numeric", month: "long" })}</p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
