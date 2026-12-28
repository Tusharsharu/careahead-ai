"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronLeft, Phone } from "lucide-react";
import { FormError } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api, formatTime, type Answer, type CheckInDetail } from "@/lib/api";
import { LEVEL_STYLE } from "@/lib/levels";
import { cn } from "@/lib/utils";

const ANSWER_TEXT: Record<Answer, string> = { yes: "Yes", no: "No", not_sure: "Not sure" };
const FOLLOW_UP_TEXT: Record<string, string> = { better: "Better", same: "About the same", worse: "Worse" };
const REVIEW_TEXT = { pending: "Pending", approved: "Approved", declined: "Declined" };

// Opened as /check-ins/view?id=12. The id is read in the browser, so the page
// itself stays static (no per-request rendering needed).
export default function CheckInDetailPage() {
  const [check, setCheck] = useState<CheckInDetail | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const id = Number(new URLSearchParams(window.location.search).get("id"));
    if (!Number.isInteger(id) || id <= 0) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setError("Check-in not found");
      return;
    }
    api<CheckInDetail>(`/check-ins/${id}`).then(setCheck, (e) =>
      setError(e instanceof Error ? e.message : "Could not load this check.")
    );
  }, []);

  return (
    <>
      <header className="sticky top-0 z-30 flex items-center gap-1 bg-background/95 px-2 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-2 backdrop-blur">
        <Link
          href="/check-ins"
          className="flex min-h-11 items-center gap-1 rounded-xl px-2 text-primary active:scale-[0.98]"
        >
          <ChevronLeft className="size-5" aria-hidden />
          Check-ins
        </Link>
      </header>

      <div className="space-y-4 px-5 pb-4">
        <FormError message={error} />
        {!check && !error && <div className="h-64 animate-pulse rounded-xl bg-muted" />}
        {check && <Detail check={check} />}
      </div>
    </>
  );
}

function Detail({ check }: { check: CheckInDetail }) {
  const style = LEVEL_STYLE[check.level];
  const Icon = style.icon;
  const red = check.level === "red";

  return (
    <>
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Past check</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">{formatTime(check.created_at)}</p>
      </div>

      <Card className={cn("ring-1", style.card)}>
        <CardContent className="space-y-3">
          <div className="flex items-center gap-2">
            <Icon className={cn("size-6", style.iconColor)} aria-hidden />
            <h2 className="text-lg font-semibold">{style.title}</h2>
          </div>
          <p>{check.next_step}</p>
          {red && (
            <a
              href="tel:112"
              className="flex min-h-14 items-center justify-center gap-2 rounded-xl bg-red-600 text-lg font-semibold text-white active:scale-[0.98]"
            >
              <Phone className="size-5" aria-hidden />
              Call 112
            </a>
          )}
          {check.next_step.includes("14416") && (
            <a
              href="tel:14416"
              className="flex min-h-12 items-center justify-center gap-2 rounded-xl border border-red-300 bg-background font-semibold text-red-700 active:scale-[0.98]"
            >
              <Phone className="size-5" aria-hidden />
              Call Tele-MANAS 14416
            </a>
          )}
        </CardContent>
      </Card>

      <Section title="What you wrote">
        <p className="rounded-xl bg-muted/60 px-3 py-2.5 whitespace-pre-wrap">{check.message}</p>
        {check.symptoms.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {check.symptoms.map((s) => (
              <span key={s} className="rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary">
                {s}
              </span>
            ))}
          </div>
        )}
      </Section>

      <Section title="Why this level">
        <ul className="list-disc space-y-1.5 pl-5">
          {check.why.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
        <p className="text-xs text-muted-foreground">
          The level is set by fixed safety rules, not by the AI. This is not a diagnosis.
        </p>
      </Section>

      <Section title="Warning-sign questions">
        <ul className="divide-y divide-border">
          {check.answers.map((a) => (
            <li key={a.question} className="flex items-start justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="text-sm">{a.question}</span>
              <span
                className={cn(
                  "shrink-0 text-sm font-medium",
                  a.answer === "yes" && "text-red-600",
                  a.answer === "not_sure" && "text-amber-600",
                  a.answer === null && "text-muted-foreground"
                )}
              >
                {a.answer ? ANSWER_TEXT[a.answer] : "Not asked"}
              </span>
            </li>
          ))}
        </ul>
      </Section>

      {check.reply && (
        <Section
          title="Reply"
          badge={check.reply_source === "demo" ? <Badge variant="secondary">Demo</Badge> : undefined}
        >
          <p className="whitespace-pre-wrap">{check.reply}</p>
          {check.reply_source === "demo" && (
            <p className="text-xs text-muted-foreground">Demo reply: made from fixed templates, not by a real AI.</p>
          )}
        </Section>
      )}

      {(check.follow_up || check.review_status) && (
        <Section title="After this check">
          {check.follow_up && (
            <Row label="Follow-up">
              {check.follow_up.answer && check.follow_up.answer !== "replaced"
                ? FOLLOW_UP_TEXT[check.follow_up.answer] ?? check.follow_up.answer
                : check.follow_up.answer === "replaced"
                  ? "Replaced by a newer check"
                  : `Due ${formatTime(check.follow_up.due_at)}`}
            </Row>
          )}
          {check.review_status && (
            <Row label="Doctor review (Demo)">
              <Link href="/doctor" className="text-primary underline-offset-4 hover:underline">
                {REVIEW_TEXT[check.review_status]}
              </Link>
            </Row>
          )}
        </Section>
      )}
    </>
  );
}

function Section({ title, badge, children }: { title: string; badge?: ReactNode; children: ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex items-center gap-2">
        <CardTitle>{title}</CardTitle>
        {badge}
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="text-right font-medium">{children}</span>
    </div>
  );
}
