import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { registrationSchema } from "./schemas";

type Result = { ok: true; reference: string } | { ok: false; error: string };

const MAX_ATTEMPTS_PER_HOUR = 5;

async function sha256(text: string) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

function makeReference() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  const code = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
  return `1S5-${code.slice(0, 4)}-${code.slice(4)}`;
}

export const submitRegistration = createServerFn({ method: "POST" })
  .inputValidator((data: unknown) => data)
  .handler(async ({ data }): Promise<Result> => {
    const raw = (data ?? {}) as Record<string, unknown>;
    // Honeypot: silently pretend success-like failure for bots
    if (typeof raw["website"] === "string" && raw["website"].length > 0) return { ok: false, error: "common.error" };

    const parsed = registrationSchema.safeParse(raw);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "common.error" };
    const input = parsed.data;

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: settings } = await supabaseAdmin.from("site_settings").select("registration_open").eq("id", 1).single();
    if (!settings?.registration_open) return { ok: false, error: "err.closed" };

    // Rate limit by hashed IP
    const ip =
      getRequestHeader("cf-connecting-ip") ?? getRequestHeader("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    const ipHash = await sha256(`1s5hub:${ip}`);
    const since = new Date(Date.now() - 3600_000).toISOString();
    const { count } = await supabaseAdmin
      .from("registration_attempts")
      .select("id", { count: "exact", head: true })
      .eq("ip_hash", ipHash)
      .gte("created_at", since);
    if ((count ?? 0) >= MAX_ATTEMPTS_PER_HOUR) return { ok: false, error: "err.rateLimit" };
    await supabaseAdmin.from("registration_attempts").insert({ ip_hash: ipHash });

    // Duplicate application check
    const { data: existing } = await supabaseAdmin
      .from("registration_requests")
      .select("id")
      .ilike("email", input.email)
      .maybeSingle();
    if (existing) return { ok: false, error: "err.duplicate" };

    // Create the auth account with the public client so the confirmation email is sent.
    const key = process.env["SUPABASE_PUBLISHABLE_KEY"]!;
    const publicClient = createClient<Database>(process.env["SUPABASE_URL"]!, key, {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: (i, init) => {
          const h = new Headers(init?.headers);
          if (key.startsWith("sb_") && h.get("Authorization") === `Bearer ${key}`) h.delete("Authorization");
          h.set("apikey", key);
          return fetch(i, { ...init, headers: h });
        },
      },
    });
    const origin = getRequestHeader("origin") ?? undefined;
    const { data: signUp, error: signUpError } = await publicClient.auth.signUp({
      email: input.email,
      password: input.password,
      options: origin ? { emailRedirectTo: `${origin}/auth` } : {},
    });
    if (signUpError) {
      console.error("signUp failed", signUpError.message);
      if (/already|registered|exists/i.test(signUpError.message)) return { ok: false, error: "err.duplicate" };
      return { ok: false, error: "common.error" };
    }
    const user = signUp.user;
    if (!user || (user.identities && user.identities.length === 0)) return { ok: false, error: "err.duplicate" };

    const reference = makeReference();
    const rollback = async () => {
      await supabaseAdmin.from("registration_requests").delete().eq("user_id", user.id);
      await supabaseAdmin.from("private_details").delete().eq("user_id", user.id);
      await supabaseAdmin.auth.admin.deleteUser(user.id);
    };

    const subject = input.role === "teacher" ? input.subject : null;
    const { error: pErr } = await supabaseAdmin.from("profiles").insert({
      id: user.id,
      first_name: input.firstName,
      last_name: input.lastName,
      level: input.level,
      class_name: input.className,
      subject,
      status: "pending",
    });
    const { error: dErr } = pErr
      ? { error: pErr }
      : await supabaseAdmin.from("private_details").insert({ user_id: user.id, date_of_birth: input.dateOfBirth });
    const { error: rErr } =
      pErr || dErr
        ? { error: pErr ?? dErr }
        : await supabaseAdmin.from("registration_requests").insert({
            reference,
            user_id: user.id,
            email: input.email,
            requested_role: input.role,
            first_name: input.firstName,
            last_name: input.lastName,
            level: input.level,
            class_name: input.className,
            subject,
            verification_info: input.role === "teacher" ? input.verificationInfo : null,
          });
    if (rErr) {
      console.error("registration insert failed", rErr.message);
      await rollback();
      return { ok: false, error: "common.error" };
    }
    return { ok: true, reference };
  });
