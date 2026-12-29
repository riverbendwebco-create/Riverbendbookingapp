import { useSyncExternalStore } from "react";
import type { Dashboard } from "./types";
import { useLoad } from "./use-load";

/** The last dashboard that loaded, so edit screens open with their data already there. */
let latest: Dashboard | null = null;
const listeners = new Set<() => void>();
export function setDashboard(next: Dashboard | null) {
  if (next === latest) return;
  latest = next;
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

export function useDashboard() {
  const loaded = useLoad<Dashboard>("/owner/dashboard", setDashboard);
  const data = useSyncExternalStore(subscribe, () => latest);
  return { ...loaded, data };
}
