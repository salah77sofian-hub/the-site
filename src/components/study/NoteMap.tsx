import { useMemo, useRef, useState } from "react";
import { Download, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";

type Branch = { label: string; detail: string };

const COLORS = ["#38bdf8", "#34d399", "#a78bfa", "#fbbf24", "#f472b6", "#fb923c", "#2dd4bf", "#818cf8"];
const SKIP = /^\*\*(تنبيه|Avertissement|Notice)/;

const clean = (s: string) => s.replace(/\*\*/g, "").replace(/`/g, "").replace(/\s+/g, " ").trim();
const cut = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1).trimEnd() + "…" : s);

/** Builds map branches from the list items of a markdown note. */
export function parseBranches(body: string): Branch[] {
  const out: Branch[] = [];
  for (const raw of body.split("\n")) {
    const l = raw.trim();
    if (!l || SKIP.test(l)) continue;
    const m = l.match(/^(?:[-*]|\d+\.)\s+(.*)$/);
    if (!m) continue;
    const t = m[1];
    const b = t.match(/^\*\*(.+?)\*\*\s*[:：]?\s*(.*)$/);
    if (b) {
      out.push({ label: clean(b[1]).replace(/[:：]$/, ""), detail: clean(b[2]) });
      continue;
    }
    const c = clean(t);
    const i = c.search(/[:：]/);
    if (i > 1 && i < 40) out.push({ label: c.slice(0, i), detail: c.slice(i + 1).trim() });
    else {
      const words = c.split(" ");
      out.push({ label: words.slice(0, 4).join(" "), detail: words.slice(4).join(" ") });
    }
  }
  if (out.length === 0) {
    const sentences = clean(body.replace(SKIP, "")).split(/(?<=[.!؟?])\s+/).filter((s) => s.length > 3);
    for (const s of sentences.slice(0, 8)) {
      const w = s.split(" ");
      out.push({ label: w.slice(0, 4).join(" "), detail: w.slice(4).join(" ") });
    }
  }
  return out.slice(0, 8);
}

function wrap(text: string, width: number, maxLines: number): string[] {
  const lines: string[] = [];
  let cur = "";
  for (const w of text.split(" ")) {
    if ((cur + " " + w).trim().length > width && cur) {
      lines.push(cur);
      cur = w;
    } else cur = (cur + " " + w).trim();
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = cut(kept[maxLines - 1] + " " + lines.slice(maxLines).join(" "), width);
    return kept;
  }
  return lines;
}

const W = 900;
const NODE_W = 270;
const NODE_H = 74;
const GAP = 16;

export function NoteMap({ title, body }: { title: string; body: string }) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [busy, setBusy] = useState(false);
  const branches = useMemo(() => parseBranches(body), [body]);
  if (branches.length < 2) return null;

  const right = Math.ceil(branches.length / 2);
  const rows = Math.max(right, branches.length - right);
  const H = Math.max(280, rows * (NODE_H + GAP) + GAP + 36);
  const cx = W / 2;
  const cy = (H - 24) / 2;
  const titleLines = wrap(title, 20, 3);

  const nodes = branches.map((b, i) => {
    const onRight = i < right;
    const idx = onRight ? i : i - right;
    const count = onRight ? right : branches.length - right;
    const span = rows * (NODE_H + GAP) - GAP;
    const colH = count * (NODE_H + GAP) - GAP;
    const y = 12 + (span - colH) / 2 + idx * (NODE_H + GAP);
    const x = onRight ? W - NODE_W - 14 : 14;
    return { b, x, y, color: COLORS[i % COLORS.length], onRight };
  });

  const toPng = async (): Promise<Blob> => {
    const svg = svgRef.current!;
    const xml = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
    try {
      const img = new Image();
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error("render"));
        img.src = url;
      });
      const canvas = document.createElement("canvas");
      canvas.width = W * 2;
      canvas.height = H * 2;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      return await new Promise<Blob>((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("png"))), "image/png"));
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const fileName = `1S5-${title.replace(/[^\p{L}\p{N}]+/gu, "-").slice(0, 40) || "map"}.png`;
  const download = async () => {
    setBusy(true);
    try {
      const blob = await toPng();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = fileName;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    } catch {
      toast.error("تعذر إنشاء الصورة");
    } finally {
      setBusy(false);
    }
  };
  const share = async () => {
    setBusy(true);
    try {
      const blob = await toPng();
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
      else await download();
    } catch (e) {
      if ((e as Error).name !== "AbortError") toast.error("تعذرت المشاركة");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-4 space-y-2">
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        viewBox={`0 0 ${W} ${H}`}
        className="w-full rounded-xl border"
        role="img"
        aria-label={title}
        direction="rtl"
      >
        <rect width={W} height={H} rx="18" fill="#0b1220" />
        {nodes.map((n, i) => {
          const ex = n.onRight ? n.x : n.x + NODE_W;
          const ey = n.y + NODE_H / 2;
          const sx = n.onRight ? cx + 120 : cx - 120;
          const mx = (sx + ex) / 2;
          return <path key={`p${i}`} d={`M${sx},${cy} C${mx},${cy} ${mx},${ey} ${ex},${ey}`} stroke={n.color} strokeWidth="2.5" fill="none" opacity="0.8" />;
        })}
        <ellipse cx={cx} cy={cy} rx="124" ry="62" fill="#0ea5e9" fillOpacity="0.2" stroke="#38bdf8" strokeWidth="3" />
        {titleLines.map((ln, i) => (
          <text key={`t${i}`} x={cx} y={cy + (i - (titleLines.length - 1) / 2) * 24 + 6} textAnchor="middle" fill="#fff" fontSize="19" fontWeight="700" fontFamily="Rubik, Tahoma, Arial, sans-serif">
            {ln}
          </text>
        ))}
        {nodes.map((n, i) => {
          const l = wrap(n.b.label, 26, 2);
          const d = wrap(cut(n.b.detail, 70), 34, 2);
          const lines = [...l.map((t) => ({ t, big: true })), ...(l.length === 1 ? d.map((t) => ({ t, big: false })) : d.slice(0, 1).map((t) => ({ t, big: false })))].slice(0, 3);
          const lh = 19;
          const y0 = n.y + NODE_H / 2 - ((lines.length - 1) * lh) / 2 + 5;
          return (
            <g key={`n${i}`}>
              <rect x={n.x} y={n.y} width={NODE_W} height={NODE_H} rx="14" fill={n.color} fillOpacity="0.16" stroke={n.color} strokeWidth="2" />
              {lines.map((ln, j) => (
                <text key={j} x={n.x + NODE_W / 2} y={y0 + j * lh} textAnchor="middle" fill={ln.big ? "#fff" : "#cbd5e1"} fontSize={ln.big ? 15 : 12.5} fontWeight={ln.big ? 700 : 400} fontFamily="Rubik, Tahoma, Arial, sans-serif">
                  {ln.t}
                </text>
              ))}
            </g>
          );
        })}
        <text x={W - 14} y={H - 10} textAnchor="end" fill="#64748b" fontSize="12" fontFamily="Arial, sans-serif">1S5 HUB</text>
      </svg>
      <div className="flex flex-wrap gap-2">
        <Button type="button" size="sm" variant="outline" onClick={download} disabled={busy}><Download className="size-4" />تحميل المخطط</Button>
        <Button type="button" size="sm" variant="outline" onClick={share} disabled={busy}><Share2 className="size-4" />مشاركة</Button>
      </div>
    </div>
  );
}
