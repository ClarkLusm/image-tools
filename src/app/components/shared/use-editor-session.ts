"use client";

import { useEffect, useRef, useState } from "react";
import { loadImage } from "@/lib/image-utils";
import type { ImageDimensions } from "./editor-geometry";

export type EditorSource = { file: File; url: string; dimensions: ImageDimensions | null };
export type EditorExport = { blob: Blob; dimensions: ImageDimensions; filename: string; note?: string };
export type EditorResult = EditorExport & { url: string };

export function useEditorSession(decodeMessage: string, processingMessage: string) {
  const [source, setSource] = useState<EditorSource | null>(null);
  const [result, setResult] = useState<EditorResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resetKey, setResetKey] = useState(0);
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
  }, []);

  function edit() {
    if (activeRef.current) return;
    if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
    resultRef.current = null;
    setResult(null);
    setError(null);
  }

  function select(file: File) {
    if (activeRef.current) return false;
    edit();
    if (sourceRef.current) URL.revokeObjectURL(sourceRef.current.url);
    const next: EditorSource = { file, url: URL.createObjectURL(file), dimensions: null };
    sourceRef.current = next;
    setSource(next);
    void loadImage(file).then((image) => {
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
    edit();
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
      const next = { ...output, url: URL.createObjectURL(output.blob) };
      if (resultRef.current) URL.revokeObjectURL(resultRef.current.url);
      resultRef.current = next;
      setResult(next);
    } catch (failure) {
      if (activeRef.current === token) setError(failure instanceof Error ? failure.message : processingMessage);
    } finally {
      if (activeRef.current === token) {
        activeRef.current = null;
        setBusy(false);
      }
    }
  }

  return { source, result, busy, error, resetKey, select, edit, reset, run };
}
