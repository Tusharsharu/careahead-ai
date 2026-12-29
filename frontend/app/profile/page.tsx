"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { Check, HeartPulse, LogOut, MapPin, Pill, Plus, ShieldAlert, Trash2, UserRound, X } from "lucide-react";
import { useAuth } from "@/components/auth-provider";
import { FormError } from "@/components/form-field";
import { ScreenHeader } from "@/components/screen-header";
import { Button } from "@/components/ui/button";
import { DemoTag, IconBubble, Section as Group, Tile } from "@/components/ui-kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { api, ApiError, type City, type Environment, type Profile } from "@/lib/api";

// Edit rows carry a local key so React can track them while the user types.
type Row = { key: string; name: string; extra: string };
type Section = "age" | "allergies" | "conditions" | "medications";
type ListSection = Exclude<Section, "age">;

// A simple counter (crypto.randomUUID needs HTTPS, and the phone may use plain HTTP on Wi-Fi).
let nextKey = 0;
const newRow = (name = "", extra = ""): Row => ({
  key: `row-${nextKey++}`,
  name,
  extra,
});

const inputClass = "h-12 rounded-xl bg-card px-3.5 text-base";
const pillButton = "h-11 rounded-full";

function toRows(profile: Profile, section: ListSection): Row[] {
  if (section === "allergies") return profile.allergies.map((a) => newRow(a.name, a.reaction ?? ""));
  if (section === "conditions") return profile.conditions.map((c) => newRow(c.name));
  return profile.medications.map((m) => newRow(m.name, m.dose ?? ""));
}

function fromRows(section: ListSection, rows: Row[]): Partial<Profile> {
  const filled = rows.filter((r) => r.name.trim() !== "");
  if (section === "allergies")
    return {
      allergies: filled.map((r) => ({
        name: r.name.trim(),
        reaction: r.extra.trim() || null,
      })),
    };
  if (section === "conditions") return { conditions: filled.map((r) => ({ name: r.name.trim() })) };
  return {
    medications: filled.map((r) => ({
      name: r.name.trim(),
      dose: r.extra.trim() || null,
    })),
  };
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return (
    parts
      .slice(0, 2)
      .map((p) => p[0]!.toUpperCase())
      .join("") || "?"
  );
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
      setProfile(
        await api<Profile>("/profile", {
          method: "PUT",
          body: { ...profile, ...change },
        }),
      );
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

      <div className="space-y-6 px-5 pb-4">
        {me && <ProfileHeader name={me.name} email={me.email} isDemo={me.is_demo} profile={profile} />}

        {!profile && !loadError && <ProfileSkeleton />}

        {loadError && (
          <Tile className="space-y-3 text-sm">
            <FormError message={loadError} />
            <Button variant="outline" onClick={load} className={`${pillButton} w-full`}>
              Try again
            </Button>
          </Tile>
        )}

        {profile && (
          <Group title="My health details">
            <AgeCard age={profile.age} {...shared("age")} onSave={(age) => saveSection("age", { age })} />
            <ListCard
              icon={ShieldAlert}
              title="Allergies & reactions"
              description="Anything you are allergic to, or a medicine that gave you a bad reaction."
              items={profile.allergies.map((a) => ({
                name: a.name,
                extra: a.reaction,
              }))}
              startRows={() => toRows(profile, "allergies")}
              nameLabel="Allergy or medicine"
              extraLabel="What happened (optional)"
              addLabel="Add allergy"
              {...shared("allergies")}
              onSave={(rows) => saveSection("allergies", fromRows("allergies", rows))}
            />
            <ListCard
              icon={HeartPulse}
              title="Health conditions"
              description="Long-term conditions you have been told about, for example asthma."
              items={profile.conditions.map((c) => ({
                name: c.name,
                extra: null,
              }))}
              startRows={() => toRows(profile, "conditions")}
              nameLabel="Condition"
              addLabel="Add condition"
              chips
              {...shared("conditions")}
              onSave={(rows) => saveSection("conditions", fromRows("conditions", rows))}
            />
            <ListCard
              icon={Pill}
              title="Medicines I take"
              description="Medicines you take now. CareAhead never suggests medicines; this list is for your doctor."
              items={profile.medications.map((m) => ({
                name: m.name,
                extra: m.dose,
              }))}
              startRows={() => toRows(profile, "medications")}
              nameLabel="Medicine"
              extraLabel="Dose (optional)"
              addLabel="Add medicine"
              {...shared("medications")}
              onSave={(rows) => saveSection("medications", fromRows("medications", rows))}
            />
          </Group>
        )}

        <Group title="Settings">
          <LocationCard />
          <AccountCard />
        </Group>
      </div>
    </>
  );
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
  const stats = profile
    ? [
        { label: "Age", value: profile.age ?? "–" },
        { label: "Conditions", value: profile.conditions.length },
        { label: "Medicines", value: profile.medications.length },
        { label: "Allergies", value: profile.allergies.length },
      ]
    : null;

  return (
    <Tile className="flex flex-col items-center gap-3 pt-6 text-center">
      <div
        aria-hidden
        className="flex size-20 items-center justify-center rounded-full bg-gradient-to-br from-primary to-teal-700 text-2xl font-semibold text-primary-foreground shadow-md shadow-primary/25"
      >
        {initials(name)}
      </div>
      <div className="min-w-0">
        <p className="truncate text-xl font-semibold">{name}</p>
        {isDemo ? (
          <p className="mt-1 flex items-center justify-center gap-2 text-sm text-muted-foreground">
            <DemoTag /> Fictional demo user
          </p>
        ) : (
          email && <p className="truncate text-sm text-muted-foreground">{email}</p>
        )}
      </div>
      {stats && (
        <dl className="grid w-full grid-cols-4 divide-x divide-border rounded-xl bg-muted/60 py-3">
          {stats.map((s) => (
            <div key={s.label} className="px-1">
              <dd className="text-lg leading-tight font-semibold">{s.value}</dd>
              <dt className="text-[0.7rem] text-muted-foreground">{s.label}</dt>
            </div>
          ))}
        </dl>
      )}
      {isDemo && (
        <p className="text-xs text-muted-foreground">Anyone using the demo can see and change this profile.</p>
      )}
    </Tile>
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
  icon: typeof UserRound;
  title: string;
  description?: string;
  dirty: boolean;
  busy: boolean;
  error: string | null;
  onSave: () => void;
  children: ReactNode;
}) {
  return (
    <Tile className={editing ? "space-y-4 ring-2 ring-primary/40" : undefined}>
      <div className="flex items-start gap-3">
        <IconBubble icon={icon} />
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="text-[0.95rem] leading-snug font-semibold">{title}</h3>
          {editing ? (
            description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>
          ) : (
            <div className="mt-1">{children}</div>
          )}
        </div>
        {saved && (
          <span className="flex h-9 items-center gap-1 text-sm font-medium text-emerald-600" role="status">
            <Check className="size-4" /> Saved
          </span>
        )}
        {!editing && !saved && (
          <button
            type="button"
            onClick={onEdit}
            disabled={locked}
            aria-label={`Edit ${title.toLowerCase()}`}
            className="-mt-1 -mr-1 flex h-10 items-center rounded-full px-3.5 text-sm font-semibold text-primary active:bg-accent disabled:opacity-40"
          >
            Edit
          </button>
        )}
      </div>
      {editing && (
        <>
          {children}
          <FormError message={error} />
          <div className="flex gap-2">
            <Button variant="outline" onClick={onCancel} disabled={busy} className={`${pillButton} flex-1`}>
              Cancel
            </Button>
            {dirty && (
              <Button onClick={onSave} disabled={busy} className={`${pillButton} flex-1`}>
                {busy ? "Saving…" : "Save"}
              </Button>
            )}
          </div>
        </>
      )}
    </Tile>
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
}: EditProps & {
  age: number | null;
  onSave: (age: number | null) => Promise<void>;
}) {
  const [draft, setDraft] = useState("");
  const saving = useSaving();
  const start = age === null ? "" : String(age);

  return (
    <EditableCard
      icon={UserRound}
      title="Age"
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
        <p className="text-sm text-muted-foreground">{age === null ? "Not added" : `${age} years`}</p>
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
  icon: typeof UserRound;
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
            className={`${pillButton} w-full`}
          >
            <Plus className="size-4" />
            {addLabel}
          </Button>
        </>
      ) : items.length === 0 ? (
        <Empty>None added</Empty>
      ) : (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {items.map((item, i) => (
            <span
              key={i}
              className={
                chips
                  ? "rounded-full bg-primary/10 px-3 py-1 text-sm font-medium text-primary"
                  : "rounded-full bg-muted px-3 py-1 text-sm"
              }
            >
              {item.name}
              {item.extra && <span className="text-muted-foreground"> · {item.extra}</span>}
            </span>
          ))}
        </div>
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
    api<Environment>("/environment").then(
      (e) => setCity(e.city?.key ?? ""),
      () => undefined,
    );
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
    <Tile id="location" className="scroll-mt-24 space-y-3">
      <div className="flex items-start gap-3">
        <IconBubble icon={MapPin} />
        <div className="min-w-0 flex-1 pt-0.5">
          <h3 className="text-[0.95rem] font-semibold">Location</h3>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Only for weather and air alerts. We save your city, not your exact location.
          </p>
        </div>
      </div>
      {allowed ? (
        <>
          <Label htmlFor="city" className="sr-only">
            Your city
          </Label>
          <select
            id="city"
            value={city}
            onChange={(e) => pickCity(e.target.value)}
            className={`${inputClass} w-full border border-input`}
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
          <button
            type="button"
            onClick={() => setAllowed(false)}
            disabled={busy}
            className="min-h-10 w-full text-sm font-medium text-muted-foreground"
          >
            Stop using my location
          </button>
        </>
      ) : (
        <Button variant="outline" onClick={() => setAllowed(true)} disabled={busy} className={`${pillButton} w-full`}>
          {busy ? "Saving…" : "Allow location use"}
        </Button>
      )}
      <FormError message={error} />
    </Tile>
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
    <Tile className="divide-y divide-border p-0">
      <button
        type="button"
        onClick={signOut}
        disabled={busy}
        className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-[0.95rem] font-medium active:bg-muted/60"
      >
        <LogOut className="size-5 text-muted-foreground" aria-hidden />
        Sign out
      </button>

      {!confirming ? (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          disabled={busy}
          className="flex min-h-14 w-full items-center gap-3 px-4 text-left text-[0.95rem] font-medium text-destructive active:bg-muted/60"
        >
          <Trash2 className="size-5" aria-hidden />
          Delete all my data
        </button>
      ) : (
        <div className="space-y-3 bg-destructive/5 p-4">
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
              className={`${pillButton} flex-1`}
            >
              Cancel
            </Button>
            <Button variant="destructive" onClick={deleteEverything} disabled={busy} className={`${pillButton} flex-1`}>
              {busy ? "Deleting…" : "Delete"}
            </Button>
          </div>
        </div>
      )}
    </Tile>
  );
}

function ProfileSkeleton() {
  return (
    <div className="space-y-4" aria-label="Loading profile">
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-20 animate-pulse rounded-2xl bg-muted" />
      ))}
    </div>
  );
}
