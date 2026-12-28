// Calls go to /api/..., which next.config.ts forwards to the FastAPI backend.
// The sign-in cookie is httpOnly, so the browser sends it and JavaScript never sees it.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string
  ) {
    super(message);
  }
}

/** Turn FastAPI's error body into one readable sentence. */
function errorMessage(status: number, body: unknown): string {
  const detail = (body as { detail?: unknown })?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail) && detail.length > 0) {
    // Validation error: show the first problem in plain words.
    const first = detail[0] as { msg?: string; loc?: string[] };
    const field = first.loc?.at(-1);
    const msg = (first.msg ?? "Invalid value").replace(/^Value error, /, "");
    return field && typeof field === "string" ? `${capitalise(field)}: ${msg}` : msg;
  }
  if (status >= 500) return "Something went wrong on our side. Please try again.";
  return "Request failed. Please try again.";
}

function capitalise(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// The free backend server sleeps when nobody uses it and takes up to about a
// minute to wake up, so we wait long enough for that instead of failing early.
const DEFAULT_TIMEOUT_MS = 60_000;
export const WAKE_UP_TIMEOUT_MS = 90_000;

export async function api<T = void>(
  path: string,
  options: { method?: string; body?: unknown; timeoutMs?: number } = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(options.timeoutMs ?? DEFAULT_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(0, "Could not reach the server. Check your connection and try again.");
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, errorMessage(response.status, body));
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

// ---- Types that match the backend ----

export type Me = {
  id: number;
  name: string;
  email: string | null;
  is_demo: boolean;
  needs_consent: boolean;
  location_consent: boolean;
};

export type Profile = {
  age: number | null;
  allergies: { name: string; reaction: string | null }[];
  conditions: { name: string }[];
  medications: { name: string; dose: string | null }[];
};

export type Level = "green" | "yellow" | "red";
export type Answer = "yes" | "no" | "not_sure";

export type CheckResult = {
  check_in_id: number;
  level: Level;
  reply: string | null; // the AI's words; null when the AI was skipped
  next_step: string; // fixed text from our safety rules
  symptoms: string[];
  ai_used: boolean; // true only when the real Claude reply was used
  reply_source: "claude" | "demo" | null; // "demo" means the rule-based demo AI
  follow_up_due_at: string | null; // set for yellow: we ask again later
};

export type CheckResponse = {
  status: "questions" | "result";
  questions: { id: string; text: string }[];
  result: CheckResult | null;
};

export function runCheck(message: string, answers?: Record<string, Answer>) {
  // The AI can take a while, so this call gets a longer time limit.
  return api<CheckResponse>("/chat/check", {
    method: "POST",
    body: { message, answers },
    timeoutMs: 90_000,
  });
}

export type LastCheck = { level: Level; created_at: string } | null;

// ---- Check-in history and follow-ups ----

export type FollowUp = {
  id: number;
  check_in_id: number;
  due_at: string;
  due: boolean;
  answer: string | null;
};

export type CheckInItem = {
  id: number;
  level: Level;
  symptoms: string[];
  created_at: string;
  follow_up: FollowUp | null;
  review_status: ReviewStatus | null;
};

export type CheckInDetail = CheckInItem & {
  message: string;
  answers: { question: string; answer: Answer | null }[];
  reply: string | null;
  reply_source: "claude" | "demo" | null;
  next_step: string;
  why: string[];
};

export type FollowUpAnswer = "better" | "same" | "worse";

export type FollowUpOutcome = {
  message: string;
  next: "done" | "doctor" | "new_check";
  check_in_id: number;
};

// ---- Doctor review and medicine refill (always demo) ----

export type ReviewStatus = "pending" | "approved" | "declined";

export type Review = {
  id: number;
  check_in_id: number;
  status: ReviewStatus;
  note: string | null;
  summary: {
    level: Level;
    symptoms: string[];
    checked_at: string;
    age: number | null;
    conditions: string[];
    allergies: string[];
    medicines: string[];
  };
  created_at: string;
  decided_at: string | null;
  order_placed: boolean;
  demo: true;
};

export type MedicineItem = { name: string; dose: string | null };

export type MedicineOrder = {
  id: number;
  items: MedicineItem[];
  created_at: string;
  status: "placed" | "packed" | "out_for_delivery" | "delivered";
  demo: true;
};

export type Medicine = {
  allowed: boolean;
  reason: "no_approval" | "no_medicines" | null;
  review_id: number | null;
  medicines: MedicineItem[];
  orders: MedicineOrder[];
  demo: true;
};

/** The backend stores UTC without a time zone; add "Z" so the phone shows local time. */
export function formatTime(utc: string) {
  return new Date(`${utc}Z`).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ---- Weather and air quality ----

export type City = { key: string; name: string };

export type Environment = {
  location_consent: boolean;
  city: City | null;
  weather: { temperature_c: number; humidity: number; description: string } | null;
  air: { us_aqi: number; category: string; poor: boolean; demo: boolean } | null;
  alert: string | null; // fixed text from our air-quality rule
};

// ---- Fitness band (always demo data) ----

export type BandDay = { day: string; resting_hr: number; sleep_minutes: number; steps: number };

export type BandChange = {
  metric: "sleep" | "resting_hr" | "steps";
  usual: number;
  recent: number;
  text: string;
};

export type Band = {
  connected: boolean;
  demo: true;
  days: BandDay[];
  insight: {
    enough_data: boolean;
    check_in: boolean;
    changes: BandChange[];
    why_shown: string | null;
  } | null;
};

export type DemoUserKey = "aman" | "priya" | "rahul" | "sunita";
