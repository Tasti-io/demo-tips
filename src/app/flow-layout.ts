/**
 * Lay out the pool flow as a small Sankey diagram: columns of nodes whose heights are
 * proportional to cents, joined by bands whose thickness is the cents that flow along
 * them. Hand-rolled, about sixty lines, because a charting library for one picture is a
 * dependency to audit for no gain. Pure, so it is tested without a browser.
 */
import type { FlowLink, FlowNode, PoolFlow } from "../core/flow.js";

export interface LayoutOptions {
  width: number;
  height: number;
  /** x of each column's nodes, left edge. */
  columnX: readonly number[];
  nodeWidth: number;
  gap: number;
  /** Nodes thinner than this are drawn this thick, so a small room is still visible. */
  minHeight: number;
}

export interface PlacedNode extends FlowNode {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PlacedLink extends FlowLink {
  path: string;
  thickness: number;
}

export interface Layout {
  nodes: PlacedNode[];
  links: PlacedLink[];
  height: number;
}

export function layoutFlow(flow: PoolFlow, o: LayoutOptions, columns: readonly number[] = [0, 1, 2]): Layout {
  const visible = flow.nodes.filter((n) => columns.includes(n.column) && n.cents > 0);
  const byColumn = columns.map((c) => visible.filter((n) => n.column === c));
  // One scale for the whole picture: the column that needs the most room sets it. Nodes
  // drawn at the minimum height take that room out of the budget first, so a column of
  // small rooms never spills past the bottom.
  const scaleFor = (col: FlowNode[]) => {
    let small = new Set<string>();
    for (let pass = 0; pass < 4; pass += 1) {
      const big = col.filter((n) => !small.has(n.id));
      const sum = big.reduce((a, n) => a + n.cents, 0);
      const room = o.height - (col.length - 1) * o.gap - small.size * o.minHeight;
      if (!sum) return Number.POSITIVE_INFINITY;
      const k = Math.max(0, room) / sum;
      const next = new Set(col.filter((n) => n.cents * k < o.minHeight).map((n) => n.id));
      if (next.size === small.size) return k;
      small = next;
    }
    return 0;
  };
  const scale = Math.min(...byColumn.map(scaleFor));
  const k = Number.isFinite(scale) ? scale : 0;

  const placed = new Map<string, PlacedNode>();
  let tallest = 0;
  byColumn.forEach((col, i) => {
    let y = 0;
    for (const n of col) {
      const h = Math.max(o.minHeight, n.cents * k);
      placed.set(n.id, { ...n, x: o.columnX[i] ?? 0, y, w: o.nodeWidth, h });
      y += h + o.gap;
    }
    tallest = Math.max(tallest, y - o.gap);
  });
  // Centre each column on the tallest one.
  for (const col of byColumn) {
    const last = col[col.length - 1];
    const lastPlaced = last ? placed.get(last.id) : undefined;
    const used = lastPlaced ? lastPlaced.y + lastPlaced.h : 0;
    const shift = (tallest - used) / 2;
    for (const n of col) {
      const p = placed.get(n.id);
      if (p) p.y += shift;
    }
  }

  const outAt = new Map<string, number>();
  const inAt = new Map<string, number>();
  const links: PlacedLink[] = [];
  for (const l of flow.links) {
    const s = placed.get(l.source);
    const t = placed.get(l.target);
    if (!s || !t || l.cents <= 0) continue;
    // A band through a node drawn at its minimum height is scaled to fit inside it.
    const ts = (l.cents * k * s.h) / Math.max(s.cents * k, s.h) || 0;
    const tt = (l.cents * k * t.h) / Math.max(t.cents * k, t.h) || 0;
    const y0 = s.y + (outAt.get(s.id) ?? 0);
    const y1 = t.y + (inAt.get(t.id) ?? 0);
    outAt.set(s.id, (outAt.get(s.id) ?? 0) + ts);
    inAt.set(t.id, (inAt.get(t.id) ?? 0) + tt);
    const x0 = s.x + s.w;
    const x1 = t.x;
    const mx = (x0 + x1) / 2;
    const r = (n: number) => Math.round(n * 100) / 100;
    links.push({
      ...l,
      thickness: (ts + tt) / 2,
      path:
        `M${r(x0)},${r(y0)} C${r(mx)},${r(y0)} ${r(mx)},${r(y1)} ${r(x1)},${r(y1)} ` +
        `L${r(x1)},${r(y1 + tt)} C${r(mx)},${r(y1 + tt)} ${r(mx)},${r(y0 + ts)} ${r(x0)},${r(y0 + ts)} Z`,
    });
  }
  return { nodes: [...placed.values()], links, height: tallest };
}
