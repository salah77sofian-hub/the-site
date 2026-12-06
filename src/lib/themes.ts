export type ThemeDef = { id: string; name: string; swatch: string; hue: number; p: [number, number, number]; light?: boolean };

/** Ten site themes. hue tints the surfaces, p is the primary colour as oklch lightness, chroma and hue. */
export const THEMES: ThemeDef[] = [
  { id: "midnight", name: "منتصف الليل", swatch: "#38bdf8", hue: 260, p: [0.8, 0.12, 200] },
  { id: "ocean", name: "المحيط", swatch: "#3b82f6", hue: 240, p: [0.72, 0.15, 245] },
  { id: "forest", name: "الغابة", swatch: "#34d399", hue: 160, p: [0.78, 0.15, 160] },
  { id: "sunset", name: "الغروب", swatch: "#fb923c", hue: 45, p: [0.78, 0.15, 55] },
  { id: "rose", name: "الورد", swatch: "#f472b6", hue: 350, p: [0.75, 0.16, 350] },
  { id: "violet", name: "البنفسج", swatch: "#a78bfa", hue: 295, p: [0.74, 0.15, 295] },
  { id: "gold", name: "الذهب", swatch: "#fbbf24", hue: 85, p: [0.84, 0.15, 85] },
  { id: "mint", name: "النعناع", swatch: "#2dd4bf", hue: 185, p: [0.8, 0.12, 180] },
  { id: "crimson", name: "القرمزي", swatch: "#f87171", hue: 20, p: [0.7, 0.18, 25] },
  { id: "paper", name: "الورق (فاتح)", swatch: "#e2e8f0", hue: 250, p: [0.52, 0.17, 255], light: true },
];

const KEY = "1s5-theme";
export const getStoredTheme = (): string => {
  try { return localStorage.getItem(KEY) ?? "midnight"; } catch { return "midnight"; }
};

export function applyTheme(id: string, persist = true) {
  const t = THEMES.find((x) => x.id === id) ?? THEMES[0];
  const root = document.documentElement;
  const [pl, pc, ph] = t.p;
  const h = t.hue;
  const v: Record<string, string> = t.light
    ? {
        "--background": `oklch(0.97 0.012 ${h})`, "--foreground": `oklch(0.22 0.04 ${h})`, "--surface": `oklch(0.95 0.015 ${h})`,
        "--card": `oklch(1 0.005 ${h})`, "--card-foreground": `oklch(0.22 0.04 ${h})`, "--popover": `oklch(1 0.005 ${h})`, "--popover-foreground": `oklch(0.22 0.04 ${h})`,
        "--secondary": `oklch(0.93 0.02 ${h})`, "--secondary-foreground": `oklch(0.25 0.04 ${h})`, "--muted": `oklch(0.94 0.015 ${h})`, "--muted-foreground": `oklch(0.45 0.04 ${h})`,
        "--accent": `oklch(0.92 0.03 ${h})`, "--accent-foreground": `oklch(0.25 0.05 ${h})`, "--border": `oklch(0.85 0.02 ${h})`, "--input": `oklch(0.85 0.02 ${h})`,
        "--primary-foreground": "oklch(0.99 0 0)", "--sidebar": `oklch(0.96 0.012 ${h})`, "--sidebar-foreground": `oklch(0.25 0.04 ${h})`,
      }
    : {
        "--background": `oklch(0.17 0.035 ${h})`, "--foreground": `oklch(0.95 0.01 ${h})`, "--surface": `oklch(0.2 0.04 ${h})`,
        "--card": `oklch(0.215 0.04 ${h})`, "--card-foreground": `oklch(0.95 0.01 ${h})`, "--popover": `oklch(0.22 0.04 ${h})`, "--popover-foreground": `oklch(0.95 0.01 ${h})`,
        "--secondary": `oklch(0.27 0.045 ${h})`, "--secondary-foreground": `oklch(0.93 0.01 ${h})`, "--muted": `oklch(0.25 0.04 ${h})`, "--muted-foreground": `oklch(0.72 0.03 ${h})`,
        "--accent": `oklch(0.28 0.05 ${h})`, "--accent-foreground": `oklch(0.92 0.04 ${ph})`, "--border": `oklch(0.32 0.04 ${h} / 70%)`, "--input": `oklch(0.34 0.04 ${h})`,
        "--primary-foreground": `oklch(0.18 0.04 ${h})`, "--sidebar": `oklch(0.19 0.038 ${h})`, "--sidebar-foreground": `oklch(0.9 0.015 ${h})`,
      };
  v["--primary"] = `oklch(${pl} ${pc} ${ph})`;
  v["--ring"] = v["--primary"];
  v["--electric"] = `oklch(${t.light ? 0.5 : 0.64} 0.17 ${(ph + 55) % 360})`;
  v["--sidebar-primary"] = v["--primary"];
  v["--gradient-hero"] = `radial-gradient(1200px 500px at 50% -10%, oklch(${pl} ${pc} ${ph} / ${t.light ? 14 : 16}%), transparent 60%), radial-gradient(800px 400px at 90% 10%, oklch(0.64 0.17 ${(ph + 55) % 360} / 12%), transparent 60%)`;
  v["--gradient-brand"] = `linear-gradient(135deg, oklch(${pl} ${pc} ${ph}), oklch(0.64 0.17 ${(ph + 55) % 360}))`;
  for (const [k, val] of Object.entries(v)) root.style.setProperty(k, val);
  root.classList.toggle("dark", !t.light);
  root.style.colorScheme = t.light ? "light" : "dark";
  if (persist) { try { localStorage.setItem(KEY, t.id); } catch { /* storage unavailable */ } }
}
