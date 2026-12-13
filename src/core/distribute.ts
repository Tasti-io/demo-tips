/**
 * Step 3: split each pool by the policy, to the exact cent.
 *
 * Tips are pooled by shift, day or week. In each pool the kitchen takes its share and
 * the floor the rest; if nobody from one side was on, the whole pool stays with the
 * other. Each side splits its part by hours on the clock times points for the role.
 * Then each room is rounded to whole cents by largest remainder (allocate.ts), so the
 * people add up to the pool exactly. Split plus held always equals tips taken.
 */
import { person, ROLES, SITES, type SiteId, type StaffId } from "../harbour/index.js";
import { allocate } from "./allocate.js";
import { siteName } from "./detect.js";
import { BLOCKS } from "./fixtures.js";
import type { Effective, EffectivePunch, Hold } from "./resolve.js";
import { dayName, overlap } from "./time.js";
import type { Excluded, HeldPool, PersonShare, Policy, PoolSide, ShareLine, SiteResult, WeekData } from "./types.js";

export type Eligibility = { side: PoolSide; points: number; reason?: undefined } | { side?: undefined; reason: string };

/** Who is in the pool, on which side, at what weight per hour. */
export function eligibility(
  p: Pick<EffectivePunch, "personId" | "role" | "directorIncluded">,
  policy: Policy,
): Eligibility {
  const who = person(p.personId);
  const roleSide = ROLES[p.role].side;
  const sideOf = (s: typeof roleSide): PoolSide => (s === "boh" ? "boh" : "foh");
  if (who?.kind === "director") {
    return p.directorIncluded
      ? { side: sideOf(roleSide), points: p.role === "owner" ? 1 : (policy.points[p.role] ?? 1) }
      : { reason: "director, not included" };
  }
  if (who?.pay === "salary") {
    return policy.managersShare
      ? { side: "foh", points: policy.points.manager }
      : { reason: "salaried manager, not in the pool by policy" };
  }
  return { side: sideOf(roleSide), points: p.role === "owner" ? 0 : (policy.points[p.role] ?? 0) };
}

interface Window {
  readonly date: string;
  readonly from: number;
  readonly to: number;
}

interface PoolUnit {
  readonly key: string;
  readonly site: SiteId;
  readonly windows: Window[];
  cents: number;
  label: string;
}

/** The pools for a room under a period, each with its time windows and its tips. */
function pools(site: SiteId, eff: Effective, period: Policy["period"]): PoolUnit[] {
  const units = new Map<string, PoolUnit>();
  for (const t of eff.tips) {
    if (t.site !== site) continue;
    const key = period === "shift" ? t.id : period === "day" ? `${site}:${t.date}` : `${site}:week`;
    const u = units.get(key) ?? { key, site, windows: [], cents: 0, label: "" };
    units.set(key, u);
    const b = BLOCKS.find((x) => x.id === t.block) ?? { from: 0, to: 24 * 60 };
    u.windows.push({ date: t.date, from: b.from, to: b.to });
    u.cents += t.cardCents + (t.cashCents ?? 0);
    u.label =
      period === "shift"
        ? `${dayName(t.date).slice(0, 3)} ${t.block === "AM" ? "morning" : "evening"}`
        : period === "day"
          ? dayName(t.date)
          : "The week";
  }
  return [...units.values()];
}

const heldBy = (u: PoolUnit, holds: readonly Hold[]): Hold | undefined =>
  holds.find(
    (h) => h.site === u.site && u.windows.some((w) => w.date === h.date && overlap(w.from, w.to, h.from, h.to) > 0),
  );

interface Row {
  personId: StaffId;
  roles: Set<string>;
  minutes: number;
  exactCents: number;
  lines: ShareLine[];
}

export function distribute(_data: WeekData, eff: Effective, policy: Policy): SiteResult[] {
  const sites: SiteResult[] = [];
  for (const site of SITES) {
    const units = pools(site.id, eff, policy.period);
    const people = new Map<StaffId, Row>();
    const heldPools: HeldPool[] = [];
    let heldCents = 0;

    for (const u of units) {
      const hold = heldBy(u, eff.holds);
      if (hold) {
        heldCents += u.cents;
        heldPools.push({ label: u.label, cents: u.cents, reason: hold.reason, exceptionId: hold.exceptionId });
        continue;
      }

      // Weighted hours each eligible person worked inside this pool's windows.
      const weights: Record<PoolSide, Map<StaffId, number>> = { foh: new Map(), boh: new Map() };
      const minutesBy = new Map<string, number>();
      for (const p of eff.punches) {
        if (p.site !== site.id || p.excluded || p.out == null) continue;
        const out = p.out;
        const mins = u.windows
          .filter((w) => w.date === p.date)
          .reduce((a, w) => a + overlap(p.in, out, w.from, w.to), 0);
        if (!mins) continue;
        const e = eligibility(p, policy);
        if (!e.side || !e.points) continue;
        const w = (mins / 60) * e.points;
        weights[e.side].set(p.personId, (weights[e.side].get(p.personId) ?? 0) + w);
        const mk = `${p.personId}:${e.side}`;
        minutesBy.set(mk, (minutesBy.get(mk) ?? 0) + mins);
        const row = people.get(p.personId) ?? {
          personId: p.personId,
          roles: new Set(),
          minutes: 0,
          exactCents: 0,
          lines: [],
        };
        row.roles.add(p.role);
        row.minutes += mins;
        people.set(p.personId, row);
      }
      const total = (m: Map<StaffId, number>) => [...m.values()].reduce((a, b) => a + b, 0);
      const fohW = total(weights.foh);
      const bohW = total(weights.boh);
      if (!fohW && !bohW) {
        heldCents += u.cents;
        heldPools.push({ label: u.label, cents: u.cents, reason: "tips with nobody eligible on the clock" });
        continue;
      }

      // The kitchen's share; if one side had nobody, the whole pool goes to the other.
      let bohCents = (u.cents * policy.kitchenPct) / 100;
      if (!bohW) bohCents = 0;
      if (!fohW) bohCents = u.cents;
      const sideCents: Record<PoolSide, number> = { foh: u.cents - bohCents, boh: bohCents };
      const sideW: Record<PoolSide, number> = { foh: fohW, boh: bohW };
      for (const side of ["foh", "boh"] as const) {
        for (const [pid, w] of weights[side]) {
          const exact = sideCents[side] * (w / sideW[side]);
          const row = people.get(pid);
          if (!row) continue;
          const minutes = minutesBy.get(`${pid}:${side}`) ?? 0;
          row.exactCents += exact;
          row.lines.push({
            pool: u.label,
            poolCents: u.cents,
            side,
            sideCents: sideCents[side],
            minutes,
            weight: w,
            sideWeight: sideW[side],
            exactCents: exact,
            pointsPerHour: minutes ? w / (minutes / 60) : 0,
            note:
              side === "foh" && !bohW && policy.kitchenPct > 0
                ? "no kitchen on the clock, so the whole pool went to the floor"
                : side === "boh" && !fohW
                  ? "nobody on the floor, so the whole pool went to the kitchen"
                  : null,
          });
        }
      }
    }

    // Whole cents that add up to the room exactly. See allocate.ts.
    const rows = [...people.values()].filter((r) => r.exactCents > 0);
    const paid = allocate(rows.map((r) => ({ key: r.personId, exact: r.exactCents })));

    const stray = eff.strayTips.filter((b) => b.site === site.id);
    const strayCents = stray.reduce((a, b) => a + b.cardCents, 0);
    const out: PersonShare[] = rows
      .map((r) => {
        const who = person(r.personId);
        const cents = paid.get(r.personId) ?? 0;
        return {
          personId: r.personId,
          name: who?.name ?? r.personId,
          home: who?.site ?? site.id,
          roles: [...r.roles].map((x) => ROLES[x as keyof typeof ROLES]?.label ?? x),
          minutes: r.minutes,
          cents,
          exactCents: r.exactCents,
          perHourCents: r.minutes ? (cents / r.minutes) * 60 : 0,
          lines: r.lines,
        };
      })
      .sort((a, b) => b.cents - a.cents || a.name.localeCompare(b.name));

    const onClock = eff.punches.filter((p) => p.site === site.id && !p.excluded && p.out != null);
    const excluded: Excluded[] = [];
    for (const p of onClock) {
      const e = eligibility(p, policy);
      if (e.side || excluded.some((x) => x.personId === p.personId)) continue;
      excluded.push({ personId: p.personId, name: person(p.personId)?.name ?? p.personId, reason: e.reason });
    }

    const siteTips = eff.tips.filter((t) => t.site === site.id);
    const poolCents = units.reduce((a, u) => a + u.cents, 0);
    sites.push({
      site: site.id,
      name: siteName(site.id),
      tipsCents: poolCents + strayCents,
      cardCents: siteTips.reduce((a, t) => a + t.cardCents, 0) + strayCents,
      cashCents: siteTips.reduce((a, t) => a + (t.cashCents ?? 0), 0),
      distributedCents: out.reduce((a, r) => a + r.cents, 0),
      heldCents: heldCents + strayCents,
      heldPools: [
        ...heldPools,
        ...stray.map((b) => ({
          label: `batch ${b.id}`,
          cents: b.cardCents,
          reason: "card tips outside any shift",
          exceptionId: b.exceptionId,
        })),
      ],
      people: out,
      excluded,
      minutes: out.reduce((a, r) => a + r.minutes, 0),
    });
  }
  return sites;
}
