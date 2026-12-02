import { useState, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useI18n } from "@/lib/i18n";
import type { DictKey } from "@/lib/i18n/dictionaries";

export function FieldError({ message }: { message?: string | undefined }) {
  const { t } = useI18n();
  if (!message) return null;
  return (
    <p role="alert" className="mt-1 text-sm text-destructive">
      {t(message as DictKey)}
    </p>
  );
}

const statusVariant: Record<string, string> = {
  pending: "border-warning/40 text-warning",
  approved: "border-success/40 text-success",
  verified: "border-success/40 text-success",
  published: "border-success/40 text-success",
  rejected: "border-destructive/40 text-destructive",
  suspended: "border-destructive/40 text-destructive",
  outdated: "border-destructive/40 text-destructive",
  unavailable: "border-destructive/40 text-destructive",
};

export function StatusBadge({ status, kind = "status" }: { status: string; kind?: "status" | "vs" }) {
  const { t } = useI18n();
  return (
    <Badge variant="outline" className={statusVariant[status] ?? "text-muted-foreground"}>
      {t(`${kind}.${status}` as DictKey)}
    </Badge>
  );
}

export function EmptyState({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed p-8 text-center text-sm text-muted-foreground">
      <span className="text-primary" aria-hidden>
        {icon}
      </span>
      <p className="max-w-md">{text}</p>
    </div>
  );
}

export function Spinner() {
  return <Loader2 className="h-4 w-4 animate-spin" aria-hidden />;
}

export function ConfirmButton({
  trigger,
  title,
  onConfirm,
  children,
  destructive,
}: {
  trigger: ReactNode;
  title: string;
  onConfirm: () => Promise<void>;
  children?: ReactNode;
  destructive?: boolean;
}) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {children && <AlertDialogDescription asChild><div>{children}</div></AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={busy}>{t("common.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            disabled={busy}
            className={destructive ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : undefined}
            onClick={async (e) => {
              e.preventDefault();
              setBusy(true);
              try {
                await onConfirm();
                setOpen(false);
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy && <Spinner />}
            {t("common.confirm")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Isolates Latin/LTR fragments (emails, references, codes) inside RTL text. */
export function Ltr({ children }: { children: ReactNode }) {
  return <bdi dir="ltr">{children}</bdi>;
}
