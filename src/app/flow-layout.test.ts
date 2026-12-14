import { describe, expect, test } from "vitest";
import { detect } from "../core/detect.js";
import { load } from "../core/fixtures.js";
import { poolFlow } from "../core/flow.js";
import { week } from "../core/week.js";
import { layoutFlow } from "./flow-layout";

const data = load({ asOf: new Date("2026-10-06T12:00:00Z") });
const options = { width: 960, height: 420, columnX: [150, 470, 740], nodeWidth: 12, gap: 10, minHeight: 3 };

describe("the pool flow layout", () => {
  for (const [name, w] of [
    ["nothing decided", week(data)],
    [
      "every suggestion taken",
      week(data, {
        resolutions: Object.fromEntries(detect(data).map((e) => [e.id, { value: e.suggested ?? "zero" }])),
      }),
    ],
  ] as const) {
    const layout = layoutFlow(poolFlow(w), options);

    test(`${name}: nodes in a column never overlap and stay inside the picture`, () => {
      for (const col of [150, 470, 740]) {
        const nodes = layout.nodes.filter((n) => n.x === col).sort((a, b) => a.y - b.y);
        expect(nodes.length).toBeGreaterThan(0);
        for (let i = 1; i < nodes.length; i += 1) {
          const prev = nodes[i - 1];
          const cur = nodes[i];
          if (prev && cur) expect(cur.y).toBeGreaterThanOrEqual(prev.y + prev.h);
        }
        for (const n of nodes) {
          expect(n.y).toBeGreaterThanOrEqual(-1e-6);
          expect(n.y + n.h).toBeLessThanOrEqual(options.height + 1e-6);
        }
      }
    });

    test(`${name}: every band starts and ends inside its nodes`, () => {
      const byId = new Map(layout.nodes.map((n) => [n.id, n]));
      for (const l of layout.links) {
        const nums = l.path.match(/-?\d+(\.\d+)?/g)?.map(Number) ?? [];
        const [, y0] = nums;
        const s = byId.get(l.source);
        expect(s).toBeDefined();
        if (s && y0 !== undefined) {
          expect(y0).toBeGreaterThanOrEqual(s.y - 0.01);
          expect(y0).toBeLessThanOrEqual(s.y + s.h + 0.01);
        }
      }
    });

    test(`${name}: heights are proportional to cents`, () => {
      const rooms = layout.nodes.filter((n) => n.column === 0);
      const [a, b] = rooms;
      if (a && b && a.h > options.minHeight && b.h > options.minHeight)
        expect(a.h / b.h).toBeCloseTo(a.cents / b.cents, 6);
    });
  }

  test("two columns for a phone", () => {
    const layout = layoutFlow(poolFlow(week(data)), { ...options, columnX: [110, 330] }, [0, 1]);
    expect(new Set(layout.nodes.map((n) => n.column))).toEqual(new Set([0, 1]));
    expect(layout.links.every((l) => l.source.startsWith("room:"))).toBe(true);
  });
});
