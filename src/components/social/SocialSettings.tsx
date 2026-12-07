/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Check } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { THEMES, applyTheme, getStoredTheme } from "@/lib/themes";
import { startPresence } from "@/lib/presence";

const sb = supabase as any;

export function SocialSettings({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const prefs = useQuery({
    queryKey: ["my-prefs-full", uid],
    queryFn: async () => { const r = await sb.from("user_prefs").select("bio,theme,show_online").eq("user_id", uid).maybeSingle(); return (r.data ?? { bio: "", theme: null, show_online: true }) as { bio: string | null; theme: string | null; show_online: boolean }; },
  });
  const [bio, setBio] = useState("");
  const [theme, setTheme] = useState(getStoredTheme());
  const [show, setShow] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!prefs.data) return;
    setBio(prefs.data.bio ?? "");
    setShow(prefs.data.show_online);
    if (prefs.data.theme) { setTheme(prefs.data.theme); applyTheme(prefs.data.theme); }
  }, [prefs.data]);

  const save = async (patch: Record<string, unknown>, ok?: string) => {
    setBusy(true);
    const r = await sb.from("user_prefs").upsert({ user_id: uid, ...patch, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
    setBusy(false);
    if (r.error) { toast.error("تعذر الحفظ"); return false; }
    if (ok) toast.success(ok);
    void qc.invalidateQueries({ queryKey: ["my-prefs"] });
    void qc.invalidateQueries({ queryKey: ["my-prefs-full", uid] });
    return true;
  };

  return (
    <>
      <section className="space-y-3 border-b pb-6">
        <h2 className="text-xl font-semibold">نبذتي</h2>
        <Textarea value={bio} onChange={(e) => setBio(e.target.value)} maxLength={200} rows={3} placeholder="اكتب نبذة قصيرة عنك، يراها أصدقاؤك فقط." aria-label="نبذة" />
        <div className="flex items-center justify-between"><span className="text-xs text-muted-foreground">{bio.length}/200</span><Button size="sm" disabled={busy} onClick={() => save({ bio: bio.trim() }, "تم حفظ النبذة")}>حفظ</Button></div>
      </section>

      <section className="space-y-3 border-b pb-6">
        <h2 className="text-xl font-semibold">حالة الاتصال</h2>
        <label className="flex cursor-pointer items-center justify-between gap-4 rounded-xl border p-3">
          <span><span className="block font-medium">إظهار أنني متصل للآخرين</span><span className="block text-xs text-muted-foreground">عند الإيقاف لن يظهر مؤشر الاتصال الأخضر بجانب اسمك ولن يظهر أنك تكتب.</span></span>
          <input type="checkbox" role="switch" className="size-5 accent-[var(--primary)]" checked={show} disabled={busy}
            onChange={async (e) => { const v = e.target.checked; setShow(v); if (await save({ show_online: v })) startPresence(uid, v); else setShow(!v); }} />
        </label>
      </section>

      <section className="space-y-3 border-b pb-6">
        <h2 className="text-xl font-semibold">ثيم الموقع</h2>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {THEMES.map((t) => (
            <button key={t.id} type="button" aria-pressed={theme === t.id} onClick={() => { setTheme(t.id); applyTheme(t.id); void save({ theme: t.id }); }}
              className={`relative flex flex-col items-center gap-2 rounded-xl border p-3 text-sm transition hover:bg-muted ${theme === t.id ? "border-primary ring-2 ring-primary" : ""}`}>
              <span className="flex h-16 w-full flex-col justify-between overflow-hidden rounded-lg border p-1.5" style={{ background: t.light ? `oklch(0.97 0.012 ${t.hue})` : `oklch(0.17 0.035 ${t.hue})` }} aria-hidden>
                <span className="flex gap-1"><span className="h-1.5 w-8 rounded-full" style={{ background: `oklch(${t.p[0]} ${t.p[1]} ${t.p[2]})` }} /><span className="h-1.5 w-4 rounded-full opacity-50" style={{ background: t.light ? "#64748b" : "#e2e8f0" }} /></span>
                <span className="flex items-end gap-1"><span className="h-6 flex-1 rounded" style={{ background: t.light ? "#fff" : `oklch(0.24 0.04 ${t.hue})` }} /><span className="h-6 flex-1 rounded" style={{ background: t.light ? "#fff" : `oklch(0.24 0.04 ${t.hue})` }} /><span className="size-4 rounded-full" style={{ background: `oklch(${t.p[0]} ${t.p[1]} ${t.p[2]})` }} /></span>
              </span>
              {t.name}
              {theme === t.id && <Check className="absolute end-2 top-2 size-4 text-primary" />}
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
