"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronRight, Phone } from "lucide-react";
import { AppLogo } from "@/components/app-logo";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { Badge } from "@/components/ui/badge";
import { api, type DemoUserKey, type Me } from "@/lib/api";
import { cn } from "@/lib/utils";

// Fictional demo people. The scenario lines match the demo cases in the plan.
const DEMO_USERS: { key: DemoUserKey; name: string; scenario: string }[] = [
  { key: "aman", name: "Aman", scenario: "Everything normal" },
  { key: "priya", name: "Priya", scenario: "Sleeping less lately" },
  { key: "rahul", name: "Rahul", scenario: "Asthma, poor air quality" },
  { key: "sunita", name: "Sunita", scenario: "Reports chest pain" },
];

const buttonBase =
  "flex h-12 w-full items-center justify-center rounded-xl text-base font-medium transition-transform active:scale-[0.98]";

export default function WelcomePage() {
  const { setMe } = useAuth();
  const router = useRouter();
  const [busy, setBusy] = useState<DemoUserKey | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function signInAsDemo(key: DemoUserKey) {
    setBusy(key);
    setError(null);
    try {
      const me = await api<Me>("/auth/demo-login", { method: "POST", body: { demo_user: key } });
      setMe(me);
      router.replace(me.needs_consent ? "/consent" : "/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not sign in.");
      setBusy(null);
    }
  }

  return (
    <div className="flex min-h-dvh flex-col px-6 pt-[calc(env(safe-area-inset-top)+3rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <div className="flex flex-col items-center text-center">
        <AppLogo className="size-20 shadow-lg shadow-primary/20" />
        <h1 className="mt-5 text-3xl font-semibold tracking-tight">CareAhead</h1>
        <p className="mt-2 max-w-xs text-muted-foreground">
          Describe how you feel, get a clear next step, and keep your health details in one place.
        </p>
      </div>

      <div className="mt-10 space-y-3">
        <Link href="/signup" className={cn(buttonBase, "bg-primary text-primary-foreground")}>
          Create an account
        </Link>
        <Link href="/login" className={cn(buttonBase, "border bg-card")}>
          Sign in
        </Link>
      </div>

      <div className="mt-10">
        <div className="flex items-center gap-2">
          <h2 className="font-medium">Try a demo user</h2>
          <Badge variant="secondary">Demo</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">Fictional people with made-up data.</p>

        <div className="mt-3 space-y-2">
          {DEMO_USERS.map((user) => (
            <button
              key={user.key}
              type="button"
              onClick={() => signInAsDemo(user.key)}
              disabled={busy !== null}
              className="flex min-h-14 w-full items-center gap-3 rounded-xl border bg-card px-4 py-2.5 text-left transition-transform active:scale-[0.98] disabled:opacity-60"
            >
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-accent font-semibold text-primary">
                {user.name[0]}
              </span>
              <span className="flex-1">
                <span className="block font-medium">{user.name}</span>
                <span className="block text-sm text-muted-foreground">{user.scenario}</span>
              </span>
              {busy === user.key ? (
                <span className="text-sm text-muted-foreground">Signing in…</span>
              ) : (
                <ChevronRight className="size-5 text-muted-foreground" aria-hidden />
              )}
            </button>
          ))}
        </div>
        <div className="mt-3">
          <FormError message={error} />
        </div>
      </div>

      <p className="mt-auto flex items-start gap-2 pt-10 text-xs text-muted-foreground">
        <Phone className="mt-0.5 size-3.5 shrink-0 text-destructive" aria-hidden />
        CareAhead is not an emergency service. In an emergency in India, call 112.
      </p>
    </div>
  );
}
