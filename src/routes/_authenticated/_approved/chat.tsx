/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { GraduationCap, School, Users, Send, Reply, Trash2, SmilePlus, X, MessagesSquare, Lock } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/study/UserAvatar";
import { pageHead } from "@/lib/page-head";

type RoomKey = "students" | "teachers" | "mixed";
type Msg = {
  id: string; room: RoomKey; user_id: string; author_name: string; author_role: "student" | "teacher" | "admin";
  body: string; reply_to: string | null; created_at: string;
};
type Reaction = { message_id: string; user_id: string; emoji: string };

const ROOMS = [
  { key: "students" as const, title: "بين التلاميذ", desc: "مكان التلاميذ فقط: تبادل الأفكار والمراجعة والمزاح الخفيف.", icon: GraduationCap, tone: "border-sky-500/40 bg-sky-500/10 text-sky-400", accent: "from-sky-500/20" },
  { key: "teachers" as const, title: "بين الأساتذة", desc: "مساحة الأساتذة للتنسيق وتبادل الخبرات.", icon: School, tone: "border-amber-500/40 bg-amber-500/10 text-amber-400", accent: "from-amber-500/20" },
  { key: "mixed" as const, title: "التلاميذ والأساتذة", desc: "اسأل أستاذك أو ناقش درسا في حضور الجميع.", icon: Users, tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-400", accent: "from-emerald-500/20" },
];
const EMOJIS = ["👍", "❤️", "😂", "🔥", "🤲"];
const NAME_COLORS = ["text-sky-400", "text-emerald-400", "text-violet-400", "text-amber-400", "text-rose-400", "text-cyan-400", "text-orange-400", "text-indigo-400"];
const colorFor = (id: string) => NAME_COLORS[[...id].reduce((a, c) => a + c.charCodeAt(0), 0) % NAME_COLORS.length];
const sb = supabase as any;

export const Route = createFileRoute("/_authenticated/_approved/chat")({
  head: () => pageHead("Chat", "Chat rooms for students, teachers, and both together."),
  component: Chat,
});

function linkify(text: string) {
  return text.split(/(https?:\/\/[^\s]+)/g).map((p, i) =>
    /^https?:\/\//.test(p) ? <a key={i} href={p} className="text-primary underline" dir="ltr">{p.replace(/^https?:\/\//, "").slice(0, 48)}</a> : <span key={i}>{p}</span>,
  );
}

function dayLabel(d: Date) {
  const today = new Date();
  const diff = Math.round((new Date(today.toDateString()).getTime() - new Date(d.toDateString()).getTime()) / 86400000);
  if (diff === 0) return "اليوم";
  if (diff === 1) return "أمس";
  return d.toLocaleDateString("ar-DZ", { day: "numeric", month: "long" });
}
const hhmm = (s: string) => new Date(s).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });

function Chat() {
  const { session } = Route.useRouteContext();
  const isAdmin = session.roles.includes("admin");
  const allowed = ROOMS.filter((r) => isAdmin || r.key === "mixed" || (r.key === "students" && session.roles.includes("student")) || (r.key === "teachers" && session.roles.includes("teacher")));
  const [room, setRoom] = useState<RoomKey>(allowed[0]?.key ?? "mixed");
  const info = ROOMS.find((r) => r.key === room)!;
  const Icon = info.icon;

  return (
    <div className="space-y-4">
      <h1 className="flex items-center gap-3 text-3xl font-bold"><MessagesSquare />الدردشة</h1>
      <div className={`grid gap-3 ${allowed.length > 2 ? "md:grid-cols-3" : "md:grid-cols-2"}`}>
        {allowed.map((r) => {
          const ok = true;
          const RI = r.icon;
          return (
            <button key={r.key} type="button" disabled={!ok} onClick={() => setRoom(r.key)} aria-pressed={room === r.key}
              className={`flex items-center gap-3 rounded-2xl border p-4 text-start transition ${r.tone} ${room === r.key ? "ring-2 ring-current" : "opacity-70 hover:opacity-100"} ${!ok ? "cursor-not-allowed opacity-40" : ""}`}>
              <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-background/60">{ok ? <RI className="size-6" /> : <Lock className="size-5" />}</span>
              <span className="min-w-0"><span className="block font-bold text-foreground">{r.title}</span><span className="block truncate text-xs text-muted-foreground">{ok ? r.desc : "غير متاح لحسابك"}</span></span>
            </button>
          );
        })}
      </div>
      <Room key={room} room={room} userId={session.userId} isAdmin={isAdmin} name={session.profile?.first_name ?? session.email.split("@")[0]} title={info.title} desc={info.desc} accent={info.accent} Icon={Icon} />
    </div>
  );
}

function Room({ room, userId, isAdmin, name, title, desc, accent, Icon }: { room: RoomKey; userId: string; isAdmin: boolean; name: string; title: string; desc: string; accent: string; Icon: typeof Users }) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  const [replyTo, setReplyTo] = useState<Msg | null>(null);
  const [busy, setBusy] = useState(false);
  const [picker, setPicker] = useState<string | null>(null);
  const [online, setOnline] = useState<{ key: string; name: string; typing: boolean }[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const presence = useRef<any>(null);

  const msgs = useQuery({
    queryKey: ["chat", room],
    refetchInterval: 15000,
    queryFn: async (): Promise<{ messages: Msg[]; reactions: Reaction[] }> => {
      const m = await sb.from("chat_messages").select("id,room,user_id,author_name,author_role,body,reply_to,created_at").eq("room", room).eq("hidden", false).order("created_at", { ascending: false }).limit(200);
      if (m.error) throw new Error("chat");
      const messages = ((m.data ?? []) as Msg[]).reverse();
      if (!messages.length) return { messages, reactions: [] };
      const r = await sb.from("chat_reactions").select("message_id,user_id,emoji").in("message_id", messages.map((x) => x.id));
      return { messages, reactions: (r.data ?? []) as Reaction[] };
    },
  });

  // Live updates, presence and typing.
  useEffect(() => {
    const refresh = () => void qc.invalidateQueries({ queryKey: ["chat", room] });
    const ch = sb.channel(`chat-${room}`, { config: { presence: { key: userId } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: `room=eq.${room}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reactions" }, refresh)
      .on("presence", { event: "sync" }, () => {
        const st = ch.presenceState() as Record<string, { name: string; typing: boolean }[]>;
        setOnline(Object.entries(st).map(([key, v]) => ({ key, name: v[0]?.name ?? "", typing: !!v[0]?.typing })));
      })
      .subscribe(async (status: string) => {
        if (status === "SUBSCRIBED") await ch.track({ name, typing: false });
      });
    presence.current = ch;
    return () => { presence.current = null; void sb.removeChannel(ch); };
  }, [room, userId, name, qc]);

  const data = msgs.data;
  useEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [data?.messages.length]);

  const byId = useMemo(() => new Map((data?.messages ?? []).map((m) => [m.id, m])), [data]);

  const setTyping = (v: boolean) => { void presence.current?.track({ name, typing: v }); };
  const onType = (v: string) => {
    setText(v);
    setTyping(v.length > 0);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(false), 2500);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || busy) return;
    setBusy(true);
    const r = await sb.rpc("send_chat_message", { _room: room, _body: body, ...(replyTo ? { _reply: replyTo.id } : {}) });
    setBusy(false);
    if (r.error) return void toast.error(String(r.error.message).includes("slow") ? "أبطئ قليلا" : "تعذر الإرسال");
    setText(""); setReplyTo(null); setTyping(false); stick.current = true;
    void qc.invalidateQueries({ queryKey: ["chat", room] });
  };
  const react = async (id: string, emoji: string) => {
    setPicker(null);
    const r = await sb.rpc("toggle_chat_reaction", { _message: id, _emoji: emoji });
    if (r.error) toast.error("تعذر التفاعل"); else void qc.invalidateQueries({ queryKey: ["chat", room] });
  };
  const hide = async (id: string) => {
    if (!window.confirm("حذف هذه الرسالة؟")) return;
    const r = await sb.rpc("set_chat_hidden", { _id: id, _hidden: true });
    if (r.error) toast.error("تعذر الحذف"); else void qc.invalidateQueries({ queryKey: ["chat", room] });
  };

  const typers = online.filter((o) => o.typing && o.key !== userId).map((o) => o.name);
  let lastDay = "";

  return (
    <section className={`flex h-[70dvh] min-h-[420px] flex-col overflow-hidden rounded-2xl border bg-gradient-to-b ${accent} to-transparent`}>
      <div className="flex items-center justify-between gap-3 border-b bg-background/70 px-4 py-3 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2"><Icon className="size-5 shrink-0" /><div className="min-w-0"><p className="truncate font-semibold">{title}</p><p className="truncate text-xs text-muted-foreground">{desc}</p></div></div>
        <span className="flex shrink-0 items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-400" aria-live="polite"><span className="size-2 animate-pulse rounded-full bg-emerald-400" />{online.length} متصل</span>
      </div>

      <div ref={box} className="flex-1 space-y-1 overflow-y-auto px-3 py-4" onScroll={(e) => { const el = e.currentTarget; stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140; }}>
        {msgs.isError && <p role="alert" className="text-center text-destructive">تعذر تحميل الرسائل.</p>}
        {msgs.isSuccess && data!.messages.length === 0 && (
          <div className="grid h-full place-items-center text-center text-muted-foreground"><div><MessagesSquare className="mx-auto mb-3 size-10 opacity-60" /><p>لا رسائل بعد. ابدأ المحادثة!</p></div></div>
        )}
        {data?.messages.map((m) => {
          const d = new Date(m.created_at);
          const dl = d.toDateString();
          const sep = dl !== lastDay ? dayLabel(d) : null;
          lastDay = dl;
          const mine = m.user_id === userId;
          const rs = data.reactions.filter((r) => r.message_id === m.id);
          const grouped = EMOJIS.map((e) => ({ e, n: rs.filter((r) => r.emoji === e).length, mine: rs.some((r) => r.emoji === e && r.user_id === userId) })).filter((g) => g.n > 0);
          const quoted = m.reply_to ? byId.get(m.reply_to) : null;
          return (
            <div key={m.id}>
              {sep && <p className="my-3 text-center text-xs text-muted-foreground"><span className="rounded-full bg-muted px-3 py-1">{sep}</span></p>}
              <div className={`group flex items-end gap-2 ${mine ? "justify-start" : "justify-end"}`}>
                {mine && <UserAvatar uid={m.user_id} name={m.author_name} size={32} />}
                <div className={`max-w-[85%] rounded-2xl px-3 py-2 md:max-w-[70%] ${mine ? "bg-primary/20" : "bg-card border"}`}>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span className={`font-bold ${colorFor(m.user_id)}`}>{m.author_name}</span>
                    {m.author_role === "teacher" && <span className="rounded bg-amber-500/20 px-1.5 text-amber-400">أستاذ</span>}
                    {m.author_role === "admin" && <span className="rounded bg-primary/20 px-1.5 text-primary">مشرف</span>}
                    <span className="text-muted-foreground" dir="ltr">{hhmm(m.created_at)}</span>
                  </div>
                  {m.reply_to && <p className="mt-1 truncate rounded border-s-2 border-primary/60 bg-background/40 px-2 py-1 text-xs text-muted-foreground">{quoted ? `${quoted.author_name}: ${quoted.body}` : "رسالة محذوفة"}</p>}
                  <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{linkify(m.body)}</p>
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {grouped.map((g) => (
                      <button key={g.e} type="button" onClick={() => react(m.id, g.e)} className={`rounded-full border px-2 py-0.5 text-xs ${g.mine ? "border-primary bg-primary/20" : "bg-background/50"}`}>{g.e} {g.n}</button>
                    ))}
                    <span className="flex items-center gap-0.5 opacity-60 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button type="button" aria-label="تفاعل" className="rounded p-1 hover:bg-muted" onClick={() => setPicker(picker === m.id ? null : m.id)}><SmilePlus className="size-4" /></button>
                      <button type="button" aria-label="رد" className="rounded p-1 hover:bg-muted" onClick={() => setReplyTo(m)}><Reply className="size-4 rtl:-scale-x-100" /></button>
                      {(mine || isAdmin) && <button type="button" aria-label="حذف" className="rounded p-1 hover:bg-muted" onClick={() => hide(m.id)}><Trash2 className="size-4" /></button>}
                    </span>
                  </div>
                  {picker === m.id && <div className="mt-1 flex gap-1 rounded-full border bg-background p-1">{EMOJIS.map((e) => <button key={e} type="button" className="rounded-full p-1 text-lg hover:bg-muted" onClick={() => react(m.id, e)}>{e}</button>)}</div>}
                </div>
                {!mine && <UserAvatar uid={m.user_id} name={m.author_name} size={32} />}
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t bg-background/80 p-3 backdrop-blur">
        <p className="h-4 text-xs text-muted-foreground" aria-live="polite">{typers.length > 0 && `${typers.slice(0, 2).join("، ")} يكتب...`}</p>
        {replyTo && (
          <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border-s-2 border-primary bg-muted/50 px-3 py-1 text-xs">
            <span className="truncate">رد على {replyTo.author_name}: {replyTo.body}</span>
            <button type="button" aria-label="إلغاء الرد" onClick={() => setReplyTo(null)}><X className="size-4" /></button>
          </div>
        )}
        <form onSubmit={send} className="flex gap-2">
          <Input value={text} onChange={(e) => onType(e.target.value)} maxLength={1000} placeholder="اكتب رسالتك..." aria-label="رسالة" autoComplete="off" />
          <Button type="submit" disabled={busy || !text.trim()} aria-label="إرسال"><Send className="size-4 rtl:-scale-x-100" /></Button>
        </form>
        <p className="mt-1 text-[11px] text-muted-foreground">كن محترما. المشرف يراجع الرسائل ويمكنه حذف المخالف.</p>
      </div>
    </section>
  );
}
