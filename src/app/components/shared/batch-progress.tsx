import { cn } from "@/lib/utils";

const FILL_CLASSES = {
  primary: "bg-primary",
  warning: "bg-warning",
  error: "bg-error",
} as const;

export function ProgressBar({
  value,
  label,
  className,
  tone = "primary",
}: {
  value: number;
  label: string;
  className?: string;
  tone?: keyof typeof FILL_CLASSES;
}) {
  const percent = Number.isFinite(value) ? Math.min(100, Math.max(0, Math.round(value))) : 0;
  return (
    <div className={cn("h-2 overflow-hidden rounded-full bg-muted", className)} role="progressbar"
      aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <div className={cn("h-full rounded-full transition-[width] duration-200 motion-reduce:transition-none", FILL_CLASSES[tone])} style={{ width: `${percent}%` }} />
    </div>
  );
}
