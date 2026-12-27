"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Check, ChevronLeft, Lock } from "lucide-react";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { api, formatTime, type Medicine, type MedicineOrder } from "@/lib/api";
import { cn } from "@/lib/utils";

const STEPS: { status: MedicineOrder["status"]; label: string }[] = [
  { status: "placed", label: "Order placed" },
  { status: "packed", label: "Packed" },
  { status: "out_for_delivery", label: "Out for delivery" },
  { status: "delivered", label: "Delivered" },
];

export default function MedicinePage() {
  const [data, setData] = useState<Medicine | null>(null);
  const [chosen, setChosen] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await api<Medicine>("/medicine");
      setData(result);
      setChosen(result.medicines.map((m) => m.name));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load this page.");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function order() {
    if (!data?.review_id) return;
    setBusy(true);
    setError(null);
    try {
      await api("/medicine/orders", { method: "POST", body: { review_id: data.review_id, medicines: chosen } });
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not place the order.");
    }
    setBusy(false);
  }

  return (
    <>
      <ScreenHeader title="Medicine refill" subtitle="Demo: nothing is really ordered or delivered" />
      <div className="space-y-4 px-5 pt-2">
        <Link href="/doctor" className="inline-flex min-h-11 items-center gap-1 text-sm font-medium text-primary">
          <ChevronLeft className="size-4" aria-hidden />
          Doctor review
        </Link>

        <p className="flex items-start gap-2 text-sm text-muted-foreground">
          <Badge variant="secondary">Demo</Badge>
          CareAhead never suggests medicines. You can only refill medicines already in your profile, after the demo
          doctor approves.
        </p>

        <FormError message={error} />
        {!data && !error && <div className="h-40 animate-pulse rounded-xl bg-muted" />}

        {data && !data.allowed && (
          <Card size="sm">
            <CardContent className="flex items-start gap-3 text-sm">
              <Lock className="mt-0.5 size-5 shrink-0 text-muted-foreground" aria-hidden />
              {data.reason === "no_medicines" ? (
                <p>
                  Your profile has no medicines to refill.{" "}
                  <Link href="/profile" className="font-medium text-primary underline">
                    Add the medicines you take
                  </Link>{" "}
                  first.
                </p>
              ) : (
                <p>
                  Ordering opens only after the demo doctor approves a review. Ask for one from a yellow check result.
                </p>
              )}
            </CardContent>
          </Card>
        )}

        {data?.allowed && (
          <Card>
            <CardHeader>
              <CardTitle>Choose what to refill</CardTitle>
              <CardDescription>From your profile. Doses are as you entered them.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {data.medicines.map((m) => {
                const id = `medicine-${m.name}`;
                return (
                  <label
                    key={m.name}
                    htmlFor={id}
                    className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border bg-card px-3.5"
                  >
                    <Checkbox
                      id={id}
                      checked={chosen.includes(m.name)}
                      onCheckedChange={(value) =>
                        setChosen((c) => (value === true ? [...c, m.name] : c.filter((n) => n !== m.name)))
                      }
                      className="size-5"
                    />
                    <span className="text-sm">
                      <span className="font-medium">{m.name}</span>
                      {m.dose && <span className="text-muted-foreground"> · {m.dose}</span>}
                    </span>
                  </label>
                );
              })}
              <Button onClick={order} disabled={busy || chosen.length === 0} className="h-12 w-full rounded-xl text-base">
                {busy ? "Placing…" : "Place refill order (Demo)"}
              </Button>
            </CardContent>
          </Card>
        )}

        {data?.orders.map((o) => <OrderCard key={o.id} order={o} />)}
      </div>
    </>
  );
}

function OrderCard({ order }: { order: MedicineOrder }) {
  const reached = STEPS.findIndex((s) => s.status === order.status);
  return (
    <Card size="sm">
      <CardContent className="space-y-3 text-sm">
        <div className="flex items-center justify-between">
          <p className="font-medium">Order #{order.id}</p>
          <Badge variant="secondary">Demo</Badge>
        </div>
        <p className="text-muted-foreground">
          {order.items.map((i) => i.name).join(", ")} · {formatTime(order.created_at)}
        </p>
        <ol className="space-y-2">
          {STEPS.map((s, i) => (
            <li key={s.status} className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-5 items-center justify-center rounded-full border",
                  i <= reached ? "border-primary bg-primary text-primary-foreground" : "text-transparent"
                )}
              >
                <Check className="size-3" aria-hidden />
              </span>
              <span className={i <= reached ? "font-medium" : "text-muted-foreground"}>{s.label}</span>
            </li>
          ))}
        </ol>
        <p className="text-xs text-muted-foreground">Demo timeline: no pharmacy, rider or delivery is involved.</p>
      </CardContent>
    </Card>
  );
}
