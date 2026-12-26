"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type City, type Environment, type Profile } from "@/lib/api";

// Form rows carry a local key so React can track them while the user edits.
type Row = { key: string; name: string; extra: string };
type Form = { age: string; allergies: Row[]; conditions: Row[]; medications: Row[] };
type ListName = "allergies" | "conditions" | "medications";

// A simple counter (crypto.randomUUID needs HTTPS, and the phone uses plain HTTP on Wi-Fi).
let nextKey = 0;
const newRow = (name = "", extra = ""): Row => ({ key: `row-${nextKey++}`, name, extra });

function toForm(p: Profile): Form {
  return {
    age: p.age === null ? "" : String(p.age),
    allergies: p.allergies.map((a) => newRow(a.name, a.reaction ?? "")),
    conditions: p.conditions.map((c) => newRow(c.name)),
    medications: p.medications.map((m) => newRow(m.name, m.dose ?? "")),
  };
}

function toProfile(f: Form): Profile {
  const filled = (rows: Row[]) => rows.filter((r) => r.name.trim() !== "");
  return {
    age: f.age.trim() === "" ? null : Number(f.age),
    allergies: filled(f.allergies).map((r) => ({ name: r.name.trim(), reaction: r.extra.trim() || null })),
    conditions: filled(f.conditions).map((r) => ({ name: r.name.trim() })),
    medications: filled(f.medications).map((r) => ({ name: r.name.trim(), dose: r.extra.trim() || null })),
  };
}

const inputClass = "h-12 rounded-xl bg-card px-3.5 text-base";

export default function ProfilePage() {
  const { me, refresh } = useAuth();
  const [form, setForm] = useState<Form | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setForm(toForm(await api<Profile>("/profile")));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return refresh();
      setLoadError(e instanceof Error ? e.message : "Could not load your profile.");
    }
  }, [refresh]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  function update(change: Partial<Form>) {
    setForm((f) => (f ? { ...f, ...change } : f));
    setSaveState("idle");
  }

  function updateRow(list: ListName, key: string, change: Partial<Row>) {
    if (!form) return;
    update({ [list]: form[list].map((r) => (r.key === key ? { ...r, ...change } : r)) });
  }

  async function save() {
    if (!form) return;
    setSaveState("saving");
    setSaveError(null);
    try {
      const saved = await api<Profile>("/profile", { method: "PUT", body: toProfile(form) });
      setForm(toForm(saved));
      setSaveState("saved");
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) return refresh();
      setSaveError(e instanceof Error ? e.message : "Could not save.");
      setSaveState("idle");
    }
  }

  return (
    <>
      <ScreenHeader title="Profile" subtitle={me ? me.name : undefined} />

      <div className="space-y-4 px-5 pt-2">
        {me?.is_demo && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Badge variant="secondary">Demo</Badge>
            Fictional demo user. Anyone using the demo can see and change this profile.
          </p>
        )}

        {!form && !loadError && <ProfileSkeleton />}

        {loadError && (
          <Card size="sm">
            <CardContent className="space-y-3 text-sm">
              <FormError message={loadError} />
              <Button variant="outline" onClick={load} className="h-11 w-full rounded-xl">
                Try again
              </Button>
            </CardContent>
          </Card>
        )}

        {form && (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              save();
            }}
          >
            <Card>
              <CardHeader>
                <CardTitle>About you</CardTitle>
              </CardHeader>
              <CardContent className="space-y-1.5">
                <Label htmlFor="age">Age</Label>
                <Input
                  id="age"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={120}
                  value={form.age}
                  onChange={(e) => update({ age: e.target.value })}
                  className={`${inputClass} w-28`}
                />
              </CardContent>
            </Card>

            <ListCard
              title="Allergies and medicine reactions"
              description="Anything you are allergic to, or a medicine that gave you a bad reaction."
              rows={form.allergies}
              nameLabel="Allergy or medicine"
              extraLabel="What happened (optional)"
              addLabel="Add allergy"
              onAdd={() => update({ allergies: [...form.allergies, newRow()] })}
              onRemove={(key) => update({ allergies: form.allergies.filter((r) => r.key !== key) })}
              onChange={(key, change) => updateRow("allergies", key, change)}
            />

            <ListCard
              title="Health conditions"
              description="Long-term conditions you have been told about, for example asthma."
              rows={form.conditions}
              nameLabel="Condition"
              addLabel="Add condition"
              onAdd={() => update({ conditions: [...form.conditions, newRow()] })}
              onRemove={(key) => update({ conditions: form.conditions.filter((r) => r.key !== key) })}
              onChange={(key, change) => updateRow("conditions", key, change)}
            />

            <ListCard
              title="Current medicines"
              description="Medicines you take now. CareAhead never suggests medicines; this list is for your doctor."
              rows={form.medications}
              nameLabel="Medicine"
              extraLabel="Dose (optional)"
              addLabel="Add medicine"
              onAdd={() => update({ medications: [...form.medications, newRow()] })}
              onRemove={(key) => update({ medications: form.medications.filter((r) => r.key !== key) })}
              onChange={(key, change) => updateRow("medications", key, change)}
            />

            <FormError message={saveError} />
            <Button
              type="submit"
              disabled={saveState === "saving"}
              className="h-12 w-full rounded-xl text-base"
            >
              {saveState === "saving" ? "Saving…" : saveState === "saved" ? "Saved ✓" : "Save profile"}
            </Button>
          </form>
        )}

        <LocationCard />
        <AccountCard />
      </div>
    </>
  );
}

function ListCard({
  title,
  description,
  rows,
  nameLabel,
  extraLabel,
  addLabel,
  onAdd,
  onRemove,
  onChange,
}: {
  title: string;
  description: string;
  rows: Row[];
  nameLabel: string;
  extraLabel?: string;
  addLabel: string;
  onAdd: () => void;
  onRemove: (key: string) => void;
  onChange: (key: string, change: Partial<Row>) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {rows.length === 0 && <p className="text-sm text-muted-foreground">None added.</p>}
        {rows.map((row) => (
          <div key={row.key} className="flex items-start gap-2 rounded-xl bg-muted/50 p-2.5">
            <div className="flex-1 space-y-2">
              <Input
                aria-label={nameLabel}
                placeholder={nameLabel}
                maxLength={100}
                value={row.name}
                onChange={(e) => onChange(row.key, { name: e.target.value })}
                className={inputClass}
              />
              {extraLabel && (
                <Input
                  aria-label={extraLabel}
                  placeholder={extraLabel}
                  maxLength={100}
                  value={row.extra}
                  onChange={(e) => onChange(row.key, { extra: e.target.value })}
                  className={inputClass}
                />
              )}
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={() => onRemove(row.key)}
              aria-label={`Remove ${row.name || nameLabel.toLowerCase()}`}
              className="size-11 shrink-0 rounded-xl"
            >
              <X className="size-5" />
            </Button>
          </div>
        ))}
        <Button type="button" variant="outline" onClick={onAdd} className="h-11 w-full rounded-xl">
          <Plus className="size-4" />
          {addLabel}
        </Button>
      </CardContent>
    </Card>
  );
}

function LocationCard() {
  const { me, refresh } = useAuth();
  const [cities, setCities] = useState<City[]>([]);
  const [city, setCity] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const allowed = me?.location_consent ?? false;

  useEffect(() => {
    api<City[]>("/environment/cities").then(setCities, () => undefined);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    api<Environment>("/environment").then((e) => setCity(e.city?.key ?? ""), () => undefined);
  }, [allowed]);

  async function setAllowed(granted: boolean) {
    setBusy(true);
    setError(null);
    try {
      await api("/consent/location", { method: "POST", body: { granted } });
      if (!granted) setCity("");
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
    setBusy(false);
  }

  async function pickCity(key: string) {
    setCity(key);
    setError(null);
    try {
      await api("/environment/city", { method: "PUT", body: { city: key } });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save your city.");
    }
  }

  return (
    <Card id="location" className="scroll-mt-24">
      <CardHeader>
        <CardTitle>Location</CardTitle>
        <CardDescription>
          Used only for local weather and air-quality alerts. We save the city you pick, not your exact location.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {allowed ? (
          <>
            <Label htmlFor="city">Your city</Label>
            <select
              id="city"
              value={city}
              onChange={(e) => pickCity(e.target.value)}
              className={`${inputClass} w-full border`}
            >
              <option value="" disabled>
                Pick a city
              </option>
              {cities.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.name}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              onClick={() => setAllowed(false)}
              disabled={busy}
              className="h-11 w-full rounded-xl"
            >
              Stop using my location
            </Button>
          </>
        ) : (
          <Button variant="outline" onClick={() => setAllowed(true)} disabled={busy} className="h-11 w-full rounded-xl">
            {busy ? "Saving…" : "Allow location use"}
          </Button>
        )}
        <FormError message={error} />
      </CardContent>
    </Card>
  );
}

function AccountCard() {
  const { me, refresh } = useAuth();
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signOut() {
    setBusy(true);
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    await refresh();
  }

  async function deleteEverything() {
    setBusy(true);
    setError(null);
    try {
      await api("/me", { method: "DELETE" });
      await refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not delete your data.");
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account</CardTitle>
        {me?.email && <CardDescription>{me.email}</CardDescription>}
      </CardHeader>
      <CardContent className="space-y-3">
        <Button variant="outline" onClick={signOut} disabled={busy} className="h-11 w-full rounded-xl">
          Sign out
        </Button>

        {!confirming ? (
          <Button
            variant="ghost"
            onClick={() => setConfirming(true)}
            disabled={busy}
            className="h-11 w-full rounded-xl text-destructive hover:text-destructive"
          >
            Delete all my data
          </Button>
        ) : (
          <div className="space-y-3 rounded-xl bg-destructive/10 p-4">
            <p className="text-sm">
              {me?.is_demo
                ? "This resets the demo user: their profile, check-ins, band data, consent and sessions are deleted and they start fresh next time."
                : "This permanently deletes your account, profile, check-ins, band data, city and consent records. It cannot be undone."}
            </p>
            <FormError message={error} />
            <div className="flex gap-2">
              <Button
                variant="outline"
                onClick={() => setConfirming(false)}
                disabled={busy}
                className="h-11 flex-1 rounded-xl"
              >
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={deleteEverything}
                disabled={busy}
                className="h-11 flex-1 rounded-xl"
              >
                {busy ? "Deleting…" : "Delete"}
              </Button>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading profile">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-32 animate-pulse rounded-xl bg-muted" />
      ))}
    </div>
  );
}
