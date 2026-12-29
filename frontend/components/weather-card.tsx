"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CloudSun, MapPin, TriangleAlert, Wind } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/components/auth-provider";
import { DemoTag, Section, Tile } from "@/components/ui-kit";
import { api, type Environment } from "@/lib/api";
import { cn } from "@/lib/utils";

/** Colour for a US AQI value: green, amber, or red from "unhealthy for sensitive groups" up. */
function aqiColour(aqi: number, poor: boolean) {
  if (poor) return "text-red-700";
  if (aqi <= 50) return "text-emerald-700";
  return "text-amber-700";
}

/** Home screen: today's weather and air quality for the user's city, and any alert. */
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

  const city = data?.city;

  return (
    <Section
      title="Today"
      action={
        city && (
          <span className="flex items-center gap-1 text-sm text-muted-foreground">
            <MapPin className="size-3.5" aria-hidden />
            {city.name}
          </span>
        )
      }
    >
      {!data && !failed && <div className="h-28 animate-pulse rounded-2xl bg-muted" />}

      {failed && <Tile className="text-sm text-muted-foreground">Weather could not load right now.</Tile>}

      {data && !data.location_consent && (
        <Tile className="space-y-3">
          <p className="text-sm text-muted-foreground">
            See local weather and air-quality alerts. We only use the city you pick, not your exact location.
          </p>
          <Button onClick={allowLocation} disabled={busy} variant="outline" className="h-11 w-full rounded-full">
            {busy ? "Saving…" : "Allow location use"}
          </Button>
        </Tile>
      )}

      {data?.location_consent && !city && (
        <Link
          href="/profile#location"
          className="flex min-h-12 items-center justify-center rounded-2xl bg-card text-sm font-medium text-primary ring-1 ring-black/[0.06]"
        >
          Pick your city
        </Link>
      )}

      {data && city && (
        <div className="grid grid-cols-2 gap-3">
          <Tile className="flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <CloudSun className="size-4 text-primary" aria-hidden />
              Weather
            </span>
            {data.weather ? (
              <>
                <span className="text-3xl font-semibold tracking-tight">
                  {Math.round(data.weather.temperature_c)}°C
                </span>
                <span className="truncate text-sm text-muted-foreground">{data.weather.description}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Not available now</span>
            )}
          </Tile>

          <Tile className="flex flex-col gap-1">
            <span className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
              <Wind className="size-4 text-primary" aria-hidden />
              Air quality
              {data.air?.demo && <DemoTag className="ml-auto" />}
            </span>
            {data.air ? (
              <>
                <span className={cn("text-3xl font-semibold tracking-tight", aqiColour(data.air.us_aqi, data.air.poor))}>
                  {data.air.us_aqi}
                </span>
                <span className="truncate text-sm text-muted-foreground">AQI · {data.air.category}</span>
              </>
            ) : (
              <span className="text-sm text-muted-foreground">Not available now</span>
            )}
          </Tile>
        </div>
      )}

      {data?.alert && <AlertNote text={data.alert} />}

      {data && city && (
        <p className="px-1 text-xs text-muted-foreground">
          {data.air?.demo ? "Air quality is a fixed demo value for this demo user. " : ""}
          Source: OpenWeatherMap. AQI from PM2.5, US EPA scale.
        </p>
      )}
    </Section>
  );
}

/** The air-quality alert, shortened to two lines until tapped. */
function AlertNote({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  return (
    <button
      type="button"
      onClick={() => setOpen(!open)}
      aria-expanded={open}
      className="flex w-full gap-3 rounded-2xl bg-amber-50 p-4 text-left text-sm ring-1 ring-amber-200"
    >
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-amber-600" aria-hidden />
      <span className="min-w-0 flex-1">
        <span className="block font-semibold text-amber-900">Air quality alert</span>
        <span className={cn("mt-0.5 block text-amber-900/85", !open && "line-clamp-2")}>{text}</span>
        <span className="mt-1 block font-medium text-amber-800">{open ? "Show less" : "Read more"}</span>
      </span>
    </button>
  );
}
