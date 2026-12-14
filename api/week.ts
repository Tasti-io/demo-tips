/**
 * /api/week
 *
 *   GET   last week at Harbour & Co, as it stands with nothing decided and nothing signed.
 *   POST  the same week under the policy, decisions and sign-offs the page sends.
 *         With `compare: true`, also who moves and by how much against the group's
 *         current policy, for the policy tab.
 *
 * Nothing is stored. The page keeps its own decisions and sends them every time; this
 * function rebuilds and re-validates the whole week from them, so a forged sign-off or
 * an out-of-range rule is refused here, not trusted. There is no model call: every
 * figure is arithmetic in src/core.
 */

import { json, readJson } from "../server/http.js";
import { firstIssue, weekBody } from "../server/schema.js";
import { DEFAULT_POLICY } from "../src/core/policy.js";
import { build } from "../src/core/request.js";
import { compare, week } from "../src/core/week.js";

export interface Deps {
  /** The clock. The week shown is the last complete Monday to Sunday before it. */
  now: () => Date;
}

export function createHandler(deps: Deps) {
  return async function handle(request: Request): Promise<Response> {
    if (request.method !== "GET" && request.method !== "HEAD" && request.method !== "POST") {
      return json({ error: "GET or POST only" }, 405, { allow: "GET, HEAD, POST" });
    }
    let raw: unknown = {};
    if (request.method === "POST") {
      const body = await readJson(request);
      if (!body.ok) return json({ error: body.error }, body.status);
      raw = body.value;
    }
    const parsed = weekBody.safeParse(raw ?? {});
    if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);

    const b = build(parsed.data, { asOf: deps.now() });
    if (b.error !== undefined) return json({ error: b.error }, 400);

    if (!parsed.data.compare) return json({ ...b.w, notes: b.notes });
    const base = week(b.data, { policy: DEFAULT_POLICY, resolutions: b.resolutions });
    return json({ ...b.w, notes: b.notes, ...compare(base, b.w) });
  };
}

const handle = createHandler({ now: () => new Date() });

export function GET(request: Request): Promise<Response> {
  return handle(request);
}

export function POST(request: Request): Promise<Response> {
  return handle(request);
}
