/**
 * The week at a glance: what came in, where it went, room by room, and the next thing
 * a person has to do.
 */
import { useMemo } from "react";
import { poolFlow } from "../core/flow.js";
import { formatCents, formatWhole } from "../core/money.js";
import { fmtHours } from "../core/time.js";
import { ButtonLink } from "../ui/Button";
import { Card, Stat } from "../ui/Card";
import { Chip, Dot } from "../ui/Chip";
import { ArrowRight } from "../ui/icons";
import { Count, Money } from "../ui/Money";
import { delay, vars } from "../ui/motion";
import { LawNote } from "./Law";
import { PoolFlow } from "./PoolFlow";
import { hrefFor } from "./route";
import type { TabProps } from "./Tool";

export function WeekTab({ w, go }: TabProps) {
  const t = w.totals;
  const flow = useMemo(() => poolFlow(w), [w]);
  const signed = w.sites.filter((s) => s.approval?.current).length;
  const next = t.openExceptions
    ? {
        href: hrefFor("exceptions"),
        label: `Decide the ${t.openExceptions} thing${t.openExceptions === 1 ? "" : "s"} waiting`,
        why: "Until then those pools are held, not guessed at.",
      }
    : signed < w.sites.length
      ? {
          href: hrefFor("distribution"),
          label: "See who gets what, and sign off",
          why: "Each room is signed off by its own manager.",
        }
      : {
          href: hrefFor("payroll"),
          label: "Get the payroll file",
          why: "Every room is signed off on the current numbers.",
        };

  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="fade-up p-4" style={delay(0)}>
          <Stat label="Tips this week" value={<Money cents={t.tipsCents} count />} note="card and declared cash" />
        </Card>
        <Card className="fade-up p-4" style={delay(40)}>
          <Stat label="Split" value={<Money cents={t.distributedCents} count />} note={`to ${t.people} people`} />
        </Card>
        <Card className="fade-up p-4" style={delay(80)}>
          <Stat
            label="Held"
            value={<Money cents={t.heldCents} count className={t.heldCents ? "text-warn" : ""} />}
            note={t.heldCents ? "until a person decides" : "nothing waiting"}
          />
        </Card>
        <Card className="fade-up p-4" style={delay(120)}>
          <Stat
            label="Check"
            value={
              <span className={t.distributedCents + t.heldCents === t.tipsCents ? "text-accent-text" : "text-crit"}>
                {t.distributedCents + t.heldCents === t.tipsCents ? "Adds up" : "Does not add up"}
              </span>
            }
            note="split + held = tips, to the cent"
          />
        </Card>
      </div>

      <Card className="fade-up p-4 sm:p-6" style={delay(160)}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[19px] font-bold">Where the week&rsquo;s tips went</h3>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-muted">
            <span className="inline-flex items-center gap-1.5">
              <span className="legend-swatch bg-accent" /> Floor
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="legend-swatch" style={{ background: "var(--flow-boh)" }} /> Kitchen
            </span>
            {t.heldCents ? (
              <span className="inline-flex items-center gap-1.5">
                <span className="legend-swatch legend-held" /> Held
              </span>
            ) : null}
          </div>
        </div>
        <p className="mt-1 text-[13.5px] text-muted">
          From each room&rsquo;s till, into the floor&rsquo;s and the kitchen&rsquo;s parts of every pool, out to the
          people who worked them. Hover a bar to follow its money.
        </p>
        <div className="mt-5">
          <PoolFlow flow={flow} />
        </div>
      </Card>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" data-testid="rooms">
        {w.sites.map((s, i) => {
          const split = s.tipsCents ? s.distributedCents / s.tipsCents : 0;
          const held = s.tipsCents ? s.heldCents / s.tipsCents : 0;
          const state = s.approval?.current
            ? { tone: "ok" as const, text: `Signed off by ${s.approver.split(" ")[0]}` }
            : s.approval
              ? { tone: "warn" as const, text: "Sign-off lapsed" }
              : s.openExceptions
                ? { tone: "warn" as const, text: `${s.openExceptions} to decide` }
                : { tone: "neutral" as const, text: `Ready for ${s.approver.split(" ")[0]}` };
          const href = hrefFor("distribution", { site: s.site });
          return (
            <a
              key={s.site}
              href={href}
              onClick={(e) => {
                e.preventDefault();
                go(href);
              }}
              className="card room-card fade-up flex flex-col p-4"
              style={delay(200 + i * 40)}
            >
              <span className="flex items-start justify-between gap-2">
                <span className="text-[15.5px] font-semibold">{s.name}</span>
                <ArrowRight size={16} className="room-arrow mt-0.5 text-muted" />
              </span>
              <span className="text-[12.5px] text-muted">
                <Count value={s.people.length} /> people &middot; {fmtHours(s.minutes)} in the pool
              </span>
              <span className="num mt-3 text-[24px] font-semibold tracking-[-0.02em]">{formatCents(s.tipsCents)}</span>
              <span className="num text-[12px] text-muted">
                card {formatWhole(s.cardCents)} &middot; cash {formatWhole(s.cashCents)}
              </span>
              <span className="room-bar mt-3" aria-hidden="true">
                <span className="room-bar-split" style={vars({ "--w": split })} />
                <span className="room-bar-held" style={vars({ "--w": held })} />
              </span>
              <span className="mt-2 text-[12.5px] text-muted">
                <span className="num">{formatCents(s.distributedCents)}</span> split
                {s.heldCents ? (
                  <>
                    {" "}
                    &middot; <span className="num text-warn">{formatCents(s.heldCents)}</span> held
                  </>
                ) : null}
              </span>
              <span className="mt-3 inline-flex items-center gap-2 text-[13px] font-medium">
                <Dot tone={state.tone} /> {state.text}
              </span>
            </a>
          );
        })}
      </div>

      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-[15px] font-semibold">{next.label}</p>
          <p className="text-[13.5px] text-muted">{next.why}</p>
        </div>
        <ButtonLink
          href={next.href}
          variant="primary"
          onClick={(e) => {
            e.preventDefault();
            go(next.href);
          }}
        >
          {t.openExceptions ? "Decide" : signed < w.sites.length ? "Sign off" : "Payroll"} <ArrowRight size={16} />
        </ButtonLink>
      </Card>

      <p className="text-[13px] leading-[1.6] text-muted">
        <b className="font-semibold text-fg">About these numbers.</b> One invented week at the same fictional group as
        the other Tasti demos: four rooms, {t.people} people in the pools, the opening hours from its venue page. Tips
        come from the till in half-day blocks, card and cash; hours come from the time clock. Nothing is stored on the
        server: your decisions live in this browser, and the week is rebuilt from them on every change.{" "}
        <Chip tone="neutral">{w.policy.period === "shift" ? "Pooled by shift" : `Pooled by ${w.policy.period}`}</Chip>
      </p>
      <LawNote />
    </div>
  );
}
