import { supabase } from "@/integrations/supabase/client";

export async function signedUrl(path: string, download?: string, bucket = "subject-files"): Promise<string> {
  const r = await supabase.storage.from(bucket).createSignedUrl(path, 300, download ? { download } : undefined);
  if (r.error || !r.data?.signedUrl) throw new Error("url");
  return r.data.signedUrl;
}
