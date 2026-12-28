"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, MessageCircle, Stethoscope } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  api,
  formatTime,
  type CheckInItem,
  type FollowUp,
  type FollowUpAnswer,
  type FollowUpOutcome,
} from "@/lib/api";
import { LEVEL_STYLE } from "@/lib/levels";
import { cn } from "@/lib/utils";

const ANSWERS: { value: FollowUpAnswer; label: string }[] = [
  { value: "better", label: "Better" },
  { value: "same", label: "Same" },
  { value: "worse", label: "Worse" },
];

const REVIEW_LABEL = { pending: "Review pending", approved: "Review approved", declined: "Review declined" };

export default function CheckInsPage() {
  const [history, setHistory] = useState<CheckInItem[] | null>(null);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [items, open] = await Promise.all([
        api<CheckInItem[]>("/check-ins"),
        api<FollowUp[]>("/follow-ups"),
      ]);
      setHistory(items);
      setFollowUps(open);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load your check-ins.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  const byId = new Map((history ?? []).map((c) => [c.id, c]));

  return (
    <>
      <ScreenHeader title="Check-ins" subtitle="Your follow-ups and past checks" />
      <div className="space-y-4 px-5 pt-2">
        <FormError message={error} />
        {!history && !error && <div className="h-40 animate-pulse rounded-xl bg-muted" />}

        {followUps.map((f) => (
          <FollowUpCard key={f.id} followUp={f} checkIn={byId.get(f.check_in_id)} onChange={load} />
        ))}

        {history && history.length === 0 && (
          <Card size="sm">
            <CardContent className="space-y-3 text-sm">
              <p>No check-ins yet. Your checks and follow-ups will show here.</p>
              <Link
                href="/chat"
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground"
              >
                <MessageCircle className="size-4" aria-hidden />
                Start a check-in
              </Link>
            </CardContent>
          </Card>
        )}

        {history && history.length > 0 && (
          <section className="space-y-2">
            <h2 className="text-sm font-medium text-muted-foreground">Past checks · tap one to see details</h2>
            {history.map((c) => (
              <Link
                key={c.id}
                href={`/check-ins/view?id=${c.id}`}
                className="flex items-start gap-3 rounded-xl bg-card px-3 py-3 ring-1 ring-foreground/10 transition-transform active:scale-[0.98]"
              >
                  <span className={cn("mt-1.5 size-3 shrink-0 rounded-full", LEVEL_STYLE[c.level].dot)} aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium">
                      {LEVEL_STYLE[c.level].label} · {formatTime(c.created_at)}
                    </p>
                    <p className="truncate text-sm text-muted-foreground">
                      {c.symptoms.length > 0 ? c.symptoms.join(", ") : "No symptoms noted"}
                    </p>
                    {c.follow_up?.answer && c.follow_up.answer !== "replaced" && (
                      <p className="text-xs text-muted-foreground">Follow-up: {c.follow_up.answer}</p>
                    )}
                    {c.review_status && (
                      <p className="mt-1 flex items-center gap-1.5 text-xs">
                        <Badge variant="secondary">Demo</Badge>
                        {REVIEW_LABEL[c.review_status]}
                      </p>
                    )}
                  </div>
                  <ChevronRight className="mt-1 size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ))}
          </section>
        )}
      </div>
    </>
  );
}

function FollowUpCard({
  followUp,
  checkIn,
  onChange,
}: {
  followUp: FollowUp;
  checkIn?: CheckInItem;
  onChange: () => void;
}) {
  const { me } = useAuth();
  const [outcome, setOutcome] = useState<FollowUpOutcome | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [reviewAsked, setReviewAsked] = useState(false);

  async function call<T>(path: string, body?: unknown): Promise<T | null> {
    setBusy(true);
    setError(null);
    try {
      return await api<T>(path, { method: "POST", body });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Something went wrong.");
      return null;
    } finally {
      setBusy(false);
    }
  }

  async function answer(value: FollowUpAnswer) {
    const result = await call<FollowUpOutcome>(`/follow-ups/${followUp.id}/answer`, { answer: value });
    if (result) setOutcome(result);
  }

  async function askDoctor() {
    if (await call(`/doctor/reviews`, { check_in_id: followUp.check_in_id })) setReviewAsked(true);
  }

  const when = checkIn ? formatTime(checkIn.created_at) : "your last check";

  return (
    <Card size="sm" className="bg-amber-50 ring-amber-200">
      <CardContent className="space-y-3 text-sm">
        <p className="flex items-center gap-2 font-medium">
          <CalendarClock className="size-4 text-amber-600" aria-hidden />
          Follow-up for {when}
        </p>
        {checkIn && checkIn.symptoms.length > 0 && (
          <p className="text-muted-foreground">You told us about: {checkIn.symptoms.join(", ")}</p>
        )}

        {outcome ? (
          <>
            <p>{outcome.message}</p>
            {outcome.next === "new_check" && (
              <Link
                href="/chat"
                className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground"
              >
                <MessageCircle className="size-4" aria-hidden />
                Start a new check
              </Link>
            )}
            {outcome.next === "doctor" &&
              (reviewAsked ? (
                <Link href="/doctor" className="flex min-h-11 items-center justify-center rounded-xl border bg-background font-medium">
                  Review requested (Demo): see status
                </Link>
              ) : (
                <Button variant="outline" onClick={askDoctor} disabled={busy} className="h-11 w-full rounded-xl bg-background">
                  <Stethoscope className="size-4" />
                  Ask a doctor to review (Demo)
                </Button>
              ))}
            <Button variant="ghost" onClick={onChange} className="h-11 w-full rounded-xl">
              Done
            </Button>
          </>
        ) : followUp.due ? (
          <>
            <p className="font-medium">How are you feeling now?</p>
            <div className="grid grid-cols-3 gap-2">
              {ANSWERS.map(({ value, label }) => (
                <Button
                  key={value}
                  variant="outline"
                  disabled={busy}
                  onClick={() => answer(value)}
                  className="h-11 rounded-xl bg-background"
                >
                  {label}
                </Button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p>We will ask how you feel on {formatTime(followUp.due_at)}.</p>
            {me?.is_demo && (
              <Button
                variant="outline"
                disabled={busy}
                onClick={async () => (await call(`/follow-ups/${followUp.id}/due-now`)) && onChange()}
                className="h-11 w-full rounded-xl bg-background"
              >
                Show follow-up now (Demo)
              </Button>
            )}
          </>
        )}
        <FormError message={error} />
      </CardContent>
    </Card>
  );
}
