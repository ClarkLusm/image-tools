import type { ReactNode } from "react";

/** Inline actions rendered before the active tool's uploader, preview or file list. */
export function ResultActions({ children, note }: { children: ReactNode; note?: ReactNode }) {
  return (
    <div className="space-y-2 rounded-ui-lg border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2 [&>*:first-child]:w-full sm:[&>*:first-child]:w-auto">
        {children}
      </div>
      {note}
    </div>
  );
}
