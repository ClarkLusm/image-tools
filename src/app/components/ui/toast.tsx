"use client";

import * as React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";
import { IconButton } from "./button";

export type ToastMessage = {
  id: string;
  message: string;
  variant?: "info" | "success" | "error";
};

const tone = {
  info: "border-info text-info",
  success: "border-success text-success",
  error: "border-error text-error",
};

/** Mount once, update messages from caller state; no automatic dismissal. */
export function ToastRegion({
  messages, onDismiss, dismissLabel,
}: {
  messages: readonly ToastMessage[];
  onDismiss: (id: string) => void;
  dismissLabel: string;
}) {
  const renderMessage = (item: ToastMessage) => (
    <div key={item.id} className={cn("pointer-events-auto flex items-center gap-2 rounded-ui-lg border bg-surface p-3 shadow-ui-popover", tone[item.variant ?? "info"])}>
      <p className="min-w-0 flex-1 break-words text-sm font-medium">{item.message}</p>
      <IconButton aria-label={dismissLabel} onClick={() => onDismiss(item.id)}>
        <X aria-hidden="true" className="size-4" />
      </IconButton>
    </div>
  );

  return (
    <div className="pointer-events-none fixed inset-x-4 bottom-[max(1rem,env(safe-area-inset-bottom))] z-[60] ml-auto max-h-[70dvh] max-w-sm overflow-y-auto">
      <div role="status" aria-live="polite" aria-atomic="false" className="space-y-2">
        {messages.filter((item) => item.variant !== "error").map(renderMessage)}
      </div>
      <div role="alert" aria-atomic="false" className="mt-2 space-y-2 empty:mt-0">
        {messages.filter((item) => item.variant === "error").map(renderMessage)}
      </div>
    </div>
  );
}
