"use client";

import { useEffect, useSyncExternalStore } from "react";
import { usePathname } from "@/i18n/navigation";
import { readWorkspace, serverWorkspace, readWorkspaceStorageIssue, serverWorkspaceStorageIssue, subscribeWorkspace, toolPath, visitTool, pruneExpiredActivity } from "@/lib/personal-workspace";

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
