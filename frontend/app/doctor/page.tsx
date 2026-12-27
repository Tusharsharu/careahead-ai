"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ChevronLeft, Pill, Stethoscope } from "lucide-react";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { api, formatTime, type Review } from "@/lib/api";
import { cn } from "@/lib/utils";

const STATUS = {
  pending: { label: "Pending", style: "bg-amber-100 text-amber-800" },
  approved: { label: "Approved", style: "bg-emerald-100 text-emerald-800" },
  declined: { label: "Declined", style: "bg-slate-200 text-slate-800" },
};

export default function DoctorPage() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      setReviews(await api<Review[]>("/doctor/reviews"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load reviews.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function decide(id: number, decision: "approved" | "declined") {
    setBusyId(id);
    setError(null);
    try {
      await api(`/doctor/reviews/${id}/decide`, { method: "POST", body: { decision } });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save the decision.");
    }
    setBusyId(null);
  }

  const pending = (reviews ?? []).filter((r) => r.status === "pending");

  return (
    <>
      <ScreenHeader title="Doctor review" subtitle="Demo: a fictional doctor, not real medical advice" />
      <div className="space-y-4 px-5 pt-2">
        <Link href="/" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4" aria-hidden />
          Home
        </Link>

        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary">Demo</Badge>
          No real doctor is involved. In a real product, a licensed doctor would review these requests.
        </p>

        <FormError message={error} />
        {!reviews && !error && <div className="h-40 animate-pulse rounded-xl bg-muted" />}

        {reviews && reviews.length === 0 && (
          <Card size="sm">
            <CardContent className="text-sm">
              No review requests yet. When a check gives a yellow result, you can ask a doctor to review it.
            </CardContent>
          </Card>
        )}

        {reviews && reviews.length > 0 && (
          <section className="space-y-3">
            <h2 className="text-sm font-medium text-muted-foreground">Your requests</h2>
            {reviews.map((r) => (
              <Card key={r.id} size="sm">
                <CardContent className="space-y-2 text-sm">
                  <div className="flex items-center justify-between">
                    <p className="font-medium">Check from {formatTime(r.summary.checked_at)}</p>
                    <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-medium", STATUS[r.status].style)}>
                      {STATUS[r.status].label}
                    </span>
                  </div>
                  {r.note && <p className="rounded-xl bg-muted/60 p-3">{r.note}</p>}
                  {r.status === "approved" &&
                    (r.order_placed ? (
                      <Link href="/medicine" className="block text-center font-medium text-primary">
                        See your refill order (Demo)
                      </Link>
                    ) : (
                      <Link
                        href="/medicine"
                        className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground"
                      >
                        <Pill className="size-4" aria-hidden />
                        Refill your medicines (Demo)
                      </Link>
                    ))}
                </CardContent>
              </Card>
            ))}
          </section>
        )}

        {pending.length > 0 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
              <Stethoscope className="size-4" aria-hidden />
              Doctor view (Demo)
            </h2>
            <p className="text-xs text-muted-foreground">
              For the demo only: you play the fictional doctor and decide each request.
            </p>
            {pending.map((r) => (
              <Card key={r.id}>
                <CardHeader>
                  <CardTitle>Patient summary</CardTitle>
                  <CardDescription>Symptoms and profile only. The patient&apos;s own words are not shared.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
                    <SummaryRow label="Level" value={r.summary.level} />
                    <SummaryRow label="Symptoms" value={r.summary.symptoms} />
                    <SummaryRow label="Age" value={r.summary.age === null ? [] : [String(r.summary.age)]} />
                    <SummaryRow label="Conditions" value={r.summary.conditions} />
                    <SummaryRow label="Allergies" value={r.summary.allergies} />
                    <SummaryRow label="Medicines" value={r.summary.medicines} />
                  </dl>
                  <div className="grid grid-cols-2 gap-2">
                    <Button
                      variant="outline"
                      disabled={busyId === r.id}
                      onClick={() => decide(r.id, "declined")}
                      className="h-11 rounded-xl"
                    >
                      Decline
                    </Button>
                    <Button disabled={busyId === r.id} onClick={() => decide(r.id, "approved")} className="h-11 rounded-xl">
                      Approve refill
                    </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </section>
        )}
      </div>
    </>
  );
}

function SummaryRow({ label, value }: { label: string; value: string | string[] }) {
  const text = Array.isArray(value) ? (value.length ? value.join(", ") : "None") : value;
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{text}</dd>
    </>
  );
}
