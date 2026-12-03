import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ResultSummary({ metrics }: {
  metrics: { label: string; value: ReactNode; positive?: boolean }[];
}) {
  return (
    <dl className="grid grid-cols-1 gap-3 rounded-ui-lg border border-border bg-surface p-4 sm:grid-cols-3">
      {metrics.map(({ label, value, positive }) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{label}</dt>
          <dd className={cn("mt-1 break-words text-lg font-semibold tabular-nums", positive && "text-success")}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
