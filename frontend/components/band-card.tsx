"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Activity, Watch } from "lucide-react";
import { DemoTag, IconBubble, RowLink, Tile } from "@/components/ui-kit";
import { api, type Band } from "@/lib/api";

/** Home screen: connect the demo band, or show its latest insight. */
export function BandCard() {
  const [band, setBand] = useState<Band | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    api<Band>("/band").then(setBand, () => setFailed(true));
  }, []);

  if (failed) return null;
  if (!band) return <div className="h-16 animate-pulse rounded-2xl bg-muted" />;

  if (!band.connected) {
    return (
      <RowLink
        href="/band"
        icon={Watch}
        title="Connect fitness band"
        detail="Compare sleep, heart rate and steps"
        end={<DemoTag />}
      />
    );
  }

  if (!band.insight?.check_in) {
    return (
      <RowLink
        href="/band"
        icon={Watch}
        title="Fitness band"
        detail={band.insight?.enough_data ? "Looks like your usual" : "Not enough days of data yet"}
        end={<DemoTag />}
      />
    );
  }

  // Something changed: show what, and offer a check-in.
  return (
    <Tile className="space-y-3 bg-amber-50 ring-amber-200">
      <div className="flex items-center gap-3">
        <IconBubble icon={Activity} className="bg-amber-100 text-amber-700" />
        <div className="min-w-0 flex-1">
          <p className="text-[0.95rem] font-medium">Different from your usual</p>
          <p className="text-sm text-muted-foreground">From your fitness band</p>
        </div>
        <DemoTag />
      </div>
      <ul className="space-y-1.5 text-sm">
        {band.insight.changes.map((c) => (
          <li key={c.metric} className="flex gap-2">
            <span aria-hidden className="mt-2 size-1.5 shrink-0 rounded-full bg-amber-500" />
            {c.text}
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Link
          href="/chat"
          className="flex min-h-11 flex-1 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground active:scale-[0.98]"
        >
          Check in now
        </Link>
        <Link
          href="/band"
          className="flex min-h-11 items-center justify-center rounded-full bg-white px-4 text-sm font-medium ring-1 ring-black/10 active:scale-[0.98]"
        >
          Details
        </Link>
      </div>
    </Tile>
  );
}
