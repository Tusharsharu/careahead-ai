"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CloudSun, MapPin, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useAuth } from "@/components/auth-provider";
import { api, type Environment } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Colour for a US AQI value: green, amber, or red from "unhealthy for sensitive groups" up. */
function aqiColour(aqi: number, poor: boolean) {
  if (poor) return "bg-red-100 text-red-800";
  if (aqi <= 50) return "bg-emerald-100 text-emerald-800";
  return "bg-amber-100 text-amber-800";
}

export function WeatherCard() {
  const { refresh } = useAuth();
  const [data, setData] = useState<Environment | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      setData(await api<Environment>("/environment"));
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function allowLocation() {
    setBusy(true);
    try {
      await api("/consent/location", { method: "POST", body: { granted: true } });
      await refresh();
      await load();
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  return (
    <Card size="sm">
      <CardContent className="space-y-3">
        <div className="flex items-center gap-2">
          <span className="flex size-10 items-center justify-center rounded-xl bg-accent text-primary" aria-hidden>
            <CloudSun className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="font-medium">Weather & air quality</p>
            {data?.city && (
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <MapPin className="size-3" aria-hidden />
                {data.city.name}
              </p>
            )}
          </div>
        </div>

        {!data && !failed && <div className="h-14 animate-pulse rounded-xl bg-muted" />}

        {failed && <p className="text-sm text-muted-foreground">Could not load this right now.</p>}

        {data && !data.location_consent && (
          <div className="space-y-2">
            <p className="text-sm text-muted-foreground">
              Allow location use to see local weather and air-quality alerts. We only use the city you pick.
            </p>
            <Button onClick={allowLocation} disabled={busy} variant="outline" className="h-11 w-full rounded-xl">
              {busy ? "Saving…" : "Allow location use"}
            </Button>
          </div>
        )}

        {data?.location_consent && !data.city && (
          <Link
            href="/profile#location"
            className="flex min-h-11 items-center justify-center rounded-xl border text-sm font-medium"
          >
            Pick your city
          </Link>
        )}

        {data?.city && (
          <div className="flex flex-wrap items-center gap-2">
            {data.weather ? (
              <span className="text-2xl font-semibold">
                {Math.round(data.weather.temperature_c)}°C
                <span className="ml-2 text-sm font-normal text-muted-foreground">{data.weather.description}</span>
              </span>
            ) : (
              <span className="text-sm text-muted-foreground">Weather not available right now.</span>
            )}
            {data.air && (
              <span className={cn("ml-auto rounded-full px-3 py-1 text-xs font-medium", aqiColour(data.air.us_aqi, data.air.poor))}>
                AQI {data.air.us_aqi} · {data.air.category}
              </span>
            )}
          </div>
        )}

        {data?.air?.demo && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Badge variant="secondary">Demo</Badge>
            Fixed demo air quality for this demo user, not today&apos;s real value.
          </p>
        )}

        {data?.alert && (
          <div className="flex gap-2 rounded-xl bg-amber-50 p-3 text-sm ring-1 ring-amber-200">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" aria-hidden />
            <p>{data.alert}</p>
          </div>
        )}

        {data?.city && <p className="text-xs text-muted-foreground">Source: OpenWeatherMap. AQI is worked out from PM2.5 on the US EPA scale.</p>}
      </CardContent>
    </Card>
  );
}
