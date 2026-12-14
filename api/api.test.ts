/**
 * The two endpoints, called the way Vercel calls them: a Web Request in, a Web Response
 * out, with the clock injected. Then the claims about the code itself: no model, no
 * network, no storage on the request path, and the words a visitor reads.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, test } from "vitest";
import { createHandler as statementHandler } from "./statement.js";
import { createHandler as weekHandler } from "./week.js";

const now = () => new Date("2026-10-06T12:00:00Z");
const weekApi = weekHandler({ now });
const statementApi = statementHandler({ now });

const post = (body: unknown, url = "http://localhost/api/week") =>
  new Request(url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

// biome-ignore lint/suspicious/noExplicitAny: test reads loose JSON
const read = async (res: Response): Promise<any> => res.json();

describe("/api/week", () => {
  test("GET is last week with nothing decided", async () => {
    const res = await weekApi(new Request("http://localhost/api/week"));
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const w = await read(res);
    expect(w.week.from).toBe("2026-09-28");
    expect(w.totals.openExceptions).toBe(5);
    expect(w.payroll).toBeNull();
  });

  test("POST applies the policy and the decisions it is sent", async () => {
    const first = await read(await weekApi(new Request("http://localhost/api/week")));
    // biome-ignore lint/suspicious/noExplicitAny: loose JSON
    const resolutions = Object.fromEntries(first.exceptions.map((e: any) => [e.id, { value: e.suggested ?? "zero" }]));
    const w = await read(await weekApi(post({ resolutions, policy: { kitchenPct: 30 } })));
    expect(w.totals.openExceptions).toBe(0);
    expect(w.policy.kitchenPct).toBe(30);
    expect(w.totals.distributedCents).toBe(w.totals.tipsCents);
  });

  test("compare says who moves against the current rules", async () => {
    const w = await read(await weekApi(post({ policy: { kitchenPct: 40 }, compare: true })));
    expect(w.movers.length).toBeGreaterThan(0);
    expect(w.sides).toHaveLength(2);
    // biome-ignore lint/suspicious/noExplicitAny: loose JSON
    expect(w.movers.reduce((a: number, m: any) => a + m.deltaCents, 0)).toBe(0);
  });

  test("asking to deduct card fees is answered with a note, not obeyed", async () => {
    const w = await read(await weekApi(post({ policy: { deductCardFees: true } })));
    expect(w.policy.deductCardFees).toBe(false);
    expect(w.notes[0]).toMatch(/cannot be deducted from tips in British Columbia/);
  });

  test.each([
    ["a policy the core refuses", { policy: { kitchenPct: "lots" } }, "kitchen share between 0% and 50%"],
    ["an unknown period", { policy: { period: "month" } }, "pool period must be shift, day or week"],
    [
      "a decision that is not offered",
      { resolutions: { "director:P004": { value: "pay-me-double" } } },
      "unknown choice",
    ],
    ["a body of the wrong shape", { policy: "generous" }, "policy:"],
    ["resolutions that are not a map", { resolutions: [1, 2] }, "resolutions:"],
  ])("%s is a 400 with the reason", async (_name, body, error) => {
    const res = await weekApi(post(body));
    expect(res.status).toBe(400);
    expect((await read(res)).error).toContain(error);
  });

  test("a body that is not JSON is a 400, not a crash", async () => {
    const res = await weekApi(post("{not json"));
    expect(res.status).toBe(400);
    expect((await read(res)).error).toBe("could not read the request");
  });

  test("an empty POST is the default week", async () => {
    const res = await weekApi(new Request("http://localhost/api/week", { method: "POST" }));
    expect(res.status).toBe(200);
  });

  test("a body over 64 KB is refused while it streams", async () => {
    const big = JSON.stringify({ policy: null, pad: "x".repeat(70_000) });
    const res = await weekApi(
      new Request("http://localhost/api/week", {
        method: "POST",
        body: new ReadableStream({
          start(c) {
            c.enqueue(new TextEncoder().encode(big));
            c.close();
          },
        }),
        duplex: "half",
      } as RequestInit),
    );
    expect(res.status).toBe(413);
  });

  test("a declared length over 64 KB is refused before reading", async () => {
    const res = await weekApi(
      new Request("http://localhost/api/week", { method: "POST", headers: { "content-length": "999999" }, body: "{}" }),
    );
    expect(res.status).toBe(413);
  });

  test("other methods are a 405 that says what is allowed", async () => {
    const res = await weekApi(new Request("http://localhost/api/week", { method: "DELETE" }));
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("GET, HEAD, POST");
  });

  test("a forged sign-off signs nothing", async () => {
    const approvals = { harbour: { fingerprint: "deadbeef0000", at: "now" } };
    const w = await read(await weekApi(post({ approvals })));
    expect(w.totals.approved).toBe(0);
    // biome-ignore lint/suspicious/noExplicitAny: loose JSON
    expect(w.sites.find((s: any) => s.site === "harbour").approval.current).toBe(false);
  });

  test("the clock decides which week, and nothing else", async () => {
    const later = weekHandler({ now: () => new Date("2026-11-18T12:00:00Z") });
    const w = await read(await later(new Request("http://localhost/api/week")));
    expect(w.week.from).toBe("2026-11-09");
    expect(w.exceptions).toHaveLength(5);
  });
});

describe("/api/statement", () => {
  test("one person's week, with the working", async () => {
    const s = await read(await statementApi(post({ personId: "E102" }, "http://localhost/api/statement")));
    expect(s.name).toBe("Maya Rossi");
    expect(s.rooms[0].row.lines.length).toBeGreaterThan(0);
    expect(s.people).toHaveLength(45);
  });

  test("GET with ?id= works for a link", async () => {
    // Sam's Wednesday overlap is undecided, so only the room with no hold on him shows yet.
    const s = await read(await statementApi(new Request("http://localhost/api/statement?id=E204")));
    expect(s.name).toBe("Sam Tran");
    expect(s.rooms.map((r: { site: string }) => r.site)).toEqual(["lonsdale"]);
  });

  test("without an id, just the people", async () => {
    const s = await read(await statementApi(post({}, "http://localhost/api/statement")));
    expect(Object.keys(s)).toEqual(["people"]);
  });

  test("nobody by that id is a 404", async () => {
    const res = await statementApi(post({ personId: "E999" }, "http://localhost/api/statement"));
    expect(res.status).toBe(404);
  });

  test("the same validation as the week", async () => {
    const res = await statementApi(
      post({ personId: "E102", policy: { kitchenPct: 99 } }, "http://localhost/api/statement"),
    );
    expect(res.status).toBe(400);
  });
});

/* ---------------------------------------------------------------- the code */

const ROOT = path.resolve(import.meta.dirname, "..");
const filesIn = (dir: string, ext: RegExp): string[] =>
  readdirSync(path.join(ROOT, dir)).flatMap((f) => {
    const rel = path.join(dir, f);
    if (statSync(path.join(ROOT, rel)).isDirectory()) return filesIn(rel, ext);
    return ext.test(f) && !f.endsWith(".test.ts") ? [rel] : [];
  });
const source = (files: string[]) => files.map((f) => readFileSync(path.join(ROOT, f), "utf8")).join("\n");

describe("no model, no network, no storage on the request path", () => {
  const server = source([...filesIn("api", /\.ts$/), ...filesIn("server", /\.ts$/), ...filesIn("src/core", /\.ts$/)]);

  test("no network calls", () => {
    expect(server).not.toMatch(/fetch\(|anthropic|openai|XMLHttpRequest/i);
  });

  test("no writes or databases", () => {
    expect(server).not.toMatch(/writeFile|node:fs|supabase|redis|@vercel\/(kv|blob|postgres)|localStorage/i);
  });

  test("no unseeded randomness and no clock in the core", () => {
    expect(server).not.toMatch(/Math\.random/);
    expect(source(filesIn("src/core", /\.ts$/))).not.toMatch(/Date\.now|new Date\(\)/);
  });

  test("no logging of what was sent", () => {
    expect(server).not.toMatch(/console\.(log|info|warn|error)/);
  });
});

describe("the words", () => {
  const page = source([...filesIn("src/app", /\.(ts|tsx)$/), ...filesIn("src/ui", /\.(ts|tsx)$/), "index.html"]);
  const everything = [
    page,
    source([...filesIn("src/core", /\.ts$/), ...filesIn("api", /\.ts$/)]),
    readFileSync(path.join(ROOT, "README.md"), "utf8"),
  ];

  test("no em dashes anywhere a visitor or a reviewer reads", () => {
    for (const s of everything) expect(s.includes("—")).toBe(false);
  });

  test("the law is cited and linked to the official source", () => {
    expect(page).toMatch(/s\.30\.3/);
    expect(page).toMatch(/s\.30\.4/);
    expect(page).toMatch(/www2\.gov\.bc\.ca\/[^"]*esa-part-3-section-30-3/);
    expect(page).toMatch(/www2\.gov\.bc\.ca\/[^"]*esa-part-3-section-30-4/);
  });

  test("it says it is not legal advice", () => {
    expect(page).toMatch(/Not legal advice/);
  });

  test("and that everyone in it is fictional", () => {
    expect(page).toMatch(/fictional/i);
  });
});
