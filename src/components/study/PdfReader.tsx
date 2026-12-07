/* eslint-disable @typescript-eslint/no-explicit-any */
import { useEffect, useRef, useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { signedUrl } from "@/lib/signed-url";

const VER = "3.11.174";
const BASE = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${VER}`;
let loader: Promise<any> | null = null;
function loadPdfJs(): Promise<any> {
  const w = window as any;
  if (w.pdfjsLib) return Promise.resolve(w.pdfjsLib);
  loader ??= new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = `${BASE}/pdf.min.js`;
    s.onload = () => { w.pdfjsLib.GlobalWorkerOptions.workerSrc = `${BASE}/pdf.worker.min.js`; res(w.pdfjsLib); };
    s.onerror = () => { loader = null; rej(new Error("pdfjs")); };
    document.head.appendChild(s);
  });
  return loader;
}

const MAX_PAGES = 80;

/** Reads a PDF from private storage and draws its pages in the page, without downloading it. */
export function PdfReader({ path, bucket = "subject-files", tall = false }: { path: string; bucket?: string; tall?: boolean }) {
  const host = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<"loading" | "ready" | "error">("loading");
  const [progress, setProgress] = useState("");
  const [full, setFull] = useState(false);

  useEffect(() => {
    let dead = false;
    const el = host.current;
    (async () => {
      try {
        const [lib, url] = await Promise.all([loadPdfJs(), signedUrl(path, undefined, bucket)]);
        const buf = await (await fetch(url)).arrayBuffer();
        const doc = await lib.getDocument({ data: buf }).promise;
        const total = Math.min(doc.numPages, MAX_PAGES);
        for (let i = 1; i <= total && !dead && el; i++) {
          setProgress(`${i}/${total}`);
          const page = await doc.getPage(i);
          const base = page.getViewport({ scale: 1 });
          const width = Math.max(el.clientWidth, 280);
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          const vp = page.getViewport({ scale: (width / base.width) * dpr });
          const canvas = document.createElement("canvas");
          canvas.width = vp.width;
          canvas.height = vp.height;
          canvas.style.cssText = "width:100%;height:auto;background:#fff;border-radius:6px;margin-bottom:12px;display:block";
          await page.render({ canvasContext: canvas.getContext("2d"), viewport: vp }).promise;
          if (dead) return;
          el.appendChild(canvas);
          if (i === 1) setState("ready");
        }
        if (!dead) { setState("ready"); setProgress(doc.numPages > MAX_PAGES ? `أول ${MAX_PAGES} صفحة` : ""); }
      } catch {
        if (!dead) setState("error");
      }
    })();
    return () => { dead = true; el?.replaceChildren(); };
  }, [path, bucket]);

  return (
    <div className={full ? "fixed inset-0 z-50 flex flex-col bg-background" : "relative rounded-xl border bg-muted/30"}>
      <div className="flex items-center justify-between gap-2 border-b px-3 py-2 text-xs text-muted-foreground">
        <span>{state === "loading" ? "جار تحميل الملف..." : progress || "قراءة داخل الموقع"}</span>
        <Button type="button" size="sm" variant="ghost" onClick={() => setFull((v) => !v)}>
          {full ? <><Minimize2 className="size-4" />إغلاق</> : <><Maximize2 className="size-4" />ملء الشاشة</>}
        </Button>
      </div>
      <div className={full ? "flex-1 overflow-auto p-3" : tall ? "h-full overflow-auto p-3" : "max-h-[75vh] overflow-auto p-3"}>
        {state === "error" && <p role="alert" className="py-10 text-center text-destructive">تعذر عرض الملف هنا. استعمل زر التحميل.</p>}
        <div ref={host} />
      </div>
    </div>
  );
}
