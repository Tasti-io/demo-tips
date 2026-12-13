/**
 * The shapes a week of tips moves through. Money is integer cents wherever it is paid
 * or stored; an exact share before rounding (`exactCents`) may carry a fraction. Clock
 * times are minutes after midnight, Vancouver time. Dates are ISO `YYYY-MM-DD`.
 */
import type { RoleId, SiteId, StaffId } from "../harbour/index.js";

/* ------------------------------------------------------------------ inputs */

/** Half-day blocks the till records tips in. AM runs to 14:00, PM from 14:00. */
export type BlockId = "AM" | "PM";

/** One punch from the time clock. `out` is null when nobody clocked out. */
export interface Punch {
  readonly id: string;
  readonly personId: StaffId;
  readonly site: SiteId;
  readonly date: string;
  readonly role: RoleId;
  readonly in: number;
  readonly out: number | null;
  /** When the rota had this shift ending, for the "use the rota" answer to an open punch. */
  readonly scheduledEnd: number;
}

/** Tips for one room and half day: card from the POS, cash as declared at close. */
export interface TipRecord {
  readonly id: string;
  readonly site: SiteId;
  readonly date: string;
  readonly block: BlockId;
  readonly cardCents: number;
  /** `null` means nobody declared it. Blank is not zero. */
  readonly cashCents: number | null;
}

/** A card terminal batch that settled at a time of its own. */
export interface Batch {
  readonly id: string;
  readonly site: SiteId;
  readonly date: string;
  readonly at: number;
  readonly cardCents: number;
  readonly terminal: string;
}

export interface WeekRange {
  readonly from: string;
  readonly to: string;
  /** Monday to Sunday. */
  readonly days: readonly string[];
}

/** Everything the time clock and the till said about one week. */
export interface WeekData {
  readonly week: WeekRange;
  readonly punches: readonly Punch[];
  readonly tips: readonly TipRecord[];
  readonly batches: readonly Batch[];
  readonly meta: { readonly source: "fixtures"; readonly sourceLabel: string; readonly asOf: string };
}

/* ------------------------------------------------------------------ policy */

export type Period = "shift" | "day" | "week";

/** Roles that carry points. The owner has none of his own: he is decided about, not weighted. */
export type PointsRole = Exclude<RoleId, "owner">;

/** The employer's tip policy. Everything here is theirs to set except `deductCardFees`. */
export interface Policy {
  readonly period: Period;
  /** Share of each pool that goes to the kitchen, 0 to 50. */
  readonly kitchenPct: number;
  /** Whether salaried managers share, counted with the floor. */
  readonly managersShare: boolean;
  /** Points per hour on the clock, by role. An hour as a server is 1. */
  readonly points: Readonly<Record<PointsRole, number>>;
  /** Locked off: British Columbia does not allow deductions from tips (ESA s.30.3). */
  readonly deductCardFees: false;
}

/* -------------------------------------------------------------- exceptions */

export type ExceptionKind = "open-punch" | "overlap" | "stray-batch" | "director" | "no-cash";

export interface ExceptionOption {
  readonly value: string;
  readonly label: string;
  /** An answer that needs a figure typed in: a clock time or an amount of cash. */
  readonly input?: "time" | "money";
}

interface ExceptionBase {
  readonly id: string;
  /** The room the exception is filed under. */
  readonly site: SiteId;
  /** Every room whose pool it holds, so a room never waits on something its manager cannot see. */
  readonly sites: readonly SiteId[];
  readonly date: string;
  readonly title: string;
  readonly detail: string;
  readonly options: readonly ExceptionOption[];
  /** The answer a person would most often give, or null when there is no safe default. */
  readonly suggested: string | null;
  readonly personId?: StaffId;
  /** The section of the Employment Standards Act the decision rests on, if any. */
  readonly law?: "s.30.4";
}

export type TipException = ExceptionBase &
  (
    | { readonly kind: "open-punch"; readonly punch: string; readonly inAt: number }
    | { readonly kind: "overlap"; readonly first: string; readonly second: string }
    | { readonly kind: "stray-batch"; readonly batch: string }
    | { readonly kind: "director"; readonly punch: string }
    | { readonly kind: "no-cash"; readonly tip: string }
  );

/** What a person decided about one exception. */
export interface Resolution {
  readonly value: string;
  /** Clock-out time, for "enter the real time". */
  readonly minutes?: number;
  /** Cash declared, for "enter what was in the jar". */
  readonly cents?: number;
}

export type Resolutions = Readonly<Record<string, Resolution>>;

/** A manager's sign-off on one room, against the fingerprint of the numbers they saw. */
export interface Approval {
  readonly fingerprint: string;
  readonly at: string;
}

export type Approvals = Readonly<Partial<Record<SiteId, Approval>>>;

/* -------------------------------------------------------------- the result */

export type PoolSide = "foh" | "boh";

/** One pool's contribution to one person's share: the working, line by line. */
export interface ShareLine {
  readonly pool: string;
  readonly poolCents: number;
  readonly side: PoolSide;
  /** That side's part of the pool, before anyone is rounded. */
  readonly sideCents: number;
  readonly minutes: number;
  /** Hours on the clock times points. */
  readonly weight: number;
  /** Everyone's weight on that side of that pool. */
  readonly sideWeight: number;
  readonly exactCents: number;
  readonly pointsPerHour: number;
  readonly note: string | null;
}

export interface PersonShare {
  readonly personId: StaffId;
  readonly name: string;
  readonly home: SiteId;
  readonly roles: readonly string[];
  readonly minutes: number;
  /** What is paid: whole cents. */
  readonly cents: number;
  /** The exact share before rounding. `cents` is within one cent of it. */
  readonly exactCents: number;
  readonly perHourCents: number;
  readonly lines: readonly ShareLine[];
}

export interface HeldPool {
  readonly label: string;
  readonly cents: number;
  readonly reason: string;
  readonly exceptionId?: string;
}

export interface Excluded {
  readonly personId: StaffId;
  readonly name: string;
  readonly reason: string;
}

export interface SiteResult {
  readonly site: SiteId;
  readonly name: string;
  readonly tipsCents: number;
  readonly cardCents: number;
  readonly cashCents: number;
  readonly distributedCents: number;
  readonly heldCents: number;
  readonly heldPools: readonly HeldPool[];
  readonly people: readonly PersonShare[];
  readonly excluded: readonly Excluded[];
  readonly minutes: number;
}

export interface SiteView extends SiteResult {
  readonly openExceptions: number;
  readonly fingerprint: string;
  readonly canApprove: boolean;
  readonly approval: (Approval & { readonly current: boolean }) | null;
  /** Who signs this room off. */
  readonly approver: string;
}

export interface Payroll {
  readonly rows: number;
  readonly totalCents: number;
  readonly csv: string;
  readonly filename: string;
}

export interface WeekView {
  readonly week: WeekRange;
  readonly legalName: string;
  readonly policy: Policy;
  readonly exceptions: readonly (TipException & { readonly decided: Resolution | null })[];
  readonly sites: readonly SiteView[];
  readonly totals: {
    readonly tipsCents: number;
    readonly distributedCents: number;
    readonly heldCents: number;
    readonly people: number;
    readonly openExceptions: number;
    readonly approved: number;
  };
  readonly payroll: Payroll | null;
}
