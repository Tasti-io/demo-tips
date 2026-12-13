/**
 * One pay week at Harbour & Co: who was on the clock, and what the tills recorded in
 * tips. Invented and deterministic; the dates slide so it is always last week.
 *
 * Two sources, as on a real account:
 *
 *   punches  from the time clock: who, where, in what role, in and out
 *   tips     from the POS: card tips per half day, plus the cash a closer declared,
 *            and the odd terminal batch that settles at a strange hour
 *
 * The week is ordinary except for five things a manager meets most weeks, planted in
 * the data and found by ordinary detection code (detect.ts), not listed as answers:
 *
 *   a server who never clocked out on Friday night
 *   a barista on the clock at two rooms at once on Wednesday
 *   a card batch that settled at 06:12 the next morning, outside any shift
 *   the owner, a company director, working a Saturday bar shift
 *   a Thursday close where nobody declared the cash tips
 *
 * Plus one quiet fact the rules have to handle without a fuss: the Oakridge counter has
 * one cook, who does not work every day, so some days its kitchen is empty.
 *
 * The rota is Harbour & Co's own (harbour/rota.ts), the same one the morning sheet's
 * Tomorrow tab proposes changes to.
 */
import { dayKind, OPEN_BY_DOW, ROTA, SITES, type SiteId, STAFF, type StaffId } from "../harbour/index.js";
import { DAY_MS, hm, isoDay } from "./time.js";
import type { Batch, BlockId, Punch, TipRecord, WeekData } from "./types.js";

/** Tips are recorded per half day. Shifts straddle the line, so hours split across the two by the clock. */
export const BLOCKS: readonly { readonly id: BlockId; readonly from: number; readonly to: number }[] = [
  { id: "AM", from: 0, to: hm(14) },
  { id: "PM", from: hm(14), to: hm(24) },
];

/** Opening hours for the nth day of the week, Monday = 0. */
export const openOn = (dayIndex: number): readonly [number, number] => {
  const h = OPEN_BY_DOW[(dayIndex + 1) % 7];
  if (!h) throw new RangeError(`no opening hours for day ${dayIndex}`);
  return h;
};

/** A small linear congruential generator: the same seed gives the same week, everywhere. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** Tips a week by room, before the day and half-day split. Rooms with table service tip more. */
const WEEK_TIPS: Readonly<Record<SiteId, number>> = {
  harbour: 780_000,
  lonsdale: 260_000,
  oakridge: 170_000,
  langley: 320_000,
};
const DAY_WEIGHT = [0.11, 0.11, 0.12, 0.13, 0.19, 0.21, 0.13] as const;
const AM_SHARE = [0.62, 0.62, 0.62, 0.62, 0.32, 0.3, 0.72] as const;

/** The seed every visitor's week grows from. */
export const SEED = 20260928;

interface Forced {
  personId: StaffId;
  site: SiteId;
  day: number;
  role: Punch["role"];
  start: number;
  end: number;
  open?: true;
  late?: number;
  early?: number;
}

/** The last complete Monday to Sunday before `asOf`, with its punches and tips. */
export function load({ asOf }: { asOf: Date }): WeekData {
  const today = Date.UTC(asOf.getUTCFullYear(), asOf.getUTCMonth(), asOf.getUTCDate());
  const dow = (new Date(today).getUTCDay() + 6) % 7; // Monday = 0
  const monday = today - (dow + 7) * DAY_MS;
  const days = Array.from({ length: 7 }, (_, i) => isoDay(monday + i * DAY_MS));
  const day = (i: number): string => days[i] ?? "";
  const rnd = seeded(SEED);
  const jitter = () => Math.round(rnd() * 15) - 6;

  const punches: Punch[] = [];
  const worked = new Map<string, Set<string>>();
  const markWorked = (id: string, date: string) => {
    const set = worked.get(id) ?? new Set<string>();
    set.add(date);
    worked.set(id, set);
  };
  const add = (p: Omit<Punch, "id">) => {
    punches.push({ id: `P${String(punches.length + 1).padStart(3, "0")}`, ...p });
  };

  // Forced shifts first, so the planted cases exist whatever the rota draws.
  const forced: Forced[] = [
    // Priya, Friday night, never clocks out.
    { personId: "E103", site: "harbour", day: 4, role: "server", start: hm(14), end: hm(21, 30), open: true },
    // Sam, Wednesday, at Lonsdale...
    { personId: "E204", site: "lonsdale", day: 2, role: "barista", start: hm(6, 30), end: hm(13), late: hm(13, 4) },
    // ...and at Oakridge, overlapping.
    { personId: "E204", site: "oakridge", day: 2, role: "barista", start: hm(12), end: hm(17, 30), early: hm(12, 5) },
    // The owner behind the bar on Saturday.
    { personId: "E001", site: "harbour", day: 5, role: "bartender", start: hm(16), end: hm(21, 30) },
  ];
  const taken = new Set<string>();

  for (const f of forced) {
    add({
      personId: f.personId,
      site: f.site,
      date: day(f.day),
      role: f.role,
      in: f.early ?? f.start + jitter(),
      out: f.open ? null : (f.late ?? f.end + jitter()),
      scheduledEnd: f.end,
    });
    markWorked(f.personId, day(f.day));
    taken.add(`${f.site}:${f.day}:${f.role}:${f.start}`);
  }

  for (const site of SITES) {
    for (let d = 0; d < 7; d += 1) {
      for (const [role, start, end, count] of ROTA[site.id][dayKind((d + 1) % 7)]) {
        let need = count - (taken.has(`${site.id}:${d}:${role}:${start}`) ? 1 : 0);
        while (need > 0) {
          const candidates = STAFF.filter((s) => s.role === role && (s.site === site.id || s.alsoAt?.includes(site.id)))
            .filter((s) => !worked.get(s.id)?.has(day(d)))
            .map((s) => ({ s, n: worked.get(s.id)?.size ?? 0, r: rnd() }))
            .filter((x) => x.n < 5)
            .sort((a, b) => a.n - b.n || a.r - b.r);
          const who = candidates[0]?.s;
          if (!who) break; // nobody left this day: the slot goes unfilled, as real rotas do
          add({
            personId: who.id,
            site: site.id,
            date: day(d),
            role,
            in: start + jitter(),
            out: end + jitter(),
            scheduledEnd: end,
          });
          markWorked(who.id, day(d));
          need -= 1;
        }
      }
    }
  }

  // Tips per site, day and half day. Card tips from the POS; cash as declared at close.
  const tips: TipRecord[] = [];
  for (const site of SITES) {
    for (let d = 0; d < 7; d += 1) {
      const dayCents = WEEK_TIPS[site.id] * (DAY_WEIGHT[d] ?? 0) * (0.92 + rnd() * 0.16);
      for (const b of BLOCKS) {
        const share = b.id === "AM" ? (AM_SHARE[d] ?? 0) : 1 - (AM_SHARE[d] ?? 0);
        const total = Math.round(dayCents * share);
        const cash = Math.round(total * (0.07 + rnd() * 0.07));
        tips.push({
          id: `${site.id}:${day(d)}:${b.id}`,
          site: site.id,
          date: day(d),
          block: b.id,
          cardCents: total - cash,
          cashCents: cash,
        });
      }
    }
  }
  // Thursday close at Langley: nobody declared the cash.
  const thursday = `langley:${day(3)}:PM`;
  const withBlank = tips.map((t) => (t.id === thursday ? { ...t, cashCents: null } : t));

  // A Tuesday terminal batch that settled at 06:12 on Wednesday, before anyone was on.
  const batches: Batch[] = [
    { id: "B-OAK-0612", site: "oakridge", date: day(2), at: hm(6, 12), cardCents: 6450, terminal: "OAK-T2" },
  ];

  return {
    week: { from: day(0), to: day(6), days },
    punches,
    tips: withBlank,
    batches,
    meta: { source: "fixtures", sourceLabel: "Sample data", asOf: isoDay(today) },
  };
}
