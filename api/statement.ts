/**
 * /api/statement
 *
 *   POST  one person's week, with the working for every pool they were in, under the
 *         policy, decisions and sign-offs the page sends. Without a `personId`, just
 *         the list of people a statement can be opened for.
 *   GET   the same, with `?id=E102`, for the week as it stands with nothing decided.
 *
 * On a real account each person gets a link to their own statement and only theirs.
 * Here everyone is fictional, so the page lets a visitor open anyone's.
 */

import { json, readJson } from "../server/http.js";
import { firstIssue, statementBody } from "../server/schema.js";
import { build } from "../src/core/request.js";
import { EVERYONE, statement } from "../src/core/week.js";

export interface Deps {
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
    } else {
      const id = new URL(request.url).searchParams.get("id");
      raw = id ? { personId: id } : {};
    }
    const parsed = statementBody.safeParse(raw ?? {});
    if (!parsed.success) return json({ error: firstIssue(parsed.error) }, 400);

    const b = build(parsed.data, { asOf: deps.now() });
    if (b.error !== undefined) return json({ error: b.error }, 400);
    if (!parsed.data.personId) return json({ people: EVERYONE });

    const s = statement(b.w, parsed.data.personId);
    if (!s) return json({ error: "nobody by that id" }, 404);
    return json({ ...s, people: EVERYONE });
  };
}

const handle = createHandler({ now: () => new Date() });

export function GET(request: Request): Promise<Response> {
  return handle(request);
}

export function POST(request: Request): Promise<Response> {
  return handle(request);
}
