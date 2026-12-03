"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

export interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  closeLabel: string;
  children: React.ReactNode;
  className?: string;
}

/** Controlled native modal; browser handles focus containment and restoration. */
export function ModalSurface({
  open, onOpenChange, title, description, closeLabel, children, className,
  placement = "center",
}: DialogProps & { placement?: "center" | "bottom" }) {
  const ref = React.useRef<HTMLDialogElement>(null);
  const titleId = React.useId();
  const descriptionId = React.useId();

  React.useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      onCancel={(event) => { event.preventDefault(); onOpenChange(false); }}
      onClose={(event) => {
        if (open && !event.currentTarget.open) onOpenChange(false);
      }}
      className={cn(
        "fixed max-h-[calc(100dvh-2rem)] overflow-y-auto overscroll-contain border border-border bg-surface p-0 text-foreground shadow-ui-popover backdrop:bg-slate-900/40",
        placement === "bottom"
          ? "inset-x-0 bottom-0 top-auto mx-auto mb-0 mt-auto w-full max-w-lg rounded-t-ui-xl"
          : "inset-0 m-auto w-[calc(100%-2rem)] max-w-lg rounded-ui-xl",
        className,
      )}
    >
      <div className="p-4 sm:p-6">
        <header className="mb-4 flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold">{title}</h2>
            {description && <p id={descriptionId} className="mt-1 text-sm text-body">{description}</p>}
          </div>
          <IconButton aria-label={closeLabel} onClick={() => onOpenChange(false)}>
            <X aria-hidden="true" className="size-5" />
          </IconButton>
        </header>
        {children}
      </div>
    </dialog>
  );
}

export function Dialog(props: DialogProps) {
  return <ModalSurface {...props} />;
}
