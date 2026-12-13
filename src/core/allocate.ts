/**
 * Largest-remainder rounding: exact shares in, whole cents out, nothing lost or invented.
 *
 * Floor everyone, then hand the cents that are left, one each, to the largest
 * remainders. Ties go to the earlier key in alphabetical order, so the same week always
 * pays the same way. The properties, each tested in allocate.test.ts:
 *
 *   - the whole cents add up to the rounded total of the exact shares, exactly
 *   - nobody is moved by a cent or more from their exact share
 *   - nobody who got the extra cent had a smaller remainder than somebody who did not
 *   - nobody goes below zero if nobody's exact share was below zero
 */

export interface ExactShare<K extends string = string> {
  readonly key: K;
  readonly exact: number;
}

/** Floating-point slack: a share computed as 1199.9999999997 is 1200 cents, not 1199. */
const EPSILON = 1e-9;

export function allocate<K extends string>(shares: readonly ExactShare<K>[]): Map<K, number> {
  const target = Math.round(shares.reduce((a, s) => a + s.exact, 0));
  const floors = shares.map((s) => ({ key: s.key, exact: s.exact, cents: Math.floor(s.exact + EPSILON) }));
  let left = target - floors.reduce((a, f) => a + f.cents, 0);
  const order = [...floors].sort(
    (a, b) => b.exact - b.cents - (a.exact - a.cents) || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0),
  );
  for (const f of order) {
    if (left <= 0) break;
    f.cents += 1;
    left -= 1;
  }
  return new Map(floors.map((f) => [f.key, f.cents]));
}
