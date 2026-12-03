import * as React from "react";
import { cn } from "@/lib/utils";

export const fieldClassName =
  "ui-control w-full min-w-0 rounded-ui-md border border-control-border bg-surface px-3 py-2 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-error";

export function Input({ className, ...props }: React.ComponentPropsWithRef<"input">) {
  return <input {...props} className={cn(fieldClassName, className)} />;
}

export function Select({ className, children, ...props }: React.ComponentPropsWithRef<"select">) {
  return <select {...props} className={cn(fieldClassName, className)}>{children}</select>;
}
