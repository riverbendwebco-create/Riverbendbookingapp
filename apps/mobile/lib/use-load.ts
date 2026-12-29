import { useFocusEffect } from "expo-router";
import { useCallback, useRef, useState } from "react";
import { api, messageOf } from "./api";

/** Loads when the screen comes into view, and again on pull-to-refresh. Keeps the last good data if a refresh fails. */
export function useLoad<T>(path: string | null, onData?: (data: T) => void) {
  const [state, setState] = useState<{ path: string; data: T } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(path);
  latest.current = path;

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api<T>(path);
      if (latest.current !== path) return;
      setState({ path, data });
      onData?.(data);
      setError(null);
    } catch (e) {
      if (latest.current === path) setError(messageOf(e));
    }
  }, [path, onData]);
  useFocusEffect(useCallback(() => void reload(), [reload]));
  const refresh = useCallback(async () => {
    setRefreshing(true);
    await reload();
    setRefreshing(false);
  }, [reload]);
  return { data: state && state.path === path ? state.data : null, error, reload, refresh, refreshing };
}

/** Runs one action at a time and keeps its error message. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (task: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await task();
    } catch (e) {
      setError(messageOf(e));
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}
