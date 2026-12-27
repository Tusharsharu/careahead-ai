"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { api, type FollowUp } from "@/lib/api";

/** Home screen: shown only when a follow-up is due. */
export function FollowUpBanner() {
  const [due, setDue] = useState(0);

  useEffect(() => {
    api<FollowUp[]>("/follow-ups").then(
      (list) => setDue(list.filter((f) => f.due).length),
      () => setDue(0)
    );
  }, []);

  if (due === 0) return null;
  return (
    <Link
      href="/check-ins"
      className="flex min-h-14 items-center gap-3 rounded-xl bg-amber-50 px-4 text-sm ring-1 ring-amber-200 active:scale-[0.98]"
    >
      <CalendarClock className="size-5 shrink-0 text-amber-600" aria-hidden />
      <span>
        <span className="block font-medium">How are you feeling now?</span>
        <span className="text-muted-foreground">You have a follow-up to answer.</span>
      </span>
    </Link>
  );
}
