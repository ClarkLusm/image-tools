import type { ReactNode } from "react";
import { AlertCircle, CheckCircle2, Info, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type FeedbackTone = "error" | "success" | "info" | "processing";
const tones = {
  error: { icon: AlertCircle, style: "border-error/30 bg-error/5 text-error" },
  success: { icon: CheckCircle2, style: "border-success/30 bg-success/5 text-success" },
  info: { icon: Info, style: "border-info/30 bg-info/5 text-info" },
  processing: { icon: Loader2, style: "border-border bg-surface text-primary" },
};

export function ToolFeedback({ tone, children, className }: {
  tone: FeedbackTone;
  children: ReactNode;
  className?: string;
}) {
  const { icon: Icon, style } = tones[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-2 rounded-ui-md border px-3 py-3 text-sm", style, className)}>
      <Icon aria-hidden="true" className={cn("mt-0.5 size-4 shrink-0", tone === "processing" && "animate-spin motion-reduce:animate-none")} />
      <div className="min-w-0 flex-1 break-words">{children}</div>
    </div>
  );
}
