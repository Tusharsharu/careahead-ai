"use client";

import { useEffect, useState } from "react";
import { CalendarClock } from "lucide-react";
import { RowLink } from "@/components/ui-kit";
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
    <RowLink
      href="/check-ins"
      icon={CalendarClock}
      iconClassName="bg-amber-100 text-amber-700"
      title="How are you feeling now?"
      detail="You have a follow-up to answer"
      className="bg-amber-50 ring-amber-200"
    />
  );
}
