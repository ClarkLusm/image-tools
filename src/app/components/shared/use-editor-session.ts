"use client";

import { useEffect, useRef, useState } from "react";
import { loadImageFromUrl } from "@/lib/image-utils";
import type { ExportFormat } from "@/lib/editor-export-format";
import { exportFilename } from "@/lib/export-filename";
import type { ImageDimensions } from "./editor-geometry";
import { appendHistory, initialHistory, navigateHistory, type EditorHistoryState } from "./editor-history-state";

export type EditorSource = { file: File; url: string; dimensions: ImageDimensions | null };
export type EditorExport = { blob: Blob; dimensions: ImageDimensions; filename: string; note?: string };
export type EditorResult = EditorExport & { url: string };

export function useEditorSession(decodeMessage: string, processingMessage: string) {
  const [source, setSource] = useState<EditorSource | null>(null);
  const [result, setResult] = useState<EditorResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
  const [history, setHistory] = useState(initialHistory);
  const historyRef = useRef<EditorHistoryState>(history);
  const sourceRef = useRef<EditorSource | null>(null);
  const resultRef = useRef<EditorResult | null>(null);
  const activeRef = useRef<AbortController | null>(null);

  useEffect(() => () => {
    activeRef.current?.abort();
    activeRef.current = null;
    if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url);
    if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    sourceRef.current = null;
    resultRef.current = null;
    historyRef.current = initialHistory();
  }, []);

  function display(output: EditorExport | null) {
    const next = output ? { ...output, url: URL.createObjectURL(output.blob) } : null;
    if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    resultRef.current = next;
    setResult(next);
  }

  function commitHistory(next: EditorHistoryState) {
    if (next === historyRef.current) return;
    display(next.entries[next.cursor].output);
    historyRef.current = next;
    setHistory(next);
  }

  function clearHistory() {
    commitHistory(initialHistory());
    setError(null);
  }

  function edit() {
    if (activeRef.current) return;
    commitHistory(appendHistory(historyRef.current, null));
    setError(null);
  }

  function goTo(index: number) {
    if (activeRef.current || !sourceRef.current?.dimensions) return;
    commitHistory(navigateHistory(historyRef.current, index));
    setError(null);
  }

  function select(file: File) {
    if (activeRef.current) return false;
    clearHistory();
    if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url);
    const next: EditorSource = { file, url: URL.createObjectURL(file), dimensions: null };
    sourceRef.current = next;
    setSource(next);
    // Reuse the session-owned preview URL. Replacement/reset still revoke it.
    void loadImageFromUrl(next.url).then((image) => {
      if (sourceRef.current !== next) return;
      const decoded = { ...next, dimensions: { width: image.naturalWidth, height: image.naturalHeight } };
      sourceRef.current = decoded;
      setSource(decoded);
    }).catch(() => {
      if (sourceRef.current === next) setError(decodeMessage);
    });
    return true;
  }

  function reset() {
    if (activeRef.current) return;
    clearHistory();
    if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url);
    sourceRef.current = null;
    setSource(null);
    setResetKey((key) => key + 1);
  }

  async function run(process: (file: File, dimensions: ImageDimensions, signal: AbortSignal) => Promise<EditorExport | null>) {
    const current = sourceRef.current;
    if (!current?.dimensions || activeRef.current) return;
    const token = new AbortController();
    activeRef.current = token;
    setBusy(true);
    setError(null);
    try {
      const output = await process(current.file, current.dimensions, token.signal);
      if (activeRef.current !== token) return;
      if (!output) throw new Error(processingMessage);
      commitHistory(appendHistory(historyRef.current, output));
    } catch (failure) {
      if (activeRef.current === token) setError(failure instanceof Error ? failure.message : processingMessage);
    } finally {
      if (activeRef.current === token) {
        activeRef.current = null;
        setBusy(false);
      }
    }
  }

  async function convertExport(mime: ExportFormat, failureMessage: string) {
    const current = resultRef.current;
    if (!current || activeRef.current || current.blob.type === mime) return;
    const token = new AbortController();
    activeRef.current = token;
    setBusy(true);
    setError(null);
    try {
      const { reencodeResult } = await import("@/lib/editor-export-format");
      if (activeRef.current !== token) return;
      const blob = await reencodeResult(current.url, current.dimensions.width, current.dimensions.height, mime);
      if (activeRef.current !== token) return;
      commitHistory(appendHistory(historyRef.current, {
        blob, dimensions: current.dimensions, filename: exportFilename(current.filename, "", blob.type), note: current.note,
      }));
    } catch {
      if (activeRef.current === token) setError(failureMessage);
    } finally {
      if (activeRef.current === token) {
        activeRef.current = null;
        setBusy(false);
      }
    }
  }

  return { source, result, busy, error, resetKey, select, edit, reset, run, history, goToHistory: goTo, restoreOriginal: edit, convertExport };
}
