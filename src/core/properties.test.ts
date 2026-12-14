/**
 * Property-style tests over the whole week: random policies a visitor could set, random
 * answers a manager could give, random weeks. Whatever happens, every room adds up to
 * the cent, nobody is paid a negative amount, nobody is moved by rounding by a cent or
 * more, and the payroll file agrees with everyone's own statement.
 */
import { describe, expect, test } from "vitest";
import { detect } from "./detect.js";
import { load, seeded } from "./fixtures.js";
import { poolFlow } from "./flow.js";
import { POINTS_ROLES } from "./policy.js";
import type { Approvals, Policy, Resolution, TipException } from "./types.js";
import { statement, week } from "./week.js";

const rnd = seeded(31337);
const pick = <T>(xs: readonly T[]): T => xs[Math.floor(rnd() * xs.length)] as T;

function randomPolicy(): Policy {
  const points = Object.fromEntries(POINTS_ROLES.map((r) => [r, Math.round(rnd() * 30) / 10])) as Policy["points"];
  return {
    period: pick(["shift", "day", "week"] as const),
    kitchenPct: Math.round(rnd() * 50),
    managersShare: rnd() < 0.5,
    points,
    deductCardFees: false,
  };
}

function randomAnswer(e: TipException): Resolution | undefined {
  if (rnd() < 0.15) return undefined; // sometimes, still undecided
  const opt = pick(e.options);
  if (opt.input === "time") return { value: opt.value, minutes: Math.round(rnd() * 24 * 60) };
  if (opt.input === "money") return { value: opt.value, cents: Math.round(rnd() * 200_000) };
  return { value: opt.value };
}

const WEEKS = ["2026-10-06", "2026-11-18", "2027-02-01", "2027-06-30"].map((d) =>
  load({ asOf: new Date(`${d}T12:00:00Z`) }),
);

const RUNS = Array.from({ length: 160 }, () => {
  const data = pick(WEEKS);
  const resolutions: Record<string, Resolution> = {};
  for (const e of detect(data)) {
    const a = randomAnswer(e);
    if (a) resolutions[e.id] = a;
  }
  const policy = randomPolicy();
  const first = week(data, { policy, resolutions });
  const approvals: Approvals = Object.fromEntries(
    first.sites.map((s) => [s.site, { fingerprint: s.fingerprint, at: "t" }]),
  );
  return { data, w: week(data, { policy, resolutions, approvals }) };
});

describe("160 random weeks, policies and decisions", () => {
  test("split plus held equals tips taken, in every room, to the cent", () => {
    for (const { w } of RUNS) {
      for (const s of w.sites) expect(s.distributedCents + s.heldCents).toBe(s.tipsCents);
      expect(w.totals.distributedCents + w.totals.heldCents).toBe(w.totals.tipsCents);
    }
  });

  test("nobody is paid a negative amount, or a fraction of a cent", () => {
    for (const { w } of RUNS)
      for (const s of w.sites)
        for (const p of s.people) {
          expect(p.cents).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(p.cents)).toBe(true);
        }
  });

  test("rounding never moves anyone by a cent or more", () => {
    for (const { w } of RUNS)
      for (const s of w.sites) for (const p of s.people) expect(Math.abs(p.cents - p.exactCents)).toBeLessThan(1);
  });

  test("a payroll file exists exactly when nothing waits and every room is signed", () => {
    for (const { w } of RUNS) {
      const ready = w.totals.openExceptions === 0 && w.totals.heldCents === 0;
      expect(w.payroll !== null).toBe(ready);
    }
  });

  test("when there is a file, it pays exactly what the statements say", () => {
    for (const { w } of RUNS) {
      if (!w.payroll) continue;
      const rows = w.payroll.csv.trim().split("\n").slice(1);
      const byPerson = new Map<string, number>();
      for (const r of rows) {
        const [id = "", , , , amount = "0"] = r.split(",");
        byPerson.set(id, (byPerson.get(id) ?? 0) + Math.round(Number(amount) * 100));
      }
      for (const [id, cents] of byPerson) expect(statement(w, id)?.totalCents).toBe(cents);
      expect([...byPerson.values()].reduce((a, b) => a + b, 0)).toBe(w.totals.tipsCents);
    }
  });

  test("the flow picture adds up in every column", () => {
    for (const { w } of RUNS) {
      const f = poolFlow(w);
      for (const col of [0, 1] as const) {
        expect(f.nodes.filter((n) => n.column === col).reduce((a, n) => a + n.cents, 0)).toBe(w.totals.tipsCents);
      }
      const roles = f.nodes.filter((n) => n.column === 2).reduce((a, n) => a + n.cents, 0);
      expect(roles).toBe(w.totals.distributedCents);
    }
  });
});
