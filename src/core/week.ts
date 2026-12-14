/**
 * A week of tips, pooled, by rules a person can read. All arithmetic, no model.
 *
 * The order is the whole design:
 *
 *   1. detect()      find what a person has to decide before any money moves
 *   2. resolve()     apply what they decided; anything undecided is HELD, visibly
 *   3. distribute()  split each pool by the policy, to the exact cent
 *   4. sign-off      a manager signs one room at a time, against a fingerprint of the
 *                    numbers they saw; change anything and the sign-off lapses
 *   5. payroll       only when every room is signed off on current numbers
 */
import { LEGAL_NAME, person, ROLES, SITES, type SiteId, STAFF, type StaffId } from "../harbour/index.js";
import { detect, openExceptions } from "./detect.js";
import { distribute } from "./distribute.js";
import { toDecimal } from "./money.js";
import { DEFAULT_POLICY } from "./policy.js";
import { resolve } from "./resolve.js";
import { sha256 } from "./sha256.js";
import type {
  Approvals,
  Payroll,
  PersonShare,
  Policy,
  PoolSide,
  Resolutions,
  SiteResult,
  SiteView,
  WeekData,
  WeekView,
} from "./types.js";

/** Who signs off each room. Oakridge has no manager of its own; Lonsdale's runs it. */
export const APPROVER: Readonly<Record<SiteId, string>> = {
  harbour: "Alana Reyes",
  lonsdale: "Chloe Martin",
  oakridge: "Chloe Martin",
  langley: "Rachel Dubois",
};

/** A short fingerprint of what a manager signs: who gets what, and what is held. */
export function fingerprint(site: Pick<SiteResult, "people" | "heldCents">): string {
  return sha256(JSON.stringify(site.people.map((p) => [p.personId, p.cents])) + String(site.heldCents)).slice(0, 12);
}

/** Keep only well-formed sign-offs for rooms that exist. A made-up one is kept, and then simply does not match. */
export function checkApprovals(raw: unknown): Approvals {
  const out: Partial<Record<SiteId, { fingerprint: string; at: string }>> = {};
  if (raw == null || typeof raw !== "object") return out;
  for (const s of SITES) {
    const a = (raw as Record<string, unknown>)[s.id] as { fingerprint?: unknown; at?: unknown } | undefined;
    if (a && typeof a.fingerprint === "string" && a.fingerprint.length <= 32) {
      out[s.id] = { fingerprint: a.fingerprint, at: String(a.at ?? "").slice(0, 40) };
    }
  }
  return out;
}

export interface WeekOptions {
  policy?: Policy;
  resolutions?: Resolutions;
  approvals?: Approvals;
}

export function week(
  data: WeekData,
  { policy = DEFAULT_POLICY, resolutions = {}, approvals = {} }: WeekOptions = {},
): WeekView {
  const exceptions = detect(data);
  const eff = resolve(data, exceptions, resolutions);
  const open = openExceptions(exceptions, resolutions);
  const sites: SiteView[] = distribute(data, eff, policy).map((s) => {
    const waiting = open.filter((e) => e.sites.includes(s.site)).length;
    const fp = fingerprint(s);
    const a = approvals[s.site];
    return {
      ...s,
      openExceptions: waiting,
      fingerprint: fp,
      canApprove: waiting === 0 && s.heldCents === 0,
      approval: a ? { ...a, current: a.fingerprint === fp } : null,
      approver: APPROVER[s.site],
    };
  });
  const ready = sites.every((s) => s.approval?.current && s.canApprove);
  return {
    week: data.week,
    legalName: LEGAL_NAME,
    policy,
    exceptions: exceptions.map((e) => ({ ...e, decided: resolutions[e.id] ?? null })),
    sites,
    totals: {
      tipsCents: sites.reduce((a, s) => a + s.tipsCents, 0),
      distributedCents: sites.reduce((a, s) => a + s.distributedCents, 0),
      heldCents: sites.reduce((a, s) => a + s.heldCents, 0),
      people: new Set(sites.flatMap((s) => s.people.map((p) => p.personId))).size,
      openExceptions: open.length,
      approved: sites.filter((s) => s.approval?.current).length,
    },
    payroll: ready ? payroll(data, sites) : null,
  };
}

export const PAYROLL_HEADER = [
  "employee_id",
  "name",
  "location",
  "earnings_code",
  "amount",
  "hours",
  "period_start",
  "period_end",
] as const;

/** Tips under their own earnings code, set up as not vacationable. */
export const EARNINGS_CODE = "TIPS-NV";

/** One CSV cell, quoted only when it has to be. */
export const csvCell = (v: string): string => (/[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

/**
 * The payroll file. One line per person per room, a tips earnings code, and no vacation
 * pay: the Branch's guidance is that employees are not entitled to vacation pay on tips,
 * so the code is set up as non-vacationable.
 */
export function payroll(data: Pick<WeekData, "week">, sites: readonly SiteResult[]): Payroll {
  const lines: string[][] = [];
  for (const s of sites) {
    for (const p of s.people) {
      lines.push([
        p.personId,
        p.name,
        s.name,
        EARNINGS_CODE,
        toDecimal(p.cents),
        (p.minutes / 60).toFixed(2),
        data.week.from,
        data.week.to,
      ]);
    }
  }
  return {
    rows: lines.length,
    totalCents: sites.reduce((a, s) => a + s.distributedCents, 0),
    csv: `${[[...PAYROLL_HEADER], ...lines].map((r) => r.map(csvCell).join(",")).join("\n")}\n`,
    filename: `harbour-tips-${data.week.from}-to-${data.week.to}.csv`,
  };
}

export interface Statement {
  readonly personId: StaffId;
  readonly name: string;
  readonly role: string;
  readonly home: string;
  readonly week: WeekView["week"];
  readonly policy: Policy;
  readonly rooms: readonly { readonly site: SiteId; readonly name: string; readonly row: PersonShare }[];
  readonly excluded: readonly { readonly site: string; readonly reason: string }[];
  readonly totalCents: number;
  readonly minutes: number;
  readonly perHourCents: number;
  readonly held: readonly { readonly site: string; readonly cents: number }[];
  readonly approved: boolean;
}

/** One person's week, for the page they open on their phone. */
export function statement(w: WeekView, personId: string): Statement | null {
  const who = person(personId);
  if (!who) return null;
  const rooms = w.sites.flatMap((s) => {
    const row = s.people.find((p) => p.personId === who.id);
    return row ? [{ site: s.site, name: s.name, row }] : [];
  });
  const excluded = w.sites.flatMap((s) =>
    s.excluded.filter((e) => e.personId === who.id).map((e) => ({ site: s.name, reason: e.reason })),
  );
  const totalCents = rooms.reduce((a, r) => a + r.row.cents, 0);
  const minutes = rooms.reduce((a, r) => a + r.row.minutes, 0);
  return {
    personId: who.id,
    name: who.name,
    role: ROLES[who.role].label,
    home: SITES.find((s) => s.id === who.site)?.name ?? who.site,
    week: w.week,
    policy: w.policy,
    rooms,
    excluded,
    totalCents,
    minutes,
    perHourCents: minutes ? (totalCents / minutes) * 60 : 0,
    held: w.sites
      .filter((s) => s.heldCents && rooms.some((r) => r.site === s.site))
      .map((s) => ({ site: s.name, cents: s.heldCents })),
    approved: rooms.every((r) => w.sites.find((s) => s.site === r.site)?.approval?.current === true),
  };
}

/** Everyone a statement can be opened for. */
export const EVERYONE = STAFF.map((s) => ({ id: s.id, name: s.name, site: s.site, role: ROLES[s.role].label }));

export interface Mover {
  readonly key: string;
  readonly name: string;
  readonly site: string;
  readonly roles: readonly string[];
  readonly beforeCents: number;
  readonly afterCents: number;
  readonly deltaCents: number;
}

export interface Comparison {
  readonly movers: readonly Mover[];
  readonly sides: readonly { readonly side: PoolSide; readonly beforeCents: number; readonly afterCents: number }[];
}

/** Who moves, and by how much, between two splits of the same week. For the policy page. */
export function compare(base: WeekView, next: WeekView): Comparison {
  const byKey = (w: WeekView) =>
    new Map(w.sites.flatMap((s) => s.people.map((p) => [`${s.site}:${p.personId}`, p.cents] as const)));
  const before = byKey(base);
  const after = byKey(next);
  const names = new Map(
    [...base.sites, ...next.sites].flatMap((s) =>
      s.people.map((p) => [`${s.site}:${p.personId}`, { name: p.name, site: s.name, roles: p.roles }] as const),
    ),
  );
  const movers = [...new Set([...before.keys(), ...after.keys()])]
    .map((key) => {
      const beforeCents = before.get(key) ?? 0;
      const afterCents = after.get(key) ?? 0;
      const n = names.get(key) ?? { name: key, site: "", roles: [] };
      return { key, ...n, beforeCents, afterCents, deltaCents: afterCents - beforeCents };
    })
    .filter((m) => m.deltaCents !== 0)
    .sort((x, y) => Math.abs(y.deltaCents) - Math.abs(x.deltaCents) || x.key.localeCompare(y.key));
  const sideTotal = (w: WeekView, side: PoolSide) =>
    w.sites
      .flatMap((s) => s.people)
      .reduce((a, p) => a + p.lines.filter((l) => l.side === side).reduce((x, l) => x + l.exactCents, 0), 0);
  return {
    movers,
    sides: (["foh", "boh"] as const).map((side) => ({
      side,
      beforeCents: sideTotal(base, side),
      afterCents: sideTotal(next, side),
    })),
  };
}
