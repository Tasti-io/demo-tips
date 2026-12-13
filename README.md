# Tips

A week of tips pooled across four rooms, split to the cent by a policy a person sets, signed off room by room, exported for payroll, and explained to every person who shares in it.

[![Live demo](https://img.shields.io/badge/live-tips.tasti.io-0abab5)](https://tips.tasti.io)
[![CI](https://github.com/Tasti-io/demo-tips/actions/workflows/ci.yml/badge.svg)](https://github.com/Tasti-io/demo-tips/actions/workflows/ci.yml)
[![TypeScript strict](https://img.shields.io/badge/TypeScript-strict-3178c6)](tsconfig.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-121615)](LICENSE)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/media/hero-dark.png">
  <img alt="The tips demo: a pay week of $15,456.22 across four rooms, five exceptions waiting, and the pool drawn as a flow from each room to the floor and the kitchen to the people who worked it" src="docs/media/hero-light.png">
</picture>

## Try it

Open **[tips.tasti.io](https://tips.tasti.io)**. The week opens with five things a person has to decide and $2,780.79 held until they do.

1. **Exceptions**: decide the open punch, the double-booked barista, the 6 a.m. card batch, the director behind the bar, and the blank cash jar.
2. **Distribution**: open anyone's row for the working, then sign each room off as its manager.
3. **Payroll**: download the file, which only exists once all four rooms are signed off on the numbers as they stand.
4. **Me**: read the week the way a dishwasher would on their phone.
5. **Policy**: change a rule and see exactly who gains and who loses. Every sign-off it touches lapses.

Every tab has its own link: [/exceptions](https://tips.tasti.io/exceptions), [/distribution?site=lonsdale](https://tips.tasti.io/distribution?site=lonsdale), [/me?id=E204](https://tips.tasti.io/me?id=E204), [/policy](https://tips.tasti.io/policy), [/payroll](https://tips.tasti.io/payroll). Your decisions stay in your browser; **Reset the demo** forgets them.

## What it proves

**The job.** Every pay period a manager at each room pulls card tips out of the till, adds the cash someone declared, takes hours from the time clock, and splits it all in a spreadsheet by rules that live in their head. It takes a couple of hours per room. Then a server asks why their tips were lower this week, and nobody can show them.

**The number it surfaces.** What each person gets, to the cent, with the working one click away: each pool they were in, the floor's and the kitchen's part of it, their hours times the points for their role, and everyone else's. The rooms add up exactly to the tips taken, and a check on every tab says so.

**What it will not do.** Guess. An open punch, someone on the clock in two rooms at once, a card batch outside any shift, a director on the clock, a blank cash declaration: each holds its whole pool, visibly, until a person decides. It will not deduct card fees from tips, and it will not produce a payroll file before every room is signed off.

| Exceptions                                                                                                     | Distribution                                                                                                           | Me                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| ![Five exceptions, each with what happened, how much is held and the choices](docs/media/exceptions-light.png) | ![Lonsdale's people with one row open to show the working, and the room signed off](docs/media/distribution-light.png) | ![A server's week on a phone: the total, each pool in words, signed off](docs/media/me-light.png) |

| Policy                                                                                                      | Payroll (dark)                                                                      | Phone, 375 px                                                       |
| ----------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| ![The rules as cards, with who gains and who loses if salaried managers share](docs/media/policy-light.png) | ![The payroll gate all green and a preview of the CSV](docs/media/payroll-dark.png) | ![The week tab stacked at phone width](docs/media/mobile-light.png) |

<details>
<summary>The week in dark, and "How it works"</summary>

![The week tab in dark](docs/media/week-dark.png)

![How it works: detect, decide, split, round, sign off, explain](docs/media/how-it-works-light.png)

</details>

## Architecture

```mermaid
flowchart LR
  page["Page<br/>src/app"] -- "POST policy, decisions,<br/>sign-offs" --> fn["api/week.ts<br/>api/statement.ts"]
  fn --> zod{"zod envelope<br/>64 KB cap"}
  zod --> check{"checkPolicy<br/>checkResolutions<br/>checkApprovals"}
  check --> load["fixtures.load<br/>seeded week, harbour-data rota"]
  load --> detect["detect<br/>five kinds of exception"]
  detect --> resolve["resolve<br/>undecided = whole pool held"]
  resolve --> dist["distribute<br/>kitchen %, hours x points"]
  dist --> alloc["allocate<br/>largest remainder per room"]
  alloc --> week["week<br/>fingerprints, sign-offs, payroll"]
  week --> res["JSON: rooms, people, held,<br/>exceptions, payroll CSV"]
  check -. refused .-> err["400 with the reason in words"]
  res --> page
```

```mermaid
sequenceDiagram
  autonumber
  actor M as Manager
  actor S as Member of staff
  participant P as Page (React)
  participant F as /api/week
  participant C as Core (src/core)
  Note over P,C: The week closes: Monday to Sunday, before today
  P->>F: POST {policy, resolutions, approvals} from localStorage
  F->>C: build(): detect, resolve, distribute, allocate
  C-->>F: 5 exceptions, $2,780.79 held
  F-->>P: week view (zod-checked on arrival)
  M->>P: Decide each exception
  P->>F: POST with decisions
  F->>C: Pools released, split to the cent
  M->>P: Sign off a room
  P->>P: Store {fingerprint, at} for that room
  P->>F: POST with sign-offs
  F->>C: Fingerprint still matches the numbers?
  C-->>F: All four current: payroll CSV
  F-->>P: harbour-tips-...csv, TIPS-NV lines
  S->>P: Open /me
  P->>F: POST /api/statement {personId}
  F-->>P: Total, one line per pool with the working
```

Nothing is stored on the server. The page keeps its decisions and sends them every time; the function rebuilds and re-validates the whole week from them, so a forged sign-off or an out-of-range rule is refused there, not trusted. More in [docs/architecture.md](docs/architecture.md).

## The one rule

**A person decides the policy. Code does the arithmetic, to the cent, and explains it.**

Who shares and in what proportion is a choice, so it is a policy a person sets. Anything the clock and the till leave open is a decision a person makes, on the record. Everything after that is arithmetic in `src/core`: the same inputs give the same pay to the cent every time, and every cent traces back to an hour on the clock and a line in the policy. There is no model anywhere in this demo.

## Decisions

<details>
<summary><b>Largest-remainder rounding, over rounding each person</b></summary>

We chose to round each room with the largest-remainder method, over rounding every share on its own, because rounding each share independently makes a room pay out a few cents more or less than it took, and someone has to absorb or explain those cents. Largest remainder floors every exact share, then gives the cents that are left, one each, to the largest fractional parts (ties by person id, so it is deterministic). The room adds up exactly, and nobody is ever more than one cent from their exact share. `src/core/allocate.test.ts` checks both properties on 4,000 generated pools, and `properties.test.ts` on 160 random weeks, policies and decisions.
</details>

<details>
<summary><b>Directors are out by default, decided per person</b></summary>

We chose to keep a director of a corporate employer out of the pool unless a person records that he regularly does the work, over a switch that lets owners share, because British Columbia's Employment Standards Act says a director or shareholder shares only if they "regularly perform, to a substantial degree, the same work" as the people in the pool ([ESA s.30.4, Branch interpretation](https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/forms-resources/igm/esa-part-3-section-30-4)). One Saturday shift does not settle that. Harbour & Co's owner, a director, is on the rota behind the bar on purpose, so the demo has to handle it. The same Act forbids deducting anything from tips, card processing fees included ([ESA s.30.3](https://www2.gov.bc.ca/gov/content/employment-business/employment-standards-advice/employment-standards/forms-resources/igm/esa-part-3-section-30-3)): that switch is drawn, locked off, and the server refuses it.
</details>

<details>
<summary><b>Every cent explainable, over a total and a shrug</b></summary>

We chose to keep each person's share as a list of lines, one per pool, with the tips in it, the side's part, their hours, their points and the side's total weight, over storing only the total, because the statement a member of staff reads, the table a manager signs and the line payroll imports must be the same number worked the same way. The total is the sum of the lines; the payroll amount is that total in whole cents. A test proves it for every person in every scenario.
</details>

<details>
<summary><b>Hold the whole pool, over guessing</b></summary>

We chose to hold every pool an exception touches, over splitting it on the most likely answer, because a guess ends up in someone's pay and nobody notices. A held pool is visible on every tab, with its amount and its reason, so the pressure to decide is where it belongs.
</details>

<details>
<summary><b>Sign-off against a fingerprint, over a checkbox</b></summary>

We chose to sign a SHA-256 fingerprint of exactly who gets what in a room, over a boolean, because a sign-off that survives a later change approves numbers nobody saw. Change a rule or a decision and the fingerprint no longer matches: the sign-off lapses, says so, and the payroll file disappears until the manager signs again.
</details>

<details>
<summary><b>State in the browser, re-validated on the server</b></summary>

We chose to keep decisions in `localStorage` and send them with every request, over a database, because a public demo should store nothing about its visitors. The cost is that the server trusts nothing: zod checks the envelope, the core checks every rule against its limits and every decision against the exceptions that actually exist.
</details>

<details>
<summary><b>A hand-rolled Sankey, over a charting library</b></summary>

We chose about eighty lines of layout (`src/app/flow-layout.ts`) and one SVG, over a charting dependency, because the picture is a single fixed shape, and the layout is pure and tested without a browser: columns never overlap, bands stay inside their nodes, heights are proportional to cents. The flow itself is built from integer cents in the core, so its columns add up exactly.
</details>

<details>
<summary><b>Vite and Vercel Functions, over Next.js</b></summary>

We chose a static Vite build plus `api/*.ts` functions with Web `Request`/`Response`, over a framework, because the page needs no server rendering and each function is a single handler. `dev/vite-api.ts` serves the same handlers in-process for `npm run dev` and `vite preview`.
</details>

## Run it locally

Node 22 or newer. No environment variables, no keys, no database.

```bash
npm ci
npm run dev        # http://localhost:3060, page and /api/* together
```

## Tests

```bash
npm run typecheck  # tsc, strict + noUncheckedIndexedAccess
npm run lint       # Biome
npm test           # Vitest: 170 tests in 8 files, no network
npm run e2e        # builds, then Playwright: 8 smoke tests x desktop 1440 px and phone 375 px
npm run media      # re-captures docs/media and public/og.png from the running app
```

What is covered:

- **The week** (`src/core/week.test.ts`, 84 tests): every check from v1's self-test, ported, and more. The fixture plants exactly the five exceptions; undecided means held; every decision releases its pool; shifts, days and weeks; the kitchen share and the empty-side rule; points; salaried managers; the director in and out; sign-offs lapse on any change and cannot be forged; the payroll gate and the CSV; statements match the distribution for every person; policy comparisons.
- **Rounding** (`allocate.test.ts`, 11 tests): sums to the pool to the cent and never moves anyone by a cent or more, on 4,000 seeded pools, plus fairness (anyone rounded up had a remainder at least as large as anyone rounded down), ties, zeros and order independence.
- **Properties** (`properties.test.ts`): 160 random weeks, policies and decisions. Split plus held equals tips in every room; nobody is paid a negative amount or a fraction of a cent, or moved by a cent by rounding; a payroll file exists exactly when nothing waits and every room is signed, and then pays exactly what the statements say; the flow's columns add up.
- **v1 parity** (`v1-parity.test.ts`): golden output captured from the v1 code. The v2 core reproduces it exactly, fingerprints and payroll CSV included.
- **Endpoints** (`api/api.test.ts`, 29 tests): methods, the 64 KB cap, bad JSON, zod and core refusals in words, GET links, 404 for an unknown person; source scans that the core has no I/O, clock, storage or randomness; no em dashes anywhere a visitor reads; the BC links are present.
- **Layout and data** (`flow-layout.test.ts`, `vendored.test.ts`): the Sankey geometry; the vendored Harbour data matches its version hash, and the director is in it.
- **End to end** (`e2e/smoke.spec.ts`): a week from five exceptions to a downloaded payroll file and a signed statement; a rule change lapses a sign-off; the director stays out until decided; card fees cannot be switched on; v1's links open their tabs; the theme persists; nothing overflows sideways on any tab at 375 px.

## Project layout

```
src/
  core/        pure domain: fixtures, detect, resolve, distribute, allocate, week, flow, policy (+ tests)
  harbour/     the shared fictional group, vendored from harbour-data (do not edit; CI checks drift)
  ui/          tokens.css (vendored), fonts, Button, Card, Chip/Dot, Money, Skeleton, Frame
  app/         the tabs: Week (PoolFlow), Policy, Distribution, Exceptions, Me, Payroll; route, state, api
api/           week.ts, statement.ts: Vercel functions (+ tests)
server/        http.ts (body cap, JSON), schema.ts (zod)
dev/           vite-api.ts: serves api/*.ts in-process for dev and preview
e2e/           Playwright smoke test and media capture
docs/          architecture.md, media/
```

---

Part of the [Tasti.io demos](https://demo.tasti.io). The data is the fictional Harbour & Co from [harbour-data](https://github.com/Tasti-io/harbour-data); the product these demos come from is [Tasti Desk](https://desk.tasti.io). Harbour & Co is invented. The machinery is not. Not legal advice.
