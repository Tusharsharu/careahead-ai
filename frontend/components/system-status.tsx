"use client";

import { useCallback, useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getHealth, type DatabaseStatus } from "@/lib/api";
import { cn } from "@/lib/utils";

type State =
  | { kind: "loading" }
  | { kind: "error" }
  | { kind: "ok"; database: DatabaseStatus };

type Tone = "good" | "bad" | "waiting";

const DATABASE_TEXT: Record<DatabaseStatus, { text: string; tone: Tone }> = {
  connected: { text: "Connected", tone: "good" },
  not_connected: { text: "Not connected", tone: "bad" },
  not_configured: { text: "Not connected", tone: "bad" },
};

function StatusRow({ label, text, tone }: { label: string; text: string; tone: Tone }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <span className="text-muted-foreground">{label}</span>
      <span className="flex items-center gap-2 text-right font-medium">
        <span
          aria-hidden
          className={cn(
            "size-2 shrink-0 rounded-full",
            tone === "good" && "bg-emerald-500",
            tone === "bad" && "bg-amber-500",
            tone === "waiting" && "animate-pulse bg-slate-300"
          )}
        />
        {text}
      </span>
    </div>
  );
}

export function SystemStatus() {
  const [state, setState] = useState<State>({ kind: "loading" });

  const check = useCallback(async () => {
    setState({ kind: "loading" });
    try {
      const health = await getHealth();
      setState({ kind: "ok", database: health.database });
    } catch {
      setState({ kind: "error" });
    }
  }, []);

  useEffect(() => {
    // Initial check on mount; the state update happens after the fetch resolves.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
  }, [check]);

  let api: { text: string; tone: Tone };
  let database: { text: string; tone: Tone };
  if (state.kind === "loading") {
    api = database = { text: "Checking…", tone: "waiting" };
  } else if (state.kind === "error") {
    api = { text: "Not reachable", tone: "bad" };
    database = { text: "Unknown", tone: "bad" };
  } else {
    api = { text: "Connected", tone: "good" };
    database = DATABASE_TEXT[state.database];
  }

  return (
    <Card size="sm">
      <CardHeader className="flex items-center justify-between">
        <CardTitle>System status</CardTitle>
        <Button
          variant="ghost"
          size="icon"
          onClick={check}
          disabled={state.kind === "loading"}
          aria-label="Check again"
          className="size-11"
        >
          <RefreshCw className={cn("size-4", state.kind === "loading" && "animate-spin")} />
        </Button>
      </CardHeader>
      <CardContent className="text-sm" aria-live="polite">
        <StatusRow label="API" {...api} />
        <StatusRow label="Database" {...database} />
        {state.kind === "ok" && state.database === "not_configured" && (
          <p className="mt-2 text-xs text-muted-foreground">
            DATABASE_URL is not set in backend/.env.
          </p>
        )}
        {state.kind === "ok" && state.database === "not_connected" && (
          <p className="mt-2 text-xs text-muted-foreground">
            The database could not be reached. Check DATABASE_URL in backend/.env.
          </p>
        )}
        {state.kind === "error" && (
          <p className="mt-2 text-xs text-muted-foreground">
            Could not reach the backend. Is it running on port 8000?
          </p>
        )}
      </CardContent>
    </Card>
  );
}
