import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { isPublishedResource } from "./resource-policy";
export const getStudyData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const c = context.supabase;
    const approved = await c.rpc("is_approved", { _user_id: context.userId });
    if (approved.error || !approved.data) throw new Error("forbidden");
    const [groups, messages, homework, subjects, resources, conversation, settings] =
      await Promise.all([
        c.from("study_groups").select("*").order("created_at"),
        c.from("group_messages").select("*").order("created_at", { ascending: false }).limit(1000),
        c.from("homework").select("*").order("due_at"),
        c.from("subjects").select("*").eq("active", true).order("code"),
        c.from("resources").select("*").eq("verification_status", "published"),
        c
          .from("study_conversations")
          .select("messages")
          .eq("user_id", context.userId)
          .maybeSingle(),
        c
          .from("site_settings")
          .select("ai_enabled,ai_pause_reason,upload_max_mb")
          .eq("id", 1)
          .single(),
      ]);
    for (const r of [groups, messages, homework, subjects, resources, conversation, settings])
      if (r.error) throw new Error("data unavailable");
    return {
      groups: groups.data ?? [],
      messages: messages.data ?? [],
      homework: homework.data ?? [],
      subjects: subjects.data ?? [],
      resources: (resources.data ?? []).filter(isPublishedResource),
      conversation: conversation.data?.messages ?? [],
      settings: settings.data,
    };
  });
const groupSchema = z.object({
  action: z.enum(["create", "join", "message", "rotate", "leave"]),
  name: z.string().trim().max(80).default(""),
  group: z.string().uuid().optional(),
  code: z.string().uuid().optional(),
  body: z.string().trim().max(4000).default(""),
});
export const groupAction = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(groupSchema)
  .handler(async ({ data, context }) => {
    const r = await context.supabase.rpc("manage_study_group", {
      _action: data.action,
      _name: data.name,
      ...(data.group ? { _group: data.group } : {}),
      ...(data.code ? { _code: data.code } : {}),
      _body: data.body,
    });
    if (r.error) throw new Error(r.error.message);
    return r.data;
  });
const homeworkSchema = z.object({
  title: z.string().trim().min(2).max(300),
  instructions: z.string().trim().min(2).max(10000),
  subjectId: z.string().uuid(),
  due: z.string().datetime(),
});
export const addHomework = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(homeworkSchema)
  .handler(async ({ data, context }) => {
    const r = await context.supabase.from("homework").insert({
      teacher_id: context.userId,
      subject_id: data.subjectId,
      title: data.title,
      instructions: data.instructions,
      due_at: data.due,
    });
    if (r.error) throw new Error(r.error.message);
    return { ok: true };
  });
