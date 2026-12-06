/* eslint-disable @typescript-eslint/no-explicit-any */
import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Megaphone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

const sb = supabase as any;
type N = { id: string; title: string; body: string; created_at: string };

export function BroadcastManager() {
  const qc = useQueryClient();
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const list = useQuery({
    queryKey: ["admin-notifs"],
    queryFn: async (): Promise<N[]> => { const r = await sb.from("notifications").select("id,title,body,created_at").order("created_at", { ascending: false }).limit(50); if (r.error) throw new Error("n"); return r.data; },
  });
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!window.confirm("سيصل هذا الإشعار إلى جميع التلاميذ. متابعة؟")) return;
    setBusy(true);
    const r = await sb.rpc("admin_broadcast", { _title: title.trim(), _body: body.trim() });
    setBusy(false);
    if (r.error) return void toast.error("تعذر الإرسال");
    toast.success("تم إرسال الإشعار إلى الجميع");
    setTitle(""); setBody("");
    void qc.invalidateQueries({ queryKey: ["admin-notifs"] });
  };
  const del = async (id: string) => {
    if (!window.confirm("حذف هذا الإشعار؟")) return;
    const r = await sb.rpc("admin_delete_notification", { _id: id });
    if (r.error) return void toast.error("تعذر الحذف");
    void qc.invalidateQueries({ queryKey: ["admin-notifs"] });
  };
  return (
    <div className="space-y-6">
      <form onSubmit={send} className="space-y-3 rounded-xl border p-4">
        <h2 className="flex items-center gap-2 text-xl font-semibold"><Megaphone className="size-5" />إشعار مهم لكل التلاميذ</h2>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} placeholder="العنوان" aria-label="العنوان" />
        <Textarea value={body} onChange={(e) => setBody(e.target.value)} required maxLength={1000} rows={4} placeholder="نص الإشعار" aria-label="نص الإشعار" />
        <Button disabled={busy || !title.trim() || !body.trim()}>إرسال للجميع</Button>
      </form>
      <section className="space-y-2">
        <h3 className="font-semibold">الإشعارات المرسلة</h3>
        {list.data?.length === 0 && <p className="text-muted-foreground">لا إشعارات بعد.</p>}
        {list.data?.map((n) => (
          <article key={n.id} className="flex items-start gap-3 border-b py-3">
            <div className="min-w-0 flex-1"><p className="font-semibold">{n.title}</p><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{n.body}</p><time className="text-xs text-muted-foreground">{new Date(n.created_at).toLocaleString("ar-DZ")}</time></div>
            <Button size="icon" variant="destructive" aria-label="حذف" onClick={() => del(n.id)}><Trash2 className="size-4" /></Button>
          </article>
        ))}
      </section>
    </div>
  );
}
