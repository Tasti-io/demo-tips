/**
 * What a person has to decide before any money moves.
 *
 * Each item says what happened, why the tool will not guess, and how much is held until
 * someone decides. Deciding is one click; changing your mind is another. Nothing here
 * moves money by itself: it unblocks pools, which the other tabs split and a manager
 * signs off.
 */
import { useState } from "react";
import { siteName } from "../core/detect.js";
import { formatCents, parseDollars } from "../core/money.js";
import { fmtTime, shortDate } from "../core/time.js";
import type { Resolution } from "../core/types.js";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Dot } from "../ui/Chip";
import type { WeekResponse } from "./api";
import { LawChip, LawNote } from "./Law";
import { hrefFor } from "./route";
import type { TabProps } from "./Tool";

type Ex = WeekResponse["exceptions"][number];

const KIND_LABEL: Record<Ex["kind"], string> = {
  "open-punch": "Open punch",
  overlap: "Two rooms at once",
  "stray-batch": "Tips outside any shift",
  director: "A director on the clock",
  "no-cash": "No cash declared",
};

export function ExceptionsTab({ w, update, go }: TabProps) {
  const open = w.exceptions.filter((e) => !e.decided);
  const done = w.exceptions.filter((e) => e.decided);
  const heldFor = (id: string) =>
    w.sites
      .flatMap((s) => s.heldPools)
      .filter((h) => h.exceptionId === id)
      .reduce((a, h) => a + h.cents, 0);
  const decide = (id: string, r: Resolution | null) =>
    update((s) => {
      const resolutions = { ...s.resolutions };
      if (r) resolutions[id] = r;
      else delete resolutions[id];
      return { ...s, resolutions };
    });

  return (
    <div className="flex flex-col gap-4" data-testid="exceptions">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[21px] font-bold">
          {open.length ? `${open.length} waiting for a person` : "Nothing waiting"}
        </h3>
        <span className="text-[13.5px] text-muted">
          {open.length ? (
            <>
              <span className="num text-warn">{formatCents(w.totals.heldCents)}</span> held until then
            </>
          ) : (
            "every pool can be split"
          )}
        </span>
      </div>
      <p className="-mt-2 max-w-[70ch] text-[14px] leading-[1.6] text-muted">
        A spreadsheet guesses at these quietly, and the guess ends up in someone&rsquo;s pay. Here each one stops its
        pool until a person decides, says how much is waiting on it, and records what was decided.
      </p>

      {open.length === 0 ? (
        <Card
          className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
          data-testid="all-decided"
        >
          <p className="flex items-center gap-2.5 text-[15px]">
            <Dot tone="ok" /> Every exception this week is decided.
          </p>
          <Button variant="primary" onClick={() => go(hrefFor("distribution"))}>
            See who gets what
          </Button>
        </Card>
      ) : (
        <ol className="flex flex-col gap-3">
          {open.map((e) => (
            <li key={e.id}>
              <OpenCard e={e} held={heldFor(e.id)} onDecide={(r) => decide(e.id, r)} />
            </li>
          ))}
        </ol>
      )}

      {done.length ? (
        <section className="mt-2" aria-labelledby="decided-title">
          <div className="flex items-baseline justify-between gap-2">
            <h3 id="decided-title" className="text-[17px] font-bold">
              Decided
            </h3>
            <span className="text-[12.5px] text-muted">kept with the week</span>
          </div>
          <Card className="mt-3 flex flex-col divide-y divide-line" data-testid="decided">
            {done.map((e) => {
              const opt = e.options.find((o) => o.value === e.decided?.value);
              const extra =
                e.decided?.minutes != null
                  ? `, ${fmtTime(e.decided.minutes)}`
                  : e.decided?.cents != null
                    ? `, ${formatCents(e.decided.cents)}`
                    : "";
              return (
                <div
                  key={e.id}
                  className="flex flex-col gap-2 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex gap-2.5">
                    <span className="mt-[7px]">
                      <Dot tone="ok" />
                    </span>
                    <div>
                      <p className="text-[14.5px] font-medium">{e.title}</p>
                      <p className="text-[13px] text-muted">
                        {opt?.label ?? e.decided?.value}
                        {extra}
                      </p>
                    </div>
                  </div>
                  <Button size="sm" variant="ghost" onClick={() => decide(e.id, null)}>
                    Change
                  </Button>
                </div>
              );
            })}
          </Card>
        </section>
      ) : null}
      <LawNote />
    </div>
  );
}

function OpenCard({ e, held, onDecide }: { e: Ex; held: number; onDecide: (r: Resolution) => void }) {
  const [choice, setChoice] = useState<string | null>(e.suggested);
  const firstTime = e.kind === "open-punch" ? Math.ceil((e.inAt + 30) / 15) * 15 : 0;
  const times: number[] = [];
  for (let m = firstTime; m <= 23 * 60 + 45; m += 15) times.push(m);
  const [minutes, setMinutes] = useState<number>(times[Math.min(times.length - 1, 24)] ?? 0);
  const [cash, setCash] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const picked = e.options.find((o) => o.value === choice);

  const submit = () => {
    if (!picked) return;
    if (picked.input === "time") return onDecide({ value: picked.value, minutes });
    if (picked.input === "money") {
      const cents = parseDollars(cash);
      if (cents == null) return setProblem("Enter the cash that was declared, like 42.50, or choose $0.");
      if (cents > 200_000) return setProblem("That is more than $2,000 for one half day. Check the jar again.");
      return onDecide({ value: picked.value, cents });
    }
    onDecide({ value: picked.value });
  };

  return (
    <Card className="exception p-5" data-kind={e.kind}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px] text-muted">
        <span className="inline-flex items-center gap-2 font-semibold uppercase tracking-[0.08em]">
          <Dot tone="warn" pulse /> {KIND_LABEL[e.kind]}
        </span>
        <span>
          {e.sites.map(siteName).join(" and ")} &middot; {shortDate(e.date)}
        </span>
        {e.law ? <LawChip section={e.law} /> : null}
      </div>
      <h4 className="mt-2 text-[17px] font-semibold leading-snug">{e.title}</h4>
      <p className="mt-1.5 max-w-[72ch] text-[14px] leading-[1.6] text-muted">{e.detail}</p>
      {held ? (
        <p className="mt-2 text-[13.5px]">
          <span className="num font-semibold text-warn">{formatCents(held)}</span>{" "}
          <span className="text-muted">in tips is held until this is decided.</span>
        </p>
      ) : null}

      <fieldset className="mt-4">
        <legend className="sr-only">{e.title}: what happened?</legend>
        <div className="flex flex-col gap-2">
          {e.options.map((o) => (
            <label key={o.value} className="choice" data-on={choice === o.value}>
              <input
                type="radio"
                name={`c-${e.id}`}
                value={o.value}
                checked={choice === o.value}
                onChange={() => {
                  setChoice(o.value);
                  setProblem(null);
                }}
              />
              <span className="flex flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <span>
                  {o.label}
                  {e.suggested === o.value ? (
                    <span className="ml-1.5 text-[12.5px] text-muted">(suggested)</span>
                  ) : null}
                </span>
                {o.input === "time" && choice === o.value ? (
                  <select
                    aria-label="Clock-out time"
                    className="field num"
                    value={minutes}
                    onChange={(ev) => setMinutes(Number(ev.target.value))}
                  >
                    {times.map((m) => (
                      <option key={m} value={m}>
                        {fmtTime(m)}
                      </option>
                    ))}
                  </select>
                ) : null}
                {o.input === "money" && choice === o.value ? (
                  <span className="inline-flex items-center gap-1.5">
                    <span className="text-muted">$</span>
                    <input
                      aria-label="Cash tips declared"
                      inputMode="decimal"
                      placeholder="0.00"
                      className="field num w-28"
                      value={cash}
                      onChange={(ev) => {
                        setCash(ev.target.value);
                        setProblem(null);
                      }}
                    />
                  </span>
                ) : null}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {problem ? (
        <p className="mt-2 text-[13px] text-crit" role="alert">
          {problem}
        </p>
      ) : null}
      <div className="mt-4">
        <Button variant="primary" size="sm" disabled={!picked} onClick={submit}>
          Decide
        </Button>
      </div>
    </Card>
  );
}
