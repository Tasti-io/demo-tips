/**
 * Clock times are minutes after midnight; dates are ISO days. No clock is read here:
 * whoever needs "today" passes it in.
 */

export const DAY_MS = 86_400_000;

/** Hours and minutes to minutes after midnight. */
export const hm = (h: number, m = 0): number => h * 60 + m;

/** Minutes after midnight to "07:05". */
export const fmtTime = (min: number): string =>
  `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;

/** Minutes to "7.5 h". */
export const fmtHours = (min: number): string => `${(min / 60).toFixed(1)} h`;

/** Milliseconds since the epoch to an ISO day, in UTC. */
export const isoDay = (t: number): string => new Date(t).toISOString().slice(0, 10);

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"] as const;
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"] as const;

const utcNoon = (iso: string): Date => new Date(`${iso}T12:00:00Z`);

/** "2026-10-02" to "Friday". Fixed English names, so the result never depends on the runtime's locale data. */
export const dayName = (iso: string): string => WEEKDAYS[utcNoon(iso).getUTCDay()] ?? iso;

/** "2026-10-02" to "Oct 2". */
export const shortDate = (iso: string): string => {
  const d = utcNoon(iso);
  return `${MONTHS[d.getUTCMonth()] ?? ""} ${d.getUTCDate()}`;
};

/** Minutes two intervals share. */
export const overlap = (a1: number, a2: number, b1: number, b2: number): number =>
  Math.max(0, Math.min(a2, b2) - Math.max(a1, b1));
