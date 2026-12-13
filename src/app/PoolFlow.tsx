/**
 * The week as a picture: tips from each room, into the floor's and the kitchen's parts
 * of the pools (or held), out to the people by what they do. Hover or focus a node to
 * follow its money. Every label is whole cents and every column adds up to the week.
 */
import { useEffect, useMemo, useState } from "react";
import type { PoolFlow as Flow } from "../core/flow.js";
import { formatCents } from "../core/money.js";
import { layoutFlow, type PlacedNode } from "./flow-layout";

function useNarrow(query = "(max-width: 639px)") {
  const [narrow, setNarrow] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setNarrow(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, [query]);
  return narrow;
}

const WIDE = { width: 960, height: 420, columnX: [168, 470, 716], nodeWidth: 12, gap: 14, minHeight: 4 };
const NARROW = { width: 360, height: 300, columnX: [122, 236], nodeWidth: 10, gap: 12, minHeight: 4 };
const PAD = 28;

const fill = (n: PlacedNode) =>
  n.tone === "foh"
    ? "var(--accent)"
    : n.tone === "boh"
      ? "var(--flow-boh)"
      : n.tone === "held"
        ? "url(#held-hatch)"
        : n.tone === "room"
          ? "var(--fg)"
          : n.side === "boh"
            ? "var(--flow-boh)"
            : "var(--accent)";

export function PoolFlow({ flow }: { flow: Flow }) {
  const narrow = useNarrow();
  const o = narrow ? NARROW : WIDE;
  const layout = useMemo(() => layoutFlow(flow, o, narrow ? [0, 1] : [0, 1, 2]), [flow, o, narrow]);
  const [focus, setFocus] = useState<string | null>(null);

  const touches = (id: string) =>
    focus === null ||
    id === focus ||
    layout.links.some((l) => (l.source === focus && l.target === id) || (l.target === focus && l.source === id));
  const linkOn = (s: string, t: string) => focus === null || s === focus || t === focus;

  // Labels need room even where nodes are thin: nudge them apart, keeping their order.
  const labelY = useMemo(() => {
    const out = new Map<string, number>();
    for (const col of [0, 1, 2]) {
      const nodes = layout.nodes.filter((n) => n.column === col).sort((a, b) => a.y - b.y);
      const space = col === 2 ? 17 : 34;
      const ys = nodes.map((n) => n.y + n.h / 2);
      for (let i = 1; i < ys.length; i += 1) ys[i] = Math.max(ys[i] ?? 0, (ys[i - 1] ?? 0) + space);
      const overflow = (ys[ys.length - 1] ?? 0) - (layout.height - 6);
      if (overflow > 0) for (let i = 0; i < ys.length; i += 1) ys[i] = (ys[i] ?? 0) - overflow;
      for (let i = ys.length - 2; i >= 0; i -= 1) ys[i] = Math.min(ys[i] ?? 0, (ys[i + 1] ?? 0) - space);
      for (const [i, n] of nodes.entries()) out.set(n.id, ys[i] ?? 0);
    }
    return out;
  }, [layout]);

  const summary = layout.nodes
    .filter((n) => n.column === 1)
    .map((n) => `${n.label} ${formatCents(n.cents)}`)
    .join(", ");

  return (
    <figure className="m-0">
      <svg
        viewBox={`${-4} ${-PAD / 2} ${o.width + 8} ${layout.height + PAD}`}
        className="pool-flow block h-auto w-full"
        role="img"
        aria-label={`Tips by room, flowing to the floor, the kitchen and what is held: ${summary}.`}
        data-testid="pool-flow"
      >
        <defs>
          <pattern id="held-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="color-mix(in srgb, var(--warn) 18%, transparent)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--warn)" strokeWidth="2.2" />
          </pattern>
        </defs>
        <g>
          {layout.links.map((l, i) => (
            <path
              key={`${l.source}>${l.target}`}
              d={l.path}
              className="flow-link"
              data-tone={l.tone}
              data-dim={!linkOn(l.source, l.target)}
              style={{ animationDelay: `${120 + i * 18}ms` }}
            />
          ))}
        </g>
        {layout.nodes.map((n) => {
          const first = n.column === 0;
          const tx = first ? n.x - 10 : n.x + n.w + 10;
          const anchor = first ? "end" : "start";
          const ly = labelY.get(n.id) ?? n.y + n.h / 2;
          const twoLines = n.column !== 2;
          return (
            // biome-ignore lint/a11y/noStaticElementInteractions: hover is an aid; every figure is also in text below
            <g
              key={n.id}
              className="flow-node"
              data-dim={!touches(n.id)}
              onMouseEnter={() => setFocus(n.id)}
              onMouseLeave={() => setFocus(null)}
            >
              <rect x={n.x} y={n.y} width={n.w} height={n.h} rx={3} fill={fill(n)} />
              {twoLines ? (
                <>
                  <text x={tx} y={ly - 2} textAnchor={anchor} className="flow-label">
                    {n.label}
                  </text>
                  <text x={tx} y={ly + 13} textAnchor={anchor} className="flow-value num">
                    {formatCents(n.cents)}
                  </text>
                </>
              ) : (
                <text x={tx} y={ly + 4} textAnchor={anchor} className="flow-label">
                  {n.label}
                  <tspan className="flow-value num" dx={8}>
                    {formatCents(n.cents)}
                  </tspan>
                  {n.people ? (
                    <tspan className="flow-count" dx={6}>
                      {n.people === 1 ? "1 person" : `${n.people} people`}
                    </tspan>
                  ) : null}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption className="sr-only">
        <ul>
          {layout.nodes.map((n) => (
            <li key={n.id}>
              {n.label}: {formatCents(n.cents)}
            </li>
          ))}
        </ul>
      </figcaption>
    </figure>
  );
}
