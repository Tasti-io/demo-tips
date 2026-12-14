/**
 * The working tool: the week's header, where it stands in five steps, and six tabs,
 * each with its own address. The page holds the visitor's decisions; the server
 * rebuilds the week from them on every change and keeps nothing.
 */
import { useEffect, useRef } from "react";
import { formatCents, formatWhole } from "../core/money.js";
import { shortDate } from "../core/time.js";
import { Button } from "../ui/Button";
import { Chip, Dot, type Tone } from "../ui/Chip";
import { Skeleton } from "../ui/Skeleton";
import { fetchWeek, type WeekResponse } from "./api";
import { DistributionTab } from "./DistributionTab";
import { ExceptionsTab } from "./ExceptionsTab";
import { MeTab } from "./MeTab";
import { PayrollTab } from "./PayrollTab";
import { PolicyTab } from "./PolicyTab";
import { hrefFor, type Route, TAB_LABEL, TABS, type Tab, useRoute } from "./route";
import { type Saved, useSaved } from "./state";
import { useRemote } from "./use-remote";
import { WeekTab } from "./WeekTab";

export interface TabProps {
  w: WeekResponse;
  saved: Saved;
  update: (fn: (s: Saved) => Saved) => void;
  go: (href: string, opts?: { replace?: boolean }) => void;
  route: Route;
  loading: boolean;
}

export function Tool() {
  const { saved, update, reset } = useSaved();
  const { route, go } = useRoute();
  const compare = route.tab === "policy";
  const remote = useRemote(`${JSON.stringify(saved)}|${compare}`, (signal) => fetchWeek(saved, { compare }, signal));
  const w = remote.data;

  // Arriving on /payroll or /me from a link: bring the tool into view.
  const arrived = useRef(false);
  useEffect(() => {
    if (arrived.current) return;
    arrived.current = true;
    if (window.location.pathname === "/how") document.getElementById("how")?.scrollIntoView();
    else if (route.tab !== "week") document.getElementById("tool")?.scrollIntoView();
  }, [route.tab]);

  return (
    <div data-testid="tool" data-tab={route.tab} aria-busy={remote.loading}>
      <header className="flex flex-col gap-3 border-b border-line pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">Pay week</p>
          {w ? (
            <h2 className="mt-1 text-[clamp(22px,2.6vw,28px)] font-bold" data-testid="week-range">
              {shortDate(w.week.from)} to {shortDate(w.week.to)}
            </h2>
          ) : (
            <Skeleton className="mt-2 h-7 w-56" />
          )}
          <p className="mt-1 text-[13.5px] text-muted">
            {w?.legalName ?? "Harbour & Co Hospitality Ltd."} &middot; four rooms &middot;{" "}
            <Chip tone="accent">Sample data</Chip>
          </p>
        </div>
        <Button
          size="sm"
          variant="ghost"
          className="-ml-3 self-start sm:ml-0 sm:self-center"
          onClick={() => {
            if (window.confirm("Forget every decision, the policy and the sign-offs, and start the week again?"))
              reset();
          }}
        >
          Reset the demo
        </Button>
      </header>

      {w ? <Steps w={w} go={go} /> : <StepsSkeleton />}

      <nav aria-label="Tips tool" className="tabs mt-5">
        {TABS.map((t) => {
          const count = t === "exceptions" ? (w?.totals.openExceptions ?? 0) : 0;
          return (
            <a
              key={t}
              href={hrefFor(t)}
              aria-current={route.tab === t ? "page" : undefined}
              onClick={(e) => {
                if (e.metaKey || e.ctrlKey || e.shiftKey) return;
                e.preventDefault();
                go(hrefFor(t));
              }}
              className="tab"
            >
              {TAB_LABEL[t]}
              {count ? (
                <>
                  <span className="num tab-badge" aria-hidden="true">
                    {count}
                  </span>
                  <span className="sr-only">, {count} waiting</span>
                </>
              ) : null}
            </a>
          );
        })}
      </nav>

      {remote.error && (
        <div role="alert" className="mt-5 rounded-xl bg-surface-2 px-4 py-3 text-[14px]">
          <span className="font-semibold text-crit">That did not go through.</span> {remote.error}. Change it back, or
          reset the demo.
        </div>
      )}

      <div className="mt-6 min-h-[420px]">
        {w ? (
          <Panel tab={route.tab} props={{ w, saved, update, go, route, loading: remote.loading }} />
        ) : (
          <PanelSkeleton />
        )}
      </div>
    </div>
  );
}

function Panel({ tab, props }: { tab: Tab; props: TabProps }) {
  switch (tab) {
    case "week":
      return <WeekTab {...props} />;
    case "policy":
      return <PolicyTab {...props} />;
    case "distribution":
      return <DistributionTab {...props} />;
    case "exceptions":
      return <ExceptionsTab {...props} />;
    case "me":
      return <MeTab {...props} />;
    case "payroll":
      return <PayrollTab {...props} />;
  }
}

/** Where the week stands, in the order a manager works through it. */
function Steps({ w, go }: { w: WeekResponse; go: TabProps["go"] }) {
  const t = w.totals;
  const signed = w.sites.filter((s) => s.approval?.current).length;
  const lapsed = w.sites.filter((s) => s.approval && !s.approval.current).length;
  const period = { shift: "Pooled by shift", day: "Pooled by day", week: "Pooled by week" }[w.policy.period];
  const steps: { tab: Tab; k: string; v: string; s: string; tone: Tone }[] = [
    {
      tab: "week",
      k: "Sources",
      v: `${formatWhole(t.tipsCents)} in tips`,
      s: `${w.sites.length} rooms, ${t.people} people`,
      tone: "ok",
    },
    {
      tab: "exceptions",
      k: "Decide",
      v: t.openExceptions ? `${t.openExceptions} waiting` : "Nothing waiting",
      s: t.openExceptions ? `${formatWhole(t.heldCents)} held until then` : "every pool can be split",
      tone: t.openExceptions ? "warn" : "ok",
    },
    {
      tab: "policy",
      k: "Policy",
      v: period,
      s: `kitchen ${w.policy.kitchenPct}%, managers ${w.policy.managersShare ? "in" : "out"}`,
      tone: "ok",
    },
    {
      tab: "distribution",
      k: "Sign-off",
      v: `${signed} of ${w.sites.length} rooms`,
      s: lapsed ? `${lapsed} lapsed after a change` : "each by its own manager",
      tone: signed === w.sites.length ? "ok" : lapsed ? "warn" : "neutral",
    },
    {
      tab: "payroll",
      k: "Payroll",
      v: w.payroll ? "File ready" : "Not yet",
      s: w.payroll ? `${w.payroll.rows} lines, ${formatCents(w.payroll.totalCents)}` : "after every room signs",
      tone: w.payroll ? "ok" : "neutral",
    },
  ];
  return (
    <ol className="steps mt-5" aria-label="Where the week stands" data-testid="steps">
      {steps.map((s, i) => (
        <li key={s.k}>
          <a
            href={hrefFor(s.tab)}
            onClick={(e) => {
              e.preventDefault();
              go(hrefFor(s.tab));
            }}
            className="step"
            data-tone={s.tone}
          >
            <span className="flex items-center gap-2 text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
              <Dot tone={s.tone} />
              <span className="num">{i + 1}</span> {s.k}
            </span>
            <span className="mt-1 block text-[15px] font-semibold leading-tight">{s.v}</span>
            <span className="mt-0.5 block text-[12.5px] text-muted">{s.s}</span>
          </a>
        </li>
      ))}
    </ol>
  );
}

function StepsSkeleton() {
  return (
    <div className="steps mt-5" aria-hidden="true">
      {[0, 1, 2, 3, 4].map((i) => (
        <div key={i} className="step">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="mt-2 h-4 w-28" />
          <Skeleton className="mt-1.5 h-3 w-24" />
        </div>
      ))}
    </div>
  );
}

function PanelSkeleton() {
  return (
    <div aria-hidden="true" data-testid="skeleton">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="card p-4">
            <Skeleton className="h-3 w-20" />
            <Skeleton className="mt-3 h-7 w-32" />
          </div>
        ))}
      </div>
      <div className="card mt-4 p-6">
        <Skeleton className="h-[300px] w-full" />
      </div>
    </div>
  );
}
