// Small, session-only setting snapshots. Never store image bytes or URLs.
export const MAX_DRAFT_STATES = 40;
export type DraftHistory<T> = { states: T[]; index: number; group: string | null };
export function initialDraft<T>(value: T): DraftHistory<T> {
  return { states: [value], index: 0, group: null };
}
export function pushDraft<T>(history: DraftHistory<T>, value: T, group: string | null = null): DraftHistory<T> {
  if (JSON.stringify(history.states[history.index]) === JSON.stringify(value)) return history;
  const merge = group !== null && group === history.group && history.index > 0 && history.index === history.states.length - 1;
  const states = [...history.states.slice(0, merge ? history.index : history.index + 1), value].slice(-MAX_DRAFT_STATES);
  return { states, index: states.length - 1, group };
}
export function stepDraft<T>(history: DraftHistory<T>, direction: -1 | 1): DraftHistory<T> {
  const index = history.index + direction;
  return index < 0 || index >= history.states.length ? history : { ...history, index, group: null };
}
