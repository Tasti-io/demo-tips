/**
 * Who gets what, room by room, with the working one click away, and the manager's
 * sign-off.
 *
 * The sign-off is against a fingerprint of the exact numbers on screen. Change a rule
 * or a decision afterwards and the fingerprint no longer matches, so the sign-off lapses
 * and says so, instead of quietly approving numbers nobody saw.
 */
import { Fragment, useState } from "react";
import { formatCents } from "../core/money.js";
import { fmtHours } from "../core/time.js";
import type { SiteId } from "../harbour/index.js";
import { Button } from "../ui/Button";
import { Card, Stat } from "../ui/Card";
import { Chip, Dot, type Tone } from "../ui/Chip";
import { Money } from "../ui/Money";
import { vars } from "../ui/motion";
import type { WeekResponse } from "./api";
import { LawNote } from "./Law";
import { hrefFor } from "./route";
import type { TabProps } from "./Tool";

type SiteView = WeekResponse["sites"][number];
type Share = SiteView["people"][number];

const when = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime())
    ? iso
    : d.toLocaleString("en-CA", { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
};

const siteTone = (s: SiteView): Tone =>
  s.approval?.current ? "ok" : s.openExceptions || (s.approval && !s.approval.current) ? "warn" : "neutral";

export function DistributionTab({ w, route, go, update }: TabProps) {
  const wanted = route.params.get("site");
  const s = w.sites.find((x) => x.site === wanted) ?? w.sites[0];
  const [open, setOpen] = useState<Set<string>>(new Set());
  if (!s) return null;
  const maxPerHour = Math.max(1, ...s.people.map((p) => p.perHourCents));
  const adds = s.distributedCents + s.heldCents === s.tipsCents;
  const toggle = (id: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const pick = (site: SiteId) => {
    setOpen(new Set());
    go(hrefFor("distribution", { site }), { replace: true });
  };

  return (
    <div className="flex flex-col gap-4" data-testid="distribution" data-site={s.site}>
      <fieldset className="seg seg-wide min-w-0">
        <legend className="sr-only">Room</legend>
        {w.sites.map((x) => (
          <button key={x.site} type="button" aria-pressed={x.site === s.site} onClick={() => pick(x.site)}>
            <Dot tone={siteTone(x)} /> {x.name}
          </button>
        ))}
      </fieldset>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="p-4">
          <Stat
            label="Tips this week"
            value={<Money cents={s.tipsCents} />}
            note={`card ${formatCents(s.cardCents)}, cash ${formatCents(s.cashCents)}`}
          />
        </Card>
        <Card className="p-4">
          <Stat
            label="Split"
            value={<Money cents={s.distributedCents} />}
            note={`to ${s.people.length} people, ${fmtHours(s.minutes)}`}
          />
        </Card>
        <Card className="p-4">
          <Stat
            label="Held"
            value={<Money cents={s.heldCents} className={s.heldCents ? "text-warn" : ""} />}
            note={s.heldCents ? "until a person decides" : "nothing waiting"}
          />
        </Card>
        <Card className="p-4">
          <Stat
            label="Check"
            value={
              <span className={adds ? "text-accent-text" : "text-crit"}>{adds ? "Adds up" : "Does not add up"}</span>
            }
            note="split + held = tips, to the cent"
          />
        </Card>
      </div>

      {s.heldPools.length ? (
        <Card className="p-5">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-[17px] font-bold">Held, and why</h3>
            <a
              className="text-[13.5px] font-medium text-accent-text hover:underline"
              href={hrefFor("exceptions")}
              onClick={(e) => {
                e.preventDefault();
                go(hrefFor("exceptions"));
              }}
            >
              Decide
            </a>
          </div>
          <ul className="mt-3 flex flex-col divide-y divide-line">
            {s.heldPools.map((h) => (
              <li key={`${h.label}:${h.reason}`} className="flex items-start justify-between gap-3 py-2.5 text-[14px]">
                <span className="flex gap-2.5">
                  <span className="mt-[7px]">
                    <Dot tone="warn" />
                  </span>
                  <span>
                    <b className="font-semibold">{h.label}</b>
                    <span className="text-muted">: {h.reason}</span>
                  </span>
                </span>
                <span className="num shrink-0 text-warn">{formatCents(h.cents)}</span>
              </li>
            ))}
          </ul>
        </Card>
      ) : null}

      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 pt-5">
          <h3 className="text-[19px] font-bold">{s.name}</h3>
          <span className="text-[12.5px] text-muted">open anyone for the working</span>
        </div>
        <table className="stack-sm dist-table mt-3 w-full text-[14px]" data-testid="people">
          <thead>
            <tr>
              <th className="text-left">Person</th>
              <th className="text-right">In the pool</th>
              <th className="text-right">Weighted hours</th>
              <th className="text-right">Tips</th>
              <th className="text-right">Per hour</th>
            </tr>
          </thead>
          <tbody>
            {s.people.length === 0 ? (
              <tr>
                <td colSpan={5} className="text-muted">
                  Nothing split yet.
                </td>
              </tr>
            ) : null}
            {s.people.map((p) => {
              const isOpen = open.has(p.personId);
              const weight = p.lines.reduce((a, l) => a + l.weight, 0);
              return (
                <Fragment key={p.personId}>
                  <tr className="person-row" data-open={isOpen}>
                    <td>
                      <button
                        type="button"
                        className="person-toggle"
                        aria-expanded={isOpen}
                        aria-controls={`working-${p.personId}`}
                        onClick={() => toggle(p.personId)}
                      >
                        <span className="chev" aria-hidden="true" />
                        <span className="min-w-0 text-left">
                          <span className="block font-medium">
                            {p.name} {p.home !== s.site ? <Chip tone="neutral">from another room</Chip> : null}
                          </span>
                          <span className="block text-[12.5px] text-muted">{p.roles.join(", ")}</span>
                        </span>
                      </button>
                    </td>
                    <td data-label="In the pool" className="num text-right">
                      {fmtHours(p.minutes)}
                    </td>
                    <td data-label="Weighted hours" className="num text-right text-muted">
                      {weight.toFixed(2)}
                    </td>
                    <td data-label="Tips" className="num text-right font-semibold">
                      {formatCents(p.cents)}
                    </td>
                    <td data-label="Per hour" className="num text-right">
                      {formatCents(p.perHourCents)}/h
                      <span className="per-hour-bar" aria-hidden="true">
                        <span style={vars({ "--w": p.perHourCents / maxPerHour })} />
                      </span>
                    </td>
                  </tr>
                  {isOpen ? (
                    <tr className="working-row">
                      <td colSpan={5} id={`working-${p.personId}`}>
                        <Working p={p} kitchenPct={w.policy.kitchenPct} />
                      </td>
                    </tr>
                  ) : null}
                </Fragment>
              );
            })}
          </tbody>
        </table>
        {s.excluded.length ? (
          <p className="border-t border-line px-5 py-4 text-[13.5px] text-muted" data-testid="excluded">
            <b className="font-semibold text-fg">On the clock, not in the pool:</b>{" "}
            {s.excluded.map((e) => `${e.name} (${e.reason})`).join("; ")}.
          </p>
        ) : null}
      </Card>

      <SignOff s={s} update={update} go={go} />
      <LawNote />
    </div>
  );
}

/** One person's share, pool by pool, in words and numbers. */
function Working({ p, kitchenPct }: { p: Share; kitchenPct: number }) {
  return (
    <div className="working">
      <p className="text-[13.5px] leading-[1.6] text-muted">
        {p.name.split(" ")[0]}&rsquo;s share is worked out pool by pool. In each, the floor and the kitchen split the
        tips ({kitchenPct}% to the kitchen), then each side splits its part by hours on the clock times points for the
        role.
      </p>
      <table className="stack-sm mt-3 w-full text-[13px]">
        <thead>
          <tr>
            <th className="text-left">Pool</th>
            <th className="text-right">Tips</th>
            <th className="text-left">Side</th>
            <th className="text-right">Side&rsquo;s part</th>
            <th className="text-right">Hours &times; points</th>
            <th className="text-right">Of the side</th>
            <th className="text-right">Share</th>
          </tr>
        </thead>
        <tbody>
          {p.lines.map((l) => (
            <tr key={`${l.pool}:${l.side}`}>
              <td>
                {l.pool}
                {l.note ? <span className="block text-[12px] text-muted">{l.note}</span> : null}
              </td>
              <td data-label="Tips" className="num text-right">
                {formatCents(l.poolCents)}
              </td>
              <td data-label="Side">{l.side === "foh" ? "floor" : "kitchen"}</td>
              <td data-label="Side's part" className="num text-right">
                {formatCents(l.sideCents)}
              </td>
              <td data-label="Hours x points" className="num text-right">
                {(l.minutes / 60).toFixed(2)} h &times; {l.pointsPerHour.toFixed(1)} = {l.weight.toFixed(2)}
              </td>
              <td data-label="Of the side" className="num text-right">
                {l.weight.toFixed(2)} of {l.sideWeight.toFixed(2)}
              </td>
              <td data-label="Share" className="num text-right font-semibold">
                {formatCents(l.exactCents)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-3 text-[13px] text-muted">
        Exact total <span className="num">{(p.exactCents / 100).toFixed(4)}</span> dollars, paid as{" "}
        <b className="num font-semibold text-fg">{formatCents(p.cents)}</b>. Rounding to the cent never moves anyone by
        a cent or more, and the room adds up exactly.
      </p>
    </div>
  );
}

function SignOff({ s, update, go }: { s: SiteView; update: TabProps["update"]; go: TabProps["go"] }) {
  const a = s.approval;
  const first = s.approver.split(" ")[0];
  const sign = () =>
    update((st) => ({
      ...st,
      approvals: { ...st.approvals, [s.site]: { fingerprint: s.fingerprint, at: new Date().toISOString() } },
    }));
  const withdraw = () =>
    update((st) => {
      const approvals = { ...st.approvals };
      delete approvals[s.site];
      return { ...st, approvals };
    });

  return (
    <Card
      className="sign-off p-5 sm:p-6"
      data-testid="sign-off"
      data-state={a?.current ? "signed" : a ? "lapsed" : "open"}
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[19px] font-bold">Sign-off</h3>
        <span className="num text-[12px] text-muted" title="A fingerprint of who gets what in this room">
          fingerprint {s.fingerprint}
        </span>
      </div>
      {a?.current ? (
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-2.5 text-[14.5px]">
            <span className="signed-mark" aria-hidden="true">
              &#10003;
            </span>
            <span>
              Signed off by <b className="font-semibold">{s.approver}</b> at {when(a.at)}, on exactly these numbers.
            </span>
          </p>
          <Button size="sm" variant="ghost" onClick={withdraw}>
            Withdraw the sign-off
          </Button>
        </div>
      ) : (
        <div className="mt-4 flex flex-col gap-3">
          {a ? (
            <p className="flex gap-2.5 text-[14px]" role="status">
              <span className="mt-[7px]">
                <Dot tone="warn" />
              </span>
              <span>
                <b className="font-semibold">The sign-off from {when(a.at)} has lapsed.</b>{" "}
                <span className="text-muted">
                  A rule or a decision changed after it, so these are not the numbers {first} approved.
                </span>
              </span>
            </p>
          ) : null}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <Button variant="primary" disabled={!s.canApprove} onClick={sign}>
              Sign off as {s.approver}
            </Button>
            <span className="text-[13.5px] text-muted">
              {s.canApprove ? (
                <>
                  <span className="num">{formatCents(s.distributedCents)}</span> to {s.people.length} people. Payroll
                  gets exactly this.
                </>
              ) : s.openExceptions ? (
                <>
                  {s.openExceptions} thing{s.openExceptions === 1 ? "" : "s"} to decide first, on the{" "}
                  <a
                    className="font-medium text-accent-text hover:underline"
                    href={hrefFor("exceptions")}
                    onClick={(e) => {
                      e.preventDefault();
                      go(hrefFor("exceptions"));
                    }}
                  >
                    Exceptions
                  </a>{" "}
                  tab.
                </>
              ) : (
                "Some tips are still held."
              )}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
}
