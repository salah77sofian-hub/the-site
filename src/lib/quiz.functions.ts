import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const quizItem = z.object({
  q: z.string().min(3).max(500),
  options: z.array(z.string().min(1).max(300)).length(4),
  answer: z.number().int().min(0).max(3),
  explanation: z.string().max(800).default(""),
});
export type QuizItem = z.infer<typeof quizItem>;

function extractJson(text: string): unknown {
  const cleaned = text.replace(/<think>[\s\S]*?<\/think>/g, "");
  const a = cleaned.indexOf("[");
  const b = cleaned.lastIndexOf("]");
  if (a < 0 || b <= a) throw new Error("no json");
  return JSON.parse(cleaned.slice(a, b + 1));
}

export const generateQuiz = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ subject: z.string().min(2).max(30), count: z.number().int().min(3).max(8).default(5) }))
  .handler(async ({ data, context }): Promise<QuizItem[]> => {
    const c = context.supabase;
    const approved = await c.rpc("is_approved", { _user_id: context.userId });
    if (approved.error || !approved.data) throw new Error("forbidden");
    const notes = await (c as unknown as {
      from: (t: string) => { select: (s: string) => { eq: (k: string, v: string) => { eq: (k: string, v: boolean) => { limit: (n: number) => Promise<{ data: { title_ar: string; body_md: string }[] | null; error: unknown }> } } } };
    }).from("study_notes").select("title_ar,body_md").eq("subject_code", data.subject.toUpperCase()).eq("published", true).limit(12);
    if (notes.error || !notes.data?.length) throw new Error("لا توجد ملخصات لهذه المادة بعد.");
    const source = notes.data.map((n) => `## ${n.title_ar}\n${n.body_md.replace(/\*\*(تنبيه|Avertissement|Notice)[^\n]*\n?/g, "")}`).join("\n\n").slice(0, 9000);

    const reserved = await c.rpc("reserve_ai_request");
    if (reserved.error) throw new Error(reserved.error.message);

    const key = process.env["AI_API_KEY"] ?? process.env["LOVABLE_API_KEY"];
    if (!key) throw new Error("المساعد غير مهيأ.");
    const generic = Boolean(process.env["AI_API_KEY"]);
    const { createOpenAI } = await import("@ai-sdk/openai");
    const { generateText } = await import("ai");
    const provider = createOpenAI({
      baseURL: (generic ? (process.env["AI_BASE_URL"] ?? "https://api.openai.com/v1") : "https://ai.gateway.lovable.dev/v1").replace(/\/+$/, ""),
      apiKey: key,
    });
    const model = provider.chat(generic ? (process.env["AI_MODEL"] ?? "gpt-4o-mini") : "openai/gpt-6.1-sol");
    const prompt = `أنت أستاذ لتلاميذ السنة الأولى ثانوي في الجزائر. اعتمد فقط على الملخصات التالية لكتابة ${data.count} أسئلة اختيار من متعدد بنفس لغة الملخصات. لكل سؤال أربعة خيارات وإجابة صحيحة واحدة فقط وشرح قصير. أخرج مصفوفة JSON فقط دون أي نص آخر، بالشكل:\n[{"q":"...","options":["..","..","..",".."],"answer":0,"explanation":".."}]\nحيث answer فهرس الجواب الصحيح (0 إلى 3). لا تضع أسئلة لا يدعمها النص.\n\nالملخصات:\n${source}`;
    const out = await generateText({ model, prompt, maxOutputTokens: 3000 });
    const parsed = z.array(quizItem).min(1).safeParse(extractJson(out.text));
    if (!parsed.success) throw new Error("تعذر توليد الأسئلة، حاول مرة أخرى.");
    return parsed.data.slice(0, data.count);
  });
