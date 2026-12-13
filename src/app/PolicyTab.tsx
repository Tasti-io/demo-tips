/**
 * The policy: who shares, by what measure, how much goes to the kitchen. The employer's
 * to set in British Columbia, so every rule here is a control, except the two the Act
 * does not leave to anyone, which are shown locked with the reason.
 *
 * Every change shows, before anyone commits to it, exactly who gains and who loses and
 * by how much, against the rules Harbour runs today. A tip policy changed without that
 * table is a policy changed by whoever argued loudest.
 */
import type { CSSProperties, ReactNode } from "react";
import { formatCents, formatSigned } from "../core/money.js";
import { DEFAULT_POLICY, LIMITS, POINTS_ROLES, samePolicy } from "../core/policy.js";
import type { Period, PointsRole, Policy } from "../core/types.js";
import { ROLES } from "../harbour/index.js";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Dot } from "../ui/Chip";
import { Money } from "../ui/Money";
import { LawChip, LawNote } from "./Law";
import { hrefFor } from "./route";
import type { TabProps } from "./Tool";

const PERIOD: { value: Period; label: string }[] = [
  { value: "shift", label: "Shift" },
  { value: "day", label: "Day" },
  { value: "week", label: "Week" },
];

const ROLE_SIDE: Record<PointsRole, string> = {
  server: "floor",
  bartender: "floor",
  barista: "floor",
  host: "floor",
  runner: "floor",
  "sous-chef": "kitchen",
  cook: "kitchen",
  prep: "kitchen",
  dish: "kitchen",
  manager: "floor, if in",
};

function Rule({
  title,
  children,
  control,
  locked,
}: {
  title: ReactNode;
  children: ReactNode;
  control?: ReactNode;
  locked?: boolean;
}) {
  return (
    <div className="rule" data-locked={locked ?? false}>
      <div className="min-w-0 flex-1">
        <h4 className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">{title}</h4>
        <p className="mt-1 text-[13.5px] leading-[1.55] text-muted">{children}</p>
      </div>
      {control ? <div className="shrink-0">{control}</div> : null}
    </div>
  );
}

function Switch({
  on,
  label,
  disabled,
  onChange,
}: {
  on: boolean;
  label: string;
  disabled?: boolean;
  onChange?: (v: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange?.(!on)}
      className="switch"
    >
      <span />
    </button>
  );
}

export function PolicyTab({ w, saved, update }: TabProps) {
  const policy: Policy = saved.policy ?? DEFAULT_POLICY;
  const set = (patch: Partial<Policy>) =>
    update((s) => {
      const next = { ...policy, ...patch, points: { ...policy.points, ...(patch.points ?? {}) } } as Policy;
      return { ...s, policy: samePolicy(next, DEFAULT_POLICY) ? null : next };
    });
  const step = (role: PointsRole, d: number) =>
    set({
      points: {
        ...policy.points,
        [role]: Math.round(Math.min(LIMITS.points[1], Math.max(LIMITS.points[0], policy.points[role] + d)) * 10) / 10,
      },
    });

  const side = (s: "foh" | "boh") => w.sides?.find((x) => x.side === s);
  const movers = w.movers ?? [];
  const top = movers.slice(0, 10);
  const changed = movers.length > 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="grid items-start gap-4 lg:grid-cols-[1.05fr_1fr]">
        <div className="flex flex-col gap-4">
          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[19px] font-bold">How the pool is cut</h3>
              <span className="text-[12.5px] text-muted">Harbour &amp; Co&rsquo;s choice</span>
            </div>
            <div className="mt-4 flex flex-col divide-y divide-line">
              <Rule
                title="Pool by"
                control={
                  <fieldset className="seg min-w-0">
                    <legend className="sr-only">Pool by</legend>
                    {PERIOD.map((p) => (
                      <button
                        key={p.value}
                        type="button"
                        aria-pressed={policy.period === p.value}
                        onClick={() => set({ period: p.value })}
                      >
                        {p.label}
                      </button>
                    ))}
                  </fieldset>
                }
              >
                Tips from a busy Friday night go to the people who worked it, or get averaged across the day or the
                week.
              </Rule>
              <div className="rule flex-col !items-stretch">
                <div className="flex items-baseline justify-between gap-3">
                  <label htmlFor="kitchen" className="text-[15px] font-semibold">
                    Kitchen share
                  </label>
                  <b className="num text-[20px]">{policy.kitchenPct}%</b>
                </div>
                <p className="mt-1 text-[13.5px] leading-[1.55] text-muted">
                  Of each pool, by hours. If nobody from the kitchen was on, the whole pool stays with the floor, and
                  the other way round.
                </p>
                <input
                  id="kitchen"
                  type="range"
                  min={LIMITS.kitchenPct[0]}
                  max={LIMITS.kitchenPct[1]}
                  step={1}
                  value={policy.kitchenPct}
                  onChange={(e) => set({ kitchenPct: Number(e.target.value) })}
                  className="range mt-3"
                  style={{ "--fill": `${(policy.kitchenPct / LIMITS.kitchenPct[1]) * 100}%` } as CSSProperties}
                />
              </div>
              <Rule
                title="Salaried managers share"
                control={
                  <Switch
                    on={policy.managersShare}
                    label="Salaried managers share"
                    onChange={(v) => set({ managersShare: v })}
                  />
                }
              >
                The Act lets the employer decide; plenty of groups leave salaried managers out. If in, they count with
                the floor.
              </Rule>
              <Rule
                locked
                title={
                  <>
                    Deduct card processing fees from card tips <LawChip section="s.30.3" />
                  </>
                }
                control={<Switch on={false} disabled label="Deduct card fees: not allowed" />}
              >
                Not allowed in British Columbia: an employer may not deduct from tips, card tips included, or charge
                costs against a pool. This stays off, and the server refuses it if asked.
              </Rule>
              <Rule
                locked
                title={
                  <>
                    Owners and directors share <LawChip section="s.30.4" />
                  </>
                }
                control={<Switch on={false} disabled label="Directors share: decided per person" />}
              >
                Not a setting. A director of a corporate employer shares only if he regularly does, to a substantial
                degree, the same work. That is decided per person, on the record, on the Exceptions tab.
              </Rule>
            </div>
          </Card>

          <Card className="p-5 sm:p-6">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="text-[19px] font-bold">Points per hour, by role</h3>
              <span className="text-[12.5px] text-muted">an hour as a server is 1.0</span>
            </div>
            <ul className="mt-4 grid gap-2 sm:grid-cols-2">
              {POINTS_ROLES.map((r) => (
                <li key={r} className="points-row">
                  <span className="min-w-0">
                    <span className="block text-[14px] font-medium">
                      {r === "manager" ? "Manager" : ROLES[r].label}
                    </span>
                    <span className="block text-[12px] text-muted">{ROLE_SIDE[r]}</span>
                  </span>
                  <span className="stepper">
                    <button
                      type="button"
                      onClick={() => step(r, -0.1)}
                      aria-label={`Fewer points for ${ROLES[r].label}`}
                    >
                      &minus;
                    </button>
                    <b className="num" aria-live="polite">
                      {policy.points[r].toFixed(1)}
                    </b>
                    <button type="button" onClick={() => step(r, 0.1)} aria-label={`More points for ${ROLES[r].label}`}>
                      +
                    </button>
                  </span>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-col gap-3 border-t border-line pt-4 sm:flex-row sm:items-center">
              <Button size="sm" disabled={!saved.policy} onClick={() => update((s) => ({ ...s, policy: null }))}>
                Back to Harbour&rsquo;s current rules
              </Button>
              <span className="text-[13px] text-muted">
                Changing the rules after a room is signed off un-signs that room. Its manager sees the new numbers
                before signing again.
              </span>
            </div>
          </Card>
        </div>

        <Card className="p-5 sm:p-6 lg:sticky lg:top-20" data-testid="impact">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-[19px] font-bold">What this does to the week</h3>
            <span className="text-[12.5px] text-muted">against today&rsquo;s rules</span>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            {(["foh", "boh"] as const).map((s) => {
              const x = side(s);
              const delta = x ? x.afterCents - x.beforeCents : 0;
              return (
                <div key={s} className="rounded-xl bg-surface-2 p-3.5">
                  <span className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                    <span
                      className="legend-swatch"
                      style={{ background: s === "foh" ? "var(--accent)" : "var(--flow-boh)" }}
                    />
                    To the {s === "foh" ? "floor" : "kitchen"}
                  </span>
                  <Money cents={x ? Math.round(x.afterCents) : null} className="mt-1 block text-[22px] font-semibold" />
                  <span
                    className={`num text-[12.5px] ${delta > 0.5 ? "text-ok" : delta < -0.5 ? "text-warn" : "text-muted"}`}
                  >
                    {changed ? formatSigned(delta) : "no change"}
                  </span>
                </div>
              );
            })}
          </div>
          {changed ? (
            <>
              <table className="stack-sm mt-4 w-full text-[13.5px]" data-testid="movers">
                <thead>
                  <tr className="text-left text-[11.5px] uppercase tracking-[0.06em] text-muted">
                    <th className="py-2 font-semibold">Person</th>
                    <th className="py-2 text-right font-semibold">Today</th>
                    <th className="py-2 text-right font-semibold">Under these rules</th>
                  </tr>
                </thead>
                <tbody>
                  {top.map((m) => (
                    <tr key={m.key} className="border-t border-line">
                      <td className="py-2.5">
                        <span className="font-medium">{m.name}</span>
                        <span className="block text-[12px] text-muted">
                          {m.roles.join(", ")}, {m.site}
                        </span>
                      </td>
                      <td data-label="Today" className="num py-2.5 text-right text-muted">
                        {formatCents(m.beforeCents)}
                      </td>
                      <td data-label="Under these rules" className="num py-2.5 text-right">
                        <b className="font-semibold">{formatCents(m.afterCents)}</b>
                        <span className={`block text-[12px] ${m.deltaCents > 0 ? "text-ok" : "text-warn"}`}>
                          {formatSigned(m.deltaCents)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {movers.length > top.length ? (
                <p className="mt-2 text-[13px] text-muted">
                  and {movers.length - top.length} more people move by smaller amounts.
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-4 text-[13.5px] leading-[1.6] text-muted">
              These are Harbour &amp; Co&rsquo;s current rules. Move anything on the left and every person whose share
              changes appears here, with the amount.
            </p>
          )}
          {w.totals.heldCents ? (
            <p className="mt-4 flex gap-2 border-t border-line pt-4 text-[13.5px] text-muted">
              <span className="mt-[6px]">
                <Dot tone="warn" />
              </span>
              <span>
                <span className="num text-warn">{formatCents(w.totals.heldCents)}</span> more is held until the things
                on the{" "}
                <a className="font-medium text-accent-text hover:underline" href={hrefFor("exceptions")}>
                  Exceptions
                </a>{" "}
                tab are decided, so it is in neither column yet.
              </span>
            </p>
          ) : null}
          <p className="mt-4 border-t border-line pt-4 text-[13.5px] text-muted">
            The total never changes: every dollar of tips is paid to someone, or held where you can see it. Rules only
            move it between people.
          </p>
          {w.notes.length ? <p className="mt-3 text-[13px] text-warn">{w.notes.join(" ")}</p> : null}
        </Card>
      </div>
      <LawNote />
    </div>
  );
}
