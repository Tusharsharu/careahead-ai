"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Footprints, HeartPulse, MessageCircle, Moon, ShieldCheck } from "lucide-react";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, type Band, type BandDay } from "@/lib/api";
import { cn } from "@/lib/utils";

const PERMISSIONS = [
  { icon: HeartPulse, title: "Resting heart rate", text: "One number a day, in beats per minute." },
  { icon: Moon, title: "Sleep", text: "How long you slept each night." },
  { icon: Footprints, title: "Steps", text: "How many steps you walked each day." },
];

export default function BandPage() {
  const [band, setBand] = useState<Band | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setBand(await api<Band>("/band"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load band data.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function run(action: () => Promise<Band | void>) {
    setBusy(true);
    setError(null);
    try {
      const result = await action();
      setBand(result ?? { connected: false, demo: true, days: [], insight: null });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
    }
    setBusy(false);
  }

  return (
    <>
      <ScreenHeader title="Fitness band" subtitle="Demo: uses sample data, not a real band" />
      <div className="space-y-4 px-5 pt-2">
        <Link href="/" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4" aria-hidden />
          Home
        </Link>

        {!band && !error && <div className="h-64 animate-pulse rounded-xl bg-muted" />}
        <FormError message={error} />

        {band && !band.connected && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Connect Band (Demo) <Badge variant="secondary">Demo</Badge>
              </CardTitle>
              <CardDescription>
                There is no real band in this prototype. Connecting loads 14 days of sample data so you can see how
                insights work.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sm font-medium">CareAhead would read:</p>
              <ul className="space-y-3">
                {PERMISSIONS.map(({ icon: Icon, title, text }) => (
                  <li key={title} className="flex gap-3">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <div>
                      <p className="text-sm font-medium">{title}</p>
                      <p className="text-sm text-muted-foreground">{text}</p>
                    </div>
                  </li>
                ))}
              </ul>
              <p className="flex gap-2 rounded-xl bg-muted/60 p-3 text-sm">
                <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                We compare your recent days with your own usual. Band data can never cancel or lower a warning from your
                check-ins. You can disconnect and delete it at any time.
              </p>
              <Button
                onClick={() => run(() => api<Band>("/band/connect", { method: "POST" }))}
                disabled={busy}
                className="h-12 w-full rounded-xl text-base"
              >
                {busy ? "Connecting…" : "Allow and connect"}
              </Button>
              <Link href="/" className="flex min-h-11 items-center justify-center text-sm font-medium text-muted-foreground">
                Not now
              </Link>
            </CardContent>
          </Card>
        )}

        {band?.connected && (
          <>
            <InsightCard band={band} />
            <MetricCard title="Sleep" unit="h" days={band.days} value={(d) => d.sleep_minutes / 60} digits={1} />
            <MetricCard title="Resting heart rate" unit="bpm" days={band.days} value={(d) => d.resting_hr} />
            <MetricCard title="Steps" unit="" days={band.days} value={(d) => d.steps} />
            <Button
              variant="ghost"
              onClick={() => run(() => api("/band", { method: "DELETE" }))}
              disabled={busy}
              className="h-11 w-full rounded-xl text-destructive hover:text-destructive"
            >
              {busy ? "Disconnecting…" : "Disconnect and delete band data"}
            </Button>
          </>
        )}
      </div>
    </>
  );
}

function InsightCard({ band }: { band: Band }) {
  const insight = band.insight;
  if (!insight?.check_in) {
    return (
      <Card size="sm">
        <CardContent className="text-sm">
          <p className="font-medium">No changes to flag</p>
          <p className="text-muted-foreground">
            {insight?.enough_data
              ? "Your last 3 days look like your usual."
              : "We need at least 10 days of data to compare with your usual."}
          </p>
        </CardContent>
      </Card>
    );
  }
  return (
    <Card size="sm" className="bg-amber-50 ring-amber-200">
      <CardContent className="space-y-3 text-sm">
        <p className="font-medium">What changed</p>
        <ul className="list-disc space-y-1 pl-5">
          {insight.changes.map((c) => (
            <li key={c.metric}>{c.text}</li>
          ))}
        </ul>
        <p className="font-medium">Why we show this</p>
        <p>{insight.why_shown}</p>
        <Link
          href="/chat"
          className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground"
        >
          <MessageCircle className="size-4" aria-hidden />
          Check in: how are you feeling?
        </Link>
      </CardContent>
    </Card>
  );
}

/** 14 small bars, oldest on the left. The last 3 days (the ones we compare) are darker. */
function MetricCard({
  title,
  unit,
  days,
  value,
  digits = 0,
}: {
  title: string;
  unit: string;
  days: BandDay[];
  value: (d: BandDay) => number;
  digits?: number;
}) {
  const values = days.map(value);
  const low = Math.min(...values) * 0.85;
  const high = Math.max(...values);
  const latest = values.at(-1) ?? 0;
  const format = (v: number) => `${v.toLocaleString("en-IN", { maximumFractionDigits: digits })}${unit ? ` ${unit}` : ""}`;

  return (
    <Card size="sm">
      <CardContent className="space-y-2">
        <div className="flex items-baseline justify-between">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-sm text-muted-foreground">Today: {format(latest)}</p>
        </div>
        <div className="flex h-16 items-end gap-1" role="img" aria-label={`${title} for the last 14 days`}>
          {values.map((v, i) => (
            <div
              key={days[i].day}
              title={`${days[i].day}: ${format(v)}`}
              className={cn("flex-1 rounded-sm", i >= values.length - 3 ? "bg-primary" : "bg-primary/30")}
              style={{ height: `${high === low ? 100 : 15 + ((v - low) / (high - low)) * 85}%` }}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">Last 14 days. Darker bars are the last 3 days.</p>
      </CardContent>
    </Card>
  );
}
