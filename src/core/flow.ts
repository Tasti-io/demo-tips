/**
 * The week as a flow: tips from each room, into the floor's and the kitchen's parts of
 * the pools (or held), out to the people, grouped by what they do.
 *
 * Built bottom-up from whole cents, so the picture never disagrees with the payroll
 * file: each person's paid cents are split between the floor and the kitchen by
 * largest remainder over their exact shares on each side, and every link above is a
 * sum of those. Every column adds up to the week's tips, to the cent.
 */
import { person, type RoleId } from "../harbour/index.js";
import { allocate } from "./allocate.js";
import type { PoolSide, WeekView } from "./types.js";

export type FlowColumn = 0 | 1 | 2;
export type FlowTone = "room" | "foh" | "boh" | "held" | "role";

export interface FlowNode {
  readonly id: string;
  readonly label: string;
  readonly cents: number;
  readonly column: FlowColumn;
  readonly tone: FlowTone;
  /** People behind a role node. */
  readonly people?: number;
  /** For role nodes, the side they were paid from most. */
  readonly side?: PoolSide;
}

export interface FlowLink {
  readonly source: string;
  readonly target: string;
  readonly cents: number;
  readonly tone: "foh" | "boh" | "held";
}

export interface PoolFlow {
  readonly nodes: readonly FlowNode[];
  readonly links: readonly FlowLink[];
  readonly totalCents: number;
}

const PLURAL: Readonly<Record<RoleId, string>> = {
  server: "Servers",
  bartender: "Bartenders",
  barista: "Baristas",
  host: "Hosts",
  runner: "Runners",
  "sous-chef": "Sous chefs",
  cook: "Line cooks",
  prep: "Prep cooks",
  dish: "Dishwashers",
  manager: "Managers",
  owner: "Owner",
};

export const SIDE_LABEL: Readonly<Record<PoolSide, string>> = { foh: "Floor", boh: "Kitchen" };

export function poolFlow(w: WeekView): PoolFlow {
  const nodes: FlowNode[] = [];
  const links: FlowLink[] = [];
  const sideCents: Record<PoolSide, number> = { foh: 0, boh: 0 };
  const roleCents = new Map<string, { cents: number; people: Set<string>; side: PoolSide; role: RoleId }>();

  for (const s of w.sites) {
    nodes.push({ id: `room:${s.site}`, label: s.name, cents: s.tipsCents, column: 0, tone: "room" });
    const toSide: Record<PoolSide, number> = { foh: 0, boh: 0 };
    for (const p of s.people) {
      const exact: Record<PoolSide, number> = { foh: 0, boh: 0 };
      for (const l of p.lines) exact[l.side] += l.exactCents;
      // Rescale so the two parts add up to what this person is actually paid.
      const scale = p.exactCents ? p.cents / p.exactCents : 0;
      const parts = allocate([
        { key: "foh", exact: exact.foh * scale },
        { key: "boh", exact: exact.boh * scale },
      ]);
      const role = person(p.personId)?.role ?? "server";
      for (const side of ["foh", "boh"] as const) {
        const c = parts.get(side) ?? 0;
        if (!c) continue;
        toSide[side] += c;
        const key = `role:${role}`;
        const r = roleCents.get(key) ?? { cents: 0, people: new Set<string>(), side, role };
        r.cents += c;
        r.people.add(p.personId);
        roleCents.set(key, r);
        const linkKey = `${side}>${key}`;
        const existing = links.find((x) => `${x.source}>${x.target}` === linkKey);
        if (existing) (existing as { cents: number }).cents += c;
        else links.push({ source: side, target: key, cents: c, tone: side });
      }
    }
    for (const side of ["foh", "boh"] as const) {
      if (toSide[side]) links.push({ source: `room:${s.site}`, target: side, cents: toSide[side], tone: side });
      sideCents[side] += toSide[side];
    }
    if (s.heldCents) links.push({ source: `room:${s.site}`, target: "held", cents: s.heldCents, tone: "held" });
  }

  const held = w.sites.reduce((a, s) => a + s.heldCents, 0);
  nodes.push({ id: "foh", label: SIDE_LABEL.foh, cents: sideCents.foh, column: 1, tone: "foh" });
  nodes.push({ id: "boh", label: SIDE_LABEL.boh, cents: sideCents.boh, column: 1, tone: "boh" });
  if (held) nodes.push({ id: "held", label: "Held", cents: held, column: 1, tone: "held" });

  const sideRank: Record<PoolSide, number> = { foh: 0, boh: 1 };
  const roles = [...roleCents.entries()].sort(
    ([, a], [, b]) => sideRank[a.side] - sideRank[b.side] || b.cents - a.cents,
  );
  for (const [id, r] of roles) {
    nodes.push({
      id,
      label: PLURAL[r.role],
      cents: r.cents,
      column: 2,
      tone: "role",
      people: r.people.size,
      side: r.side,
    });
  }
  // Links into a role from the floor before the kitchen, in the order the roles are drawn.
  const order = new Map(nodes.map((n, i) => [n.id, i]));
  links.sort(
    (a, b) =>
      (order.get(a.source) ?? 0) - (order.get(b.source) ?? 0) ||
      (order.get(a.target) ?? 0) - (order.get(b.target) ?? 0),
  );

  return { nodes, links, totalCents: w.totals.tipsCents };
}
