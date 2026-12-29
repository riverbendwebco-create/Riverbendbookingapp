import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { api, ApiError, setSignedOutHandler, setToken } from "./api";
import { setDashboard } from "./dashboard";
import { load, save } from "./storage";
import type { Me } from "./types";

type Mode = "book" | "owner";
interface Session {
  ready: boolean;
  me: Me | null;
  /** "owner" shows the business tools; "book" shows the customer side. */
  mode: Mode;
  setMode: (mode: Mode) => void;
  signIn: (path: string, body: unknown) => Promise<Me>;
  signOut: () => Promise<void>;
  /** Fetches the profile again, such as after a first booking adds their name. */
  refreshMe: () => Promise<unknown>;
  /** After the account is deleted there is nothing left to sign out of. */
  forget: () => Promise<void>;
}
const Context = createContext<Session | null>(null);
export const useSession = () => useContext(Context)!;

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [me, setMe] = useState<Me | null>(null);
  const [mode, setModeState] = useState<Mode>("book");

  const setMode = useCallback((next: Mode) => {
    setModeState(next);
    void save("mode", next);
  }, []);
  const forget = useCallback(async () => {
    setToken(null);
    setMe(null);
    setDashboard(null);
    setModeState("book");
    await Promise.all([save("token", null), save("me", null), save("mode", null)]);
  }, []);
  const loadMe = useCallback(async () => {
    const next = await api<Me>("/users/me");
    setMe(next);
    await save("me", JSON.stringify(next));
    return next;
  }, []);

  useEffect(() => {
    setSignedOutHandler(() => void forget());
    void (async () => {
      try {
        const [token, saved, savedMode] = await Promise.all([load("token"), load("me"), load("mode")]);
        if (!token) return;
        setToken(token);
        if (saved) setMe(JSON.parse(saved) as Me);
        if (savedMode === "owner") setModeState("owner");
        // Show the saved name right away, then check it. Being offline is not a reason to sign out.
        const fresh = loadMe();
        if (saved) void fresh.catch(() => {});
        else await fresh;
      } catch (error) {
        if (!(error instanceof ApiError)) await forget();
      } finally {
        setReady(true);
      }
    })();
  }, [forget, loadMe]);

  const signIn = useCallback(
    async (path: string, body: unknown) => {
      const result = await api<{ token: string }>(path, "POST", body);
      setToken(result.token);
      await save("token", result.token);
      const next = await loadMe();
      setMode(next.membership ? "owner" : "book");
      return next;
    },
    [loadMe, setMode],
  );
  const signOut = useCallback(async () => {
    // Stops this phone's notifications. If that fails, still sign out here.
    await api("/auth/logout", "POST").catch(() => {});
    await forget();
  }, [forget]);

  const value = useMemo(
    () => ({ ready, me, mode: me?.membership ? mode : ("book" as const), setMode, signIn, signOut, forget, refreshMe: loadMe }),
    [ready, me, mode, setMode, signIn, signOut, forget, loadMe],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
