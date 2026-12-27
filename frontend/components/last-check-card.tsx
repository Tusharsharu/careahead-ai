"use client";

import { useEffect, useState } from "react";
import { Card, CardContent } from "@/components/ui/card";
import { api, formatTime, type LastCheck, type Level } from "@/lib/api";
import { cn } from "@/lib/utils";

const LEVEL_TEXT: Record<Level, { label: string; dot: string }> = {
  green: { label: "Green: low concern", dot: "bg-emerald-500" },
  yellow: { label: "Yellow: talk to a doctor soon", dot: "bg-amber-500" },
  red: { label: "Red: urgent", dot: "bg-red-500" },
};

/** The level of the latest check-in. Shows nothing until there is one. */
export function LastCheckCard() {
  const [last, setLast] = useState<LastCheck | undefined>(undefined);

  useEffect(() => {
    api<LastCheck>("/chat/last").then(setLast, () => setLast(null));
  }, []);

  if (!last) return null;
  const level = LEVEL_TEXT[last.level];
  const when = formatTime(last.created_at);

  return (
    <Card size="sm">
      <CardContent className="flex items-center gap-3">
        <span className={cn("size-3 shrink-0 rounded-full", level.dot)} aria-hidden />
        <div>
          <p className="text-sm font-medium">Last check-in: {level.label}</p>
          <p className="text-xs text-muted-foreground">{when}</p>
        </div>
      </CardContent>
    </Card>
  );
}
