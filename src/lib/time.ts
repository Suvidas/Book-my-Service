// All salon times are India Standard Time (UTC+5:30, no daylight saving).
const IST_OFFSET_MIN = 330;

function istNow(): Date {
  return new Date(Date.now() + IST_OFFSET_MIN * 60_000);
}

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(): string {
  return istNow().toISOString().slice(0, 10);
}

/** Minutes since midnight, IST. */
export function nowMinutesIST(): number {
  const d = istNow();
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

export function addDays(dateStr: string, days: number): string {
  const d = new Date(dateStr + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday for a YYYY-MM-DD date. */
export function weekdayOf(dateStr: string): number {
  return new Date(dateStr + "T00:00:00Z").getUTCDay();
}

export function toMinutes(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

export function fromMinutes(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

/** "11:00:00" -> "11:00" */
export function hhmm(t: string): string {
  return t.slice(0, 5);
}

/** Minutes from now (IST) until the given date + time; negative if past. */
export function minutesUntil(dateStr: string, time: string): number {
  const today = todayIST();
  const dayDiff = Math.round(
    (Date.parse(dateStr + "T00:00:00Z") - Date.parse(today + "T00:00:00Z")) / 86_400_000,
  );
  return dayDiff * 1440 + toMinutes(time) - nowMinutesIST();
}

export function isFuture(dateStr: string, time: string): boolean {
  return minutesUntil(dateStr, time) > 0;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-05" -> "Sat 5 Dec" */
export function prettyDate(dateStr: string): string {
  const d = new Date(dateStr + "T00:00:00Z");
  return `${DAYS[d.getUTCDay()]} ${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}

/** "14:30" -> "2:30 pm" */
export function prettyTime(t: string): string {
  const min = toMinutes(t);
  const h = Math.floor(min / 60);
  const m = min % 60;
  const suffix = h >= 12 ? "pm" : "am";
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return m === 0 ? `${h12} ${suffix}` : `${h12}:${String(m).padStart(2, "0")} ${suffix}`;
}

export const WEEKDAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
