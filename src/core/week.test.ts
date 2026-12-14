/**
 * The claims the demo makes about itself, checked. Ported from v1's self-test, check by
 * check, then extended.
 *
 * It is about people's pay, so the failure paths come first and hardest: an undecided
 * exception must hold money rather than guess, a forged or stale sign-off must not
 * produce a payroll file, an illegal deduction must be refused, a director must not be
 * paid by default. Then the arithmetic, under every policy the page allows, to the cent.
 */
import { describe, expect, test } from "vitest";
import { checkResolutions, detect } from "./detect.js";
import { load } from "./fixtures.js";
import { checkPolicy } from "./policy.js";
import { build } from "./request.js";
import type { Approvals, Policy, Resolution, SiteView, WeekView } from "./types.js";
import { checkApprovals, compare, EVERYONE, fingerprint, statement, week } from "./week.js";

const asOf = new Date("2026-10-06T12:00:00Z");
const data = load({ asOf });
const ex = detect(data);

const exOf = (kind: (typeof ex)[number]["kind"]) => {
  const e = ex.find((x) => x.kind === kind);
  if (!e) throw new Error(`no ${kind} exception`);
  return e;
};
const decideAll = (overrides: Partial<Record<(typeof ex)[number]["kind"], Resolution>> = {}) =>
  Object.fromEntries(
    ex.map((e) => [
      e.id,
      overrides[e.kind] ?? (e.kind === "no-cash" ? { value: "zero" } : { value: e.suggested ?? "" }),
    ]),
  );
const approveAll = (w: WeekView): Approvals =>
  Object.fromEntries(w.sites.map((s) => [s.site, { fingerprint: s.fingerprint, at: "now" }]));
const addsUp = (sites: readonly SiteView[]) => sites.every((s) => s.distributedCents + s.heldCents === s.tipsCents);
const siteOf = (w: WeekView, id: string) => {
  const s = w.sites.find((x) => x.site === id);
  if (!s) throw new Error(`no site ${id}`);
  return s;
};
const policy = (input: Parameters<typeof checkPolicy>[0]): Policy => {
  const p = checkPolicy(input);
  if (p.error !== undefined) throw new Error(p.error);
  return p.policy;
};

describe("nothing is guessed: undecided means held", () => {
  const w = week(data);

  test("five things are found from the data", () => {
    expect(ex).toHaveLength(5);
    expect(ex.map((e) => e.kind).sort()).toEqual(["director", "no-cash", "open-punch", "overlap", "stray-batch"]);
  });

  test("with nothing decided, money is held, not split", () => {
    expect(w.totals.heldCents).toBeGreaterThan(0);
    expect(w.totals.openExceptions).toBe(5);
  });

  test("every room touched by an exception waits for it", () => {
    for (const s of w.sites) if (s.openExceptions > 0) expect(s.canApprove).toBe(false);
  });

  test("the overlap holds both rooms it touches", () => {
    expect(exOf("overlap").sites).toHaveLength(2);
    for (const id of ["lonsdale", "oakridge"]) expect(siteOf(w, id).heldCents).toBeGreaterThan(0);
  });

  test("Priya is not paid for a shift with no end", () => {
    const priya = siteOf(w, "harbour").people.find((p) => p.personId === "E103");
    expect(priya?.lines.some((l) => l.pool === "Fri evening") ?? false).toBe(false);
  });

  test("the stray batch is held, not dropped", () => {
    expect(siteOf(w, "oakridge").heldPools.some((h) => h.cents === 6450)).toBe(true);
  });

  test("even held, every room adds up to the cent", () => {
    expect(addsUp(w.sites)).toBe(true);
  });

  test("no payroll file while anything is held", () => {
    expect(w.payroll).toBeNull();
  });

  test("a held pool names the exception holding it", () => {
    const ids = new Set(ex.map((e) => e.id));
    for (const s of w.sites) for (const h of s.heldPools) if (h.exceptionId) expect(ids.has(h.exceptionId)).toBe(true);
  });

  test("held is a whole pool, never part of one", () => {
    for (const s of w.sites) {
      const heldLabels = new Set(s.heldPools.map((h) => h.label));
      for (const p of s.people) for (const l of p.lines) expect(heldLabels.has(l.pool)).toBe(false);
    }
  });
});

describe("the law is not a setting", () => {
  test("asking to deduct card fees is refused, and said so", () => {
    const p = checkPolicy({ deductCardFees: true });
    if (p.error !== undefined) throw new Error(p.error);
    expect(p.policy.deductCardFees).toBe(false);
    expect(p.notes.some((n) => /cannot be deducted/.test(n))).toBe(true);
  });

  const w = week(data, { resolutions: decideAll() });
  const harbour = siteOf(w, "harbour");

  test("the director is out of the pool by default", () => {
    expect(harbour.people.some((x) => x.personId === "E001")).toBe(false);
    expect(harbour.excluded.find((x) => x.personId === "E001")?.reason).toBe("director, not included");
  });

  test("and in only when a person records that he regularly does the work", () => {
    const w2 = week(data, { resolutions: decideAll({ director: { value: "include" } }) });
    const daniel = siteOf(w2, "harbour").people.find((x) => x.personId === "E001");
    expect(daniel?.cents).toBeGreaterThan(0);
    expect(daniel?.lines.every((l) => l.side === "foh")).toBe(true);
  });

  test("the director exception cites s.30.4 and suggests leaving him out", () => {
    const d = exOf("director");
    expect(d.law).toBe("s.30.4");
    expect(d.suggested).toBe("exclude");
    expect(d.detail).toMatch(/regularly performs, to a substantial degree, the same work/);
  });

  test("tips paid out equal tips taken: nothing is kept back", () => {
    expect(w.totals.distributedCents).toBe(w.totals.tipsCents);
    expect(w.totals.heldCents).toBe(0);
  });

  test("salaried managers are left out with the reason, by policy", () => {
    expect(harbour.excluded.find((x) => x.personId === "E101")?.reason).toBe(
      "salaried manager, not in the pool by policy",
    );
  });
});

describe("sign-offs cannot be forged or go stale", () => {
  const res = decideAll();
  const w = week(data, { resolutions: res });

  test("unsigned rooms give no payroll file", () => {
    expect(w.payroll).toBeNull();
    expect(w.sites.every((s) => s.canApprove)).toBe(true);
  });

  test("a made-up fingerprint signs nothing", () => {
    const forged = Object.fromEntries(w.sites.map((s) => [s.site, { fingerprint: "deadbeef0000", at: "now" }]));
    const f = week(data, { resolutions: res, approvals: forged });
    expect(f.payroll).toBeNull();
    expect(f.totals.approved).toBe(0);
  });

  test("signed on the current numbers, the file exists", () => {
    expect(week(data, { resolutions: res, approvals: approveAll(w) }).payroll).not.toBeNull();
  });

  test("three of four rooms signed is still no file", () => {
    const some = { ...approveAll(w) };
    delete (some as Record<string, unknown>).langley;
    expect(week(data, { resolutions: res, approvals: some }).payroll).toBeNull();
  });

  test("change a rule after sign-off and the sign-offs lapse", () => {
    const changed = week(data, { resolutions: res, approvals: approveAll(w), policy: policy({ kitchenPct: 30 }) });
    expect(changed.payroll).toBeNull();
    expect(changed.sites.every((s) => s.approval && !s.approval.current)).toBe(true);
  });

  test("change a decision after sign-off and that room lapses", () => {
    const redecided = week(data, {
      resolutions: { ...res, [exOf("director").id]: { value: "include" } },
      approvals: approveAll(w),
    });
    expect(siteOf(redecided, "harbour").approval?.current).toBe(false);
    expect(siteOf(redecided, "langley").approval?.current).toBe(true);
  });

  test("fingerprints change when anyone's pay changes", () => {
    const one = fingerprint({ people: [{ personId: "E102", cents: 1 }] as never, heldCents: 0 });
    const two = fingerprint({ people: [{ personId: "E102", cents: 2 }] as never, heldCents: 0 });
    const held = fingerprint({ people: [{ personId: "E102", cents: 1 }] as never, heldCents: 5 });
    expect(new Set([one, two, held]).size).toBe(3);
    expect(one).toMatch(/^[0-9a-f]{12}$/);
  });

  test("malformed sign-offs are dropped, not trusted", () => {
    expect(checkApprovals(null)).toEqual({});
    expect(checkApprovals("yes")).toEqual({});
    expect(checkApprovals({ harbour: { fingerprint: 42 } })).toEqual({});
    expect(checkApprovals({ harbour: { fingerprint: "x".repeat(33) } })).toEqual({});
    expect(checkApprovals({ narnia: { fingerprint: "abc" } })).toEqual({});
    expect(checkApprovals({ harbour: { fingerprint: "abc", at: "y".repeat(80) } }).harbour?.at).toHaveLength(40);
  });
});

describe("what a browser sends is not trusted", () => {
  test.each([
    ["an unknown pool period", { period: "month" }, "pool period must be shift, day or week"],
    ["a kitchen share over 50%", { kitchenPct: 90 }, "kitchen share between 0% and 50%"],
    ["a kitchen share below 0%", { kitchenPct: -1 }, "kitchen share between 0% and 50%"],
    ["a kitchen share that is not a number", { kitchenPct: "lots" }, "kitchen share between 0% and 50%"],
    ["negative points", { points: { server: -1 } }, "points for server between 0 and 3"],
    ["points over 3", { points: { cook: 3.5 } }, "points for cook between 0 and 3"],
  ])("%s is refused", (_name, input, error) => {
    expect(checkPolicy(input)).toEqual({ error });
  });

  test("unknown roles in points are ignored, known ones applied", () => {
    expect(policy({ points: { wizard: 9, host: 0.9 } }).points.host).toBe(0.9);
  });

  test("an unknown choice is refused", () => {
    expect(checkResolutions({ [exOf("open-punch").id]: { value: "pay-me-double" } }, ex)).toEqual({
      error: `unknown choice for ${exOf("open-punch").id}`,
    });
  });

  test("cash over $2,000 is refused", () => {
    expect(checkResolutions({ [exOf("no-cash").id]: { value: "amount", cents: 900000 } }, ex).error).toBe(
      "cash between $0 and $2,000",
    );
  });

  test("cash in fractions of a cent is refused", () => {
    expect(checkResolutions({ [exOf("no-cash").id]: { value: "amount", cents: 12.5 } }, ex).error).toBeDefined();
  });

  test("a clock-out time of 30 o'clock is refused", () => {
    expect(checkResolutions({ [exOf("open-punch").id]: { value: "time", minutes: 1800 } }, ex).error).toBe(
      "a clock-out time on that day",
    );
  });

  test("decisions about things that do not exist are ignored", () => {
    const r = checkResolutions({ "open:P999": { value: "scheduled" } }, ex);
    if (r.error !== undefined) throw new Error(r.error);
    expect(Object.keys(r.resolutions)).toHaveLength(0);
  });

  test("decisions must be an object", () => {
    expect(checkResolutions([], ex).error).toBe("decisions must be an object");
    expect(checkResolutions("x", ex).error).toBe("decisions must be an object");
  });

  test("the request builder refuses what the parts refuse", () => {
    expect(build({ policy: { period: "year" } }, { asOf }).error).toBe("pool period must be shift, day or week");
    expect(build({ resolutions: { [exOf("no-cash").id]: { value: "amount", cents: -1 } } }, { asOf }).error).toBe(
      "cash between $0 and $2,000",
    );
  });
});

describe("the decisions do what they say", () => {
  const a = week(data, { resolutions: decideAll() });

  test("a later clock-out gives Priya more hours and more tips, and the room still adds up", () => {
    const b = week(data, {
      resolutions: { ...decideAll(), [exOf("open-punch").id]: { value: "time", minutes: 23 * 60 } },
    });
    const priya = (w: WeekView) => siteOf(w, "harbour").people.find((p) => p.personId === "E103");
    expect(priya(b)?.minutes).toBeGreaterThan(priya(a)?.minutes ?? 0);
    expect(priya(b)?.cents).toBeGreaterThan(priya(a)?.cents ?? 0);
    expect(addsUp(b.sites)).toBe(true);
  });

  test("an out before the in is zero hours, not negative ones", () => {
    const b = week(data, { resolutions: { ...decideAll(), [exOf("open-punch").id]: { value: "time", minutes: 60 } } });
    expect(addsUp(b.sites)).toBe(true);
    for (const s of b.sites) for (const p of s.people) expect(p.minutes).toBeGreaterThanOrEqual(0);
  });

  test("the overlap is counted once, whichever side is trimmed", () => {
    const ov = exOf("overlap");
    if (ov.kind !== "overlap") throw new Error();
    const sam = (w: WeekView, site: string) => siteOf(w, site).people.find((p) => p.personId === "E204")?.minutes ?? 0;
    const first = week(data, { resolutions: { ...decideAll(), [ov.id]: { value: "first-ends" } } });
    const second = week(data, { resolutions: { ...decideAll(), [ov.id]: { value: "second-starts" } } });
    const pFirst = data.punches.find((p) => p.id === ov.first);
    const pSecond = data.punches.find((p) => p.id === ov.second);
    const overlapMin = (pFirst?.out ?? 0) - (pSecond?.in ?? 0);
    expect(overlapMin).toBeGreaterThan(0);
    expect(sam(first, "lonsdale") + sam(first, "oakridge")).toBe(sam(second, "lonsdale") + sam(second, "oakridge"));
    expect(sam(first, "lonsdale")).toBe(sam(second, "lonsdale") - overlapMin);
  });

  test("$42 of declared cash adds exactly $42 to Langley", () => {
    const withCash = week(data, {
      resolutions: { ...decideAll(), [exOf("no-cash").id]: { value: "amount", cents: 4200 } },
    });
    expect(siteOf(withCash, "langley").tipsCents - siteOf(a, "langley").tipsCents).toBe(4200);
    expect(siteOf(withCash, "langley").cashCents - siteOf(a, "langley").cashCents).toBe(4200);
  });

  test("the batch lands in whichever shift is chosen, and nowhere twice", () => {
    const am = week(data, { resolutions: { ...decideAll(), [exOf("stray-batch").id]: { value: "same-am" } } });
    expect(siteOf(am, "oakridge").tipsCents).toBe(siteOf(a, "oakridge").tipsCents);
    const undecided = week(data, { resolutions: { ...decideAll(), [exOf("stray-batch").id]: undefined as never } });
    expect(siteOf(undecided, "oakridge").tipsCents).toBe(siteOf(a, "oakridge").tipsCents);
  });
});

describe("the arithmetic, under every policy the page allows", () => {
  const combos: Policy[] = [];
  for (const period of ["shift", "day", "week"] as const)
    for (const kitchenPct of [0, 25, 50])
      for (const managersShare of [false, true]) combos.push(policy({ period, kitchenPct, managersShare }));

  test.each(combos.map((p) => [p.period, p.kitchenPct, p.managersShare, p] as const))(
    "split = tips to the cent: by %s, kitchen %i%%, managers %s",
    (_a, _b, _c, p) => {
      const w = week(data, { resolutions: decideAll(), policy: p });
      expect(addsUp(w.sites)).toBe(true);
      expect(w.totals.heldCents).toBe(0);
      for (const s of w.sites)
        for (const person of s.people) {
          expect(person.cents).toBeGreaterThanOrEqual(0);
          expect(Number.isInteger(person.cents)).toBe(true);
          expect(Math.abs(person.cents - person.exactCents)).toBeLessThan(1);
        }
    },
  );

  test("all 18 combinations were checked", () => {
    expect(combos).toHaveLength(18);
  });

  const w = week(data, { resolutions: decideAll() });

  test("on a day with no kitchen on, the floor gets the whole pool", () => {
    const lines = siteOf(w, "oakridge").people.flatMap((p) => p.lines);
    expect(
      lines.some(
        (l) => l.side === "foh" && /no kitchen/.test(l.note ?? "") && Math.abs(l.sideCents - l.poolCents) < 1e-6,
      ),
    ).toBe(true);
  });

  test("with a kitchen on, the kitchen gets exactly its share", () => {
    const sat = siteOf(w, "harbour")
      .people.flatMap((p) => p.lines)
      .filter((l) => l.pool === "Sat evening");
    const foh = sat.find((l) => l.side === "foh");
    const boh = sat.find((l) => l.side === "boh");
    expect(foh && foh.sideCents / foh.poolCents).toBeCloseTo(0.75, 9);
    expect(boh && boh.sideCents / boh.poolCents).toBeCloseTo(0.25, 9);
  });

  test("salaried managers appear only when the policy puts them in", () => {
    const managers = ["E101", "E201", "E401"];
    expect(w.sites.some((s) => s.people.some((p) => managers.includes(p.personId)))).toBe(false);
    const inn = week(data, { resolutions: decideAll(), policy: policy({ managersShare: true }) });
    expect(inn.sites.some((s) => s.people.some((p) => p.personId === "E101"))).toBe(true);
  });

  test("zero points for a role takes it out of the pool and gives its money to the rest", () => {
    const w0 = week(data, { resolutions: decideAll(), policy: policy({ points: { dish: 0 } }) });
    expect(w0.sites.some((s) => s.people.some((p) => p.roles.includes("Dishwasher")))).toBe(false);
    expect(addsUp(w0.sites)).toBe(true);
    expect(w0.totals.distributedCents).toBe(w.totals.distributedCents);
  });

  test("each line's weight is hours times points", () => {
    for (const s of w.sites)
      for (const p of s.people)
        for (const l of p.lines) expect(l.weight).toBeCloseTo((l.minutes / 60) * l.pointsPerHour, 9);
  });

  test("a person's lines add up to their exact share", () => {
    for (const s of w.sites)
      for (const p of s.people) expect(p.lines.reduce((a, l) => a + l.exactCents, 0)).toBeCloseTo(p.exactCents, 6);
  });

  test("the people are listed by tips, most first", () => {
    for (const s of w.sites)
      for (let i = 1; i < s.people.length; i += 1)
        expect(s.people[i - 1]?.cents ?? 0).toBeGreaterThanOrEqual(s.people[i]?.cents ?? 0);
  });
});

describe("every person's page agrees with the payroll file", () => {
  const res = decideAll();
  const w0 = week(data, { resolutions: res });
  const w = week(data, { resolutions: res, approvals: approveAll(w0) });
  const file = w.payroll;
  if (!file) throw new Error("no payroll file");
  const rows = file.csv.trim().split("\n").slice(1);
  const amount = (line: string) => Math.round(Number(line.split(",")[4]) * 100);

  test("the file adds up to every tip taken", () => {
    expect(rows.reduce((a, l) => a + amount(l), 0)).toBe(w.totals.tipsCents);
    expect(file.totalCents).toBe(w.totals.tipsCents);
  });

  test("one line per person per room", () => {
    expect(file.rows).toBe(w.sites.reduce((a, s) => a + s.people.length, 0));
    expect(rows).toHaveLength(file.rows);
  });

  test("tips go under a non-vacationable code", () => {
    expect(rows.every((l) => l.split(",")[3] === "TIPS-NV")).toBe(true);
  });

  test("the header is what payroll imports expect", () => {
    expect(file.csv.split("\n")[0]).toBe(
      "employee_id,name,location,earnings_code,amount,hours,period_start,period_end",
    );
    expect(file.filename).toBe(`harbour-tips-${data.week.from}-to-${data.week.to}.csv`);
  });

  const people = [...new Set(w.sites.flatMap((s) => s.people.map((p) => p.personId)))];

  test("each statement totals that person's lines in the file", () => {
    for (const id of people) {
      const fromCsv = rows.filter((l) => l.startsWith(`${id},`)).reduce((a, l) => a + amount(l), 0);
      expect(statement(w, id)?.totalCents).toBe(fromCsv);
    }
  });

  test("Sam, who worked two rooms, gets a line for each", () => {
    expect(rows.filter((l) => l.startsWith("E204,"))).toHaveLength(2);
    expect(
      statement(w, "E204")
        ?.rooms.map((r) => r.site)
        .sort(),
    ).toEqual(["lonsdale", "oakridge"]);
  });

  test("a signed week's statements say so", () => {
    expect(statement(w, "E102")?.approved).toBe(true);
    expect(statement(w0, "E102")?.approved).toBe(false);
  });

  test("a statement for the director, left out, says why", () => {
    const s = statement(w, "E001");
    expect(s?.totalCents).toBe(0);
    expect(s?.excluded).toEqual([{ site: "Harbour Street", reason: "director, not included" }]);
  });

  test("no statement for somebody who does not work here", () => {
    expect(statement(w, "E999")).toBeNull();
  });

  test("a statement shows what is still held in the person's rooms", () => {
    const s = statement(week(data), "E301");
    expect(s?.held.some((h) => h.site === "Oakridge food hall" && h.cents > 0)).toBe(true);
  });

  test("everybody on the staff list can be looked up", () => {
    expect(EVERYONE.length).toBe(45);
    expect(EVERYONE.every((p) => statement(w, p.id) !== null)).toBe(true);
  });
});

describe("the policy page's comparison", () => {
  const res = decideAll();
  const base = week(data, { resolutions: res });

  test("no change, nobody moves", () => {
    expect(compare(base, base).movers).toHaveLength(0);
  });

  test("more to the kitchen moves money from the floor to the kitchen, and the total stays", () => {
    const next = week(data, { resolutions: res, policy: policy({ kitchenPct: 40 }) });
    const c = compare(base, next);
    const foh = c.sides.find((s) => s.side === "foh");
    const boh = c.sides.find((s) => s.side === "boh");
    expect((boh?.afterCents ?? 0) - (boh?.beforeCents ?? 0)).toBeGreaterThan(0);
    expect((foh?.afterCents ?? 0) - (foh?.beforeCents ?? 0)).toBeLessThan(0);
    expect(c.movers.reduce((a, m) => a + m.deltaCents, 0)).toBe(0);
    for (let i = 1; i < c.movers.length; i += 1)
      expect(Math.abs(c.movers[i - 1]?.deltaCents ?? 0)).toBeGreaterThanOrEqual(Math.abs(c.movers[i]?.deltaCents ?? 0));
  });
});

describe("it is deterministic", () => {
  test("the same week twice is the same week", () => {
    expect(JSON.stringify(week(load({ asOf })))).toBe(JSON.stringify(week(load({ asOf }))));
  });

  test("another week slides the dates and keeps the five exceptions", () => {
    const later = week(load({ asOf: new Date("2026-11-18T12:00:00Z") }));
    expect(later.exceptions).toHaveLength(5);
    expect(later.week.from).not.toBe(data.week.from);
  });
});
