export const WORKSPACE_KEY = "optimges.workspace.v1";
export const TOOL_LABELS = {
  "/resize-image": { en: "Resize Image", vi: "Đổi kích thước ảnh", de: "Bildgröße ändern" },
  "/crop-image": { en: "Crop Image", vi: "Cắt ảnh", de: "Bild zuschneiden" },
  "/compress-image": { en: "Compress Image", vi: "Nén ảnh", de: "Bild komprimieren" },
  "/compress-image-to/10kb": { en: "Compress to 10 KB", vi: "Nén xuống 10 KB", de: "Auf 10 KB komprimieren" },
  "/compress-image-to/20kb": { en: "Compress to 20 KB", vi: "Nén xuống 20 KB", de: "Auf 20 KB komprimieren" },
  "/compress-image-to/30kb": { en: "Compress to 30 KB", vi: "Nén xuống 30 KB", de: "Auf 30 KB komprimieren" },
  "/compress-image-to/40kb": { en: "Compress to 40 KB", vi: "Nén xuống 40 KB", de: "Auf 40 KB komprimieren" },
  "/compress-image-to/300kb": { en: "Compress to 300 KB", vi: "Nén xuống 300 KB", de: "Auf 300 KB komprimieren" },
  "/compress-image-to/1mb": { en: "Compress to 1 MB", vi: "Nén xuống 1 MB", de: "Auf 1 MB komprimieren" },
  "/compress-image-to/2mb": { en: "Compress to 2 MB", vi: "Nén xuống 2 MB", de: "Auf 2 MB komprimieren" },
  "/compress-image-to/50kb": { en: "Compress to 50 KB", vi: "Nén xuống 50 KB", de: "Auf 50 KB komprimieren" },
  "/compress-image-to/100kb": { en: "Compress to 100 KB", vi: "Nén xuống 100 KB", de: "Auf 100 KB komprimieren" },
  "/compress-image-to/200kb": { en: "Compress to 200 KB", vi: "Nén xuống 200 KB", de: "Auf 200 KB komprimieren" },
  "/compress-image-to/500kb": { en: "Compress to 500 KB", vi: "Nén xuống 500 KB", de: "Auf 500 KB komprimieren" },
  "/convert-to-jpg": { en: "Convert to JPG", vi: "Chuyển sang JPG", de: "In JPG konvertieren" },
  "/convert-to-png": { en: "Convert to PNG", vi: "Chuyển sang PNG", de: "In PNG konvertieren" },
  "/convert-to-webp": { en: "Convert to WebP", vi: "Chuyển sang WebP", de: "In WebP konvertieren" },
  "/convert-to-svg": { en: "Convert to SVG", vi: "Chuyển sang SVG", de: "In SVG konvertieren" },
  "/remove-metadata": { en: "Remove Metadata", vi: "Xóa metadata", de: "Metadaten entfernen" },
  "/remove-background": { en: "Remove Background", vi: "Xóa nền", de: "Hintergrund entfernen" },
  "/upscale-image": { en: "Upscale Image", vi: "Nâng cấp ảnh", de: "Bild hochskalieren" },
  "/resize-instagram": { en: "Instagram Resize", vi: "Resize Instagram", de: "Instagram-Bildgröße" },
  "/resize-facebook": { en: "Facebook Resize", vi: "Resize Facebook", de: "Facebook-Bildgröße" },
  "/resize-youtube": { en: "YouTube Resize", vi: "Resize YouTube", de: "YouTube-Bildgröße" },
  "/resize-tiktok": { en: "TikTok Resize", vi: "Resize TikTok", de: "TikTok-Bildgröße" },
  "/image-workflow": { en: "Image Workflow", vi: "Quy trình xử lý ảnh", de: "Bild-Workflow" },
} as const;
export type ToolPath = keyof typeof TOOL_LABELS;
export function toolPath(path: unknown): ToolPath | null {
  if (typeof path !== "string") return null;
  if (Object.prototype.hasOwnProperty.call(TOOL_LABELS, path)) return path as ToolPath;
  // Only explicitly supported nested routes; no arbitrary URL or query storage.
  const conversion = /^\/(convert-to-(?:jpg|png|webp))\/(?:jpg|png|webp|svg)$/.exec(path);
  if (conversion) return ("/" + conversion[1]) as ToolPath;
  if (/^\/convert-to-svg\/(?:png|jpg)$/.test(path)) return "/convert-to-svg";
  if (/^\/compress-image\/for\/(?:email-attachments|gmail|whatsapp|telegram|shopify-product|etsy-listing|wordpress|linkedin-banner|shopee-product|tiktok-shop|passport-photo|visa-application|cv-resume)$/.test(path)) return "/compress-image";
  return null;
}
const OPERATIONS = ["resize", "crop", "remove-metadata", "remove-background", "png-to-jpg", "convert-to-jpg", "convert-to-png", "convert-to-webp", "server-job", "local-operation"] as const;
export type Operation = typeof OPERATIONS[number];
export type Outcome = "completed" | "failed" | "cancelled" | "monitor-ended";
type HistoryRecord = { kind: "local" | "server"; operation: Operation; status: Outcome; at: number };
export type Workspace = { tracking: boolean; favorites: ToolPath[]; recent: ToolPath[]; history: HistoryRecord[] };
const EMPTY: Workspace = { tracking: false, favorites: [], recent: [], history: [] };
const MAX_HISTORY = 30;
const MAX_RECENT = 12;
const MAX_AGE = 30 * 24 * 60 * 60 * 1000;
const eventName = "optimges-workspace-change";

function paths(value: unknown, limit: number): ToolPath[] {
  return Array.isArray(value) ? [...new Set(value.map(toolPath).filter((p): p is ToolPath => p !== null))].slice(0, limit) : [];
}
function outcome(value: unknown): value is Outcome {
  return value === "completed" || value === "failed" || value === "cancelled" || value === "monitor-ended";
}
export function normalizeWorkspace(value: unknown, now = Date.now()): Workspace {
  if (!value || typeof value !== "object") return EMPTY;
  const raw = value as Record<string, unknown>;
  const tracking = raw.tracking === true;
  const history: HistoryRecord[] = [];
  if (tracking && Array.isArray(raw.history)) {
    for (const item of raw.history.slice(0, MAX_HISTORY)) {
      if (!item || typeof item !== "object" || !outcome(item.status) ||
          (item.kind !== "local" && item.kind !== "server") ||
          typeof item.at !== "number" || !Number.isFinite(item.at) || item.at < now - MAX_AGE || item.at > now ||
          !OPERATIONS.includes(item.operation)) continue;
      if (item.kind === "server" && item.operation !== "server-job") continue;
      if (item.kind === "local" && item.operation === "server-job") continue;
      history.push({ kind: item.kind, operation: item.operation, status: item.status, at: item.at });
    }
  }
  return { tracking, favorites: paths(raw.favorites, Object.keys(TOOL_LABELS).length), recent: tracking ? paths(raw.recent, MAX_RECENT) : [], history };
}
export type WorkspaceStorageIssue = "session-only" | "privacy-removal-failed" | "privacy-removed";
let cached = EMPTY;
let rawCache: string | null | undefined;
// A failed write must never resurrect previously saved tracking/history in
// this tab. Only an explicit successful write leaves session-only mode.
let sessionOnly = false;
let storageIssue: WorkspaceStorageIssue | null = null;

function withoutActivity(value: Workspace): Workspace {
  return { ...value, tracking: false, recent: [], history: [] };
}

export function readWorkspace(): Workspace {
  if (typeof window === "undefined") return EMPTY;
  if (!sessionOnly) {
    try {
      const raw = localStorage.getItem(WORKSPACE_KEY);
      if (raw !== rawCache) {
        rawCache = raw;
        try { cached = normalizeWorkspace(raw ? JSON.parse(raw) : null); } catch { cached = EMPTY; }
      }
    } catch {
      cached = withoutActivity(cached);
      sessionOnly = true;
      storageIssue = "session-only";
    }
  }
  const now = Date.now();
  if (cached.history.some(entry => entry.at < now - MAX_AGE || entry.at > now)) cached = normalizeWorkspace(cached, now);
  return cached;
}
export const serverWorkspace = () => EMPTY;
export function readWorkspaceStorageIssue(): WorkspaceStorageIssue | null {
  readWorkspace();
  return storageIssue;
}
export const serverWorkspaceStorageIssue = () => null;

function write(next: Workspace, privacyDeletion = false) {
  const normalized = normalizeWorkspace(next);
  // While deletion is unconfirmed, do not re-enable tracking through a
  // different action. The user can retry clearing and then opt in again.
  const candidate = storageIssue === "privacy-removal-failed" ? withoutActivity(normalized) : normalized;
  const raw = JSON.stringify(candidate);
  try {
    localStorage.setItem(WORKSPACE_KEY, raw);
    cached = candidate;
    rawCache = raw;
    sessionOnly = false;
    storageIssue = null;
  } catch {
    cached = withoutActivity(candidate);
    sessionOnly = true;
    if (privacyDeletion || storageIssue === "privacy-removal-failed") {
      // Privacy takes priority over persisted favorites when an explicit
      // deletion cannot be written. Never remove preset or theme keys.
      try {
        localStorage.removeItem(WORKSPACE_KEY);
        if (localStorage.getItem(WORKSPACE_KEY) !== null) throw new Error("Removal not confirmed");
        rawCache = null;
        storageIssue = "privacy-removed";
      } catch {
        storageIssue = "privacy-removal-failed";
      }
    } else if (storageIssue !== "privacy-removed") {
      storageIssue = "session-only";
    }
  }
  window.dispatchEvent(new Event(eventName));
}
// Explicit maintenance outside React's read-only snapshot. Do not create a
// storage key for non-users or delete unrelated keys when a write is denied.
export function pruneExpiredActivity(now = Date.now()) {
  if (typeof window === "undefined" || sessionOnly) return;
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY);
    if (!raw) return;
    let value;
    try { value = JSON.parse(raw); } catch { return; }
    if (!value || !Array.isArray(value.history) || !value.history.some((entry: HistoryRecord | null) =>
      entry && typeof entry.at === "number" && entry.at < now - MAX_AGE)) return;
    const normalized = normalizeWorkspace(value, now);
    const nextRaw = JSON.stringify(normalized);
    try {
      localStorage.setItem(WORKSPACE_KEY, nextRaw);
      cached = normalized;
      rawCache = nextRaw;
      storageIssue = null;
    } catch {
      // No automatic removal of favorites or unrelated preferences. Warn and
      // stop recording in this tab until explicit privacy retry.
      cached = withoutActivity(normalized);
      sessionOnly = true;
      storageIssue = "privacy-removal-failed";
    }
    window.dispatchEvent(new Event(eventName));
  } catch {
    // Existing readWorkspace path handles unavailable storage.
    readWorkspace();
    window.dispatchEvent(new Event(eventName));
  }
}

export function subscribeWorkspace(listener: () => void) {
  const sync = (event: StorageEvent) => { if (event.key === WORKSPACE_KEY || event.key === null) listener(); };
  window.addEventListener(eventName, listener);
  window.addEventListener("storage", sync);
  return () => { window.removeEventListener(eventName, listener); window.removeEventListener("storage", sync); };
}
export function toggleFavorite(path: ToolPath) {
  if (!toolPath(path)) return;
  const current = readWorkspace();
  write({ ...current, favorites: current.favorites.includes(path) ? current.favorites.filter(p => p !== path) : [path, ...current.favorites] });
}
export function setTracking(tracking: boolean) {
  const current = readWorkspace();
  write({ ...current, tracking, recent: tracking ? current.recent : [], history: tracking ? current.history : [] }, !tracking);
}
export function visitTool(path: ToolPath) {
  if (!toolPath(path)) return;
  const current = readWorkspace();
  if (current.tracking && current.recent[0] !== path) write({ ...current, recent: [path, ...current.recent.filter(p => p !== path)] });
}
export function recordOutcome(entry: { kind: "local" | "server"; operation: string; status: string }) {
  if (typeof window === "undefined") return;
  const current = readWorkspace();
  if (!current.tracking || !outcome(entry.status)) return;
  const operation: Operation = entry.kind === "server" ? "server-job" : OPERATIONS.includes(entry.operation as Operation) && entry.operation !== "server-job" ? entry.operation as Operation : "local-operation";
  write({ ...current, history: [{ kind: entry.kind, operation, status: entry.status, at: Date.now() }, ...current.history] });
}
export function clearActivity() {
  write({ ...readWorkspace(), recent: [], history: [] }, true);
}
export function clearFavorites() { write({ ...readWorkspace(), favorites: [] }); }
