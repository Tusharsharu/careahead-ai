"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, MessageCircle, Watch } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { api, type Band } from "@/lib/api";

/** Home screen card: connect the demo band, or show its latest insight. */
export function BandCard() {
  const [band, setBand] = useState<Band | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<Band>("/band").then(setBand, () => setFailed(true));
  }, []);

  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary" aria-hidden>
            <Watch className="size-5" />
          </span>
          <p className="flex-1 font-medium">Fitness band</p>
          <Badge variant="secondary">Demo</Badge>
        </div>

        {!band && !failed && <div className="h-14 animate-pulse rounded-xl bg-muted" />}
        {failed && <p className="text-sm text-muted-foreground">Could not load this right now.</p>}

        {band && !band.connected && (
          <>
            <p className="text-sm text-muted-foreground">
              See how your sleep, heart rate and steps compare with your own usual. Uses sample data.
            </p>
            <Link
              href="/band"
              className="flex min-h-11 items-center justify-center rounded-xl border text-sm font-medium"
            >
              Connect Band (Demo)
            </Link>
          </>
        )}

        {band?.connected && band.insight?.check_in && (
          <div className="space-y-3 rounded-xl bg-amber-50 p-3 ring-1 ring-amber-200">
            <p className="flex items-center gap-2 text-sm font-medium">
              <Activity className="size-4 text-amber-600" aria-hidden />
              Something is different from your usual
            </p>
            <ul className="list-disc space-y-1 pl-5 text-sm">
              {band.insight.changes.map((c) => (
                <li key={c.metric}>{c.text}</li>
              ))}
            </ul>
            <p className="text-sm">How are you feeling? A quick check-in helps us tell you what to do next.</p>
            <Link
              href="/chat"
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary text-sm font-medium text-primary-foreground"
            >
              <MessageCircle className="size-4" aria-hidden />
              Check in now
            </Link>
          </div>
        )}

        {band?.connected && !band.insight?.check_in && (
          <p className="text-sm text-muted-foreground">
            {band.insight?.enough_data
              ? "Your last few days look like your usual. Nothing to flag."
              : "Not enough days of data yet."}
          </p>
        )}

        {band?.connected && (
          <Link href="/band" className="block text-center text-sm font-medium text-primary">
            See band details
          </Link>
        )}
      </CardContent>
    </Card>
  );
}
