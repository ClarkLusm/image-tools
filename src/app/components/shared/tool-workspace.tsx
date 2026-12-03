import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function ToolWorkspace({ children, settings, actions, className }: {
  children: ReactNode;
  settings?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("min-w-0 space-y-4", className)}>
      <div className={cn("grid min-w-0 gap-4 lg:gap-6", settings && "lg:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] lg:items-start")}>
        <div className="min-w-0 space-y-4">{children}</div>
        {settings && <div className="min-w-0 lg:sticky lg:top-24">{settings}</div>}
      </div>
      {actions}
    </div>
  );
}
