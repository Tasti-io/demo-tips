/**
 * The tip policy: what a person decides, written down so code can apply it.
 *
 * British Columbia's Employment Standards Act leaves most of a tip policy to the
 * employer (who shares, in what proportion), so all of that is a setting here. Two
 * things it does not leave, and neither is offered as a setting:
 *
 *   s.30.3  nothing may be deducted from tips, card processing fees included. The
 *           switch exists only to be refused, with the reason in words.
 *   s.30.4  a director or shareholder of a corporate employer shares only if they
 *           regularly perform, to a substantial degree, the same work as those who
 *           share. That is a decision about a person (detect.ts), not a setting.
 *
 * This is a demo of the mechanics, not legal advice.
 */
import type { Period, PointsRole, Policy } from "./types.js";

export const PERIODS: readonly Period[] = ["shift", "day", "week"];

export const POINTS_ROLES: readonly PointsRole[] = [
  "server",
  "bartender",
  "barista",
  "host",
  "runner",
  "sous-chef",
  "cook",
  "prep",
  "dish",
  "manager",
];

/** Harbour & Co's policy today. */
export const DEFAULT_POLICY: Policy = {
  period: "shift",
  kitchenPct: 25,
  managersShare: false,
  points: {
    server: 1,
    bartender: 1,
    barista: 1,
    host: 0.6,
    runner: 0.8,
    "sous-chef": 1.2,
    cook: 1,
    prep: 0.8,
    dish: 0.7,
    manager: 1,
  },
  deductCardFees: false,
};

export const LIMITS = { kitchenPct: [0, 50], points: [0, 3] } as const;

/** A policy as it arrives from a page: any of the fields, any of them wrong. */
export interface PolicyInput {
  period?: unknown;
  kitchenPct?: unknown;
  managersShare?: unknown;
  points?: Record<string, unknown> | undefined;
  deductCardFees?: unknown;
}

export type PolicyCheck = { policy: Policy; notes: string[]; error?: undefined } | { error: string };

export const CARD_FEES_NOTE =
  "Card processing fees cannot be deducted from tips in British Columbia, so that setting stays off.";

const isPointsRole = (r: string): r is PointsRole => (POINTS_ROLES as readonly string[]).includes(r);

/**
 * Validate a policy from the page. Unknown keys are dropped; out-of-range values are
 * refused by name; an illegal request is answered with a note rather than obeyed.
 */
export function checkPolicy(raw: PolicyInput | null | undefined): PolicyCheck {
  const r = raw ?? {};
  let period: Period = DEFAULT_POLICY.period;
  let kitchenPct = DEFAULT_POLICY.kitchenPct;
  let managersShare = DEFAULT_POLICY.managersShare;
  const points: Record<PointsRole, number> = { ...DEFAULT_POLICY.points };
  const notes: string[] = [];

  if (r.period != null) {
    if (!PERIODS.includes(r.period as Period)) return { error: "pool period must be shift, day or week" };
    period = r.period as Period;
  }
  if (r.kitchenPct != null) {
    const k = Number(r.kitchenPct);
    if (!Number.isFinite(k) || k < LIMITS.kitchenPct[0] || k > LIMITS.kitchenPct[1]) {
      return { error: "kitchen share between 0% and 50%" };
    }
    kitchenPct = k;
  }
  if (r.managersShare != null) managersShare = Boolean(r.managersShare);
  if (r.points && typeof r.points === "object") {
    for (const [role, v] of Object.entries(r.points)) {
      if (!isPointsRole(role)) continue;
      const n = Number(v);
      if (!Number.isFinite(n) || n < LIMITS.points[0] || n > LIMITS.points[1]) {
        return { error: `points for ${role} between 0 and 3` };
      }
      points[role] = n;
    }
  }
  if (r.deductCardFees) notes.push(CARD_FEES_NOTE);

  return { policy: { period, kitchenPct, managersShare, points, deductCardFees: false }, notes };
}

/** Whether two policies would split a week the same way. */
export const samePolicy = (a: Policy, b: Policy): boolean =>
  a.period === b.period &&
  a.kitchenPct === b.kitchenPct &&
  a.managersShare === b.managersShare &&
  POINTS_ROLES.every((r) => a.points[r] === b.points[r]);
