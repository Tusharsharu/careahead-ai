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

export async function api<T = void>(
  path: string,
  options: { method?: string; body?: unknown } = {}
): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? "GET",
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      cache: "no-store",
      signal: AbortSignal.timeout(15_000),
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

export type DatabaseStatus = "connected" | "not_connected" | "not_configured";

export type Health = {
  api: "ok";
  database: DatabaseStatus;
};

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

export type DemoUserKey = "aman" | "priya" | "rahul" | "sunita";

export function getHealth() {
  return api<Health>("/health");
}
