/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { GraduationCap, School, Users, Send, Reply, Trash2, SmilePlus, X, MessagesSquare, Paperclip, Palette, FileText, FileArchive, ArrowRight, UserPlus } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/study/UserAvatar";
import { pageHead } from "@/lib/page-head";
import { useOnline } from "@/lib/presence";
import { ViewerModal } from "@/components/study/ViewerModal";
import { CHAT_THEMES, chatBackground, getChatTheme, setChatTheme } from "@/lib/chat-themes";

type RoomKey = "students" | "teachers" | "mixed";
type Msg = {
  id: string; room: RoomKey; user_id: string; author_name: string; author_role: "student" | "teacher" | "admin";
  body: string; reply_to: string | null; created_at: string; att_path?: string | null; att_name?: string | null; att_type?: string | null;
};
type Friend = { friendship_id: string; other_id: string; name: string; status: string; incoming: boolean; show_online: boolean };
type Sel = { t: "room"; key: RoomKey } | { t: "dm"; id: string; name: string };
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
  validateSearch: (s: Record<string, unknown>) => ({ dm: typeof s.dm === "string" ? s.dm : undefined }),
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
  const { dm } = Route.useSearch();
  const isAdmin = session.roles.includes("admin");
  const allowed = ROOMS.filter((r) => isAdmin || r.key === "mixed" || (r.key === "students" && session.roles.includes("student")) || (r.key === "teachers" && session.roles.includes("teacher")));
  const online = useOnline();
  const friends = useQuery({
    queryKey: ["friends"],
    refetchInterval: 20000,
    queryFn: async (): Promise<Friend[]> => { const r = await sb.rpc("my_friend_list"); if (r.error) throw new Error("friends"); return (r.data ?? []) as Friend[]; },
  });
  const prefs = useQuery({
    queryKey: ["my-prefs", session.userId],
    queryFn: async () => { const r = await sb.from("user_prefs").select("show_online").eq("user_id", session.userId).maybeSingle(); return (r.data?.show_online ?? true) as boolean; },
  });
  const accepted = (friends.data ?? []).filter((f) => f.status === "accepted");
  const [sel, setSel] = useState<Sel | null>(null);
  useEffect(() => {
    if (dm && accepted.length) { const f = accepted.find((x) => x.other_id === dm); if (f) setSel({ t: "dm", id: f.other_id, name: f.name }); }
  }, [dm, accepted.length]); // eslint-disable-line react-hooks/exhaustive-deps
  const active: Sel | null = sel ?? (allowed[0] ? { t: "room", key: allowed[0].key } : null);
  const name = session.profile?.first_name ?? session.email.split("@")[0];
  const showOnline = prefs.data ?? true;

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-3">
        <h1 className="flex items-center gap-3 text-3xl font-bold"><MessagesSquare />الدردشة</h1>
        <Button asChild variant="outline" size="sm"><Link to="/people" search={{ u: undefined }}><UserPlus className="size-4" />الأصدقاء</Link></Button>
      </div>
      <div className="grid gap-4 md:grid-cols-[18rem_1fr]">
        <aside className={`space-y-4 ${sel ? "hidden md:block" : ""}`} aria-label="المحادثات">
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">الغرف العامة</p>
            <div className="space-y-2">
              {allowed.map((r) => {
                const RI = r.icon;
                const on = active?.t === "room" && active.key === r.key;
                return (
                  <button key={r.key} type="button" onClick={() => setSel({ t: "room", key: r.key })} aria-pressed={on}
                    className={`flex w-full items-center gap-3 rounded-xl border p-3 text-start transition ${r.tone} ${on ? "ring-2 ring-current" : "opacity-75 hover:opacity-100"}`}>
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-background/60"><RI className="size-5" /></span>
                    <span className="min-w-0"><span className="block truncate text-sm font-bold text-foreground">{r.title}</span><span className="block truncate text-[11px] text-muted-foreground">{r.desc}</span></span>
                  </button>
                );
              })}
            </div>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold text-muted-foreground">رسائل خاصة</p>
            {accepted.length === 0 && <p className="rounded-xl border border-dashed p-3 text-xs text-muted-foreground">أضف أصدقاء من صفحة الأصدقاء لتبدأ محادثات خاصة.</p>}
            <div className="space-y-1">
              {accepted.map((f) => {
                const on = active?.t === "dm" && active.id === f.other_id;
                return (
                  <button key={f.other_id} type="button" onClick={() => setSel({ t: "dm", id: f.other_id, name: f.name })} aria-pressed={on}
                    className={`flex w-full items-center gap-3 rounded-xl p-2 text-start transition hover:bg-muted ${on ? "bg-secondary" : ""}`}>
                    <span className="relative"><UserAvatar uid={f.other_id} name={f.name} size={36} />{f.show_online && online.has(f.other_id) && <span className="absolute -bottom-0.5 -end-0.5 size-3 rounded-full border-2 border-background bg-emerald-400" />}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{f.name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </aside>
        <div className={`min-w-0 ${sel ? "" : "hidden md:block"}`}>
          {sel && <Button variant="ghost" size="sm" className="mb-2 md:hidden" onClick={() => setSel(null)}><ArrowRight className="size-4" />القائمة</Button>}
          {active?.t === "room" && (() => { const info = ROOMS.find((r) => r.key === active.key)!; return <Thread key={`r-${active.key}`} room={active.key} userId={session.userId} isAdmin={isAdmin} name={name} title={info.title} desc={info.desc} accent={info.accent} Icon={info.icon} showOnline={showOnline} />; })()}
          {active?.t === "dm" && <Thread key={`d-${active.id}`} room="mixed" peer={{ id: active.id, name: active.name }} userId={session.userId} isAdmin={false} name={name} title={active.name} desc="محادثة خاصة" accent="from-primary/20" Icon={Users} showOnline={showOnline} />}
          {!active && <p className="text-muted-foreground">لا توجد محادثات متاحة.</p>}
        </div>
      </div>
    </div>
  );
}

const MAX_ATT = 10 * 1024 * 1024;
const ZIPS = ["application/zip", "application/x-zip-compressed"];
function Attachment({ path, name, type }: { path: string; name: string; type: string }) {
  const [view, setView] = useState(false);
  const isZip = ZIPS.includes(type);
  const q = useQuery({ queryKey: ["att", path, isZip], staleTime: 50 * 60 * 1000, queryFn: async () => { const r = await supabase.storage.from("chat-files").createSignedUrl(path, 3600, isZip ? { download: name } : undefined); if (r.error) throw r.error; return r.data.signedUrl; } });
  if (q.isLoading) return <p className="mt-1 text-xs text-muted-foreground">جار تحميل المرفق...</p>;
  if (!q.data) return <p className="mt-1 text-xs text-muted-foreground">تعذر عرض المرفق.</p>;
  if (type.startsWith("image/")) return <><button type="button" onClick={() => setView(true)} className="mt-1 block"><img src={q.data} alt={name} loading="lazy" className="max-h-64 max-w-full rounded-lg border object-contain" /></button>{view && <ViewerModal path={path} name={name} type={type} bucket="chat-files" onClose={() => setView(false)} />}</>;
  if (type === "application/pdf") return <><button type="button" onClick={() => setView(true)} className="mt-1 flex w-full items-center gap-2 rounded-lg border bg-background/60 px-3 py-2 text-start text-sm hover:bg-muted"><FileText className="size-5 shrink-0 text-primary" /><span className="min-w-0 flex-1 truncate" dir="ltr">{name}</span><span className="shrink-0 text-xs text-primary">عرض</span></button>{view && <ViewerModal path={path} name={name} type={type} bucket="chat-files" onClose={() => setView(false)} />}</>;
  return <a href={q.data} download={name} className="mt-1 flex items-center gap-2 rounded-lg border bg-background/60 px-3 py-2 text-sm hover:bg-muted"><FileArchive className="size-5 shrink-0 text-amber-400" /><span className="min-w-0 flex-1 truncate" dir="ltr">{name}</span><span className="shrink-0 text-xs text-primary">تحميل</span></a>;
}

function Thread({ room, peer, userId, isAdmin, name, title, desc, accent, Icon, showOnline }: { room: RoomKey; peer?: { id: string; name: string }; userId: string; isAdmin: boolean; name: string; title: string; desc: string; accent: string; Icon: typeof Users; showOnline: boolean }) {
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
  const qk = peer ? ["dm", peer.id] : ["chat", room];
  const [theme, setTheme] = useState(getChatTheme());
  const [themeOpen, setThemeOpen] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const msgs = useQuery({
    queryKey: qk,
    refetchInterval: 15000,
    queryFn: async (): Promise<{ messages: Msg[]; reactions: Reaction[] }> => {
      if (peer) {
        const d = await sb.from("dm_messages").select("id,sender,recipient,body,att_path,att_name,att_type,created_at")
          .or(`and(sender.eq.${userId},recipient.eq.${peer.id}),and(sender.eq.${peer.id},recipient.eq.${userId})`).order("created_at", { ascending: false }).limit(200);
        if (d.error) throw new Error("dm");
        const messages = ((d.data ?? []) as any[]).reverse().map((x): Msg => ({ id: x.id, room: "mixed", user_id: x.sender, author_name: x.sender === userId ? name : peer.name, author_role: "student", body: x.body, reply_to: null, created_at: x.created_at, att_path: x.att_path, att_name: x.att_name, att_type: x.att_type }));
        return { messages, reactions: [] };
      }
      const m = await sb.from("chat_messages").select("id,room,user_id,author_name,author_role,body,reply_to,created_at,att_path,att_name,att_type").eq("room", room).eq("hidden", false).order("created_at", { ascending: false }).limit(200);
      if (m.error) throw new Error("chat");
      const messages = ((m.data ?? []) as Msg[]).reverse();
      if (!messages.length) return { messages, reactions: [] };
      const r = await sb.from("chat_reactions").select("message_id,user_id,emoji").in("message_id", messages.map((x) => x.id));
      return { messages, reactions: (r.data ?? []) as Reaction[] };
    },
  });

  // Live updates, presence and typing.
  useEffect(() => {
    const refresh = () => void qc.invalidateQueries({ queryKey: qk });
    if (peer) {
      const ch = sb.channel(`dm-${[userId, peer.id].sort().join("-")}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "dm_messages" }, refresh).subscribe();
      return () => { void sb.removeChannel(ch); };
    }
    const ch = sb.channel(`chat-${room}`, { config: { presence: { key: userId } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_messages", filter: `room=eq.${room}` }, refresh)
      .on("postgres_changes", { event: "*", schema: "public", table: "chat_reactions" }, refresh)
      .on("presence", { event: "sync" }, () => {
        const st = ch.presenceState() as Record<string, { name: string; typing: boolean }[]>;
        setOnline(Object.entries(st).map(([key, v]) => ({ key, name: v[0]?.name ?? "", typing: !!v[0]?.typing })));
      })
      .subscribe(async (status: string) => {
        if (status === "SUBSCRIBED" && showOnline) await ch.track({ name, typing: false });
      });
    presence.current = ch;
    return () => { presence.current = null; void sb.removeChannel(ch); };
  }, [room, peer?.id, userId, name, qc, showOnline]); // eslint-disable-line react-hooks/exhaustive-deps

  const data = msgs.data;
  useEffect(() => {
    const el = box.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [data?.messages.length]);

  const byId = useMemo(() => new Map((data?.messages ?? []).map((m) => [m.id, m])), [data]);

  const setTyping = (v: boolean) => { if (showOnline && !peer) void presence.current?.track({ name, typing: v }); };
  const onType = (v: string) => {
    setText(v);
    setTyping(v.length > 0);
    if (typingTimer.current) clearTimeout(typingTimer.current);
    typingTimer.current = setTimeout(() => setTyping(false), 2500);
  };

  const send = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim() || (file ? "📎" : "");
    if (!body || busy) return;
    setBusy(true);
    let att: Record<string, string> = {};
    if (file) {
      const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-60);
      const path = peer ? `dm/${userId}/${peer.id}/${Date.now()}-${safe}` : `${room}/${userId}/${Date.now()}-${safe}`;
      const up = await supabase.storage.from("chat-files").upload(path, file, { contentType: file.type });
      if (up.error) { setBusy(false); return void toast.error("تعذر رفع المرفق"); }
      att = { _att_path: path, _att_name: file.name.slice(0, 120), _att_type: file.type };
    }
    const r = peer
      ? await sb.rpc("send_dm", { _to: peer.id, _body: body, ...(att._att_path ? { _att_path: att._att_path, _att_name: att._att_name, _att_type: att._att_type } : {}) })
      : await sb.rpc("send_chat_message", { _room: room, _body: body, ...(replyTo ? { _reply: replyTo.id } : {}), ...att });
    setBusy(false);
    if (r.error) return void toast.error(String(r.error.message).includes("slow") ? "أبطئ قليلا" : "تعذر الإرسال");
    setText(""); setReplyTo(null); setFile(null); setTyping(false); stick.current = true;
    void qc.invalidateQueries({ queryKey: qk });
  };
  const pickFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp", "application/pdf", ...ZIPS].includes(f.type)) return void toast.error("الأنواع المسموحة: صورة أو PDF أو ZIP");
    if (f.size > MAX_ATT) return void toast.error("الحد الأقصى 10 ميغابايت");
    setFile(f);
  };
  const react = async (id: string, emoji: string) => {
    setPicker(null);
    const r = await sb.rpc("toggle_chat_reaction", { _message: id, _emoji: emoji });
    if (r.error) toast.error("تعذر التفاعل"); else void qc.invalidateQueries({ queryKey: qk });
  };
  const hide = async (id: string) => {
    if (!window.confirm("حذف هذه الرسالة؟")) return;
    const r = await sb.rpc("set_chat_hidden", { _id: id, _hidden: true });
    if (r.error) toast.error("تعذر الحذف"); else void qc.invalidateQueries({ queryKey: qk });
  };

  const typers = online.filter((o) => o.typing && o.key !== userId).map((o) => o.name);
  let lastDay = "";

  return (
    <section className={`flex h-[70dvh] min-h-[420px] flex-col overflow-hidden rounded-2xl border ${theme === "default" ? `bg-gradient-to-b ${accent} to-transparent` : ""}`} style={theme === "default" ? undefined : { backgroundImage: chatBackground(theme) }}>
      <div className="flex items-center justify-between gap-3 border-b bg-background/70 px-4 py-3 backdrop-blur">
        <div className="flex min-w-0 items-center gap-2"><Icon className="size-5 shrink-0" /><div className="min-w-0"><p className="truncate font-semibold">{title}</p><p className="truncate text-xs text-muted-foreground">{desc}</p></div></div>
        <div className="flex shrink-0 items-center gap-2">
          {!peer && <span className="flex items-center gap-2 rounded-full bg-emerald-500/15 px-3 py-1 text-xs text-emerald-400" aria-live="polite"><span className="size-2 animate-pulse rounded-full bg-emerald-400" />{online.length} متصل</span>}
          <Button type="button" variant="ghost" size="icon" aria-label="ثيم الدردشة" aria-expanded={themeOpen} onClick={() => setThemeOpen(!themeOpen)}><Palette className="size-4" /></Button>
        </div>
      </div>

      {themeOpen && (
        <div className="flex flex-wrap items-center gap-2 border-b bg-background/80 px-4 py-2" role="group" aria-label="ثيم الدردشة">
          <span className="text-xs text-muted-foreground">خلفية الدردشة (لك أنت فقط):</span>
          {CHAT_THEMES.map((t) => (
            <button key={t.id} type="button" onClick={() => { setTheme(t.id); setChatTheme(t.id); }} aria-pressed={theme === t.id}
              className={`rounded-full border px-3 py-1 text-xs ${theme === t.id ? "border-primary bg-primary/20" : "hover:bg-muted"}`}>{t.name}</button>
          ))}
        </div>
      )}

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
                  {m.body && m.body !== "📎" && <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-6">{linkify(m.body)}</p>}
                  {m.att_path && <Attachment path={m.att_path} name={m.att_name ?? "file"} type={m.att_type ?? ""} />}
                  <div className="mt-1 flex flex-wrap items-center gap-1">
                    {grouped.map((g) => (
                      <button key={g.e} type="button" onClick={() => react(m.id, g.e)} className={`rounded-full border px-2 py-0.5 text-xs ${g.mine ? "border-primary bg-primary/20" : "bg-background/50"}`}>{g.e} {g.n}</button>
                    ))}
                    {!peer && <span className="flex items-center gap-0.5 opacity-60 transition group-hover:opacity-100 focus-within:opacity-100">
                      <button type="button" aria-label="تفاعل" className="rounded p-1 hover:bg-muted" onClick={() => setPicker(picker === m.id ? null : m.id)}><SmilePlus className="size-4" /></button>
                      <button type="button" aria-label="رد" className="rounded p-1 hover:bg-muted" onClick={() => setReplyTo(m)}><Reply className="size-4 rtl:-scale-x-100" /></button>
                      {(mine || isAdmin) && <button type="button" aria-label="حذف" className="rounded p-1 hover:bg-muted" onClick={() => hide(m.id)}><Trash2 className="size-4" /></button>}
                    </span>}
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
        {file && <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border bg-muted/50 px-3 py-1 text-xs"><span className="flex min-w-0 items-center gap-2"><Paperclip className="size-4 shrink-0" /><span className="truncate" dir="ltr">{file.name}</span></span><button type="button" aria-label="إزالة المرفق" onClick={() => setFile(null)}><X className="size-4" /></button></div>}
        <form onSubmit={send} className="flex gap-2">
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,application/pdf,application/zip,.zip" className="hidden" onChange={pickFile} />
          <Button type="button" variant="outline" size="icon" aria-label="إرفاق ملف" disabled={busy} onClick={() => fileRef.current?.click()}><Paperclip className="size-4" /></Button>
          <Input value={text} onChange={(e) => onType(e.target.value)} maxLength={1000} placeholder="اكتب رسالتك..." aria-label="رسالة" autoComplete="off" />
          <Button type="submit" disabled={busy || (!text.trim() && !file)} aria-label="إرسال"><Send className="size-4 rtl:-scale-x-100" /></Button>
        </form>
        <p className="mt-1 text-[11px] text-muted-foreground">كن محترما. المشرف يراجع الرسائل ويمكنه حذف المخالف.</p>
      </div>
    </section>
  );
}
