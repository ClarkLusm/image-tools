import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Clock3, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export type BatchStatus = "pending" | "processing" | "done" | "failed";
const styles = {
  pending: { icon: Clock3, color: "bg-muted text-body" },
  processing: { icon: Loader2, color: "bg-primary-soft text-primary" },
  done: { icon: CheckCircle2, color: "bg-success/10 text-success" },
  failed: { icon: AlertCircle, color: "bg-error/10 text-error" },
};

export function FileStatus({ status, label }: { status: BatchStatus; label: string }) {
  const { icon: Icon, color } = styles[status];
  return (
    <span className={cn("inline-flex w-fit shrink-0 items-center gap-1.5 rounded-ui-md px-2 py-1 text-xs font-medium", color)}>
      <Icon aria-hidden="true" className={cn("size-4", status === "processing" && "animate-spin motion-reduce:animate-none")} />
      {label}
    </span>
  );
}

export function BatchFileRow({ name, preview, details, status, actions, progress, error, selection }: {
  name: string; preview: ReactNode; details: ReactNode; status: ReactNode;
  actions?: ReactNode; progress?: ReactNode; error?: ReactNode; selection?: ReactNode;
}) {
  return (
    <div data-batch-file-row="" className="min-w-0 space-y-3 border-b border-border p-3 last:border-b-0 sm:p-4">
      <div className="flex flex-wrap items-center gap-3">
        {selection}
        <div className="flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-ui-md bg-muted">{preview}</div>
        <div className="min-w-0 flex-1">
          <p title={name} className="truncate text-sm font-semibold">{name}</p>
          <div className="mt-1 break-words text-xs text-body sm:text-sm">{details}</div>
        </div>
        <div className="flex flex-wrap items-center gap-2">{status}{actions}</div>
      </div>
      {error && <p className="break-words text-sm text-error">{error}</p>}
      {progress}
    </div>
  );
}
