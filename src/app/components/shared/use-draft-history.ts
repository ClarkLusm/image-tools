"use client";

import { useState } from "react";
import { initialDraft, pushDraft, stepDraft } from "./draft-history";

export function useDraftHistory<T>(initial: T) {
  const [history, setHistory] = useState(() => initialDraft(initial));
  return {
    value: history.states[history.index],
    canUndo: history.index > 0,
    canRedo: history.index < history.states.length - 1,
    update: (next: (current: T) => T, group: string | null = null) =>
      setHistory(current => pushDraft(current, next(current.states[current.index]), group)),
    finish: () => setHistory(current => current.group === null ? current : { ...current, group: null }),
    reset: (value: T) => setHistory(initialDraft(value)),
    undo: () => setHistory(current => stepDraft(current, -1)),
    redo: () => setHistory(current => stepDraft(current, 1)),
  };
}
