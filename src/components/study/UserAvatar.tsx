import { useState, type ChangeEvent } from "react";
import { Camera } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";

export const avatarUrl = (uid: string, v?: number) =>
  supabase.storage.from("avatars").getPublicUrl(`${uid}/avatar`).data.publicUrl + (v ? `?v=${v}` : "");

export function UserAvatar({ uid, name, size = 32, v }: { uid: string; name: string; size?: number; v?: number }) {
  const [failed, setFailed] = useState(false);
  const initial = (name.trim()[0] ?? "?").toUpperCase();
  return failed ? (
    <span className="grid shrink-0 place-items-center rounded-full bg-primary/20 font-bold text-primary" style={{ width: size, height: size, fontSize: size * 0.45 }} aria-hidden>{initial}</span>
  ) : (
    <img src={avatarUrl(uid, v)} alt="" width={size} height={size} loading="lazy" onError={() => setFailed(true)} className="shrink-0 rounded-full object-cover" style={{ width: size, height: size }} />
  );
}

/** Lets a user choose and upload their own profile picture (max 2 MB). */
export function AvatarUploader({ uid, name }: { uid: string; name: string }) {
  const [v, setV] = useState<number>(0);
  const [busy, setBusy] = useState(false);
  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    if (!["image/png", "image/jpeg", "image/webp"].includes(f.type) || f.size > 2 * 1024 * 1024) return void toast.error("صورة PNG أو JPEG أو WebP بحد أقصى 2 ميغابايت");
    setBusy(true);
    const r = await supabase.storage.from("avatars").upload(`${uid}/avatar`, f, { upsert: true, contentType: f.type, cacheControl: "60" });
    setBusy(false);
    if (r.error) return void toast.error("تعذر رفع الصورة");
    setV(Date.now());
    toast.success("تم تحديث صورتك");
  };
  return (
    <div className="flex items-center gap-4">
      <UserAvatar key={v} uid={uid} name={name} size={72} v={v} />
      <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-muted">
        <Camera className="size-4" />{busy ? "جار الرفع..." : "تغيير الصورة"}
        <input type="file" accept="image/png,image/jpeg,image/webp" className="sr-only" disabled={busy} onChange={pick} />
      </label>
    </div>
  );
}
