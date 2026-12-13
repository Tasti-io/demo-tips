/**
 * Turn what a page sent into a validated week. Every endpoint goes through here, so a
 * bad decision, an out-of-range policy or a forged sign-off is refused the same way
 * everywhere. The clock is a parameter: core never reads the time.
 */
import { checkResolutions, detect } from "./detect.js";
import { load } from "./fixtures.js";
import { checkPolicy, type PolicyInput } from "./policy.js";
import type { Resolution, WeekData, WeekView } from "./types.js";
import { checkApprovals, week } from "./week.js";

export interface WeekInput {
  policy?: PolicyInput | null | undefined;
  resolutions?: unknown;
  approvals?: unknown;
}

export type Built =
  | { data: WeekData; w: WeekView; notes: string[]; resolutions: Record<string, Resolution>; error?: undefined }
  | { error: string };

export function build(body: WeekInput, { asOf }: { asOf: Date }): Built {
  const data = load({ asOf });
  const pol = checkPolicy(body.policy);
  if (pol.error !== undefined) return { error: pol.error };
  const res = checkResolutions(body.resolutions, detect(data));
  if (res.error !== undefined) return { error: res.error };
  const w = week(data, { policy: pol.policy, resolutions: res.resolutions, approvals: checkApprovals(body.approvals) });
  return { data, w, notes: pol.notes, resolutions: res.resolutions };
}
