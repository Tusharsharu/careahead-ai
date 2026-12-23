"use client";

import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { FormError } from "@/components/form-field";
import { Button } from "@/components/ui/button";

/** Shared layout for the Sign up and Sign in screens. */
export function AuthForm({
  title,
  subtitle,
  submitLabel,
  busy,
  error,
  onSubmit,
  footer,
  children,
}: {
  title: string;
  subtitle: string;
  submitLabel: string;
  busy: boolean;
  error: string | null;
  onSubmit: () => void;
  footer: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex min-h-dvh flex-col px-6 pt-[calc(env(safe-area-inset-top)+0.75rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <Link
        href="/welcome"
        className="-ml-2 flex size-11 items-center justify-center rounded-full active:bg-accent"
        aria-label="Back"
      >
        <ChevronLeft className="size-6" />
      </Link>
      <h1 className="mt-4 text-3xl font-semibold tracking-tight">{title}</h1>
      <p className="mt-1 text-muted-foreground">{subtitle}</p>

      <form
        className="mt-8 space-y-4"
        onSubmit={(event) => {
          event.preventDefault();
          onSubmit();
        }}
      >
        {children}
        <FormError message={error} />
        <Button type="submit" disabled={busy} className="h-12 w-full rounded-xl text-base">
          {busy ? "Please wait…" : submitLabel}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">{footer}</p>
    </div>
  );
}
