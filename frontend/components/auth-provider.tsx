"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { api, ApiError, WAKE_UP_TIMEOUT_MS, type Me } from "@/lib/api";
import { AppLogo } from "@/components/app-logo";
import { Button } from "@/components/ui/button";

/** Screens you can open without signing in. */
export const PUBLIC_PATHS = ["/welcome", "/login", "/signup"];
export const CONSENT_PATH = "/consent";

type AuthState = { kind: "loading" } | { kind: "error"; message: string } | { kind: "ready"; me: Me | null };

type AuthContextValue = {
  me: Me | null;
  setMe: (me: Me | null) => void;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const value = useContext(AuthContext);
  if (!value) throw new Error("useAuth must be used inside AuthProvider");
  return value;
}

/** Where should this person be? Returns a path to go to, or null to stay. */
function redirectFor(me: Me | null, pathname: string): string | null {
  const isPublic = PUBLIC_PATHS.includes(pathname);
  if (!me) return isPublic ? null : "/welcome";
  if (isPublic) return me.needs_consent ? CONSENT_PATH : "/";
  if (me.needs_consent && pathname !== CONSENT_PATH) return CONSENT_PATH;
  if (!me.needs_consent && pathname === CONSENT_PATH) return "/";
  return null;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ kind: "loading" });
  const pathname = usePathname();
  const router = useRouter();

  const refresh = useCallback(async () => {
    try {
      // The first call may have to wake the server up, so it waits longer.
      const me = await api<Me>("/auth/me", { timeoutMs: WAKE_UP_TIMEOUT_MS });
      setState({ kind: "ready", me });
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) {
        setState({ kind: "ready", me: null });
      } else {
        setState({
          kind: "error",
          message: error instanceof Error ? error.message : "Something went wrong.",
        });
      }
    }
  }, []);

  useEffect(() => {
    // Check who is signed in once, when the app opens.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    refresh();
  }, [refresh]);

  const target = state.kind === "ready" ? redirectFor(state.me, pathname) : null;

  useEffect(() => {
    if (target) router.replace(target);
  }, [target, router]);

  const setMe = useCallback((me: Me | null) => setState({ kind: "ready", me }), []);

  // The screens are always rendered (Next.js needs this to check fast navigation),
  // but stay hidden behind a loading cover until we know who is signed in.
  const blocked = state.kind !== "ready" || target !== null;

  return (
    <AuthContext.Provider value={{ me: state.kind === "ready" ? state.me : null, setMe, refresh }}>
      <div hidden={blocked}>{children}</div>
      {state.kind === "error" ? (
        <FullScreen>
          <h1 className="text-xl font-semibold tracking-tight">We couldn&apos;t connect</h1>
          <p className="max-w-xs text-sm text-muted-foreground">
            Please check your internet connection and try again.
          </p>
          <Button
            className="mt-4 h-12 rounded-full px-8 text-base"
            onClick={() => {
              setState({ kind: "loading" });
              refresh();
            }}
          >
            Try again
          </Button>
        </FullScreen>
      ) : (
        blocked && (
          <FullScreen animate>
            <h1 className="text-2xl font-semibold tracking-tight">Welcome to CareAhead</h1>
            <p className="text-base text-muted-foreground">Getting things ready for you…</p>
            {state.kind === "loading" && <SlowNote />}
          </FullScreen>
        )
      )}
    </AuthContext.Provider>
  );
}

/** Shown only if opening takes a while (the free server can take up to a minute to start). */
function SlowNote() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div role="status" className={slow ? "splash-fade-in mt-6 space-y-6" : "invisible mt-6 space-y-6"}>
      <p className="mx-auto max-w-[17rem] text-sm leading-relaxed text-muted-foreground">
        Your care journey is just about to begin. This may take up to a minute.
      </p>
      <p className="text-sm text-muted-foreground">Thank you for your patience ❤️</p>
    </div>
  );
}

function FullScreen({ children, animate = false }: { children: React.ReactNode; animate?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-2 px-8 pb-16 text-center">
      <div className="relative mb-8">
        {animate && <span aria-hidden className="splash-ring absolute inset-0 rounded-[28%] bg-primary/25" />}
        <AppLogo className={animate ? "splash-beat relative size-24 shadow-lg shadow-primary/20" : "relative size-24"} />
      </div>
      {children}
      {animate && (
        <div aria-hidden className="mt-8 flex gap-1.5">
          {[0, 1, 2].map((i) => (
            <span key={i} className="splash-dot size-2 rounded-full bg-primary" style={{ animationDelay: `${i * 160}ms` }} />
          ))}
        </div>
      )}
    </div>
  );
}
