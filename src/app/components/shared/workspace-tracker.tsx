"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useLocale } from "next-intl";
import { Star } from "lucide-react";
import { usePathname } from "@/i18n/navigation";
import { Button } from "@/app/components/ui/button";
import { pickText } from "@/lib/localized-text";
import { readWorkspace, serverWorkspace, readWorkspaceStorageIssue, serverWorkspaceStorageIssue, subscribeWorkspace, toggleFavorite, toolPath, visitTool, pruneExpiredActivity } from "@/lib/personal-workspace";

export function useWorkspace() {
  return useSyncExternalStore(subscribeWorkspace, readWorkspace, serverWorkspace);
}

export function useWorkspaceStorageIssue() {
  return useSyncExternalStore(subscribeWorkspace, readWorkspaceStorageIssue, serverWorkspaceStorageIssue);
}

// Track only the opt-in flag; favorites/history changes need not rerender the global tracker.
const readTracking = () => readWorkspace().tracking;
const serverTracking = () => serverWorkspace().tracking;

export function WorkspaceTracker() {
  const path = usePathname();
  const tracking = useSyncExternalStore(subscribeWorkspace, readTracking, serverTracking);
  useEffect(() => {
    const tool = toolPath(path);
    if (tracking && tool) visitTool(tool);
  }, [path, tracking]);
  useEffect(() => {
    const prune = () => pruneExpiredActivity();
    const visible = () => { if (document.visibilityState === "visible") prune(); };
    prune();
    const interval = window.setInterval(visible, 60 * 60 * 1000);
    window.addEventListener("focus", prune);
    document.addEventListener("visibilitychange", visible);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", prune);
      document.removeEventListener("visibilitychange", visible);
    };
  }, []);
  return null;
}

export function FavoriteToolButton({ path }: { path: string }) {
  const locale = useLocale();
  const { favorites } = useWorkspace();
  const tool = toolPath(path);
  if (!tool) return null;
  const selected = favorites.includes(tool);
  return <Button variant="secondary" size="compact" aria-pressed={selected} onClick={() => toggleFavorite(tool)}>
    <Star aria-hidden="true" className={"size-4 " + (selected ? "fill-current" : "")} />
    {pickText(locale, selected ? { en: "Remove from favorites", vi: "Bỏ yêu thích", de: "Aus Favoriten entfernen" } : { en: "Add to favorites", vi: "Thêm vào yêu thích", de: "Zu Favoriten hinzufügen" })}
  </Button>;
}
