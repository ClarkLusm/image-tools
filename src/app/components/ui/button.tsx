import * as React from "react";
import { cn } from "@/lib/utils";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";
export type ButtonSize = "default" | "compact" | "icon";

const variants: Record<ButtonVariant, string> = {
  primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
  secondary: "border border-control-border bg-surface text-foreground hover:bg-muted",
  ghost: "text-primary hover:bg-primary-soft",
  destructive: "bg-destructive text-destructive-foreground hover:bg-red-800",
};

const sizes: Record<ButtonSize, string> = {
  default: "ui-primary-control px-5 py-2.5",
  compact: "px-3 py-2",
  icon: "size-11 shrink-0 p-0",
};

/** Also usable on links; disabled behavior belongs to the native element. */
export function buttonVariants({
  variant = "primary",
  size = "default",
  className,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  className?: string;
} = {}) {
  return cn(
    "ui-control inline-flex items-center justify-center gap-2 rounded-ui-md text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50",
    variants[variant], sizes[size], className,
  );
}

export interface ButtonProps extends React.ComponentPropsWithRef<"button"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export function Button({
  variant, size, className, type = "button", disabled, loading = false,
  children, ...props
}: ButtonProps) {
  return (
    <button {...props} type={type} disabled={disabled || loading}
      aria-busy={loading || undefined} className={buttonVariants({ variant, size, className })}>
      {loading && <span aria-hidden="true" className="size-4 shrink-0 animate-spin rounded-full border-2 border-current border-r-transparent motion-reduce:animate-none" />}
      {children}
    </button>
  );
}

export type IconButtonProps = Omit<ButtonProps, "size" | "aria-label"> & { "aria-label": string };

export function IconButton({ variant = "ghost", ...props }: IconButtonProps) {
  return <Button {...props} variant={variant} size="icon" />;
}
