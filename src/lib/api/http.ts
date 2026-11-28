import { NextResponse } from "next/server";
import { ZodError } from "zod";

export class HttpError extends Error {
  public readonly status: number;
  public readonly details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function jsonOk<T>(data: T, status: number = 200) {
  return NextResponse.json({ ok: true, data }, { status });
}

export function jsonError(status: number, message: string, details?: unknown) {
  return NextResponse.json(
    { ok: false, error: message, details: details ?? undefined },
    { status }
  );
}

export function handleApiError(err: unknown) {
  if (err instanceof HttpError) {
    return jsonError(err.status, err.message, err.details);
  }
  if (err instanceof ZodError) {
    return jsonError(400, "Validation failed", err.flatten());
  }
  console.error("[SwarnaBhumi API Error]", err);
  const message =
    process.env.NODE_ENV === "development" && err instanceof Error
      ? err.message
      : "An unexpected server error occurred";
  return jsonError(500, message);
}

// Lightweight zero-cost in-memory sliding-window rate limiter for auth & public forms
const rateBuckets = new Map<string, number[]>();

export function enforceRateLimit(key: string, maxRequests: number, windowMs: number) {
  if (process.env.NODE_ENV === "test") return;
  const now = Date.now();
  const windowStart = now - windowMs;
  const timestamps = (rateBuckets.get(key) ?? []).filter((t) => t > windowStart);
  if (timestamps.length >= maxRequests) {
    throw new HttpError(429, "Too many requests. Please try again shortly.");
  }
  timestamps.push(now);
  rateBuckets.set(key, timestamps);
}
