import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import type { SupabaseClient } from "@supabase/supabase-js";
import { APP_MODE } from "@/lib/app-mode";

// Untyped helpers for objects added after the generated types were produced.
type Loose = { from: (t: string) => any; rpc: (f: string, a?: Record<string, unknown>) => Promise<{ data: any; error: any }> }; // eslint-disable-line @typescript-eslint/no-explicit-any
const loose = (c: SupabaseClient<Database>) => c as unknown as Loose;

async function authorize(client: SupabaseClient<Database>, userId: string) {
  if (APP_MODE !== "admin") throw new Error("forbidden");
  const [role, profile] = await Promise.all([
    client.rpc("has_role", { _user_id: userId, _role: "admin" }),
    client.from("profiles").select("status").eq("id", userId).single(),
  ]);
  if (role.error || profile.error || !role.data || profile.data.status !== "approved") throw new Error("forbidden");
}

export const getAdminData = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const c = context.supabase;
    await authorize(c, context.userId);
    const l = loose(c);
    const [overview, requests, profiles, roles, privateDetails, settings, subjects, resources, audit, deletions, reports, notes] = await Promise.all([
      c.rpc("admin_overview"),
      c.from("registration_requests").select("*").order("created_at", { ascending: false }),
      c.from("profiles").select("*").order("created_at", { ascending: false }),
      c.from("user_roles").select("user_id,role"),
      c.from("private_details").select("user_id,date_of_birth"),
      c.from("site_settings").select("*").eq("id", 1).single(),
      c.from("subjects").select("*").order("code"),
      c.from("resources").select("*").order("created_at", { ascending: false }),
      c.from("audit_log").select("*").order("created_at", { ascending: false }).limit(500),
      c.from("deletion_requests").select("*").eq("status", "open").order("created_at"),
      l.from("reports").select("*").order("created_at", { ascending: false }).limit(200),
      l.from("study_notes").select("id,subject_code,unit_ar,title_ar,kind,origin,reviewed,published,created_at").order("subject_code").order("sort_order"),
    ]);
    for (const r of [overview, requests, profiles, roles, privateDetails, settings, subjects, resources, audit, deletions, reports, notes]) {
      if (r.error) throw new Error("admin data unavailable");
    }
    const ids = (reports.data ?? []).map((r: { target_id: string }) => r.target_id);
    const msgs = ids.length ? await l.from("group_messages").select("id,author_name,body,hidden").in("id", ids) : { data: [], error: null };
    if (msgs.error) throw new Error("admin data unavailable");
    return { reports: reports.data ?? [], messages: msgs.data ?? [], notes: notes.data ?? [], overview: overview.data, requests: requests.data ?? [], profiles: profiles.data ?? [], roles: roles.data ?? [], privateDetails: privateDetails.data ?? [], settings: settings.data, subjects: subjects.data ?? [], resources: resources.data ?? [], audit: audit.data ?? [], deletions: deletions.data ?? [] };
  });

const uuid = z.string().uuid();
const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("decision"), id: uuid, decision: z.enum(["approved", "rejected"]), note: z.string().trim().max(1000) }),
  z.object({ action: z.literal("userStatus"), id: uuid, status: z.enum(["approved", "suspended"]) }),
  z.object({ action: z.literal("settings"), year: z.string().regex(/^\d{4}-\d{4}$/), className: z.string().trim().min(1).max(20), locales: z.array(z.enum(["ar", "en", "fr"])).min(1).refine(v => v.includes("ar")), registration: z.boolean(), moderation: z.boolean(), retention: z.number().int().min(1).max(3650) }),
  z.object({ action: z.literal("subject"), code: z.string().trim().min(1).max(30), ar: z.string().trim().min(1).max(150), en: z.string().trim().min(1).max(150), fr: z.string().trim().min(1).max(150), level: z.string().trim().min(1).max(10) }),
  z.object({ action: z.literal("toggleSubject"), id: uuid }),
  z.object({ action: z.literal("resource"), title: z.string().trim().min(2).max(300), subjectId: uuid, level: z.string().trim().min(1).max(10), className: z.string().trim().max(20), year: z.string().regex(/^\d{4}-\d{4}$/), language: z.enum(["ar", "en", "fr"]), institution: z.string().trim().min(1).max(200), url: z.string().url().refine(v => v.startsWith("https://")), retrieval: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), license: z.string().trim().min(1).max(200) }),
  z.object({ action: z.literal("resourceStatus"), id: uuid, status: z.enum(["discovered", "imported", "needs_review", "verified", "published", "outdated", "unavailable"]) }),
  z.object({ action: z.literal("purge") }),
  z.object({ action: z.literal("studySettings"), title: z.string().trim().min(1).max(80), enabled: z.boolean(), max: z.number().int().min(1).max(10) }),
  z.object({ action: z.literal("deletion"), id: uuid }),
  z.object({ action: z.literal("setRole"), id: uuid, role: z.enum(["teacher", "admin", "student"]), grant: z.boolean() }),
  z.object({ action: z.literal("deleteUser"), id: uuid }),
  z.object({ action: z.literal("moderation"), id: uuid, status: z.enum(["pending", "approved", "rejected", "correction_requested", "hidden", "removed"]) }),
  z.object({ action: z.literal("resolveReport"), id: uuid, resolution: z.enum(["dismiss", "hide"]) }),
  z.object({ action: z.literal("noteFlags"), id: uuid, published: z.boolean(), reviewed: z.boolean() }),
  z.object({ action: z.literal("noteDelete"), id: uuid }),
  z.object({ action: z.literal("noteAdd"), subject: z.string().trim().min(2).max(30), unit: z.string().trim().min(1).max(200), title: z.string().trim().min(2).max(300), kind: z.enum(["summary", "definitions", "lesson", "method"]), body: z.string().trim().min(1).max(20000) }),
]);
export type AdminAction = z.infer<typeof actionSchema>;

export const mutateAdmin = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: AdminAction) => actionSchema.parse(input))
  .handler(async ({ context, data }) => {
    const c = context.supabase;
    await authorize(c, context.userId);
    let result;
    switch (data.action) {
      case "decision": result = await c.rpc("admin_decide_request", { _request_id: data.id, _decision: data.decision, _note: data.note }); break;
      case "userStatus": result = await c.rpc("admin_set_user_status", { _user_id: data.id, _status: data.status }); break;
      case "settings": result = await c.rpc("admin_update_settings", { _academic_year: data.year, _default_class: data.className, _enabled_locales: data.locales, _registration_open: data.registration, _moderation_required: data.moderation, _retention_days: data.retention }); break;
      case "subject": result = await c.rpc("admin_add_subject", { _code: data.code, _ar: data.ar, _en: data.en, _fr: data.fr, _level: data.level }); break;
      case "toggleSubject": result = await c.rpc("admin_toggle_subject", { _id: data.id }); break;
      case "resource": result = await c.rpc("admin_add_resource", { _title: data.title, _subject_id: data.subjectId, _level: data.level, _class: data.className, _year: data.year, _lang: data.language, _institution: data.institution, _url: data.url, _retrieval: data.retrieval, _license: data.license }); break;
      case "resourceStatus": {
        const resource = await c.from("resources").select("source_url,license_status").eq("id", data.id).single();
        if (resource.error || !resource.data) throw new Error("not found");
        if (["verified", "published"].includes(data.status) && (!resource.data.source_url || resource.data.license_status === "unknown")) throw new Error("source and license required");
        result = await c.rpc("admin_set_resource_status", { _id: data.id, _status: data.status }); break;
      }
      case "purge": result = await c.rpc("admin_purge_rejected"); break;
      case "studySettings": result = await c.rpc("admin_study_settings", { _title: data.title, _enabled: data.enabled, _max: data.max }); break;
      case "setRole": result = await loose(c).rpc("admin_set_role", { _user_id: data.id, _role: data.role, _grant: data.grant }); break;
      case "deleteUser": result = await loose(c).rpc("admin_delete_user", { _user_id: data.id }); break;
      case "moderation": result = await loose(c).rpc("admin_set_moderation", { _id: data.id, _status: data.status }); break;
      case "resolveReport": result = await loose(c).rpc("admin_resolve_report", { _id: data.id, _action: data.resolution }); break;
      case "noteFlags": result = await loose(c).rpc("admin_set_note_flags", { _id: data.id, _published: data.published, _reviewed: data.reviewed }); break;
      case "noteDelete": result = await loose(c).rpc("admin_delete_note", { _id: data.id }); break;
      case "noteAdd": result = await loose(c).rpc("submit_note", { _subject: data.subject, _unit: data.unit, _title: data.title, _kind: data.kind, _body: data.body }); break;
      case "deletion": result = await c.rpc("admin_handle_deletion", { _id: data.id }); break;
    }
    if (result.error) throw new Error("action failed");
    return { ok: true };
  });