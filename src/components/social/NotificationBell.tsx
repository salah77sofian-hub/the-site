/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, Megaphone } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";

const sb = supabase as any;
type N = { id: string; title: string; body: string; created_at: string };

export function NotificationBell({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: ["notifs", uid],
    refetchInterval: 60000,
    queryFn: async () => {
      const [n, r] = await Promise.all([
        sb.from("notifications").select("id,title,body,created_at").order("created_at", { ascending: false }).limit(30),
        sb.from("notification_reads").select("notification_id").eq("user_id", uid),
      ]);
      if (n.error) throw new Error("notifs");
      const read = new Set(((r.data ?? []) as { notification_id: string }[]).map((x) => x.notification_id));
      return { items: (n.data ?? []) as N[], read };
    },
  });
  useEffect(() => {
    const ch = sb.channel(`notifs-${uid}`).on("postgres_changes", { event: "*", schema: "public", table: "notifications" }, () => void qc.invalidateQueries({ queryKey: ["notifs", uid] })).subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [uid, qc]);
  useEffect(() => {
    if (!open) return;
    const h = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, [open]);

  const items = q.data?.items ?? [];
  const unread = items.filter((i) => !q.data?.read.has(i.id)).length;
  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (next && unread > 0) {
      await sb.rpc("mark_notifications_read");
      setTimeout(() => void qc.invalidateQueries({ queryKey: ["notifs", uid] }), 1500);
    }
  };
  return (
    <div className="relative" ref={ref}>
      <Button variant="ghost" size="icon" onClick={toggle} aria-label={`الإشعارات${unread ? ` (${unread} جديد)` : ""}`} aria-expanded={open}>
        <Bell className="size-4" aria-hidden />
        {unread > 0 && <span className="absolute -end-0.5 -top-0.5 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] font-bold text-white">{unread > 9 ? "9+" : unread}</span>}
      </Button>
      {open && (
        <div className="absolute end-0 top-full z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl" role="dialog" aria-label="الإشعارات">
          <p className="border-b px-4 py-2 text-sm font-semibold">الإشعارات</p>
          <ul className="max-h-96 overflow-y-auto">
            {items.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">لا إشعارات.</li>}
            {items.map((n) => (
              <li key={n.id} className={`flex gap-3 border-b p-3 last:border-0 ${q.data?.read.has(n.id) ? "" : "bg-primary/5"}`}>
                <Megaphone className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                <div className="min-w-0"><p className="font-semibold">{n.title}</p><p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{n.body}</p><time className="text-[11px] text-muted-foreground">{new Date(n.created_at).toLocaleString("ar-DZ", { dateStyle: "medium", timeStyle: "short" })}</time></div>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
