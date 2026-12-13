/**
 * Largest-remainder rounding, property by property. The cases are generated from a
 * fixed seed (no dependency, same cases every run), thousands of them, shaped like real
 * pools: a few dollars to a few thousand, split between one and forty people by hours
 * times points.
 */
import { describe, expect, test } from "vitest";
import { allocate, type ExactShare } from "./allocate.js";
import { seeded } from "./fixtures.js";

const rnd = seeded(7);
const int = (lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

/** A pool of `cents` split by random weights, the way distribute() makes exact shares. */
function randomSplit(): { cents: number; shares: ExactShare[] } {
  const cents = int(0, 400_000);
  const n = int(1, 40);
  const points = [0, 0.6, 0.7, 0.8, 1, 1.2, 3];
  const weights = Array.from({ length: n }, () => (int(0, 600) / 60) * (points[int(0, 6)] ?? 1));
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  return {
    cents,
    shares: weights.map((w, i) => ({ key: `E${String(i).padStart(3, "0")}`, exact: cents * (w / total) })),
  };
}

const CASES = Array.from({ length: 4000 }, randomSplit);

describe("largest remainder, on 4,000 generated pools", () => {
  test("the whole cents add up to the pool, to the cent", () => {
    for (const { cents, shares } of CASES) {
      const total = shares.reduce((a, s) => a + s.exact, 0);
      if (total === 0) continue;
      const paid = allocate(shares);
      expect([...paid.values()].reduce((a, b) => a + b, 0)).toBe(cents);
    }
  });

  test("nobody moves by a cent or more", () => {
    for (const { shares } of CASES) {
      const paid = allocate(shares);
      for (const s of shares) expect(Math.abs((paid.get(s.key) ?? 0) - s.exact)).toBeLessThan(1);
    }
  });

  test("every amount is whole cents, never negative", () => {
    for (const { shares } of CASES) {
      for (const c of allocate(shares).values()) {
        expect(Number.isInteger(c)).toBe(true);
        expect(c).toBeGreaterThanOrEqual(0);
      }
    }
  });

  test("fair: anyone rounded up had a remainder at least as large as anyone rounded down", () => {
    for (const { shares } of CASES) {
      const paid = allocate(shares);
      const rem = (s: ExactShare) => s.exact - Math.floor(s.exact + 1e-9);
      const up = shares.filter((s) => (paid.get(s.key) ?? 0) > Math.floor(s.exact + 1e-9));
      const down = shares.filter((s) => (paid.get(s.key) ?? 0) <= Math.floor(s.exact + 1e-9));
      const minUp = Math.min(...up.map(rem));
      const maxDown = Math.max(...down.map(rem));
      if (up.length && down.length) expect(minUp).toBeGreaterThanOrEqual(maxDown - 1e-9);
    }
  });

  test("nobody gets more than one extra cent", () => {
    for (const { shares } of CASES) {
      const paid = allocate(shares);
      for (const s of shares) expect((paid.get(s.key) ?? 0) - Math.floor(s.exact + 1e-9)).toBeLessThanOrEqual(1);
    }
  });

  test("the order the shares arrive in does not change anybody's pay", () => {
    for (const { shares } of CASES.slice(0, 500)) {
      const a = allocate(shares);
      const b = allocate([...shares].reverse());
      for (const s of shares) expect(b.get(s.key)).toBe(a.get(s.key));
    }
  });
});

describe("largest remainder, by hand", () => {
  test("$100 three ways: 3334, 3333, 3333, and the tie goes to the first name", () => {
    const paid = allocate([
      { key: "c", exact: 10000 / 3 },
      { key: "a", exact: 10000 / 3 },
      { key: "b", exact: 10000 / 3 },
    ]);
    expect(Object.fromEntries(paid)).toEqual({ a: 3334, b: 3333, c: 3333 });
  });

  test("the largest remainder wins the spare cent, not the largest share", () => {
    const paid = allocate([
      { key: "big", exact: 900.2 },
      { key: "small", exact: 99.8 },
    ]);
    expect(Object.fromEntries(paid)).toEqual({ big: 900, small: 100 });
  });

  test("floating-point dust is not a cent", () => {
    const paid = allocate([
      { key: "a", exact: 1199.9999999997 },
      { key: "b", exact: 800.0000000003 },
    ]);
    expect(Object.fromEntries(paid)).toEqual({ a: 1200, b: 800 });
  });

  test("whole shares are left alone", () => {
    expect(
      Object.fromEntries(
        allocate([
          { key: "a", exact: 500 },
          { key: "b", exact: 250 },
        ]),
      ),
    ).toEqual({ a: 500, b: 250 });
  });

  test("nobody, nothing", () => {
    expect(allocate([]).size).toBe(0);
  });
});
