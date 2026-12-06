/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useMemo, useState, type FormEvent } from "react";
import { Flame, Target, Trash2, Sparkles, RotateCcw, CheckCircle2, XCircle, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { pageHead } from "@/lib/page-head";
import { generateQuiz, type QuizItem } from "@/lib/quiz.functions";
import { styleFor } from "@/lib/subject-ui";

const sb = supabase as any;
type Sub = { code: string; name_ar: string };
type Goal = { id: string; subject_code: string; title: string; exam_date: string };
type Card = { id: string; subject_code: string; question: string; options: string[]; answer: number; explanation: string | null; box: number };
const DAYS = [1, 3, 7, 14, 30];

export const Route = createFileRoute("/_authenticated/_approved/exam")({
  head: () => pageHead("Exam mode", "Countdown, revision plan, quizzes and spaced review cards."),
  component: Exam,
});

const daysLeft = (d: string) => Math.ceil((new Date(d + "T00:00:00").getTime() - new Date(new Date().toDateString()).getTime()) / 86400000);
const dayKey = (s: string) => new Date(s).toLocaleDateString("en-CA");

function Exam() {
  const qc = useQueryClient();
  const subjects = useQuery({ queryKey: ["ex-subjects"], queryFn: async () => ((await sb.from("subjects").select("code,name_ar").eq("active", true).order("code")).data ?? []) as Sub[] });
  const goals = useQuery({ queryKey: ["ex-goals"], queryFn: async () => ((await sb.from("exam_goals").select("*").order("exam_date")).data ?? []) as Goal[] });
  const cards = useQuery({ queryKey: ["ex-cards"], queryFn: async () => ((await sb.from("review_cards").select("*").lte("due_at", new Date().toISOString()).order("due_at").limit(30)).data ?? []) as Card[] });
  const results = useQuery({ queryKey: ["ex-results"], queryFn: async () => ((await sb.from("quiz_results").select("created_at,score,total").order("created_at", { ascending: false }).limit(200)).data ?? []) as { created_at: string; score: number; total: number }[] });
  const name = (code: string) => subjects.data?.find((s) => s.code === code)?.name_ar ?? code;
  const refresh = () => { void qc.invalidateQueries({ queryKey: ["ex-goals"] }); void qc.invalidateQueries({ queryKey: ["ex-cards"] }); void qc.invalidateQueries({ queryKey: ["ex-results"] }); };

  const streak = useMemo(() => {
    const days = new Set((results.data ?? []).map((r) => dayKey(r.created_at)));
    let n = 0;
    const d = new Date();
    if (!days.has(dayKey(d.toISOString()))) d.setDate(d.getDate() - 1);
    while (days.has(dayKey(d.toISOString()))) { n++; d.setDate(d.getDate() - 1); }
    return n;
  }, [results.data]);

  const nextGoal = (goals.data ?? []).filter((g) => daysLeft(g.exam_date) >= 0)[0];

  return (
    <div className="space-y-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-3xl font-bold"><Target />وضع الاختبار القادم</h1>
        <span className="flex items-center gap-2 rounded-full bg-orange-500/15 px-4 py-2 text-orange-400" title="أيام متواصلة من المراجعة"><Flame className="size-5" />{streak} {streak === 1 ? "يوم" : "أيام"} متواصلة</span>
      </header>

      <Goals subjects={subjects.data ?? []} goals={goals.data ?? []} name={name} onChange={refresh} />
      {nextGoal && <Plan goal={nextGoal} name={name(nextGoal.subject_code)} />}
      <Quiz subjects={subjects.data ?? []} name={name} onDone={refresh} />
      <Review cards={cards.data ?? []} name={name} onDone={refresh} />
    </div>
  );
}

function Goals({ subjects, goals, name, onChange }: { subjects: Sub[]; goals: Goal[]; name: (c: string) => string; onChange: () => void }) {
  const add = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    const f = new FormData(form);
    const user = (await supabase.auth.getUser()).data.user;
    const r = await sb.from("exam_goals").insert({ user_id: user?.id, subject_code: String(f.get("subject")), title: String(f.get("title")).trim(), exam_date: String(f.get("date")) });
    if (r.error) return void toast.error("تعذر الحفظ");
    form.reset(); onChange();
  };
  const del = async (id: string) => { await sb.from("exam_goals").delete().eq("id", id); onChange(); };
  return (
    <section className="space-y-4">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><CalendarDays className="size-5" />اختباراتي القادمة</h2>
      <div className="grid gap-3 sm:grid-cols-2">
        {goals.map((g) => {
          const d = daysLeft(g.exam_date);
          const st = styleFor(g.subject_code);
          const Icon = st.icon;
          return (
            <div key={g.id} className={`flex items-center justify-between gap-3 rounded-2xl border p-4 ${st.tone}`}>
              <div className="flex min-w-0 items-center gap-3"><Icon className="size-8 shrink-0" /><div className="min-w-0"><p className="truncate font-bold text-foreground">{g.title}</p><p className="text-xs text-muted-foreground">{name(g.subject_code)} · {g.exam_date}</p></div></div>
              <div className="flex items-center gap-2"><span className="text-center text-foreground"><span className="block text-2xl font-extrabold">{d < 0 ? "—" : d}</span><span className="text-[11px]">{d < 0 ? "انتهى" : d === 0 ? "اليوم" : "يوم"}</span></span><Button size="icon" variant="ghost" aria-label="حذف" onClick={() => del(g.id)}><Trash2 className="size-4" /></Button></div>
            </div>
          );
        })}
      </div>
      <form onSubmit={add} className="grid gap-2 rounded-xl border border-dashed p-4 sm:grid-cols-4">
        <select name="subject" required defaultValue="" className="rounded-md border bg-background p-2" aria-label="المادة"><option value="" disabled>المادة</option>{subjects.map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}</select>
        <Input name="title" required minLength={2} maxLength={200} placeholder="مثال: فرض الفصل الأول" aria-label="العنوان" />
        <Input name="date" type="date" required aria-label="التاريخ" />
        <Button type="submit">إضافة</Button>
      </form>
    </section>
  );
}

function Plan({ goal, name }: { goal: Goal; name: string }) {
  const notes = useQuery({ queryKey: ["ex-plan", goal.subject_code], queryFn: async () => ((await sb.from("study_notes").select("id,title_ar").eq("subject_code", goal.subject_code).order("sort_order")).data ?? []) as { id: string; title_ar: string }[] });
  const d = Math.max(daysLeft(goal.exam_date), 0);
  const list = notes.data ?? [];
  if (!list.length) return null;
  const span = Math.max(Math.min(d, 7), 1);
  const per = Math.ceil(list.length / span);
  return (
    <section className="space-y-3 rounded-2xl border bg-card p-5">
      <h2 className="text-lg font-semibold">خطة مراجعة {name}: {d === 0 ? "اختبارك اليوم، راجع الأهم فقط" : `${d} يوم متبقٍ`}</h2>
      <ol className="space-y-2">
        {Array.from({ length: span }, (_, i) => list.slice(i * per, (i + 1) * per)).filter((x) => x.length).map((chunk, i) => (
          <li key={i} className="flex gap-3 text-sm"><span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary/20 font-bold text-primary">{i + 1}</span><span>{chunk.map((n) => n.title_ar).join(" · ")}</span></li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">أنهِ الخطة ثم جرّب الاختبار القصير بالأسفل لتعرف نقاط ضعفك.</p>
    </section>
  );
}

function Quiz({ subjects, name, onDone }: { subjects: Sub[]; name: (c: string) => string; onDone: () => void }) {
  const gen = useServerFn(generateQuiz);
  const [code, setCode] = useState("");
  const [items, setItems] = useState<QuizItem[] | null>(null);
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [busy, setBusy] = useState(false);
  const [finished, setFinished] = useState(false);

  const start = async () => {
    if (!code) return void toast.error("اختر المادة");
    setBusy(true);
    try { const r = await gen({ data: { subject: code, count: 5 } }); setItems(r); setI(0); setPicked(null); setScore(0); setFinished(false); }
    catch (e) { toast.error((e as Error).message || "تعذر توليد الأسئلة"); } finally { setBusy(false); }
  };
  const answer = async (idx: number) => {
    if (picked !== null || !items) return;
    setPicked(idx);
    const q = items[i];
    if (idx === q.answer) setScore((s) => s + 1);
    else {
      const user = (await supabase.auth.getUser()).data.user;
      await sb.from("review_cards").insert({ user_id: user?.id, subject_code: code, question: q.q, options: q.options, answer: q.answer, explanation: q.explanation || null, box: 0, due_at: new Date(Date.now() + 86400000).toISOString() });
    }
  };
  const next = async () => {
    if (!items) return;
    if (i + 1 < items.length) { setI(i + 1); setPicked(null); return; }
    const user = (await supabase.auth.getUser()).data.user;
    await sb.from("quiz_results").insert({ user_id: user?.id, subject_code: code, score, total: items.length });
    setFinished(true); onDone();
  };

  return (
    <section className="space-y-4 rounded-2xl border bg-gradient-to-br from-primary/10 to-transparent p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><Sparkles className="size-5" />اختبار قصير من ملخصاتك</h2>
      {!items && (
        <div className="flex flex-wrap gap-2">
          <select value={code} onChange={(e) => setCode(e.target.value)} className="rounded-md border bg-background p-2" aria-label="المادة"><option value="">اختر المادة</option>{subjects.map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}</select>
          <Button onClick={start} disabled={busy}>{busy ? "جار توليد الأسئلة... قد يستغرق دقيقة" : "ابدأ (5 أسئلة)"}</Button>
        </div>
      )}
      {items && !finished && (
        <div className="space-y-3">
          <p className="text-xs text-muted-foreground">{name(code)} · السؤال {i + 1} من {items.length}</p>
          <p className="text-lg font-semibold">{items[i].q}</p>
          <div className="grid gap-2">
            {items[i].options.map((o, idx) => {
              const right = picked !== null && idx === items[i].answer;
              const wrong = picked === idx && idx !== items[i].answer;
              return <button key={idx} type="button" onClick={() => answer(idx)} disabled={picked !== null} className={`flex items-center justify-between gap-2 rounded-xl border p-3 text-start transition ${right ? "border-emerald-500 bg-emerald-500/15" : wrong ? "border-rose-500 bg-rose-500/15" : "hover:bg-muted"}`}><span>{o}</span>{right && <CheckCircle2 className="size-5 text-emerald-400" />}{wrong && <XCircle className="size-5 text-rose-400" />}</button>;
            })}
          </div>
          {picked !== null && <><p className="rounded-lg bg-muted p-3 text-sm">{items[i].explanation || (picked === items[i].answer ? "أحسنت!" : "راجع هذه النقطة.")}</p><Button onClick={next}>{i + 1 < items.length ? "التالي" : "إنهاء"}</Button></>}
        </div>
      )}
      {finished && items && (
        <div className="space-y-3 text-center">
          <p className="text-4xl font-extrabold">{score} / {items.length}</p>
          <p className="text-muted-foreground">{score === items.length ? "ممتاز! 🔥" : "الأسئلة التي أخطأت فيها أضيفت إلى بطاقات المراجعة وستعود إليك غدا."}</p>
          <Button variant="outline" onClick={() => { setItems(null); setFinished(false); }}><RotateCcw className="size-4" />اختبار جديد</Button>
        </div>
      )}
    </section>
  );
}

function Review({ cards, name, onDone }: { cards: Card[]; name: (c: string) => string; onDone: () => void }) {
  const [idx, setIdx] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [done, setDone] = useState(0);
  const c = cards[idx];
  if (!cards.length || !c) return (
    <section className="rounded-2xl border p-5"><h2 className="text-xl font-semibold">بطاقات المراجعة</h2><p className="mt-2 text-sm text-muted-foreground">{done > 0 ? "أنهيت بطاقات اليوم. أحسنت!" : "لا بطاقات مستحقة الآن. تظهر هنا الأسئلة التي أخطأت فيها."}</p></section>
  );
  const answer = async (n: number) => {
    if (picked !== null) return;
    setPicked(n);
    const ok = n === c.answer;
    const box = ok ? Math.min(c.box + 1, 4) : 0;
    await sb.from("review_cards").update({ box, due_at: new Date(Date.now() + DAYS[box] * 86400000).toISOString() }).eq("id", c.id);
  };
  const next = async () => {
    setDone((d) => d + 1); setPicked(null);
    if (idx + 1 >= cards.length) {
      const user = (await supabase.auth.getUser()).data.user;
      await sb.from("quiz_results").insert({ user_id: user?.id, subject_code: "REVIEW", score: cards.length, total: cards.length });
      setIdx(0); onDone();
    } else setIdx(idx + 1);
  };
  return (
    <section className="space-y-3 rounded-2xl border p-5">
      <h2 className="text-xl font-semibold">بطاقات المراجعة ({cards.length - idx} متبقية)</h2>
      <p className="text-xs text-muted-foreground">{name(c.subject_code)}</p>
      <p className="text-lg font-semibold">{c.question}</p>
      <div className="grid gap-2">
        {c.options.map((o, n) => {
          const right = picked !== null && n === c.answer;
          const wrong = picked === n && n !== c.answer;
          return <button key={n} type="button" onClick={() => answer(n)} disabled={picked !== null} className={`rounded-xl border p-3 text-start ${right ? "border-emerald-500 bg-emerald-500/15" : wrong ? "border-rose-500 bg-rose-500/15" : "hover:bg-muted"}`}>{o}</button>;
        })}
      </div>
      {picked !== null && <><p className="rounded-lg bg-muted p-3 text-sm">{c.explanation || (picked === c.answer ? "صحيح" : "الجواب الصحيح مظلل بالأخضر")}</p><Button onClick={next}>{idx + 1 < cards.length ? "التالي" : "إنهاء"}</Button></>}
    </section>
  );
}
