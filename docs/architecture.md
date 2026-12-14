# Architecture

The tips demo is a static React page and two Vercel functions. The page keeps the
visitor's decisions and draws; the functions rebuild the week from those decisions; a
pure core does every piece of arithmetic in between.

## The dependency rule

```
src/app  ──┐
           ├──> src/core  ──> src/harbour   (pure: no I/O, no clock, no network, no env)
api/     ──┤
           └──> server/   (body cap, JSON responses, the zod request envelope)
```

- `src/core` imports only its own files and the vendored Harbour data. The clock is passed
  in (`asOf`), so the week is reproducible: the last complete Monday to Sunday before it.
  A test scans the source and fails on `fetch`, `fs`, storage, `console`, `Math.random` or
  `new Date()` without an argument.
- `src/harbour` is the shared fictional group (staff, roles, rooms, opening hours, rota),
  vendored by `node ../harbour-data/sync.mjs .`. It is not edited here; CI checks it
  against Tasti-io/harbour-data.
- `server/` holds what only the functions need: `http.ts` (a streamed 64 KB body cap,
  JSON with `cache-control: no-store`) and `schema.ts` (the zod envelope, lenient on
  purpose: the core gives the exact reason a value is refused).
- `api/week.ts` and `api/statement.ts` are built as `createHandler({ now })`, so the tests
  pin the clock. Both answer GET (the week with nothing decided, for links) and POST
  (the week under the visitor's policy, decisions and sign-offs).
- `src/app` validates every response with zod (`src/app/api.ts`) and only formats it. The
  one piece of geometry, the Sankey layout, is a pure function with its own tests.

## The pipeline

| Step       | File            | What it does                                                                                                                                                                                      |
| ---------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Load       | `fixtures.ts`   | A seeded week: punches from the Harbour rota, tips in half-day blocks per room, card and cash, five planted exceptions.                                                                           |
| Detect     | `detect.ts`     | Open punch, two rooms at once, a card batch outside any shift, a director on the clock, a blank cash declaration. Each with options and, where there is one, a suggestion.                        |
| Resolve    | `resolve.ts`    | Applies the decisions. Anything undecided holds every pool it touches, with the reason.                                                                                                           |
| Distribute | `distribute.ts` | Per pool (shift, day or week): the kitchen's percentage by hours, the rest to the floor; within a side, hours times points for the role. A side with nobody on gives the whole pool to the other. |
| Round      | `allocate.ts`   | Largest remainder per room: whole cents that add up exactly, nobody moved by a cent.                                                                                                              |
| Week       | `week.ts`       | Fingerprints (SHA-256 of who gets what, 12 hex characters), sign-offs checked against them, the payroll CSV only when every room is signed on current numbers, statements, policy comparisons.    |
| Flow       | `flow.ts`       | The picture on the Week tab, built from integer cents so every column adds up.                                                                                                                    |

## One request

1. The page reads `{ policy, resolutions, approvals }` from `localStorage` and POSTs it
   to `/api/week`, aborting any request a newer change supersedes.
2. The function reads the body as a stream and stops at 64 KB (413), parses it (400 in
   words on bad JSON), and runs the zod envelope.
3. `build()` checks the policy against its limits (and refuses card fee deductions),
   checks every decision against the exceptions that actually exist, and loads the week.
4. `week()` runs the pipeline and checks each sign-off's fingerprint against the numbers
   it now produces. A sign-off on different numbers is kept but marked not current.
5. The response is the whole week view. Nothing is written anywhere.

## Why state lives in the browser

A public demo should keep nothing about its visitors, and the week has to survive a
reload. So the browser owns the state and the server owns the truth: every request
re-derives everything from the inputs, and nothing the browser sends is trusted beyond
what the core can check. A sign-off is `{ fingerprint, at }`; it signs nothing unless the
fingerprint matches what the server computes.

## Data

Harbour & Co is fictional: the same four rooms, staff and opening hours as the other
Tasti demos. The week's dates slide so it is always last week; its numbers come from a
fixed seed (20260928), so every visitor and every test sees the same pay to the cent.
