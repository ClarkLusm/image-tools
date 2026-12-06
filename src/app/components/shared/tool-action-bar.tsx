import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** In-flow sticky actions on mobile; use inside a workspace with room to scroll. */
export function ToolActionBar({ children, className }: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn(
      "sticky bottom-0 z-20 flex flex-wrap gap-2 border-t border-border bg-surface px-3 pt-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] [&>*]:min-w-[calc(50%-0.25rem)] [&>*]:flex-1 [&>*:last-child]:basis-full sm:flex-nowrap sm:justify-end sm:[&>*]:min-w-0 sm:[&>*]:flex-none sm:[&>*:last-child]:basis-auto lg:static lg:border-0 lg:bg-transparent lg:p-0",
      className,
    )}>
      {children}
    </div>
  );
}
