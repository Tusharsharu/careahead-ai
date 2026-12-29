"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CalendarClock, ChevronRight, ClipboardList, MessageCircleHeart, Stethoscope } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Button } from "@/components/ui/button";
import { DemoTag, IconBubble, Section, Tile } from "@/components/ui-kit";
import { api, formatTime, type CheckInItem, type FollowUp, type FollowUpAnswer, type FollowUpOutcome } from "@/lib/api";
import { LEVEL_STYLE } from "@/lib/levels";
import { cn } from "@/lib/utils";

const ANSWERS: { value: FollowUpAnswer; label: string }[] = [
  { value: "better", label: "Better" },
  { value: "same", label: "Same" },
  { value: "worse", label: "Worse" },
];

/** "Today", "Yesterday" or a date like "26 Dec", for grouping the history. */
function dayLabel(utc: string): string {
  const day = new Date(`${utc}Z`);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (day.toDateString() === today.toDateString()) return "Today";
  if (day.toDateString() === yesterday.toDateString()) return "Yesterday";
  return day.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

function clock(utc: string): string {
  return new Date(`${utc}Z`).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });
}

/** Past checks grouped by day, newest first (the list already comes newest first). */
function groupByDay(items: CheckInItem[]): [string, CheckInItem[]][] {
  const groups = new Map<string, CheckInItem[]>();
  for (const item of items) {
    const label = dayLabel(item.created_at);
    groups.set(label, [...(groups.get(label) ?? []), item]);
  }
  return [...groups.entries()];
}

const REVIEW_LABEL = { pending: "Review pending", approved: "Review approved", declined: "Review declined" };

export default function CheckInsPage() {
  const [history, setHistory] = useState<CheckInItem[] | null>(null);
  const [followUps, setFollowUps] = useState<FollowUp[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [items, open] = await Promise.all([api<CheckInItem[]>("/check-ins"), api<FollowUp[]>("/follow-ups")]);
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
      <ScreenHeader title="Check-ins" subtitle="Follow-ups and your past checks" />
      <div className="space-y-6 px-5 pb-4">
        <FormError message={error} />
        {!history && !error && <div className="h-40 animate-pulse rounded-2xl bg-muted" />}

        {followUps.length > 0 && (
          <Section title="Follow-ups">
            {followUps.map((f) => (
              <FollowUpCard key={f.id} followUp={f} checkIn={byId.get(f.check_in_id)} onChange={load} />
            ))}
          </Section>
        )}

        {history && history.length === 0 && (
          <Tile className="flex flex-col items-center gap-3 py-8 text-center">
            <IconBubble icon={ClipboardList} className="size-14 rounded-2xl" />
            <p className="font-semibold">No checks yet</p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Tell CareAhead how you feel. Your checks and follow-ups will show here.
            </p>
            <Link
              href="/chat"
              className="mt-1 flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 text-sm font-semibold text-primary-foreground"
            >
              <MessageCircleHeart className="size-4" aria-hidden />
              Ask CareAhead
            </Link>
          </Tile>
        )}

        {history &&
          groupByDay(history).map(([day, items]) => (
            <Section key={day} title={day}>
              <Tile className="divide-y divide-border p-0">
                {items.map((c) => {
                  const level = LEVEL_STYLE[c.level];
                  return (
                    <Link
                      key={c.id}
                      href={`/check-ins/view?id=${c.id}`}
                      className="flex min-h-16 items-center gap-3 px-4 py-3 active:bg-muted/60"
                    >
                      <IconBubble icon={level.icon} className={cn(level.card, level.iconColor, "ring-1")} />
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.95rem] font-medium">{level.title}</p>
                        <p className="truncate text-sm text-muted-foreground">
                          {c.symptoms.length > 0 ? c.symptoms.join(", ") : "No symptoms noted"}
                        </p>
                        {(c.review_status || (c.follow_up?.answer && c.follow_up.answer !== "replaced")) && (
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                            {c.follow_up?.answer && c.follow_up.answer !== "replaced" && (
                              <span>Follow-up: {c.follow_up.answer}</span>
                            )}
                            {c.review_status && (
                              <>
                                <DemoTag />
                                {REVIEW_LABEL[c.review_status]}
                              </>
                            )}
                          </p>
                        )}
                      </div>
                      <span className="shrink-0 text-xs text-muted-foreground">{clock(c.created_at)}</span>
                      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    </Link>
                  );
                })}
              </Tile>
            </Section>
          ))}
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
    <Tile className="space-y-3 bg-amber-50 text-sm ring-amber-200">
      <div className="flex items-start gap-3">
        <IconBubble icon={CalendarClock} className="bg-amber-100 text-amber-700" />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[0.95rem] font-semibold">Check from {when}</p>
          {checkIn && checkIn.symptoms.length > 0 && (
            <p className="text-muted-foreground">You told us about: {checkIn.symptoms.join(", ")}</p>
          )}
        </div>
      </div>

      {outcome ? (
        <>
          <p>{outcome.message}</p>
          {outcome.next === "new_check" && (
            <Link
              href="/chat"
              className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-primary font-semibold text-primary-foreground"
            >
              <MessageCircleHeart className="size-4" aria-hidden />
              Start a new check
            </Link>
          )}
          {outcome.next === "doctor" &&
            (reviewAsked ? (
              <Link
                href="/doctor"
                className="flex min-h-11 items-center justify-center gap-2 rounded-full bg-white font-medium ring-1 ring-black/10"
              >
                Review requested · see status <DemoTag />
              </Link>
            ) : (
              <Button
                variant="outline"
                onClick={askDoctor}
                disabled={busy}
                className="h-11 w-full rounded-full bg-white"
              >
                <Stethoscope className="size-4" />
                Ask a doctor to review <DemoTag />
              </Button>
            ))}
          <Button variant="ghost" onClick={onChange} className="h-11 w-full rounded-full">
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
                className="h-11 rounded-full bg-white font-semibold"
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
              className="h-11 w-full rounded-full bg-white"
            >
              Show follow-up now <DemoTag />
            </Button>
          )}
        </>
      )}
      <FormError message={error} />
    </Tile>
  );
}
