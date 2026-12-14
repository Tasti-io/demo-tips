/**
 * The page's side of /api/week and /api/statement. Every answer is checked against a
 * schema before the page draws anything from it: the page does no arithmetic of its
 * own, so the only way a wrong number reaches the screen is a wrong answer, and a wrong
 * shape stops here.
 */
import { z } from "zod";
import type { WeekView } from "../core/types.js";
import type { Comparison, Statement } from "../core/week.js";
import type { Saved } from "./state";

const site = z.enum(["harbour", "lonsdale", "oakridge", "langley"]);
const staffId = z.custom<`E${number}`>((v) => typeof v === "string" && /^E\d+$/.test(v));
const side = z.enum(["foh", "boh"]);
const resolution = z.object({ value: z.string(), minutes: z.number().optional(), cents: z.number().optional() });

const policy = z.object({
  period: z.enum(["shift", "day", "week"]),
  kitchenPct: z.number(),
  managersShare: z.boolean(),
  points: z.object({
    server: z.number(),
    bartender: z.number(),
    barista: z.number(),
    host: z.number(),
    runner: z.number(),
    "sous-chef": z.number(),
    cook: z.number(),
    prep: z.number(),
    dish: z.number(),
    manager: z.number(),
  }),
  deductCardFees: z.literal(false),
});

const option = z.object({ value: z.string(), label: z.string(), input: z.enum(["time", "money"]).optional() });
const exceptionBase = {
  id: z.string(),
  site,
  sites: z.array(site),
  date: z.string(),
  title: z.string(),
  detail: z.string(),
  options: z.array(option),
  suggested: z.string().nullable(),
  personId: staffId.optional(),
  law: z.literal("s.30.4").optional(),
  decided: resolution.nullable(),
};
const exception = z.discriminatedUnion("kind", [
  z.object({ ...exceptionBase, kind: z.literal("open-punch"), punch: z.string(), inAt: z.number() }),
  z.object({ ...exceptionBase, kind: z.literal("overlap"), first: z.string(), second: z.string() }),
  z.object({ ...exceptionBase, kind: z.literal("stray-batch"), batch: z.string() }),
  z.object({ ...exceptionBase, kind: z.literal("director"), punch: z.string() }),
  z.object({ ...exceptionBase, kind: z.literal("no-cash"), tip: z.string() }),
]);

const line = z.object({
  pool: z.string(),
  poolCents: z.number(),
  side,
  sideCents: z.number(),
  minutes: z.number(),
  weight: z.number(),
  sideWeight: z.number(),
  exactCents: z.number(),
  pointsPerHour: z.number(),
  note: z.string().nullable(),
});

const share = z.object({
  personId: staffId,
  name: z.string(),
  home: site,
  roles: z.array(z.string()),
  minutes: z.number(),
  cents: z.number().int(),
  exactCents: z.number(),
  perHourCents: z.number(),
  lines: z.array(line),
});

const siteView = z.object({
  site,
  name: z.string(),
  tipsCents: z.number().int(),
  cardCents: z.number().int(),
  cashCents: z.number().int(),
  distributedCents: z.number().int(),
  heldCents: z.number().int(),
  heldPools: z.array(
    z.object({ label: z.string(), cents: z.number(), reason: z.string(), exceptionId: z.string().optional() }),
  ),
  people: z.array(share),
  excluded: z.array(z.object({ personId: staffId, name: z.string(), reason: z.string() })),
  minutes: z.number(),
  openExceptions: z.number(),
  fingerprint: z.string(),
  canApprove: z.boolean(),
  approval: z.object({ fingerprint: z.string(), at: z.string(), current: z.boolean() }).nullable(),
  approver: z.string(),
});

const week = z.object({
  week: z.object({ from: z.string(), to: z.string(), days: z.array(z.string()) }),
  legalName: z.string(),
  policy,
  exceptions: z.array(exception),
  sites: z.array(siteView),
  totals: z.object({
    tipsCents: z.number().int(),
    distributedCents: z.number().int(),
    heldCents: z.number().int(),
    people: z.number(),
    openExceptions: z.number(),
    approved: z.number(),
  }),
  payroll: z
    .object({ rows: z.number(), totalCents: z.number().int(), csv: z.string(), filename: z.string() })
    .nullable(),
}) satisfies z.ZodType<WeekView, unknown>;

const comparison = z.object({
  movers: z.array(
    z.object({
      key: z.string(),
      name: z.string(),
      site: z.string(),
      roles: z.array(z.string()),
      beforeCents: z.number(),
      afterCents: z.number(),
      deltaCents: z.number(),
    }),
  ),
  sides: z.array(z.object({ side, beforeCents: z.number(), afterCents: z.number() })),
}) satisfies z.ZodType<Comparison, unknown>;

export const weekResponse = week.extend({ notes: z.array(z.string()) }).and(comparison.partial());
export type WeekResponse = z.infer<typeof weekResponse>;

const person = z.object({ id: staffId, name: z.string(), site, role: z.string() });

export const statementResponse = z.object({
  personId: staffId,
  name: z.string(),
  role: z.string(),
  home: z.string(),
  week: week.shape.week,
  policy,
  rooms: z.array(z.object({ site, name: z.string(), row: share })),
  excluded: z.array(z.object({ site: z.string(), reason: z.string() })),
  totalCents: z.number().int(),
  minutes: z.number(),
  perHourCents: z.number(),
  held: z.array(z.object({ site: z.string(), cents: z.number() })),
  approved: z.boolean(),
  people: z.array(person),
}) satisfies z.ZodType<Statement & { people: unknown }, unknown>;
export type StatementResponse = z.infer<typeof statementResponse>;

export type Person = z.infer<typeof person>;

async function call<T>(path: string, body: unknown, schema: z.ZodType<T>, signal?: AbortSignal): Promise<T> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
    signal: signal ?? null,
  });
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const error = (json as { error?: unknown } | null)?.error;
    throw new Error(typeof error === "string" ? error : `request failed (${res.status})`);
  }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error("the server answered in a shape this page does not know");
  return parsed.data;
}

const stateBody = (s: Saved) => ({ resolutions: s.resolutions, policy: s.policy, approvals: s.approvals });

export const fetchWeek = (s: Saved, { compare = false } = {}, signal?: AbortSignal) =>
  call("/api/week", { ...stateBody(s), compare }, weekResponse, signal);

export const fetchStatement = (s: Saved, personId: string, signal?: AbortSignal) =>
  call("/api/statement", { ...stateBody(s), personId }, statementResponse, signal);
