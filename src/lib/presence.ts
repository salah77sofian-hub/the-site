/* eslint-disable @typescript-eslint/no-explicit-any */
import { useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";

const sb = supabase as any;
let channel: any = null;
let uid = "";
let visible = true;
let online = new Set<string>();
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** Starts (once) the shared presence channel; users who hide their status are not tracked. */
export function startPresence(userId: string, show: boolean) {
  visible = show;
  if (channel && uid === userId) {
    if (show) void channel.track({ t: Date.now() }); else void channel.untrack();
    return;
  }
  if (channel) void sb.removeChannel(channel);
  uid = userId;
  channel = sb.channel("online-global", { config: { presence: { key: userId } } })
    .on("presence", { event: "sync" }, () => { online = new Set(Object.keys(channel.presenceState())); emit(); })
    .subscribe(async (status: string) => { if (status === "SUBSCRIBED" && visible) await channel.track({ t: Date.now() }); });
}
export function stopPresence() { if (channel) void sb.removeChannel(channel); channel = null; uid = ""; online = new Set(); emit(); }

const subscribe = (cb: () => void) => { listeners.add(cb); return () => { listeners.delete(cb); }; };
export const useOnline = (): Set<string> => useSyncExternalStore(subscribe, () => online, () => online);
