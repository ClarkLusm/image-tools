import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** In-flow sticky actions on mobile; use inside a workspace with room to scroll. */
export function ToolActionBar({ children, className }: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(
      "sticky bottom-0 z-20 flex flex-col gap-2 border-t border-border bg-surface px-3 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end lg:static lg:border-0 lg:bg-transparent lg:p-0",
      className,
    )}>
      {children}
    </div>
  );
}
