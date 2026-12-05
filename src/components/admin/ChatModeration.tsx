/* eslint-disable @typescript-eslint/no-explicit-any */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const sb = supabase as any;
const ROOM: Record<string, string> = { students: "بين التلاميذ", teachers: "بين الأساتذة", mixed: "التلاميذ والأساتذة" };
type Row = { id: string; room: string; author_name: string; author_role: string; body: string; hidden: boolean; created_at: string };

export function ChatModeration() {
  const qc = useQueryClient();
  const [room, setRoom] = useState("");
  const q = useQuery({
    queryKey: ["admin-chat", room],
    refetchInterval: 20000,
    queryFn: async (): Promise<Row[]> => {
      let b = sb.from("chat_messages").select("id,room,author_name,author_role,body,hidden,created_at");
      if (room) b = b.eq("room", room);
      const r = await b.order("created_at", { ascending: false }).limit(150);
      if (r.error) throw new Error("chat");
      return r.data ?? [];
    },
  });
  const toggle = async (m: Row) => {
    const r = await sb.rpc("set_chat_hidden", { _id: m.id, _hidden: !m.hidden });
    if (r.error) toast.error("تعذر التنفيذ");
    else void qc.invalidateQueries({ queryKey: ["admin-chat"] });
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-xl font-semibold">مراقبة الدردشة</h2>
        <select value={room} onChange={(e) => setRoom(e.target.value)} className="rounded-md border bg-background p-2 text-sm" aria-label="الغرفة">
          <option value="">كل الغرف</option>
          {Object.entries(ROOM).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </div>
      {q.isError && <p role="alert" className="text-destructive">تعذر تحميل الرسائل.</p>}
      {q.data?.length === 0 && <p className="text-muted-foreground">لا رسائل بعد.</p>}
      <ul className="space-y-2">
        {(q.data ?? []).map((m) => (
          <li key={m.id} className={`flex items-start justify-between gap-3 rounded-lg border p-3 ${m.hidden ? "opacity-60" : ""}`}>
            <div className="min-w-0">
              <p className="text-xs text-muted-foreground">{ROOM[m.room]} · {m.author_name} · {m.author_role} · {new Date(m.created_at).toLocaleString("en-GB")}{m.hidden ? " · مخفية" : ""}</p>
              <p className="mt-1 whitespace-pre-wrap break-words text-sm">{m.body}</p>
            </div>
            <Button size="sm" variant="outline" onClick={() => toggle(m)}>{m.hidden ? <><Eye className="size-4" />استعادة</> : <><EyeOff className="size-4" />إخفاء</>}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
