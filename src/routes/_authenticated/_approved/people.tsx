/* eslint-disable @typescript-eslint/no-explicit-any */
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { UserPlus, UserCheck, UserX, Search, MessageCircle, ArrowRight, Clock, GraduationCap } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UserAvatar } from "@/components/study/UserAvatar";
import { useOnline } from "@/lib/presence";
import { pageHead } from "@/lib/page-head";

const sb = supabase as any;
type Friend = { friendship_id: string; other_id: string; name: string; status: string; incoming: boolean; show_online: boolean };
type Found = { id: string; name: string; class_name: string | null; is_teacher: boolean };

export const Route = createFileRoute("/_authenticated/_approved/people")({
  head: () => pageHead("Friends", "Find classmates, send friend requests and view friend profiles."),
  validateSearch: (s: Record<string, unknown>) => ({ u: typeof s.u === "string" ? s.u : undefined }),
  component: People,
});

function People() {
  const { u } = Route.useSearch();
  return u ? <Profile uid={u} /> : <Directory />;
}

function useFriends() {
  return useQuery({
    queryKey: ["friends"],
    refetchInterval: 20000,
    queryFn: async (): Promise<Friend[]> => {
      const r = await sb.rpc("my_friend_list");
      if (r.error) throw new Error("friends");
      return (r.data ?? []) as Friend[];
    },
  });
}

function Directory() {
  const qc = useQueryClient();
  const friends = useFriends();
  const online = useOnline();
  const [q, setQ] = useState("");
  const [found, setFound] = useState<Found[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    const ch = sb.channel("friends-live").on("postgres_changes", { event: "*", schema: "public", table: "friendships" }, () => void qc.invalidateQueries({ queryKey: ["friends"] })).subscribe();
    return () => { void sb.removeChannel(ch); };
  }, [qc]);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 2) { setFound([]); return; }
    setSearching(true);
    const id = setTimeout(async () => {
      const r = await sb.rpc("search_people", { _q: term });
      setSearching(false);
      if (!r.error) setFound((r.data ?? []) as Found[]);
    }, 300);
    return () => clearTimeout(id);
  }, [q]);

  const act = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const r = await sb.rpc(fn, args);
    if (r.error) return void toast.error("تعذر تنفيذ الطلب");
    toast.success(ok);
    void qc.invalidateQueries({ queryKey: ["friends"] });
  };

  const list = friends.data ?? [];
  const incoming = list.filter((f) => f.status === "pending" && f.incoming);
  const outgoing = list.filter((f) => f.status === "pending" && !f.incoming);
  const accepted = list.filter((f) => f.status === "accepted");
  const rel = (id: string) => list.find((f) => f.other_id === id);

  return (
    <div className="space-y-8">
      <h1 className="text-3xl font-bold">الأصدقاء</h1>

      <section className="space-y-3">
        <div className="relative">
          <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="ابحث عن زميل بالاسم..." aria-label="بحث عن زميل" className="ps-9" maxLength={60} />
        </div>
        {searching && <p className="text-sm text-muted-foreground">جار البحث...</p>}
        {q.trim().length >= 2 && !searching && found.length === 0 && <p className="text-sm text-muted-foreground">لا نتائج.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {found.map((p) => {
            const f = rel(p.id);
            return (
              <li key={p.id} className="flex items-center gap-3 rounded-xl border p-3">
                <UserAvatar uid={p.id} name={p.name} size={44} />
                <Link to="/people" search={{ u: p.id }} className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{p.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{p.is_teacher ? "أستاذ" : p.class_name}</p>
                </Link>
                {!f && <Button size="sm" onClick={() => act("send_friend_request", { _to: p.id }, "أرسل الطلب")}><UserPlus className="size-4" />إضافة</Button>}
                {f?.status === "pending" && f.incoming && <Button size="sm" onClick={() => act("respond_friend_request", { _id: f.friendship_id, _accept: true }, "أصبحتما صديقين")}><UserCheck className="size-4" />قبول</Button>}
                {f?.status === "pending" && !f.incoming && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="size-3" />بانتظار الرد</span>}
                {f?.status === "accepted" && <span className="text-xs text-emerald-400">صديق</span>}
              </li>
            );
          })}
        </ul>
      </section>

      {incoming.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-xl font-semibold">طلبات واردة <span className="rounded-full bg-primary px-2 text-sm text-primary-foreground">{incoming.length}</span></h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {incoming.map((f) => (
              <li key={f.friendship_id} className="flex items-center gap-3 rounded-xl border border-primary/40 bg-primary/5 p-3">
                <UserAvatar uid={f.other_id} name={f.name} size={44} />
                <p className="min-w-0 flex-1 truncate font-semibold">{f.name}</p>
                <Button size="sm" onClick={() => act("respond_friend_request", { _id: f.friendship_id, _accept: true }, "تم القبول")}>قبول</Button>
                <Button size="sm" variant="outline" onClick={() => act("respond_friend_request", { _id: f.friendship_id, _accept: false }, "تم الرفض")}>رفض</Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">أصدقائي ({accepted.length})</h2>
        {friends.isError && <p role="alert" className="text-destructive">تعذر التحميل.</p>}
        {friends.isSuccess && accepted.length === 0 && <p className="text-muted-foreground">لا أصدقاء بعد. ابحث عن زميل بالأعلى وأرسل له طلبا.</p>}
        <ul className="grid gap-2 sm:grid-cols-2">
          {accepted.map((f) => (
            <li key={f.friendship_id} className="flex items-center gap-3 rounded-xl border p-3">
              <span className="relative"><UserAvatar uid={f.other_id} name={f.name} size={44} />{f.show_online && online.has(f.other_id) && <span className="absolute -bottom-0.5 -end-0.5 size-3 rounded-full border-2 border-background bg-emerald-400" title="متصل" />}</span>
              <Link to="/people" search={{ u: f.other_id }} className="min-w-0 flex-1"><p className="truncate font-semibold">{f.name}</p><p className="text-xs text-muted-foreground">عرض الملف الشخصي</p></Link>
              <Button asChild size="icon" variant="ghost" aria-label="مراسلة"><Link to="/chat" search={{ dm: f.other_id }}><MessageCircle className="size-4" /></Link></Button>
            </li>
          ))}
        </ul>
      </section>

      {outgoing.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold">طلبات مرسلة</h2>
          <ul className="grid gap-2 sm:grid-cols-2">
            {outgoing.map((f) => (
              <li key={f.friendship_id} className="flex items-center gap-3 rounded-xl border p-3">
                <UserAvatar uid={f.other_id} name={f.name} size={36} />
                <p className="min-w-0 flex-1 truncate">{f.name}</p>
                <Button size="sm" variant="outline" onClick={() => act("remove_friend", { _other: f.other_id }, "ألغي الطلب")}>إلغاء</Button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function Profile({ uid }: { uid: string }) {
  const qc = useQueryClient();
  const online = useOnline();
  const p = useQuery({
    queryKey: ["person", uid],
    queryFn: async () => {
      const r = await sb.rpc("get_person", { _uid: uid });
      if (r.error) throw new Error("person");
      return r.data as { id: string; name: string; relation: "self" | "friends" | "pending_in" | "pending_out" | "none"; is_teacher: boolean; class_name: string | null; level: string | null; bio: string | null; show_online: boolean };
    },
  });
  const friends = useFriends();
  const d = p.data;
  const fr = friends.data?.find((f) => f.other_id === uid);
  const act = async (fn: string, args: Record<string, unknown>, ok: string) => {
    const r = await sb.rpc(fn, args);
    if (r.error) return void toast.error("تعذر تنفيذ الطلب");
    toast.success(ok);
    void qc.invalidateQueries({ queryKey: ["person", uid] });
    void qc.invalidateQueries({ queryKey: ["friends"] });
  };
  return (
    <div className="mx-auto max-w-xl space-y-6">
      <Button asChild variant="ghost" size="sm"><Link to="/people" search={{ u: undefined }}><ArrowRight className="size-4" />الأصدقاء</Link></Button>
      {p.isLoading && <p className="text-muted-foreground">جار التحميل...</p>}
      {p.isError && <p role="alert" className="text-destructive">تعذر تحميل الملف الشخصي.</p>}
      {d && (
        <article className="overflow-hidden rounded-2xl border">
          <div className="h-24" style={{ backgroundImage: "var(--gradient-brand)" }} />
          <div className="space-y-4 p-5 pt-0">
            <div className="-mt-10 flex items-end gap-4">
              <span className="relative rounded-full border-4 border-background"><UserAvatar uid={d.id} name={d.name} size={84} />{d.show_online && online.has(d.id) && <span className="absolute bottom-1 end-1 size-4 rounded-full border-2 border-background bg-emerald-400" />}</span>
              <div className="min-w-0 pb-1"><h1 className="truncate text-2xl font-bold">{d.name}</h1><p className="flex items-center gap-1 text-sm text-muted-foreground">{d.is_teacher ? "أستاذ" : <><GraduationCap className="size-4" />{[d.level, d.class_name].filter(Boolean).join(" · ")}</>}</p></div>
            </div>
            {d.relation === "self" || d.relation === "friends" ? (
              <div className="rounded-xl bg-muted/50 p-4"><p className="mb-1 text-xs text-muted-foreground">نبذة</p><p className="whitespace-pre-wrap break-words">{d.bio?.trim() || "لم تتم إضافة نبذة بعد."}</p></div>
            ) : <p className="rounded-xl bg-muted/50 p-4 text-sm text-muted-foreground">النبذة الشخصية تظهر للأصدقاء فقط.</p>}
            <div className="flex flex-wrap gap-2">
              {d.relation === "none" && <Button onClick={() => act("send_friend_request", { _to: d.id }, "أرسل الطلب")}><UserPlus className="size-4" />إضافة صديق</Button>}
              {d.relation === "pending_out" && <Button variant="outline" onClick={() => act("remove_friend", { _other: d.id }, "ألغي الطلب")}><Clock className="size-4" />إلغاء الطلب</Button>}
              {d.relation === "pending_in" && fr && <><Button onClick={() => act("respond_friend_request", { _id: fr.friendship_id, _accept: true }, "أصبحتما صديقين")}><UserCheck className="size-4" />قبول</Button><Button variant="outline" onClick={() => act("respond_friend_request", { _id: fr.friendship_id, _accept: false }, "تم الرفض")}>رفض</Button></>}
              {d.relation === "friends" && <><Button asChild><Link to="/chat" search={{ dm: d.id }}><MessageCircle className="size-4" />مراسلة</Link></Button><Button variant="outline" onClick={() => { if (window.confirm("إزالة هذا الصديق؟")) void act("remove_friend", { _other: d.id }, "أزيل الصديق"); }}><UserX className="size-4" />إزالة</Button></>}
              {d.relation === "self" && <Button asChild variant="outline"><Link to="/account">تعديل ملفي</Link></Button>}
            </div>
          </div>
        </article>
      )}
    </div>
  );
}
