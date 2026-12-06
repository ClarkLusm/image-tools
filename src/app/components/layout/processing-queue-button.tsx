"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import { useLocale } from "next-intl";
import { ListTodo, X } from "lucide-react";
import { Button, IconButton } from "@/app/components/ui/button";
import { processingQueue } from "@/lib/processing-queue";
import { pickText } from "@/lib/localized-text";
import type { QueueDialogContentProps } from "./queue-dialog-content";

export function ProcessingQueueButton() {
  const entries = useSyncExternalStore(processingQueue.subscribe, processingQueue.getSnapshot, processingQueue.getServerSnapshot);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const locale = useLocale();
  const tr = (en: string, vi: string, de: string) => pickText(locale, { en, vi, de });
  const title = tr("Processing queue", "Hàng đợi xử lý", "Verarbeitungswarteschlange");
  const active = entries.filter(entry => ["queued", "running", "stopping"].includes(entry.status)).length;
  const finished = entries.length - active;
  const [Content, setContent] = useState<ComponentType<QueueDialogContentProps> | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  function loadContent() {
    if (Content || loading) return;
    setLoading(true);
    setLoadFailed(false);
    void import("./queue-dialog-content")
      .then(module => setContent(() => module.QueueDialogContent))
      .catch(() => setLoadFailed(true))
      .finally(() => setLoading(false));
  }
  function openQueue() {
    setOpen(true);
    loadContent();
  }
  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);
  return <>
    <IconButton ref={trigger} aria-label={title} aria-haspopup="dialog" className="relative" onClick={openQueue}>
      <ListTodo aria-hidden="true" className="size-5" />
      {active > 0 && <span aria-hidden="true" className="absolute right-0 top-0 rounded-full bg-primary px-1 text-[10px] text-primary-foreground">{active}</span>}
    </IconButton>
    <span className="sr-only" aria-live="polite">{tr("Processing tasks: ", "Tác vụ xử lý: ", "Verarbeitungsaufgaben: ")}{active} / {finished} {tr("finished", "đã kết thúc", "beendet")}</span>
    {open && <dialog ref={dialog} aria-label={title} className="fixed inset-0 m-auto max-h-[85dvh] w-[min(94vw,580px)] overflow-auto rounded-ui-lg border border-border bg-surface p-4 text-foreground shadow-xl backdrop:bg-black/70"
      onClose={() => { setOpen(false); trigger.current?.focus(); }}>
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="min-w-0 break-words text-lg font-semibold">{title}</h2>
          <IconButton ref={closeButton} aria-label={tr("Close queue", "Đóng hàng đợi", "Warteschlange schließen")} onClick={() => dialog.current?.close()}><X aria-hidden="true" className="size-5" /></IconButton>
        </div>
        {Content ? <Content entries={entries} finished={finished} locale={locale} closeButton={closeButton} /> :
          loadFailed ? <div className="space-y-2">
            <p role="alert" className="text-sm text-body">{tr("Could not load queue details. Your tasks are unaffected.", "Không tải được chi tiết hàng đợi. Tác vụ vẫn không bị ảnh hưởng.", "Warteschlangendetails konnten nicht geladen werden. Deine Aufgaben bleiben unverändert.")}</p>
            <Button variant="secondary" size="compact" onClick={() => { closeButton.current?.focus(); loadContent(); }}>{tr("Try again", "Thử lại", "Erneut versuchen")}</Button>
          </div> : <p role="status" className="text-sm text-body">{tr("Loading queue…", "Đang tải hàng đợi…", "Warteschlange wird geladen…")}</p>}
      </div>
    </dialog>}
  </>;
}
