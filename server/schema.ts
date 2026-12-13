/**
 * The shape of what a page may send, checked with zod before the core sees it.
 *
 * zod checks the envelope: types, sizes, no surprises. The domain rules (a kitchen share
 * between 0% and 50%, an answer that is one of the offered ones, a fingerprint that
 * matches) live in src/core, where they are tested with tables and give the refusal in
 * words. A value the core will refuse by name, like a kitchen share of "lots", is let
 * through here on purpose so the visitor gets that sentence rather than a type error.
 */
import { z } from "zod";

const looseNumber = z.union([z.number(), z.string().max(20)]);

export const policyInput = z
  .object({
    period: z.string().max(10).optional(),
    kitchenPct: looseNumber.optional(),
    managersShare: z.boolean().optional(),
    points: z.record(z.string().max(20), looseNumber).optional(),
    deductCardFees: z.boolean().optional(),
  })
  .nullish();

export const resolutionInput = z.object({
  value: z.string().max(40),
  minutes: z.number().optional(),
  cents: z.number().optional(),
});

export const approvalInput = z.object({
  fingerprint: z.string().max(64),
  at: z.string().max(64).optional(),
});

export const weekBody = z.object({
  policy: policyInput,
  resolutions: z.record(z.string().max(80), resolutionInput).nullish(),
  approvals: z.record(z.string().max(20), approvalInput).nullish(),
  /** Also say who moves, and by how much, against the group's current policy. */
  compare: z.boolean().optional(),
});

export const statementBody = weekBody.extend({
  personId: z.string().max(12).optional(),
});

export type WeekBody = z.infer<typeof weekBody>;
export type StatementBody = z.infer<typeof statementBody>;

/** zod's first complaint, as a short sentence a page can show. */
export function firstIssue(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return "the request has the wrong shape";
  const where = issue.path.length ? issue.path.join(".") : "the request";
  return `${where}: ${issue.message.toLowerCase()}`;
}
