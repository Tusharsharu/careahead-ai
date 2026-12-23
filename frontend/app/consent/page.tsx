"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Database, FlaskConical, ShieldCheck, Sparkles, Trash2 } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { api } from "@/lib/api";

const POINTS = [
  {
    icon: Database,
    title: "What we store",
    text: "Your age, allergies, health conditions and current medicines, and later your check-ins.",
  },
  {
    icon: Sparkles,
    title: "How it is used",
    text: "Only to make guidance in this app more relevant to you. When you use Chat, your message and the profile details it needs are sent to an AI service to write the reply. Warning signs are checked by fixed safety rules, not by the AI.",
  },
  {
    icon: ShieldCheck,
    title: "What CareAhead is not",
    text: "It does not diagnose, prescribe or replace a doctor, and it is not an emergency service. In an emergency in India, call 112.",
  },
  {
    icon: Trash2,
    title: "You stay in control",
    text: "You can view, change or delete all of your data at any time from Profile.",
  },
  {
    icon: FlaskConical,
    title: "This is a prototype",
    text: "CareAhead is a hackathon prototype. Please do not enter real health information yet.",
  },
];

export default function ConsentPage() {
  const { me, refresh } = useAuth();
  const router = useRouter();
  const [healthData, setHealthData] = useState(false);
  const [location, setLocation] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function agree() {
    setBusy(true);
    setError(null);
    try {
      await api("/consent", { method: "POST", body: { health_data: true, location } });
      await refresh();
      router.replace("/");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your choice.");
      setBusy(false);
    }
  }

  async function signOut() {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    await refresh();
  }

  return (
    <div className="px-6 pt-[calc(env(safe-area-inset-top)+2rem)] pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
      <h1 className="text-3xl font-semibold tracking-tight">
        {me ? `Hi ${me.name}, before we start` : "Before we start"}
      </h1>
      <p className="mt-2 text-muted-foreground">Please read how CareAhead uses your information.</p>

      <ul className="mt-6 space-y-4">
        {POINTS.map(({ icon: Icon, title, text }) => (
          <li key={title} className="flex gap-3">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-primary">
              <Icon className="size-5" aria-hidden />
            </span>
            <div>
              <p className="font-medium">{title}</p>
              <p className="text-sm text-muted-foreground">{text}</p>
            </div>
          </li>
        ))}
      </ul>

      <div className="mt-8 space-y-3">
        <ConsentCheck
          id="health-data"
          checked={healthData}
          onChange={setHealthData}
          label="I agree that CareAhead can store and use my health information as described above."
          note="Required"
        />
        <ConsentCheck
          id="location"
          checked={location}
          onChange={setLocation}
          label="Use my location for local weather and air-quality alerts."
          note="Optional. You can change this later."
        />
      </div>

      <div className="mt-6 space-y-3">
        <FormError message={error} />
        <Button
          onClick={agree}
          disabled={!healthData || busy}
          className="h-12 w-full rounded-xl text-base"
        >
          {busy ? "Saving…" : "Agree and continue"}
        </Button>
        <Button variant="ghost" onClick={signOut} className="h-12 w-full rounded-xl text-base">
          Sign out
        </Button>
      </div>
    </div>
  );
}

function ConsentCheck({
  id,
  checked,
  onChange,
  label,
  note,
}: {
  id: string;
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
  note: string;
}) {
  return (
    <label
      htmlFor={id}
      className="flex min-h-14 cursor-pointer items-start gap-3 rounded-xl border bg-card p-4 has-data-checked:border-primary"
    >
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => onChange(value === true)}
        className="mt-0.5 size-5"
      />
      <span>
        <span className="block text-sm font-medium">{label}</span>
        <span className="block text-xs text-muted-foreground">{note}</span>
      </span>
    </label>
  );
}
