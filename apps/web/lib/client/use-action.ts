"use client";
import { useCallback, useRef, useState } from "react";
import { RequestError } from "./request";

/** Runs one request at a time and keeps its error for display. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const running = useRef(false);
  const run = useCallback(async (task: () => Promise<void>): Promise<boolean> => {
    if (running.current) return false;
    running.current = true;
    setBusy(true);
    setError(null);
    try {
      await task();
      return true;
    } catch (e) {
      if (!(e instanceof RequestError)) console.error(e);
      setError(e instanceof RequestError ? e.message : "Something went wrong. Please try again.");
      return false;
    } finally {
      running.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, setError, run };
}
