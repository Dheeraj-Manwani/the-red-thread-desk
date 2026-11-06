const dateTime = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Start of a rolling window. Call only after `await connection()` in Server Components. */
export function daysAgo(days: number) {
  return new Date(Date.now() - days * 86_400_000);
}

/** Whole days from now until `date` (negative once it has passed). */
export function daysUntil(date: Date) {
  return Math.ceil((date.getTime() - Date.now()) / 86_400_000);
}

export function formatDateTime(date: Date | null | undefined) {
  return date ? dateTime.format(date) : "—";
}

const dayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const shortDayFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" });

/** Date-only values (event and due dates are stored as midnight UTC): "14 Feb 2027". */
export function formatDay(date: Date | null | undefined) {
  return date ? dayFormat.format(date) : "—";
}

/** "Sun, 14 Feb". */
export function formatShortDay(date: Date | null | undefined) {
  return date ? shortDayFormat.format(date) : "—";
}

const monthFormat = new Intl.DateTimeFormat("en-IN", { timeZone: "UTC", month: "long", year: "numeric" });

/** "2027-02" → "February 2027". */
export function monthLabel(month: string) {
  const [y, m] = month.split("-").map(Number);
  return monthFormat.format(new Date(Date.UTC(y, m - 1, 1)));
}

/** This month and the next ones, as "2027-02". Call only after `await connection()` in Server Components. */
export function nextMonths(count: number) {
  const now = new Date(Date.now() + 5.5 * 3_600_000);
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + i, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  });
}
