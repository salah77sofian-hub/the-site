import { supabase } from "@/integrations/supabase/client";
import type { Database } from "@/integrations/supabase/types";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type AppRole = Database["public"]["Enums"]["app_role"];

export type SessionInfo = {
  userId: string;
  email: string;
  profile: Profile | null;
  roles: AppRole[];
};

/** Reads the signed-in user's own profile and roles. Access is enforced by RLS. */
export async function loadSessionInfo(): Promise<SessionInfo | null> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle(),
    supabase.from("user_roles").select("role").eq("user_id", u.user.id),
  ]);
  return {
    userId: u.user.id,
    email: u.user.email ?? "",
    profile,
    roles: (roles ?? []).map((r) => r.role),
  };
}
