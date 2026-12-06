/* eslint-disable @typescript-eslint/no-explicit-any */
import { Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect, useState } from "react";
import { ChevronLeft, Download, Share2, Sparkles, Users, MessagesSquare, Link2 } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { groupAction } from "@/lib/study.functions";
import { CATEGORIES, type SubjectFile } from "@/lib/subject-ui";
import { PdfReader } from "@/components/study/PdfReader";
import { FileRow, signedUrl } from "@/components/study/FileRow";

const sb = supabase as any;
const ROOM_LABEL: Record<string, string> = { students: "بين التلاميذ", teachers: "بين الأساتذة", mixed: "التلاميذ والأساتذة" };

function ImageView({ path, alt }: { path: string; alt: string }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => { void signedUrl(path).then(setUrl).catch(() => setUrl(null)); }, [path]);
  return <div className="rounded-xl border bg-muted/30 p-3">{url ? <img src={url} alt={alt} className="mx-auto max-h-[75vh] w-auto max-w-full rounded-md" /> : <p className="py-10 text-center text-muted-foreground">جار التحميل...</p>}</div>;
}

export function FileViewer({ id, roles, groups }: { id: string; roles: string[]; groups: { id: string; name: string }[] }) {
  const act = useServerFn(groupAction);
  const [panel, setPanel] = useState(false);
  const [busy, setBusy] = useState(false);

  const file = useQuery({
    queryKey: ["file", id],
    queryFn: async (): Promise<SubjectFile | null> => {
      const r = await sb.from("subject_files").select("*").eq("id", id).maybeSingle();
      if (r.error) throw new Error("file");
      return r.data;
    },
  });
  const f = file.data;
  const similar = useQuery({
    queryKey: ["similar", f?.subject_code, f?.category, id],
    enabled: !!f,
    queryFn: async (): Promise<SubjectFile[]> => {
      const r = await sb.from("subject_files").select("*").eq("subject_code", f!.subject_code).eq("status", "published").order("created_at", { ascending: false }).limit(40);
      const all = ((r.data ?? []) as SubjectFile[]).filter((x) => x.id !== id);
      return [...all.filter((x) => x.category === f!.category), ...all.filter((x) => x.category !== f!.category)].slice(0, 6);
    },
  });

  if (file.isLoading) return <p className="py-10 text-center text-muted-foreground">جار التحميل...</p>;
  if (!f) return <p role="alert" className="py-10 text-center text-destructive">الملف غير موجود أو غير متاح لك.</p>;

  const cat = CATEGORIES.find((c) => c.key === f.category)?.label ?? "";
  const link = `${window.location.origin}/library?f=${f.id}`;
  const text = `📄 ${f.title}\n${cat}\n${link}`;
  const admin = roles.includes("admin");
  const rooms = ["students", "teachers", "mixed"].filter((r) => admin || r === "mixed" || (r === "students" && roles.includes("student")) || (r === "teachers" && roles.includes("teacher")));

  const download = async () => {
    try {
      const url = await signedUrl(f.file_path, f.file_name);
      const a = document.createElement("a");
      a.href = url; a.download = f.file_name; a.click();
    } catch { toast.error("تعذر التحميل"); }
  };
  const toGroup = async (gid: string) => {
    setBusy(true);
    try { await act({ data: { action: "message", group: gid, body: text, name: "", code: undefined } as any }); toast.success("أُرسل إلى المجموعة"); setPanel(false); }
    catch { toast.error("تعذر الإرسال"); } finally { setBusy(false); }
  };
  const toRoom = async (room: string) => {
    setBusy(true);
    const r = await sb.rpc("send_chat_message", { _room: room, _body: text });
    setBusy(false);
    if (r.error) toast.error("تعذر الإرسال"); else { toast.success("أُرسل إلى الدردشة"); setPanel(false); }
  };
  const toFriend = async () => {
    try {
      if (navigator.share) await navigator.share({ title: f.title, text: `${f.title} - ${cat}`, url: link });
      else { await navigator.clipboard.writeText(link); toast.success("نُسخ الرابط، أرسله لصديقك"); }
    } catch (e) { if ((e as Error).name !== "AbortError") toast.error("تعذرت المشاركة"); }
  };
  const ask = `اشرح لي هذا الموضوع بإيجاز وأعطني أهم نقاطه: ${f.title} (${cat}، مادة ${f.subject_code})`;

  return (
    <div className="space-y-5">
      <Link to="/library" search={{ s: f.subject_code }} className="inline-flex items-center gap-1 text-sm text-primary"><ChevronLeft className="size-4 rtl:-scale-x-100" />رجوع إلى المادة</Link>
      <header>
        <h1 className="text-2xl font-bold">{f.title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{cat} · {f.subject_code}</p>
        {f.description && <p className="mt-2 text-sm">{f.description}</p>}
      </header>

      <div className="flex flex-wrap gap-2">
        <Button type="button" onClick={download}><Download className="size-4" />تحميل</Button>
        <Button type="button" variant="outline" onClick={() => setPanel((v) => !v)} aria-expanded={panel}><Share2 className="size-4" />مشاركة</Button>
        <Button asChild variant="outline"><Link to="/assistant" search={{ q: ask.slice(0, 600) }}><Sparkles className="size-4" />اسأل المساعد عن هذا</Link></Button>
      </div>

      {panel && (
        <div className="space-y-4 rounded-xl border bg-card p-4">
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Users className="size-4" />إلى مجموعة دراسة</p>
            {groups.length === 0 ? <p className="text-xs text-muted-foreground">لست عضوا في أي مجموعة بعد.</p> :
              <div className="flex flex-wrap gap-2">{groups.map((g) => <Button key={g.id} size="sm" variant="secondary" disabled={busy} onClick={() => toGroup(g.id)}>{g.name}</Button>)}</div>}
          </div>
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><MessagesSquare className="size-4" />إلى الدردشة العامة</p>
            <div className="flex flex-wrap gap-2">{rooms.map((r) => <Button key={r} size="sm" variant="secondary" disabled={busy} onClick={() => toRoom(r)}>{ROOM_LABEL[r]}</Button>)}</div>
          </div>
          <div>
            <p className="mb-2 flex items-center gap-2 text-sm font-semibold"><Link2 className="size-4" />إلى صديق</p>
            <Button size="sm" variant="secondary" onClick={toFriend}>مشاركة أو نسخ الرابط</Button>
            <p className="mt-1 text-xs text-muted-foreground">لا يفتح الرابط إلا الأعضاء الموافق عليهم.</p>
          </div>
        </div>
      )}

      {f.file_type === "application/pdf" ? <PdfReader path={f.file_path} /> : <ImageView path={f.file_path} alt={f.title} />}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">ملفات مشابهة</h2>
        {similar.data?.length === 0 && <p className="text-sm text-muted-foreground">لا توجد ملفات مشابهة بعد.</p>}
        <ul className="space-y-2">
          {(similar.data ?? []).map((x) => <FileRow key={x.id} viewId={x.id} title={x.title} description={x.description} path={x.file_path} name={x.file_name} type={x.file_type} size={x.file_size} badge={CATEGORIES.find((c) => c.key === x.category)?.label} />)}
        </ul>
      </section>
    </div>
  );
}
