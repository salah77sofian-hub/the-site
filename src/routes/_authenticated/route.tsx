import { createFileRoute, Outlet, redirect } from "@tanstack/react-router";
import { loadSessionInfo } from "@/lib/session";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const session = await loadSessionInfo();
    if (!session) throw redirect({ to: "/auth" });
    return { session };
  },
  component: () => <Outlet />,
});
