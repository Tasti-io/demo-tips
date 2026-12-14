/**
 * "How it works": the order of things as a numbered pipeline, the one rule, what is
 * built in, and the plain-words account of what is real on this page and what is not.
 */
import { Card } from "../ui/Card";
import { Dot } from "../ui/Chip";
import { delay } from "../ui/motion";
import { LawLink } from "./Law";

const SOURCE = "https://github.com/Tasti-io/demo-tips/blob/main/";

const STEPS = [
  {
    title: "Detect",
    who: "code",
    text: "Find what a person must decide: an open punch, two rooms at once, a stray card batch, a director, blank cash.",
    file: "src/core/detect.ts",
  },
  {
    title: "Decide",
    who: "person",
    text: "A manager answers each one. Until then its whole pool is held, visibly, never guessed at.",
    file: "src/core/resolve.ts",
  },
  {
    title: "Split",
    who: "code",
    text: "Each pool to the floor and the kitchen by the policy, then by hours times points for the role.",
    file: "src/core/distribute.ts",
  },
  {
    title: "Round",
    who: "code",
    text: "Largest remainder: whole cents that add up to the room exactly, nobody moved by a cent.",
    file: "src/core/allocate.ts",
  },
  {
    title: "Sign off",
    who: "person",
    text: "Each room's manager signs a fingerprint of the numbers. Change anything and it lapses.",
    file: "src/core/week.ts",
  },
  {
    title: "Explain",
    who: "code",
    text: "A payroll file, only when every room is signed, and a statement for every person.",
    file: "src/core/week.ts",
  },
] as const;

const BUILT_IN = [
  ["No deductions from tips.", "Card processing fees included. The switch is locked off and the server refuses it."],
  ["Directors are a decision, not a setting.", "Out by default, in only when a person records why."],
  [
    "Nothing is stored on the server.",
    "The page sends its decisions with every request; the week is rebuilt from them.",
  ],
  ["Everything sent is checked.", "zod for the shape, the core for the rules, a 64 KB cap on the body."],
  ["No payroll file before every sign-off.", "And a sign-off is only as good as the numbers it was made on."],
] as const;

export function HowItWorks() {
  return (
    <section id="how" className="mx-auto max-w-[1180px] scroll-mt-20 px-5 pt-28" aria-labelledby="how-title">
      <p className="kicker">How it works</p>
      <h2 id="how-title" className="display mt-4 max-w-[19ch] text-[clamp(32px,4.6vw,54px)]">
        A person decides the policy. Code does the arithmetic.
      </h2>
      <p className="lead mt-5 max-w-[62ch] text-[17px] leading-[1.6]">
        Every pay period, a manager at each room pulls card tips out of the till, adds the cash someone declared, takes
        hours from the time clock, and splits it all in a spreadsheet by rules that live in their head. It takes a
        couple of hours per room. Then a server asks why their tips were lower this week, and the honest answer is that
        nobody can show them.
      </p>

      <ol className="pipeline mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
        {STEPS.map((s, i) => (
          <li key={s.title} className="pipe-step card fade-up flex flex-col p-5" style={delay(i * 60)}>
            <span className="flex items-center justify-between">
              <span
                className={`num grid size-[38px] place-items-center rounded-full text-[14px] font-semibold ${
                  s.who === "person" ? "bg-fg text-bg" : "bg-accent-soft text-accent-text"
                }`}
              >
                {i + 1}
              </span>
              <span className="text-[11px] font-semibold uppercase tracking-[0.1em] text-muted">{s.who}</span>
            </span>
            <h3 className="mt-4 text-[19px] font-bold">{s.title}</h3>
            <p className="mt-1.5 text-[13.5px] leading-[1.55] text-muted">{s.text}</p>
            <a
              href={`${SOURCE}${s.file}`}
              className="num mt-auto pt-4 text-[11px] break-all text-accent-text hover:underline"
            >
              {s.file}
            </a>
          </li>
        ))}
      </ol>

      <div className="mt-6 grid gap-4 lg:grid-cols-[1fr_1.2fr]">
        <Card className="p-7">
          <p className="kicker">The one rule</p>
          <p className="display mt-4 text-[clamp(28px,3.4vw,40px)]">
            A person decides. <span className="text-accent-text">Code calculates, to the cent, and explains.</span>
          </p>
          <p className="mt-4 text-[14.5px] leading-[1.6] text-muted">
            Who shares and in what proportion is a choice, so it is a policy a person sets and can change. Anything the
            clock and the till leave open is a decision a person makes, on the record. Everything after that is
            arithmetic: the same inputs give the same pay to the cent every time, and every cent can be traced back to
            an hour on the clock and a line in the policy. No model is involved anywhere. Pay is the last place to put
            anything that cannot explain itself.
          </p>
        </Card>
        <Card className="p-7">
          <p className="kicker">Built in, not offered</p>
          <ul className="mt-4 space-y-3">
            {BUILT_IN.map(([title, text]) => (
              <li key={title} className="flex gap-3 text-[14.5px] leading-[1.55]">
                <span className="mt-[7px]">
                  <Dot tone="accent" />
                </span>
                <span className="text-muted">
                  <b className="font-semibold text-fg">{title}</b> {text}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <div className="mt-16 grid gap-x-12 gap-y-10 md:grid-cols-2">
        <article>
          <h3 className="text-[22px] font-bold">Two rules that are not settings</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            British Columbia&rsquo;s Employment Standards Act leaves most of a tip policy to the employer: who shares,
            and in what proportion. Two things it does not.{" "}
            <b className="font-semibold text-fg">Nothing may be deducted from tips</b>, which the Branch reads as
            including card processing fees and costs like breakage (
            <LawLink section="s.30.3" />
            ). And{" "}
            <b className="font-semibold text-fg">
              a director or shareholder of a corporate employer shares in a pool only if they regularly perform, to a
              substantial degree, the same work
            </b>{" "}
            as those who share in it (
            <LawLink section="s.30.4" />
            ). Harbour &amp; Co is a corporation, and its owner, a director, works a Saturday bar shift on purpose: one
            shift does not settle that, so it is a recorded decision about a person, defaulting to out.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">Why every cent is explainable</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            Each person&rsquo;s share is kept as a list of lines, one per pool: the tips in it, the side&rsquo;s part,
            their hours, their points, everyone else&rsquo;s weighted hours. The total is the sum of the lines, and the
            payroll file is the total in whole cents. So the statement a dishwasher opens on their phone, the table a
            manager signs, and the line payroll imports are the same number, worked the same way, and a test proves it
            for every person every time.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">What is real here, and what is not</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            Harbour &amp; Co is fictional: the same four rooms, menu and opening hours as the other Tasti demos, with
            invented people and an invented week whose dates slide so it is always last week. The rules, the holds, the
            rounding, the fingerprinted sign-off and the file are the real thing. On a real account the hours come from
            the time clock, the tips from the POS, and the file goes to whichever payroll provider runs the pay run.
          </p>
        </article>
        <article>
          <h3 className="text-[22px] font-bold">Where to start</h3>
          <p className="mt-3 text-[15px] leading-[1.65] text-muted">
            With one question: if a server asked how this week&rsquo;s tips were worked out, could anyone show them in
            under a minute? If not, write to{" "}
            <a className="font-medium text-accent-text hover:underline" href="mailto:yuriy@tasti.io?subject=Tips">
              yuriy@tasti.io
            </a>
            . Tips is a module of{" "}
            <a className="font-medium text-accent-text hover:underline" href="https://desk.tasti.io">
              Tasti Desk
            </a>
            . Built in Vancouver by Yuriy Romanyuk, who ran restaurant operations before building software for them.
          </p>
        </article>
      </div>
    </section>
  );
}
