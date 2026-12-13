/**
 * Step 2: apply what a person decided.
 *
 * Anything undecided is HELD, visibly, and never quietly folded into anyone's share.
 * Held means a whole pool, never part of one: a pool with one person's hours unknown
 * cannot be split fairly for anyone else in it.
 */
import { BLOCKS } from "./fixtures.js";
import type { Batch, Punch, Resolutions, TipException, TipRecord, WeekData } from "./types.js";

/** A punch after decisions: its times may have moved, and it may be left out of every pool. */
export interface EffectivePunch extends Omit<Punch, "in" | "out"> {
  in: number;
  out: number | null;
  /** Held while undecided: its hours count nowhere until a person decides. */
  excluded: boolean;
  /** A director who was decided in (ESA s.30.4). */
  directorIncluded: boolean;
}

export interface EffectiveTip extends Omit<TipRecord, "cardCents" | "cashCents"> {
  cardCents: number;
  cashCents: number | null;
}

/** A window of one room's day whose pools wait for a decision. */
export interface Hold {
  readonly site: Punch["site"];
  readonly date: string;
  readonly from: number;
  readonly to: number;
  readonly reason: string;
  readonly exceptionId: string;
}

export interface Effective {
  readonly punches: EffectivePunch[];
  readonly tips: EffectiveTip[];
  readonly holds: Hold[];
  /** Card batches nobody has placed in a shift yet. */
  readonly strayTips: (Batch & { readonly exceptionId: string })[];
}

const END_OF_DAY = 24 * 60;

export function resolve(data: WeekData, exceptions: readonly TipException[], resolutions: Resolutions): Effective {
  const punches: EffectivePunch[] = data.punches.map((p) => ({ ...p, excluded: false, directorIncluded: false }));
  const tips: EffectiveTip[] = data.tips.map((t) => ({ ...t }));
  const byId = new Map(punches.map((p) => [p.id, p]));
  const holds: Hold[] = [];
  const strayTips: (Batch & { exceptionId: string })[] = [];
  const punch = (id: string): EffectivePunch => {
    const p = byId.get(id);
    if (!p) throw new Error(`exception refers to a punch that is not there: ${id}`);
    return p;
  };

  for (const ex of exceptions) {
    const r = resolutions[ex.id];
    switch (ex.kind) {
      case "open-punch": {
        const p = punch(ex.punch);
        if (!r) {
          holds.push({ site: p.site, date: p.date, from: p.in, to: END_OF_DAY, reason: ex.title, exceptionId: ex.id });
          p.excluded = true;
          break;
        }
        p.out = r.value === "scheduled" ? p.scheduledEnd : (r.minutes ?? p.scheduledEnd);
        if (p.out <= p.in) p.out = p.in; // an out before the in is zero hours, not negative ones
        break;
      }
      case "overlap": {
        const a = punch(ex.first);
        const b = punch(ex.second);
        if (!r) {
          holds.push({
            site: a.site,
            date: a.date,
            from: a.in,
            to: a.out ?? END_OF_DAY,
            reason: ex.title,
            exceptionId: ex.id,
          });
          holds.push({
            site: b.site,
            date: b.date,
            from: b.in,
            to: b.out ?? END_OF_DAY,
            reason: ex.title,
            exceptionId: ex.id,
          });
          a.excluded = true;
          b.excluded = true;
          break;
        }
        if (r.value === "first-ends") a.out = b.in;
        else if (a.out != null) b.in = a.out;
        break;
      }
      case "director": {
        const p = punch(ex.punch);
        if (!r) {
          holds.push({
            site: p.site,
            date: p.date,
            from: p.in,
            to: p.out ?? END_OF_DAY,
            reason: ex.title,
            exceptionId: ex.id,
          });
          p.excluded = true;
          break;
        }
        p.directorIncluded = r.value === "include";
        break;
      }
      case "no-cash": {
        const t = tips.find((x) => x.id === ex.tip);
        if (!t) break;
        if (!r) {
          const b = BLOCKS.find((x) => x.id === t.block) ?? { from: 0, to: END_OF_DAY };
          holds.push({ site: t.site, date: t.date, from: b.from, to: b.to, reason: ex.title, exceptionId: ex.id });
          break;
        }
        t.cashCents = r.value === "zero" ? 0 : (r.cents ?? 0);
        break;
      }
      case "stray-batch": {
        const batch = data.batches.find((b) => b.id === ex.batch);
        if (!batch) break;
        if (!r) {
          strayTips.push({ ...batch, exceptionId: ex.id });
          break;
        }
        const index = data.week.days.indexOf(batch.date);
        const date = r.value === "prev-pm" ? data.week.days[index - 1] : batch.date;
        const block = r.value === "prev-pm" ? "PM" : "AM";
        const target = tips.find((t) => t.id === `${batch.site}:${date}:${block}`);
        if (target) target.cardCents += batch.cardCents;
        break;
      }
    }
  }
  return { punches, tips, holds, strayTips };
}
