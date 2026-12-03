import * as React from "react";
import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentPropsWithRef<"div">) {
  return <div {...props} className={cn("rounded-ui-lg border border-border bg-card p-4 text-card-foreground shadow-ui-sm sm:p-6", className)} />;
}
