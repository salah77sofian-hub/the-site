import { createFileRoute, Link, Outlet, redirect, useNavigate } from "@tanstack/react-router";
import {
  Home,
  LogOut,
  Users,
  BookOpen,
  MessageCircle,
  MessagesSquare,
  ShieldCheck,
  User,
  ClipboardList,
  UserPlus,
} from "lucide-react";
import { useStudyCopy } from "@/lib/study-copy";
import { canManageSite } from "@/lib/admin-policy";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/Logo";
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher";
import { Button } from "@/components/ui/button";
import { APP_MODE } from "@/lib/app-mode";
import { useI18n } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { NotificationBell } from "@/components/social/NotificationBell";
import { startPresence, stopPresence } from "@/lib/presence";

export const Route = createFileRoute("/_authenticated/_approved")({
  beforeLoad: ({ context, location }) => {
    if (APP_MODE === "admin" && location.pathname !== "/admin") throw redirect({ to: "/admin" });
    // UI gate; data access is enforced separately by RLS (is_approved).
    if (context.session.profile?.status !== "approved") throw redirect({ to: "/pending" });
  },
  component: AppShell,
});

function AppShell() {
  const { t } = useI18n();
  const x = useStudyCopy();
  const { session } = Route.useRouteContext();
  const [busy, setBusy] = useState(false);
  const links = [
    { to: "/home" as const, label: t("nav.home"), icon: Home },
    { to: "/library" as const, label: x.library, icon: BookOpen },
    { to: "/homework" as const, label: x.homework, icon: ClipboardList },
    { to: "/groups" as const, label: x.groups, icon: Users },
    { to: "/chat" as const, label: "الدردشة", icon: MessagesSquare },
    { to: "/people" as const, label: "الأصدقاء", icon: UserPlus },
    { to: "/assistant" as const, label: x.ai, icon: MessageCircle },
    { to: "/account" as const, label: x.account, icon: User },
    ...(APP_MODE === "admin" && canManageSite(session.profile?.status, session.roles)
      ? [{ to: "/admin" as const, label: t("admin.title"), icon: ShieldCheck }]
      : []),
  ];
  const visibleLinks = APP_MODE === "admin" ? links.filter((l) => l.to === "/admin") : links;
  const navigate = useNavigate();
  useEffect(() => {
    if (APP_MODE === "admin") return;
    let live = true;
    void (async () => {
      const r = await (supabase as any).from("user_prefs").select("show_online").eq("user_id", session.userId).maybeSingle();
      if (live) startPresence(session.userId, r.data?.show_online ?? true);
    })();
    return () => { live = false; stopPresence(); };
  }, [session.userId]);
  const signOut = async () => {
    setBusy(true);
    try {
      const r = await supabase.auth.signOut();
      if (r.error) throw r.error;
      await navigate({ to: "/auth", replace: true });
    } catch {
      toast.error(t("common.error"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="min-h-screen pb-20 md:pb-0">
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-4 py-3">
          <Link to="/home">
            <Logo />
          </Link>
          <div className="flex items-center gap-1">
            {APP_MODE !== "admin" && <NotificationBell uid={session.userId} />}
            <LanguageSwitcher persist />
            <Button
              variant="ghost"
              size="icon"
              disabled={busy}
              onClick={signOut}
              aria-label={t("nav.signOut")}
            >
              <LogOut className="h-4 w-4 rtl:-scale-x-100" aria-hidden />
            </Button>
          </div>
        </div>
      </header>
      <nav
        className="mx-auto hidden max-w-6xl flex-wrap gap-1 border-b px-4 py-3 md:flex"
        aria-label={t("nav.home")}
      >
        {visibleLinks.map((link) => (
          <Button asChild variant="ghost" size="sm" key={link.to}>
            <Link to={link.to} activeProps={{ className: "bg-secondary text-primary" }}>
              <link.icon className="size-4" />
              {link.label}
            </Link>
          </Button>
        ))}
      </nav>
      <main id="main" className="mx-auto min-w-0 max-w-6xl px-4 py-8">
        <Outlet />
      </main>
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-8 border-t bg-sidebar py-3 md:hidden"
        aria-label={t("nav.home")}
      >
        {visibleLinks.map((link) => (
          <Button asChild variant="ghost" size="icon" className="mx-auto" key={link.to}>
            <Link
              to={link.to}
              title={link.label}
              aria-label={link.label}
              activeProps={{ className: "text-primary bg-secondary" }}
            >
              <link.icon className="size-5" />
            </Link>
          </Button>
        ))}
      </nav>
    </div>
  );
}
