"use client";

import { useEffect, useState } from "react";
import { ClipboardCheck } from "lucide-react";
import { RowLink } from "@/components/ui-kit";
import { api, formatTime, type LastCheck } from "@/lib/api";
import { LEVEL_STYLE } from "@/lib/levels";
import { cn } from "@/lib/utils";

/** The level of the latest check-in. Shows nothing until there is one. */
export function LastCheckCard() {
  const [last, setLast] = useState<LastCheck | undefined>(undefined);

  useEffect(() => {
    api<LastCheck>("/chat/last").then(setLast, () => setLast(null));
  }, []);

  if (!last) return null;
  const level = LEVEL_STYLE[last.level];

  return (
    <RowLink
      href="/check-ins"
      icon={ClipboardCheck}
      title={
        <span className="flex items-center gap-2">
          <span className={cn("size-2.5 shrink-0 rounded-full", level.dot)} aria-hidden />
          {level.title}
        </span>
      }
      detail={`Last check · ${formatTime(last.created_at)}`}
    />
  );
}
