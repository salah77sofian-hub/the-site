export const CHAT_THEMES = [
  { id: "default", name: "افتراضي", css: "transparent" },
  { id: "ocean", name: "أمواج", css: "linear-gradient(160deg, rgba(14,116,144,.35), rgba(30,64,175,.25))" },
  { id: "sunset", name: "غروب", css: "linear-gradient(160deg, rgba(234,88,12,.28), rgba(190,24,93,.25))" },
  { id: "forest", name: "غابة", css: "linear-gradient(160deg, rgba(21,128,61,.3), rgba(6,78,59,.3))" },
  { id: "night", name: "ليل نجمي", css: "radial-gradient(circle at 20% 20%, rgba(255,255,255,.12) 0 1px, transparent 2px) 0 0/46px 46px, linear-gradient(160deg, rgba(30,27,75,.7), rgba(15,23,42,.7))" },
  { id: "paper", name: "ورق", css: "linear-gradient(160deg, rgba(250,245,230,.12), rgba(250,245,230,.04))" },
] as const;
const KEY = "1s5-chat-theme";
export const getChatTheme = (): string => { try { return localStorage.getItem(KEY) ?? "default"; } catch { return "default"; } };
export const setChatTheme = (id: string) => { try { localStorage.setItem(KEY, id); } catch { /* storage unavailable */ } };
export const chatBackground = (id: string) => (CHAT_THEMES.find((t) => t.id === id) ?? CHAT_THEMES[0]).css;
