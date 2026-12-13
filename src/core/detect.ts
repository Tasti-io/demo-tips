/**
 * Step 1: find everything a person has to decide before any money moves.
 *
 * Found from the data, not read from a list of planted answers: an open punch, one
 * person on the clock in two rooms at once, card tips that settled outside any shift,
 * a director on the clock, a close with no cash declared. Each comes back with what
 * happened in plain words, the answers a person can give, and the one most people
 * would give, when there is a safe one.
 */
import { LEGAL_NAME, person, ROLES, SITES, type SiteId } from "../harbour/index.js";
import { openOn } from "./fixtures.js";
import { formatCents } from "./money.js";
import { dayName, fmtTime, overlap } from "./time.js";
import type { Punch, Resolution, Resolutions, TipException, WeekData } from "./types.js";

export const siteName = (id: SiteId): string => SITES.find((s) => s.id === id)?.name ?? id;
const nameOf = (id: string): string => person(id)?.name ?? id;
const firstName = (id: string): string => nameOf(id).split(" ")[0] ?? id;

export function detect(data: WeekData): TipException[] {
  const out: TipException[] = [];
  const { punches, tips, batches, week } = data;

  for (const p of punches) {
    if (p.out != null) continue;
    out.push({
      kind: "open-punch",
      id: `open:${p.id}`,
      site: p.site,
      sites: [p.site],
      date: p.date,
      personId: p.personId,
      title: `${nameOf(p.personId)} never clocked out`,
      detail: `${dayName(p.date)} at ${siteName(p.site)}: in at ${fmtTime(p.in)}, no out. The rota had ${firstName(p.personId)} finishing at ${fmtTime(p.scheduledEnd)}.`,
      options: [
        { value: "scheduled", label: `Use the rota: out at ${fmtTime(p.scheduledEnd)}` },
        { value: "time", label: "Enter the real time", input: "time" },
      ],
      suggested: "scheduled",
      punch: p.id,
      inAt: p.in,
    });
  }

  for (let i = 0; i < punches.length; i += 1) {
    for (let j = i + 1; j < punches.length; j += 1) {
      const a = punches[i];
      const b = punches[j];
      if (!a || !b || a.personId !== b.personId || a.date !== b.date || a.out == null || b.out == null) continue;
      const o = overlap(a.in, a.out, b.in, b.out);
      if (!o) continue;
      const [first, second] = (a.in <= b.in ? [a, b] : [b, a]) as [Punch & { out: number }, Punch & { out: number }];
      out.push({
        kind: "overlap",
        id: `overlap:${first.id}:${second.id}`,
        site: second.site,
        sites: [...new Set([first.site, second.site])],
        date: a.date,
        personId: a.personId,
        title: `${nameOf(a.personId)} was on the clock in two rooms at once`,
        detail: `${dayName(a.date)}: ${siteName(first.site)} ${fmtTime(first.in)} to ${fmtTime(first.out)}, and ${siteName(second.site)} from ${fmtTime(second.in)}. That is ${o} minutes counted twice, so two pools would each pay for them.`,
        options: [
          { value: "first-ends", label: `${siteName(first.site)} ended at ${fmtTime(second.in)}` },
          { value: "second-starts", label: `${siteName(second.site)} started at ${fmtTime(first.out)}` },
        ],
        suggested: "first-ends",
        first: first.id,
        second: second.id,
      });
    }
  }

  for (const b of batches) {
    const index = week.days.indexOf(b.date);
    const [open, close] = openOn(index);
    if (b.at >= open && b.at < close) continue;
    const prev = index > 0 ? week.days[index - 1] : undefined;
    out.push({
      kind: "stray-batch",
      id: `batch:${b.id}`,
      site: b.site,
      sites: [b.site],
      date: b.date,
      title: `${formatCents(b.cardCents)} in card tips arrived outside any shift`,
      detail: `Terminal ${b.terminal} at ${siteName(b.site)} settled a batch at ${fmtTime(b.at)} on ${dayName(b.date)}, before the room opened and before anyone clocked in. A batch that settles late belongs to the shift that took the payments.`,
      options: [
        ...(prev ? [{ value: "prev-pm", label: `It is ${dayName(prev)} afternoon's, settled late` }] : []),
        { value: "same-am", label: `It belongs to ${dayName(b.date)} morning` },
      ],
      suggested: prev ? "prev-pm" : "same-am",
      batch: b.id,
    });
  }

  for (const p of punches) {
    if (person(p.personId)?.kind !== "director") continue;
    out.push({
      kind: "director",
      id: `director:${p.id}`,
      site: p.site,
      sites: [p.site],
      date: p.date,
      personId: p.personId,
      title: `${nameOf(p.personId)}, a director of the company, worked a ${ROLES[p.role].label.toLowerCase()} shift`,
      detail: `${dayName(p.date)} at ${siteName(p.site)}, ${fmtTime(p.in)} to ${fmtTime(p.out ?? p.scheduledEnd)}. ${LEGAL_NAME} is a corporation, so under the Employment Standards Act a director may share in the pool only if he regularly performs, to a substantial degree, the same work as the staff who share in it. One shift does not answer that; his usual week does.`,
      options: [
        { value: "exclude", label: "Leave him out of the pool" },
        { value: "include", label: "He regularly does this work to a substantial degree; include him" },
      ],
      suggested: "exclude",
      punch: p.id,
      law: "s.30.4",
    });
  }

  for (const t of tips) {
    if (t.cashCents != null) continue;
    out.push({
      kind: "no-cash",
      id: `cash:${t.id}`,
      site: t.site,
      sites: [t.site],
      date: t.date,
      title: "Nobody declared the cash tips at close",
      detail: `${siteName(t.site)}, ${dayName(t.date)} ${t.block === "AM" ? "morning" : "afternoon and evening"}: the POS has ${formatCents(t.cardCents)} in card tips; the cash line is blank, not zero. Blank is not a number, so this pool waits.`,
      options: [
        { value: "zero", label: "There was no cash: $0" },
        { value: "amount", label: "Enter what was in the jar", input: "money" },
      ],
      suggested: null,
      tip: t.id,
    });
  }

  return out;
}

/** The most cash a closer can declare for one half day through the page. */
export const MAX_DECLARED_CENTS = 200_000;

export type ResolutionCheck = { resolutions: Record<string, Resolution>; error?: undefined } | { error: string };

/**
 * Check decisions from the page against the exceptions that exist. A decision about
 * something that is not there any more is dropped; an answer that is not one of the
 * offered ones, or a figure out of range, is refused.
 */
export function checkResolutions(raw: unknown, exceptions: readonly TipException[]): ResolutionCheck {
  const out: Record<string, Resolution> = {};
  if (raw == null) return { resolutions: out };
  if (typeof raw !== "object" || Array.isArray(raw)) return { error: "decisions must be an object" };
  for (const [id, v] of Object.entries(raw as Record<string, unknown>)) {
    const ex = exceptions.find((e) => e.id === id);
    if (!ex) continue;
    const given = (v ?? {}) as { value?: unknown; minutes?: unknown; cents?: unknown };
    const opt = ex.options.find((o) => o.value === given.value);
    if (!opt) return { error: `unknown choice for ${id}` };
    if (opt.input === "time") {
      const m = Number(given.minutes);
      if (!Number.isInteger(m) || m < 0 || m > 24 * 60) return { error: "a clock-out time on that day" };
      out[id] = { value: opt.value, minutes: m };
    } else if (opt.input === "money") {
      const c = Number(given.cents);
      if (!Number.isInteger(c) || c < 0 || c > MAX_DECLARED_CENTS) return { error: "cash between $0 and $2,000" };
      out[id] = { value: opt.value, cents: c };
    } else {
      out[id] = { value: opt.value };
    }
  }
  return { resolutions: out };
}

/** Exceptions still waiting, given what has been decided. */
export const openExceptions = (exceptions: readonly TipException[], resolutions: Resolutions): TipException[] =>
  exceptions.filter((e) => !resolutions[e.id]);
