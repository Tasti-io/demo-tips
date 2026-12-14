/**
 * The payroll file, which exists only when nothing is waiting and every room is signed
 * off on the numbers as they stand, because a file that can be produced early will be.
 * The server builds it; this tab only shows it and hands it over.
 */
import { formatCents } from "../core/money.js";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { Dot } from "../ui/Chip";
import { LawChip, LawNote } from "./Law";
import { hrefFor } from "./route";
import type { TabProps } from "./Tool";

const PREVIEW_ROWS = 12;

export function PayrollTab({ w, go }: TabProps) {
  const p = w.payroll;
  const link = (href: string, label: string) => (
    <a
      className="font-medium text-accent-text hover:underline"
      href={href}
      onClick={(e) => {
        e.preventDefault();
        go(href);
      }}
    >
      {label}
    </a>
  );

  const download = () => {
    if (!p) return;
    const url = URL.createObjectURL(new Blob([p.csv], { type: "text/csv" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: p.filename });
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const rows = p ? p.csv.trim().split("\n") : [];
  const [header = [], ...body] = rows.map((r) => r.split(","));

  return (
    <div className="flex flex-col gap-4" data-testid="payroll" data-ready={p ? "true" : "false"}>
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-[19px] font-bold">{p ? "Ready" : "Not yet"}</h3>
          <span className="text-[13px] text-muted">
            {w.totals.approved} of {w.sites.length} rooms signed off
          </span>
        </div>
        <ul className="mt-4 flex flex-col divide-y divide-line text-[14px]" data-testid="gate">
          <li className="flex items-start gap-3 py-2.5">
            <span className="mt-[7px]">
              <Dot tone={w.totals.openExceptions ? "warn" : "ok"} />
            </span>
            <span>
              {w.totals.openExceptions ? (
                <>
                  {w.totals.openExceptions} thing{w.totals.openExceptions === 1 ? "" : "s"} still to decide.{" "}
                  {link(hrefFor("exceptions"), "Decide")}
                </>
              ) : (
                "Nothing waiting for a decision"
              )}
            </span>
          </li>
          {w.sites.map((s) => (
            <li key={s.site} className="flex items-start gap-3 py-2.5">
              <span className="mt-[7px]">
                <Dot tone={s.approval?.current && s.canApprove ? "ok" : s.approval ? "warn" : "neutral"} />
              </span>
              <span className="flex-1">
                {s.name}:{" "}
                {s.approval?.current ? (
                  `signed off by ${s.approver}`
                ) : s.approval ? (
                  <>sign-off lapsed after a change. {link(hrefFor("distribution", { site: s.site }), "Review")}</>
                ) : (
                  <>not signed off yet. {link(hrefFor("distribution", { site: s.site }), "Review")}</>
                )}
              </span>
              <span className="num text-muted">{formatCents(s.distributedCents)}</span>
            </li>
          ))}
          <li className="flex items-start gap-3 py-2.5">
            <span className="mt-[7px]">
              <Dot tone="ok" />
            </span>
            <span className="flex flex-wrap items-center gap-2">
              No card processing fees or costs deducted from any tip <LawChip section="s.30.3" />
            </span>
          </li>
        </ul>
      </Card>

      {p ? (
        <Card className="overflow-hidden">
          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div className="min-w-0">
              <h3 className="num break-all text-[15px] font-semibold" data-testid="filename">
                {p.filename}
              </h3>
              <p className="text-[13px] text-muted">
                <span className="num">{p.rows}</span> lines &middot;{" "}
                <span className="num">{formatCents(p.totalCents)}</span>, which is every tip taken this week
              </p>
            </div>
            <Button variant="primary" onClick={download}>
              Download the file
            </Button>
          </div>
          <div className="csv-wrap" data-testid="csv-preview">
            <table className="csv">
              <thead>
                <tr>
                  {header.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {body.slice(0, PREVIEW_ROWS).map((r) => (
                  <tr key={`${r[0]}:${r[2]}`}>
                    {r.map((c, i) => (
                      <td key={`${i}:${c}`} className={i === 4 || i === 5 ? "text-right" : ""}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {body.length > PREVIEW_ROWS ? (
              <p className="num px-5 py-3 text-[12px] text-muted">... {body.length - PREVIEW_ROWS} more lines</p>
            ) : null}
          </div>
          <p className="border-t border-line p-5 text-[13.5px] leading-[1.6] text-muted sm:px-6">
            The columns most Canadian payroll tools import. Tips go in under their own earnings code,{" "}
            <b className="num font-semibold text-fg">TIPS-NV</b>, set up as not vacationable: the Employment Standards
            Branch&rsquo;s guidance is that employees are not entitled to vacation pay on tips. Somebody working in two
            rooms gets a line for each, so each manager&rsquo;s sign-off maps to its own lines.
          </p>
          <table className="stack-sm w-full border-t border-line text-[14px]">
            <thead>
              <tr className="text-[11.5px] uppercase tracking-[0.06em] text-muted">
                <th className="px-5 py-2.5 text-left font-semibold sm:px-6">Room</th>
                <th className="px-3 py-2.5 text-right font-semibold">People</th>
                <th className="px-3 py-2.5 text-right font-semibold">Tips</th>
                <th className="px-5 py-2.5 text-left font-semibold sm:px-6">Signed off by</th>
              </tr>
            </thead>
            <tbody>
              {w.sites.map((s) => (
                <tr key={s.site} className="border-t border-line">
                  <td className="px-5 py-2.5 font-medium sm:px-6">{s.name}</td>
                  <td data-label="People" className="num px-3 py-2.5 text-right">
                    {s.people.length}
                  </td>
                  <td data-label="Tips" className="num px-3 py-2.5 text-right">
                    {formatCents(s.distributedCents)}
                  </td>
                  <td data-label="Signed off by" className="px-5 py-2.5 sm:px-6">
                    {s.approver}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      ) : (
        <Card className="p-5 text-[14px] leading-[1.6] text-muted sm:p-6">
          The file does not exist yet. It appears here, ready to download, once every exception is decided and each
          room&rsquo;s manager has signed off on the numbers as they stand. Start on the{" "}
          {link(
            hrefFor(w.totals.openExceptions ? "exceptions" : "distribution"),
            w.totals.openExceptions ? "Exceptions" : "Distribution",
          )}{" "}
          tab.
        </Card>
      )}

      <Card className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-[14px] text-muted">
          Everyone gets a link to their own week, with the working, so the number on the payslip is never a mystery.
        </span>
        <Button onClick={() => go(hrefFor("me"))}>See it as a member of staff would</Button>
      </Card>
      <LawNote />
    </div>
  );
}
