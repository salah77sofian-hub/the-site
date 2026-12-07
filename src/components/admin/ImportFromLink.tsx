import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { DownloadCloud } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CATEGORIES } from "@/lib/subject-ui";
import { scanUrl, importFile } from "@/lib/import.functions";

const nameOf = (u: string) => { try { return decodeURIComponent(new URL(u).pathname.split("/").pop() ?? u); } catch { return u; } };

/** Finds the PDF files linked from a page (and from the posts it lists) and copies the chosen ones into a subject. */
export function ImportFromLink({ subjects }: { subjects: { code: string; name_ar: string }[] }) {
  const qc = useQueryClient();
  const [phase, setPhase] = useState<"idle" | "scan" | "pick" | "import">("idle");
  const [msg, setMsg] = useState("");
  const [found, setFound] = useState<string[]>([]);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const [ctx, setCtx] = useState<{ subject: string; category: string; prefix: string }>({ subject: "", category: "fr1", prefix: "" });
  const [log, setLog] = useState<string[]>([]);

  const scan = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const url = String(f.get("url") ?? "").trim();
    const pages = Math.min(10, Math.max(1, Number(f.get("pages") ?? 1)));
    const subject = String(f.get("subject") ?? ""); const category = String(f.get("category") ?? "fr1");
    if (!subject) return void toast.error("اختر المادة");
    setCtx({ subject, category, prefix: String(f.get("prefix") ?? "").trim() }); setPhase("scan"); setLog([]);
    try {
      const all = new Set<string>(); const posts: string[] = [];
      const lists = [url, ...Array.from({ length: pages - 1 }, (_, i) => `${url.replace(/\/+$/, "")}/page/${i + 2}/`)];
      for (const [i, l] of lists.entries()) {
        setMsg(`فحص صفحة القائمة ${i + 1} من ${lists.length}`);
        try { const r = await scanUrl({ data: { url: l } }); r.files.forEach((x) => all.add(x)); r.posts.forEach((p) => { if (!posts.includes(p)) posts.push(p); }); } catch (err) { if (i === 0) throw err; break; }
      }
      const queue = posts.slice(0, 60); let done = 0;
      const worker = async () => {
        for (let p = queue.shift(); p; p = queue.shift()) {
          try { const r = await scanUrl({ data: { url: p } }); r.files.forEach((x) => all.add(x)); } catch { /* skip a failing post */ }
          done++; setMsg(`فحص المقالات ${done} من ${Math.min(posts.length, 60)}، ملفات: ${all.size}`);
        }
      };
      await Promise.all([worker(), worker(), worker()]);
      const list = [...all];
      setFound(list); setChosen(new Set(list));
      setPhase(list.length ? "pick" : "idle");
      if (!list.length) toast.warning("لم أجد ملفات PDF في هذه الصفحة");
    } catch (err) {
      setPhase("idle"); toast.error((err as Error).message || "تعذر فحص الرابط");
    }
  };

  const run = async () => {
    const list = found.filter((x) => chosen.has(x));
    setPhase("import"); const out: string[] = []; let ok = 0;
    for (const [i, u] of list.entries()) {
      setMsg(`استيراد ${i + 1} من ${list.length}`);
      try {
        const r = await importFile({ data: { url: u, subject: ctx.subject, category: ctx.category as "fr1", prefix: ctx.prefix || undefined } });
        if (r.status === "ok") ok++;
        out.push(`${r.status === "ok" ? "OK" : "SKIP"} · ${nameOf(u)}`);
      } catch (err) { out.push(`FAILED · ${nameOf(u)} (${(err as Error).message})`); }
      setLog([...out]);
    }
    toast.success(`تم استيراد ${ok} من ${list.length}`);
    void qc.invalidateQueries({ queryKey: ["admin-files"] }); void qc.invalidateQueries({ queryKey: ["files"] });
    setPhase("pick"); setMsg("");
  };

  return (
    <section className="max-w-xl space-y-3 rounded-xl border border-primary/40 p-5">
      <h2 className="flex items-center gap-2 text-xl font-semibold"><DownloadCloud className="size-5" />استيراد الملفات من رابط (بدون رفع)</h2>
      <p className="text-sm text-muted-foreground">الصق رابط صفحة فيها فروض أو اختبارات (مثل صفحة وسم في موقع تعليمي). يجمع الموقع ملفات PDF منها ويحفظها في المادة. استورد فقط ما يُسمح بإعادة نشره.</p>
      <form onSubmit={scan} className="space-y-3">
        <Input name="url" type="url" required dir="ltr" placeholder="https://..." aria-label="رابط الصفحة" />
        <select name="subject" required defaultValue="" className="w-full rounded-md border bg-background p-2" aria-label="المادة">
          <option value="" disabled>اختر المادة</option>
          {subjects.map((s) => <option key={s.code} value={s.code}>{s.name_ar}</option>)}
        </select>
        <select name="category" defaultValue="fr1" className="w-full rounded-md border bg-background p-2" aria-label="القسم">
          {CATEGORIES.filter((c) => c.key !== "student").map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
        </select>
        <Input name="prefix" maxLength={80} placeholder="بادئة العنوان (اختياري)، مثل: اختبار الفصل الأول عربية" aria-label="بادئة العنوان" />
        <Label htmlFor="imp-pages">عدد صفحات القائمة</Label>
        <Input id="imp-pages" name="pages" type="number" min={1} max={10} defaultValue={2} />
        <Button disabled={phase === "scan" || phase === "import"}>{phase === "scan" ? "جار الفحص..." : "فحص الرابط"}</Button>
      </form>
      {(phase === "scan" || phase === "import") && <p className="text-sm text-primary" aria-live="polite">{msg}</p>}
      {phase !== "scan" && found.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm font-semibold">وجدت {found.length} ملف، المحدد {chosen.size}</p>
          <div className="flex gap-2"><Button type="button" size="sm" variant="outline" onClick={() => setChosen(new Set(found))}>تحديد الكل</Button><Button type="button" size="sm" variant="outline" onClick={() => setChosen(new Set())}>إلغاء التحديد</Button></div>
          <ul className="max-h-56 space-y-1 overflow-y-auto text-xs">
            {found.map((u) => (
              <li key={u}><label className="flex items-center gap-2"><input type="checkbox" checked={chosen.has(u)} onChange={(e) => { const n = new Set(chosen); if (e.target.checked) n.add(u); else n.delete(u); setChosen(n); }} /><span className="truncate" dir="ltr">{nameOf(u)}</span></label></li>
            ))}
          </ul>
          <Button type="button" disabled={phase === "import" || chosen.size === 0} onClick={run}>استيراد المحدد ({chosen.size})</Button>
        </div>
      )}
      {log.length > 0 && <ul className="max-h-40 space-y-1 overflow-y-auto text-xs" dir="ltr">{log.map((l, i) => <li key={i} className={l.startsWith("OK") ? "text-emerald-400" : l.startsWith("SKIP") ? "text-muted-foreground" : "text-destructive"}>{l}</li>)}</ul>}
    </section>
  );
}
