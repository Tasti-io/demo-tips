/**
 * The page a member of staff opens on their phone: their week, their money, and exactly
 * how it was worked out, in words a person reads in a minute. No spreadsheet to ask
 * for, no number to take on trust.
 */
import { formatCents } from "../core/money.js";
import { fmtHours, shortDate } from "../core/time.js";
import { Dot } from "../ui/Chip";
import { Money } from "../ui/Money";
import { Skeleton } from "../ui/Skeleton";
import { fetchStatement } from "./api";
import { LawNote } from "./Law";
import { hrefFor } from "./route";
import type { TabProps } from "./Tool";
import { useRemote } from "./use-remote";

const PERIOD_WORDS = { shift: "by shift (morning and evening separately)", day: "by day", week: "over the whole week" };

export function MeTab({ saved, route, go }: TabProps) {
  const who = route.params.get("id") ?? "E102";
  const remote = useRemote(`${who}|${JSON.stringify(saved)}`, (signal) => fetchStatement(saved, who, signal), 60);
  const s = remote.data;
  const people = [...(s?.people ?? [])].sort((a, b) => a.name.localeCompare(b.name));
  const lines = s ? s.rooms.flatMap((r) => r.row.lines.map((l) => ({ ...l, room: r.name }))) : [];

  return (
    <div className="flex flex-col items-center gap-5" data-testid="me">
      <div className="flex w-full max-w-[420px] flex-col gap-1.5">
        <label htmlFor="who" className="text-[12.5px] font-semibold uppercase tracking-[0.08em] text-muted">
          Viewing as
        </label>
        <select
          id="who"
          className="field w-full"
          value={who}
          onChange={(e) => go(hrefFor("me", { id: e.target.value }), { replace: true })}
          disabled={!s}
        >
          {people.length ? (
            people.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}, {p.role}
              </option>
            ))
          ) : (
            <option value={who}>Loading</option>
          )}
        </select>
      </div>

      <section className="phone" aria-label="The statement as it looks on a phone">
        <div className="phone-notch" aria-hidden="true" />
        <div className="phone-screen">
          {remote.error ? (
            <p className="p-6 text-[14px] text-crit" role="alert">
              {remote.error}
            </p>
          ) : !s ? (
            <div className="p-6" aria-hidden="true">
              <Skeleton className="h-3 w-32" />
              <Skeleton className="mt-4 h-6 w-40" />
              <Skeleton className="mt-6 h-10 w-36" />
              <Skeleton className="mt-6 h-16 w-full" />
              <Skeleton className="mt-3 h-16 w-full" />
            </div>
          ) : (
            <div className="statement" data-testid="statement">
              <div className="statement-top">
                <p className="text-[11.5px] font-semibold uppercase tracking-[0.08em] text-muted">
                  Week of {shortDate(s.week.from)} to {shortDate(s.week.to)}
                </p>
                <p className="mt-3 font-[family-name:var(--font-display)] text-[24px] font-bold tracking-[-0.03em]">
                  {s.name}
                </p>
                <p className="text-[13px] text-muted">
                  {s.role}, {s.home}
                </p>
                <Money cents={s.totalCents} count className="mt-4 block text-[40px] font-semibold tracking-[-0.03em]" />
                <p className="text-[13px] text-muted">
                  {s.minutes
                    ? `${fmtHours(s.minutes)} in the pool, ${formatCents(s.perHourCents)} an hour on top of your wage`
                    : "no pooled hours this week"}
                </p>
                <p
                  className="mt-3 inline-flex items-center gap-2 text-[12.5px] font-medium"
                  data-testid="statement-status"
                >
                  <Dot tone={s.approved && s.rooms.length ? "ok" : "warn"} />
                  {s.rooms.length
                    ? s.approved
                      ? "Signed off by your manager. This is what payroll pays."
                      : "Not final yet: your manager has not signed off this week."
                    : "Nothing from the pool this week."}
                </p>
              </div>

              <ul className="statement-lines">
                {lines.length ? (
                  lines.map((l) => (
                    <li key={`${l.room}:${l.pool}:${l.side}`}>
                      <div className="flex items-baseline justify-between gap-3">
                        <b className="text-[14px] font-semibold">
                          {l.pool}
                          {s.rooms.length > 1 ? <span className="font-normal text-muted">, {l.room}</span> : null}
                        </b>
                        <span className="num text-[14px] font-semibold">{formatCents(l.exactCents)}</span>
                      </div>
                      <p className="mt-1 text-[12.5px] leading-[1.55] text-muted">
                        {(l.minutes / 60).toFixed(2)} h on the {l.side === "foh" ? "floor" : "kitchen"} side at{" "}
                        {l.pointsPerHour.toFixed(1)} points an hour. The {l.side === "foh" ? "floor's" : "kitchen's"}{" "}
                        part of {formatCents(l.poolCents)} was {formatCents(l.sideCents)}; you had {l.weight.toFixed(2)}{" "}
                        of its {l.sideWeight.toFixed(2)} weighted hours.
                        {l.note ? ` ${l.note.charAt(0).toUpperCase()}${l.note.slice(1)}.` : ""}
                      </p>
                    </li>
                  ))
                ) : (
                  <li>
                    <p className="text-[13.5px] text-muted">
                      {s.excluded.length
                        ? `${s.excluded.map((e) => `${e.site}: ${e.reason}`).join("; ")}.`
                        : "No shifts in a pool this week."}
                    </p>
                  </li>
                )}
              </ul>

              <div className="statement-foot">
                How the pool works this week: tips are pooled {PERIOD_WORDS[s.policy.period]}; the kitchen gets{" "}
                {s.policy.kitchenPct}% of each pool, and each side splits its part by hours times points for your role.
                Rounding to the cent never moves anyone by a cent or more. Nothing is deducted from tips: not card fees,
                not breakage, not anything.
                {s.held.length ? (
                  <span className="mt-2 block text-warn">
                    Some of your room&rsquo;s tips are held until a manager decides something, so this may go up.
                  </span>
                ) : null}
              </div>
            </div>
          )}
        </div>
      </section>
      <p className="max-w-[460px] text-center text-[13px] text-muted">
        Harbour &amp; Co and everyone in it are fictional. Pick anyone above to see their week; a real account sends
        each person a link to their own, and only theirs.
      </p>
      <LawNote />
    </div>
  );
}
