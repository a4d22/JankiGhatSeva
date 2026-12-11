// All booking-day logic runs in IST (Asia/Kolkata), regardless of where the code runs.
// Pure functions only: safe on client and server.

export const APP_TIME_ZONE = "Asia/Kolkata";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function istParts(now: Date) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: APP_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(now);
  const read = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? "0");
  return {
    year: read("year"),
    month: read("month"),
    day: read("day"),
    hour: read("hour"),
    minute: read("minute"),
  };
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Today's date in IST as YYYY-MM-DD. */
export function istToday(now: Date = new Date()): string {
  const p = istParts(now);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Adds whole days to a YYYY-MM-DD string (calendar arithmetic, no timezone drift). */
export function addDays(ymd: string, days: number): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

/** Minutes after midnight IST right now. */
export function istMinutesNow(now: Date = new Date()): number {
  const p = istParts(now);
  return p.hour * 60 + p.minute;
}

export function isValidYmd(value: unknown): value is string {
  if (typeof value !== "string" || !DATE_RE.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** True when the date is in [today, today + maxDaysAhead] in IST. */
export function isBookableDate(ymd: string, maxDaysAhead: number, now: Date = new Date()): boolean {
  const today = istToday(now);
  return ymd >= today && ymd <= addDays(today, maxDaysAhead);
}

/** A slot is past when its start time has already gone by on the selected day (IST). */
export function isSlotPast(ymd: string, startMinutes: number, now: Date = new Date()): boolean {
  const today = istToday(now);
  if (ymd < today) return true;
  if (ymd > today) return false;
  return startMinutes <= istMinutesNow(now);
}

/** Human-friendly date, e.g. "12 December 2026" (en) or "12 दिसंबर 2026" (hi). */
export function formatYmd(ymd: string, locale: "en" | "hi"): string {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-IN", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

export function formatRupees(amount: number, locale: "en" | "hi"): string {
  return `₹${new Intl.NumberFormat(locale === "hi" ? "hi-IN" : "en-IN").format(amount)}`;
}
