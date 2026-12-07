import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { APP_MODE } from "@/lib/app-mode";

const UA = "Mozilla/5.0 (Linux; Android 13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Mobile Safari/537.36";
const MAX_HTML = 2_000_000;
const MAX_FILE = 10 * 1024 * 1024;

type Loose = { from: (t: string) => any; rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: any; error: any }>; storage: any }; // eslint-disable-line @typescript-eslint/no-explicit-any

function safeUrl(raw: string): URL {
  const u = new URL(raw);
  const h = u.hostname.toLowerCase();
  if (u.protocol !== "https:") throw new Error("الرابط يجب أن يبدأ بـ https://");
  if (h === "localhost" || h.endsWith(".local") || h.endsWith(".internal") || !h.includes(".") || /^[\d.]+$/.test(h) || h.includes(":") || h.startsWith("[")) throw new Error("رابط غير مسموح");
  return u;
}

async function guard(client: unknown, userId: string) {
  if (APP_MODE !== "admin") throw new Error("forbidden");
  const c = client as Loose;
  const role = await c.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (role.error || !role.data) throw new Error("forbidden");
}

async function getBytes(url: URL, max: number, timeoutMs: number): Promise<{ bytes: Uint8Array; type: string; finalUrl: URL }> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "*/*", "Accept-Language": "ar,en;q=0.8" }, redirect: "follow", signal: ctl.signal });
    if (!r.ok) throw new Error(`رفض الموقع الطلب (${r.status})`);
    const finalUrl = safeUrl(r.url || url.href);
    const len = Number(r.headers.get("content-length") ?? 0);
    if (len > max) throw new Error("الملف أكبر من 10 ميغابايت");
    const reader = r.body?.getReader();
    if (!reader) throw new Error("لا محتوى");
    const chunks: Uint8Array[] = []; let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > max) { ctl.abort(); throw new Error("الملف أكبر من الحد المسموح"); }
      chunks.push(value);
    }
    const bytes = new Uint8Array(total); let o = 0;
    for (const c of chunks) { bytes.set(c, o); o += c.length; }
    return { bytes, type: (r.headers.get("content-type") ?? "").toLowerCase(), finalUrl };
  } catch (e) {
    if ((e as Error).name === "AbortError") throw new Error("انتهت مهلة الاتصال بالموقع");
    throw e;
  } finally { clearTimeout(t); }
}

export const scanUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url().max(600) }))
  .handler(async ({ data, context }) => {
    await guard(context.supabase, context.userId);
    const u = safeUrl(data.url);
    const { bytes, finalUrl } = await getBytes(u, MAX_HTML, 15000);
    const html = new TextDecoder("utf-8").decode(bytes);
    const files = new Set<string>(); const posts = new Set<string>();
    for (const m of html.matchAll(/(?:href|src|data-src|data-url)\s*=\s*["']([^"'#]+)["']/gi)) {
      let l: URL; try { l = new URL(m[1].replace(/&amp;/g, "&"), finalUrl); } catch { continue; }
      if (l.protocol !== "https:" && l.protocol !== "http:") continue;
      if (/\.pdf$/i.test(l.pathname)) { l.protocol = "https:"; files.add(l.href); continue; }
      if (l.hostname === finalUrl.hostname && l.pathname.length > 1 && !/\.(jpe?g|png|gif|webp|css|js|svg|ico|xml|zip|rar|docx?)$/i.test(l.pathname)
        && !/\/(tag|category|page|feed|wp-content|wp-json|wp-admin|author|search)\b/i.test(l.pathname) && l.href !== finalUrl.href) posts.add(l.origin + l.pathname + l.search);
    }
    return { files: [...files].slice(0, 200), posts: [...posts].slice(0, 80) };
  });

export const importFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ url: z.string().url().max(800), subject: z.string().min(2).max(30), category: z.enum(["fr1", "ex1", "fr2", "ex2", "fr3", "ex3", "lesson", "homework"]), prefix: z.string().max(80).optional() }))
  .handler(async ({ data, context }) => {
    await guard(context.supabase, context.userId);
    const c = context.supabase as unknown as Loose;
    const u = safeUrl(data.url);
    const rawName = decodeURIComponent(u.pathname.split("/").pop() ?? "file.pdf");
    const year = /(20\d\d)\s*[-_/]\s*(20\d\d)/.exec(decodeURIComponent(u.pathname));
    const sol = /corr|crj|correg|solution|حل|تصحيح/i.test(decodeURIComponent(u.pathname));
    const base = rawName.replace(/\.pdf$/i, "").replace(/[_\-+]+/g, " ").replace(/\s+/g, " ").trim();
    const pre = data.prefix?.trim();
    const title = (pre ? `${pre}${year ? ` ${year[1]}-${year[2]}` : ""} - ${sol ? "التصحيح" : "الموضوع"}` : base).slice(0, 300);
    if (title.length < 2) throw new Error("اسم ملف غير صالح");
    const storedName = (year ? `${year[1]}-${year[2]}-` : "") + (sol ? "corr-" : "") + rawName;
    const dup = await c.from("subject_files").select("id").eq("subject_code", data.subject).eq("file_name", storedName.slice(0, 255)).limit(1);
    if (dup.data?.length) return { status: "duplicate" as const };
    const { bytes, type } = await getBytes(u, MAX_FILE, 40000);
    const isPdf = bytes.length > 4 && bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46;
    if (!isPdf && !type.includes("pdf")) throw new Error("ليس ملف PDF");
    const safe = rawName.replace(/[^\w.\-]+/g, "_").slice(-70) || "file.pdf";
    const path = `official/${data.subject}/${Date.now()}-${safe}`;
    const up = await c.storage.from("subject-files").upload(path, bytes, { contentType: "application/pdf", upsert: false });
    if (up.error) throw new Error("تعذر حفظ الملف");
    const ins = await c.from("subject_files").insert({
      subject_code: data.subject, category: data.category, title, description: `المصدر: ${u.hostname}`, file_path: path,
      file_name: storedName.slice(0, 255), file_type: "application/pdf", file_size: bytes.length, origin: "admin", status: "published", uploader_id: context.userId,
    });
    if (ins.error) { await c.storage.from("subject-files").remove([path]); throw new Error("تعذر تسجيل الملف"); }
    return { status: "ok" as const };
  });
