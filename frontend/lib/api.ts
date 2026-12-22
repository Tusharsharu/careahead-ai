// Calls go to /api/..., which next.config.ts forwards to the FastAPI backend.

export type DatabaseStatus = "connected" | "not_connected" | "not_configured";

export type Health = {
  api: "ok";
  database: DatabaseStatus;
};

export async function getHealth(): Promise<Health> {
  const response = await fetch("/api/health", {
    cache: "no-store",
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) {
    throw new Error(`Health check failed with status ${response.status}`);
  }
  return response.json();
}
