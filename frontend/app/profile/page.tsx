"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, HeartPulse, Pencil, Pill, Plus, ShieldAlert, UserRound, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type City, type Environment, type Profile } from "@/lib/api";

// Edit rows carry a local key so React can track them while the user types.
type Row = { key: string; name: string; extra: string };
type Section = "age" | "allergies" | "conditions" | "medications";
type ListSection = Exclude<Section, "age">;

// A simple counter (crypto.randomUUID needs HTTPS, and the phone may use plain HTTP on Wi-Fi).
let nextKey = 0;
const newRow = (name = "", extra = ""): Row => ({ key: `row-${nextKey++}`, name, extra });

const inputClass = "h-12 rounded-xl bg-card px-3.5 text-base";

function toRows(profile: Profile, section: ListSection): Row[] {
  if (section === "allergies") return profile.allergies.map((a) => newRow(a.name, a.reaction ?? ""));
  if (section === "conditions") return profile.conditions.map((c) => newRow(c.name));
  return profile.medications.map((m) => newRow(m.name, m.dose ?? ""));
}

function fromRows(section: ListSection, rows: Row[]): Partial<Profile> {
  const filled = rows.filter((r) => r.name.trim() !== "");
  if (section === "allergies")
    return { allergies: filled.map((r) => ({ name: r.name.trim(), reaction: r.extra.trim() || null })) };
  if (section === "conditions") return { conditions: filled.map((r) => ({ name: r.name.trim() })) };
  return { medications: filled.map((r) => ({ name: r.name.trim(), dose: r.extra.trim() || null })) };
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts.slice(0, 2).map((p) => p[0]!.toUpperCase()).join("") || "?";
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? "" : "s"}`;
}

export default function ProfilePage() {
  const { me, refresh } = useAuth();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Section | null>(null);
  const [justSaved, setJustSaved] = useState<Section | null>(null);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      setProfile(await api<Profile>("/profile"));
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return refresh();
      setLoadError(e instanceof Error ? e.message : "Could not load your profile.");
    }
  }, [refresh]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  useEffect(() => {
    if (!justSaved) return;
    const timer = setTimeout(() => setJustSaved(null), 2500);
    return () => clearTimeout(timer);
  }, [justSaved]);

  // Saves one section. The backend takes the whole profile, so the other sections are sent unchanged.
  async function saveSection(section: Section, change: Partial<Profile>) {
    if (!profile) return;
    try {
      setProfile(await api<Profile>("/profile", { method: "PUT", body: { ...profile, ...change } }));
      setEditing(null);
      setJustSaved(section);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        await refresh();
        return;
      }
      throw e;
    }
  }

  const shared = (section: Section) => ({
    editing: editing === section,
    locked: editing !== null && editing !== section,
    saved: justSaved === section,
    onEdit: () => setEditing(section),
    onCancel: () => setEditing(null),
  });

  return (
    <>
      <ScreenHeader title="Profile" />

      <div className="space-y-4 px-5 pt-2 pb-4">
        {me && <ProfileHeader name={me.name} email={me.email} isDemo={me.is_demo} profile={profile} />}

        {!profile && !loadError && <ProfileSkeleton />}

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

        {profile && (
          <>
            <SectionTitle>My health details</SectionTitle>
            <AgeCard
              age={profile.age}
              {...shared("age")}
              onSave={(age) => saveSection("age", { age })}
            />
            <ListCard
              icon={<ShieldAlert className="size-4" />}
              title="Allergies and medicine reactions"
              description="Anything you are allergic to, or a medicine that gave you a bad reaction."
              items={profile.allergies.map((a) => ({ name: a.name, extra: a.reaction }))}
              startRows={() => toRows(profile, "allergies")}
              nameLabel="Allergy or medicine"
              extraLabel="What happened (optional)"
              addLabel="Add allergy"
              {...shared("allergies")}
              onSave={(rows) => saveSection("allergies", fromRows("allergies", rows))}
            />
            <ListCard
              icon={<HeartPulse className="size-4" />}
              title="Health conditions"
              description="Long-term conditions you have been told about, for example asthma."
              items={profile.conditions.map((c) => ({ name: c.name, extra: null }))}
              startRows={() => toRows(profile, "conditions")}
              nameLabel="Condition"
              addLabel="Add condition"
              chips
              {...shared("conditions")}
              onSave={(rows) => saveSection("conditions", fromRows("conditions", rows))}
            />
            <ListCard
              icon={<Pill className="size-4" />}
              title="Current medicines"
              description="Medicines you take now. CareAhead never suggests medicines; this list is for your doctor."
              items={profile.medications.map((m) => ({ name: m.name, extra: m.dose }))}
              startRows={() => toRows(profile, "medications")}
              nameLabel="Medicine"
              extraLabel="Dose (optional)"
              addLabel="Add medicine"
              {...shared("medications")}
              onSave={(rows) => saveSection("medications", fromRows("medications", rows))}
            />
          </>
        )}

        <SectionTitle>Settings</SectionTitle>
        <LocationCard />
        <AccountCard />
      </div>
    </>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="px-1 pt-2 text-xs font-semibold tracking-wide text-muted-foreground uppercase">{children}</h2>;
}

function ProfileHeader({
  name,
  email,
  isDemo,
  profile,
}: {
  name: string;
  email: string | null;
  isDemo: boolean;
  profile: Profile | null;
}) {
  const summary = profile
    ? [
        profile.age !== null ? `Age ${profile.age}` : null,
        plural(profile.conditions.length, "condition"),
        plural(profile.medications.length, "medicine"),
        plural(profile.allergies.length, "allergy").replace("allergys", "allergies"),
      ]
        .filter(Boolean)
        .join(" · ")
    : null;

  return (
    <Card>
      <CardContent className="space-y-3">
        <div className="flex items-center gap-4">
          <div
            aria-hidden
            className="flex size-16 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xl font-semibold text-primary"
          >
            {initials(name)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-semibold">{name}</p>
            {isDemo ? (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Badge variant="secondary">Demo</Badge> Fictional demo user
              </p>
            ) : (
              email && <p className="truncate text-sm text-muted-foreground">{email}</p>
            )}
          </div>
        </div>
        {summary && <p className="rounded-xl bg-muted/60 px-3 py-2 text-sm">{summary}</p>}
        {isDemo && (
          <p className="text-xs text-muted-foreground">Anyone using the demo can see and change this profile.</p>
        )}
      </CardContent>
    </Card>
  );
}

type EditProps = {
  editing: boolean;
  locked: boolean; // another card is being edited
  saved: boolean;
  onEdit: () => void;
  onCancel: () => void;
};

// The shared frame: title, an Edit button, and Save/Cancel only while editing.
function EditableCard({
  icon,
  title,
  description,
  editing,
  locked,
  saved,
  dirty,
  busy,
  error,
  onEdit,
  onCancel,
  onSave,
  children,
}: EditProps & {
  icon: ReactNode;
  title: string;
  description?: string;
  dirty: boolean;
  busy: boolean;
  error: string | null;
  onSave: () => void;
  children: ReactNode;
}) {
  return (
    <Card className={editing ? "ring-2 ring-primary/40" : undefined}>
      <CardHeader>
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            {icon}
          </span>
          <div className="min-w-0 flex-1 space-y-1">
            <CardTitle>{title}</CardTitle>
            {editing && description && <CardDescription>{description}</CardDescription>}
          </div>
          {saved && (
            <span className="flex h-9 items-center gap-1 text-sm font-medium text-emerald-600" role="status">
              <Check className="size-4" /> Saved
            </span>
          )}
          {!editing && !saved && (
            <Button
              variant="ghost"
              onClick={onEdit}
              disabled={locked}
              aria-label={`Edit ${title.toLowerCase()}`}
              className="-mt-1 -mr-2 h-11 rounded-xl px-3 text-primary"
            >
              <Pencil className="size-4" />
              Edit
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {children}
        {editing && (
          <>
            <FormError message={error} />
            <div className="flex gap-2">
              <Button variant="outline" onClick={onCancel} disabled={busy} className="h-11 flex-1 rounded-xl">
                Cancel
              </Button>
              {dirty && (
                <Button onClick={onSave} disabled={busy} className="h-11 flex-1 rounded-xl">
                  {busy ? "Saving…" : "Save"}
                </Button>
              )}
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

// Runs a save and keeps its busy and error state.
function useSaving() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(save: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await save();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not save.");
    }
    setBusy(false);
  }
  return { busy, error, run, clearError: () => setError(null) };
}

function AgeCard({
  age,
  onSave,
  ...edit
}: EditProps & { age: number | null; onSave: (age: number | null) => Promise<void> }) {
  const [draft, setDraft] = useState("");
  const saving = useSaving();
  const start = age === null ? "" : String(age);

  return (
    <EditableCard
      icon={<UserRound className="size-4" />}
      title="About you"
      {...edit}
      onEdit={() => {
        setDraft(start);
        saving.clearError();
        edit.onEdit();
      }}
      dirty={draft.trim() !== start}
      busy={saving.busy}
      error={saving.error}
      onSave={() => saving.run(() => onSave(draft.trim() === "" ? null : Number(draft)))}
    >
      {edit.editing ? (
        <div className="space-y-1.5">
          <Label htmlFor="age">Age</Label>
          <Input
            id="age"
            type="number"
            inputMode="numeric"
            min={1}
            max={120}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            className={`${inputClass} w-28`}
            autoFocus
          />
        </div>
      ) : (
        <p className="text-base">{age === null ? <Empty>Age not added</Empty> : `${age} years`}</p>
      )}
    </EditableCard>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return <span className="text-sm text-muted-foreground">{children}</span>;
}

function ListCard({
  icon,
  title,
  description,
  items,
  startRows,
  nameLabel,
  extraLabel,
  addLabel,
  chips = false,
  onSave,
  ...edit
}: EditProps & {
  icon: ReactNode;
  title: string;
  description: string;
  items: { name: string; extra: string | null }[];
  startRows: () => Row[];
  nameLabel: string;
  extraLabel?: string;
  addLabel: string;
  chips?: boolean;
  onSave: (rows: Row[]) => Promise<void>;
}) {
  const [rows, setRows] = useState<Row[]>([]);
  const saving = useSaving();

  const clean = (list: { name: string; extra: string }[]) =>
    JSON.stringify(list.filter((r) => r.name.trim()).map((r) => [r.name.trim(), r.extra.trim()]));
  const dirty = clean(rows) !== clean(items.map((i) => ({ name: i.name, extra: i.extra ?? "" })));

  function change(key: string, update: Partial<Row>) {
    setRows((list) => list.map((r) => (r.key === key ? { ...r, ...update } : r)));
  }

  return (
    <EditableCard
      icon={icon}
      title={title}
      description={description}
      {...edit}
      onEdit={() => {
        const start = startRows();
        setRows(start.length > 0 ? start : [newRow()]);
        saving.clearError();
        edit.onEdit();
      }}
      dirty={dirty}
      busy={saving.busy}
      error={saving.error}
      onSave={() => saving.run(() => onSave(rows))}
    >
      {edit.editing ? (
        <>
          {rows.map((row) => (
            <div key={row.key} className="flex items-start gap-2 rounded-xl bg-muted/50 p-2.5">
              <div className="flex-1 space-y-2">
                <Input
                  aria-label={nameLabel}
                  placeholder={nameLabel}
                  maxLength={100}
                  value={row.name}
                  onChange={(e) => change(row.key, { name: e.target.value })}
                  className={inputClass}
                />
                {extraLabel && (
                  <Input
                    aria-label={extraLabel}
                    placeholder={extraLabel}
                    maxLength={100}
                    value={row.extra}
                    onChange={(e) => change(row.key, { extra: e.target.value })}
                    className={inputClass}
                  />
                )}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setRows((list) => list.filter((r) => r.key !== row.key))}
                aria-label={`Remove ${row.name || nameLabel.toLowerCase()}`}
                className="size-11 shrink-0 rounded-xl"
              >
                <X className="size-5" />
              </Button>
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => setRows((list) => [...list, newRow()])}
            className="h-11 w-full rounded-xl"
          >
            <Plus className="size-4" />
            {addLabel}
          </Button>
        </>
      ) : items.length === 0 ? (
        <Empty>None added</Empty>
      ) : chips ? (
        <div className="flex flex-wrap gap-2">
          {items.map((item, i) => (
            <span key={i} className="rounded-full bg-primary/10 px-3 py-1.5 text-sm font-medium text-primary">
              {item.name}
            </span>
          ))}
        </div>
      ) : (
        <ul className="divide-y divide-border">
          {items.map((item, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 py-2 first:pt-0 last:pb-0">
              <span className="font-medium">{item.name}</span>
              {item.extra && <span className="text-right text-sm text-muted-foreground">{item.extra}</span>}
            </li>
          ))}
        </ul>
      )}
    </EditableCard>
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
        <CardTitle>Account &amp; privacy</CardTitle>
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
