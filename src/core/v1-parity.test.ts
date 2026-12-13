/**
 * v2 pays everyone exactly what v1 paid them. testdata/v1-week.json was produced by v1's
 * lib/pool.js (commit 058e51b) for one fixed week, under three sets of decisions and
 * policies. A rewrite in another language is the classic place for a cent to slip; this
 * test is why it cannot. The fingerprints match too, so a sign-off made on v1 still
 * holds on v2.
 */
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { detect } from "./detect.js";
import { load } from "./fixtures.js";
import { checkPolicy } from "./policy.js";
import type { WeekView } from "./types.js";
import { week } from "./week.js";

const golden = JSON.parse(readFileSync(new URL("./testdata/v1-week.json", import.meta.url), "utf8")) as {
  asOf: string;
  undecided: unknown;
  suggested: unknown;
  dayKitchen30Managers: unknown;
  payrollCsv: string;
};

const shape = (w: WeekView) => ({
  totals: w.totals,
  sites: w.sites.map((s) => ({
    site: s.site,
    tipsCents: s.tipsCents,
    heldCents: s.heldCents,
    fingerprint: s.fingerprint,
    people: s.people.map((p) => [p.personId, p.cents, p.minutes]),
  })),
});

const data = load({ asOf: new Date(golden.asOf) });
const suggested = Object.fromEntries(
  detect(data).map((e) => [e.id, e.kind === "no-cash" ? { value: "zero" } : { value: e.suggested ?? "" }]),
);

test("nothing decided: the same holds, the same pay", () => {
  expect(shape(week(data))).toEqual(golden.undecided);
});

test("every suggestion taken: the same pay, to the cent, for all 41 people", () => {
  expect(shape(week(data, { resolutions: suggested }))).toEqual(golden.suggested);
});

test("pooled by day, 30% to the kitchen, managers in: the same pay", () => {
  const p = checkPolicy({ period: "day", kitchenPct: 30, managersShare: true });
  if (p.error !== undefined) throw new Error(p.error);
  expect(shape(week(data, { resolutions: suggested, policy: p.policy }))).toEqual(golden.dayKitchen30Managers);
});

test("signed off: the same payroll file, byte for byte", () => {
  const w = week(data, { resolutions: suggested });
  const approvals = Object.fromEntries(w.sites.map((s) => [s.site, { fingerprint: s.fingerprint, at: "x" }]));
  expect(week(data, { resolutions: suggested, approvals }).payroll?.csv).toBe(golden.payrollCsv);
});
