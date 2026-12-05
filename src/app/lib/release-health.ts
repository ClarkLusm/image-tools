/** A public, non-secret identifier for the exact source built into this artifact. */
export function normalizeReleaseSha(value: unknown): string | null {
  return typeof value === "string" && /^[0-9a-f]{40}$/.test(value) ? value : null;
}

export function releaseHealth(value: unknown) {
  return { service: "optimges-web", status: "ok", releaseSha: normalizeReleaseSha(value) } as const;
}
