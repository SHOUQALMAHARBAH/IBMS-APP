# ibms-app

Engineering codebase for **IBMS** (Insurance Brokerage Management System). This is the
first engineering repo for the IBMS build program — a standards-taker from the
`ibms-brain` repo (rules in `meta/lex/`, domain knowledge in `meta/context/`,
architecture decisions in `meta/designs/`), pulled in here as a git submodule at
`ibms-brain/` so both a human and an agent working in this repo actually have it, not
just a note saying to go read it elsewhere. This repo does not restate those rules; it
implements against them. Compliance/PDPL/CBJ obligations still cite the source document
in `ibms-brain/`, not this README.

**Status:** infrastructure scaffold (Part A + Part B), plus the first Part C business
modules — **Domain A, Processes 1–10**: Lead Management (#1 — create/list/filter,
`LeadStatus` transition, and since 2026-12-02 the owner's own **«المسار» pipeline** — a stage
strip with server counts, one paged table, an office-set «راكد» mark, a stage-history side
panel and the intake form inside it, replacing the five-column board (decisions 166 · 167/15 ·
184)), Prospect Management (#2
— convert a qualified Lead, capture its qualification profile, a profile screen), Customer
Acquisition/Onboarding (#3-4 — individual/corporate Customer creation, with a passport for a
non-Jordanian, a file that names what it lacks before KYC approval, people and records found by name instead of a typed identifier, a disability field behind
its own permission with its medical report stored encrypted, an office's existing customers brought in from one Excel template with a report that gives both numbers and names every refused row, corrected on screen or sent back as a file (the customer's KYC file is then sent by the responsible employee, from the customer's own page, and compliance reads the sent files before the drafts), UBO capture, KYC
lifecycle with sanctions screening (real lists; PEP and pre-transaction screening are
NOT implemented — see `docs/scope-and-gaps.md` § Known gaps) and maker/checker approval, a
step-by-step wizard + Compliance queue), Needs Assessment (#5 — a structured risk
questionnaire that derives a recommended coverage list, with a review + approval gate;
a business answers thirteen questions and an individual their own eight),
Risk Assessment (#6 — a per-site asset survey deriving Sum Insured + indemnity period,
consolidated across a multi-site client), Product Recommendation / Program Design (#7
— a multi-line `InsuranceProgram` assembled deterministically from an approved Needs
Assessment's coverage list + the Risk Profile's derived Sum Insured, DRAFT → FINALIZED),
Cross-Selling (#8 — a nightly job + on-demand scan flag each benchmark insurance line
a customer holds no in-force policy for as a `CrossSellOpportunity` to convert or dismiss;
`Policy` is empty until Domain B, so it is a correct no-op for now), and Up-Selling (#9 —
a nightly job + on-demand scan raise an `UpSellRecommendation` when a customer's surveyed
asset value has grown materially past the property Sum Insured designed into their live
`InsuranceProgram`), and Relationship Management / CRM (#10 — log every customer
touchpoint as an `Interaction` and serve the aggregated 360° customer view: interactions
plus policies, claims and complaints merged into one timeline; the latter three are empty
until Domains B/C/E land).
This paragraph predates Domains B–H (policy,
claims, finance, service, compliance/risk, management, supporting ops) and Parts D–F
(PDPL/DSR/retention, dashboards, bilingual/RTL UI), all of which have since been built —
**`docs/scope-and-gaps.md` § Scope status is the authority, not this summary.** Part G's final verification
checklist is **complete** — all seven items closed, each guarded by a test that fails when
the property stops holding. See `docs/scope-and-gaps.md` § Scope status
for the full picture and its § Known gaps for the
deferred edges of each built item; **`docs/closure-b-41-text-items-measured.md` is the
measured state of closure B's 41 text items as at 2026-12-02** — read it before building
any of them, because six are already done and ten cannot be settled by a grep;
**🔴 AND `Policy`, `RFQ`, `Recommendation` AND `Endorsement` CARRY A FROZEN `branchId` SINCE
2026-12-03** (owner decision 124, migration `20270103100000`): a transaction's branch is stamped
at creation and `transaction_branch_stamp_is_frozen` refuses every later change to it — a move
AND an erase. ⚠️ **So a test or script that resets one of those columns is REFUSED**, which is
message 66 §76's scar paid forward: an append-only trigger refused its author's own teardown
there, the hook threw on its first statement, a fixture office leaked, and 65 spec files went red
twenty minutes into CI. Disable the trigger around the one statement that needs it, as
`branch-stamp.e2e-spec.ts` and that migration's own probe both do. ⚠️ And the stamp is NULL on
every row today — measured, 0 of 41 employees carry a branch — which is a recorded state and not
a bug: decision 124 forbids a default in as many words;
`meta/context/data-model.md` in ibms-brain is the
logical data model this is built against. A minimal signed-in navigation shell (a sidebar
plus a `Welcome` landing at `/`) ties the built screens together; the original `/`
scaffold placeholder is gone, and login now lands on the home page.

## Stack

| Layer | Choice |
|---|---|
| Frontend | Next.js (App Router) + TypeScript |
| Backend | NestJS + TypeScript |
| Frontend/backend unit tests | Vitest + Testing Library |
| E2E / accessibility | Playwright + axe-core |
| Database | PostgreSQL + Prisma (`6.19.3` — see note below) |
| Monorepo | npm workspaces + Turborepo |
| Containers | Docker (multi-stage, `turbo prune`-based) |
| CI | GitHub Actions |
| Preview deploys | Vercel (web app only) |
| Production deployment target | **TBD** — not decided yet, do not assume one |

**Why Prisma 6, not 7:** Prisma 7 requires Node ≥20.19/22.12/24 and mandates a driver
adapter (`@prisma/adapter-pg`) plus a `prisma.config.ts`. Node here is pinned at `22.23.5`
(see `.nvmrc`) — high enough to satisfy tooling engine requirements (e.g.
`typescript-eslint`), but Prisma itself stays pinned at `6.19.3` in `package.json`
deliberately: Node ≥20.19 makes Prisma 7 *installable*, not required. Don't bump the
`prisma`/`@prisma/client` versions past 6.x without doing the driver-adapter + config
migration first. Revisit deliberately when the team moves to Node 22 LTS.

## Layout

```
ibms-app/
  apps/
    web/                Next.js frontend (port 3000)
      app/              Routes (App Router)
      components/       Shared/presentational UI components
      features/         Feature-scoped UI + client logic
      lib/              Client-side utilities, API client, helpers
    api/                NestJS backend (port 4000)
      src/
        modules/         Feature modules (each wires its own controller/service)
        common/          Cross-cutting utilities (money, masking, logging, ...)
        controllers/      Route handlers not yet owned by a feature module
        services/         Business logic not yet owned by a feature module
        repositories/     Data-access layer (wraps @ibms/db)
        middleware/       Cross-cutting request handling (auth, logging, ...)
  packages/
    db/              Shared Prisma schema + generated client (@ibms/db)
  logs/              Runtime operational logs (pino) — gitignored; see logs/README.md
  ibms-brain/         Standards/rules/context — git submodule, not this repo's code
  docker-compose.yml Postgres + api + web for local/integration use
  turbo.json         Task graph (build/lint/typecheck/test/e2e)
  .github/workflows/ CI
```

### Frontend design system (web)

`apps/web` styles with **CSS custom properties + inline `style` objects** — there is no
Tailwind, no CSS modules and no third-party component library, and adding one was
considered and deliberately rejected (retrofitting across 1,116 inline style objects and
92 pages is a mechanical rewrite with real regression risk for no gain tokens do not
already give).

* **`app/globals.css`** holds every token: colour, spacing, type scale, radii, elevation,
  focus ring, light + dark themes, RTL conventions, reduced-motion. The palette is
  **sampled from the approved login design**, not invented — brand `#3b6790`, hero
  gradient `#273a4e -> #33516d`, page surface `#f4f6fa`, ink ramp `#26303e / #525e6f`.
  Re-sample rather than approximate if it is revisited. **One deliberate departure:**
  `--ink-muted` was sampled at `#828c9a`, which fails WCAG AA on every surface in the
  file (3.41:1 on a white card, and a card is as light as a background gets, so there
  was nothing to darken but the ink). It is `#656d7b` — 5.22 / 4.82 / 4.61 on
  card / page / sunken; dark is `#8b95a4`, worst case 4.98. Primary and secondary are
  untouched.
* **A PYTHON EDIT ON WINDOWS SILENTLY REWRITES AN LF FILE AS CRLF, and git then reports the WHOLE FILE as changed.** `pathlib.Path.write_text` translates `
` to `os.linesep`, so one commit here came to **23,052 insertions over 22,811 deletions across 56 files** when the real change was a fraction of that. Nothing in the build can see it — every gate passes and the bytes are semantically identical — and the only thing that says anything is `git diff --stat`, to somebody who asks whether the number is plausible. **A whole-file diff is an unreviewable diff, and it is read as the size of the work.** Run `python scripts/measurements/normalise-line-endings.py` on the staged set before committing; it decides PER FILE from that file's own blob rather than imposing LF on the tree, because there is no `.gitattributes` here and `core.autocrlf` is `false`, so the stored form IS the convention and it is per file.
* **Never mute text with `opacity` — and `npm run check:opacity-muting` is the gate.** **IT RUNS IN CI, confirmed 2026-10-30 from the run rather than the file**: `960d236`, run `41014740507`, `frontend` step 14 *Opacity used to mute text may only fall*, `success`. Two pushes of it were refused naming `workflow` scope, and the diagnosis matters because the token dance was never going to work: **the push authenticates as an OAuth App** (`gist, read:org, repo`), which is what the refusal said and what a fine-grained PAT would never say — so a correctly-scoped personal token was never on that path. The step landed by being edited in the browser instead, where account permissions apply and no credential is involved. Both held branches are deleted.
  It composites toward whatever is behind the element, so the rendered colour is one no
  token declares: `opacity: 0.6` on `--ink-primary` reads as `#787f89` over the page
  surface, 3.73:1. That pattern was 20 of the 51 contrast violations the first full
  `test:a11y` run found. Use `--ink-secondary` (6.09:1) or `--ink-muted`. `opacity` on a
  *disabled control* is fine — axe exempts those, and `components/ui/Button.tsx` still
  uses it.
  **THIS RULE WAS WRITTEN HERE AND ENFORCED BY NOTHING, AND 130 SITES ACROSS 69 FILES
  BROKE IT** (measured 2026-10-29, now 108 — `/customers/[id]`, its two correction components and `/screening-health`). `--ink-secondary` on `--surface-card` is
  6.58 at full strength and **4.10 at `opacity: 0.8`** — below AA; on `--surface-page`
  it fails from 0.85, and `--ink-muted` fails at every value this tree uses. The full
  table is in `scripts/measurements/opacity-as-muting.py`'s own header.
  **AND THE FIGURE IS 60 AS OF 2026-12-12** (message 71 item 16): the last site to go was
  `ClientDecisionSection`'s section intro at `opacity: 0.7` — the one sentence saying what
  that pane is FOR, so the first thing a reader met on arriving was the least legible thing
  in it. It takes the shared `sectionIntroStyle` now, which is the same repair six screens
  took in message 70. ⚠️ The gate DEMANDED the fall by name: a ratchet that may only drop and
  is left above its own measurement has become a ceiling.
  **THE a11y SUITE CANNOT SEE IT**, which is why the gate is separate: axe composites
  the colours it can resolve and reports the rest as INCOMPLETE, while `test:a11y` reads
  serious/critical VIOLATIONS — so 85/85 green says nothing at all about this class. The
  gate is a RATCHET rather than a ban, because a reduced opacity on an icon, a divider
  or a disabled control is legitimate and is not a contrast question; its rows are
  candidates to read, and **the budget may only fall**.
* **The `(auth)` screens carry the comp's hero gradient**, via `authPageStyle` /
  `authCardStyle` in `components/auth/auth-form.styles.ts`. Both are **additive**:
  `pageStyle` and `cardStyle` in that same file are imported by **86 authenticated
  screens**, so editing them would repaint the whole app. The gradient is vertical
  (`180deg`, matching the sidebar) because a diagonal would need mirroring for RTL.
  **Three dark-mode contrast gaps are tracked, none of them visible to axe** — its
  contrast rule covers text only, so WCAG 1.4.11 non-text contrast is unchecked:
  (1) input borders sit at **1.35:1 light / 1.37:1 dark** against the card
  (`--border-default` on `--surface-card`) — pre-existing, app-wide, and the strongest
  candidate of the three because those are real controls; (2) `--ink-muted` on
  `--surface-hover` (4.34) — that token has zero consumers; (3) `--nav-ink-muted` on
  `--nav-item-active` (2.91) — muted nav ink only ever sits on the nav ground. None is
  addressed; do not self-select them.
* **`components/ui/`** is the primitive set — `Button`, `Card`/`PageHeader`, `Table`,
  `Field` (+ `TextInput`/`Select`/`TextArea`), `Badge`, `EmptyState`, `ErrorState`,
  `Skeleton`/`SkeletonList`, `Tabs`, `Pipeline`, `SidePanel`, `CodeInput`. New screens
  compose these; they cover the four states (loading / empty / error / populated) every
  data screen owes.
  * **`CodeInput` is the authenticator code, everywhere it is asked for.** Three screens
    drew their own box for the same six digits — `/login`'s MFA step with a clock icon,
    `/settings/security`'s enrolment as a bare `<input>`, and `IdleLockOverlay` as a
    `Field` + `TextInput`. It fixes the ATTRIBUTES as well as the shape, and that is the
    half that matters: `autoComplete="one-time-code"` was on none of the three.
* **Every drop-down is one shape** — a closed box that becomes its own search field when its list
  opens (`docs/owner-request-one-shape-for-every-list.md`). `Select` is written like a `<select>`
  with `<option>` children; `PickList` takes an options array and several values. Both open
  `DropdownPanel`. A screen writes neither a raw `<select>` nor a list that stands open.
* **`components/templates/` is the PAGE layer, and every screen is one of its four shapes
  — owner decision 195 ruling 1.** `ListPage` · `RecordPage` · `DashboardPage` ·
  `SettingsPage` (+ `SettingsMasterDetail`), each measured against a working board
  committed byte-identically at `docs/design-system/templates/`. They are layouts only:
  none fetches, none knows a permission, and none writes a word of Arabic — every label
  arrives as a prop. **⛔ There is no fifth**, and a screen fitting none of the four is a
  screen whose shape nobody has decided yet.
  * **A list with no stages still uses `ListPage`.** `Pipeline`'s stage column, its
    days-in-stage column and its order legend are all OPTIONAL — each switches off by its
    LABEL being absent, the way `labels.stale` already did. ⛔ A stage-less list is not a
    second list layout (166/7): it is this list with two fewer columns.
    * ⚠️ **Never fill `daysInStage` to satisfy the type.** Many endpoints send no
      stage-entry timestamp, and a figure invented to fill a column is the screen
      asserting a fact the data does not carry.
    * ⚠️ **And omit `orderLegend` there too** — every shipped one says «longest in stage
      first», which is a sentence about a stage the list does not have.
  * 🔴 **A caller never sets `id` on a control inside `Field`** — a prop written after the
    `{...fieldProps}` spread wins, so the generated `<label htmlFor>` points at an id
    nothing carries and the control has NO accessible name. `aria-describedby` is the one
    attribute safe to add, because it points outward.
  * ⚠️ **`commonStatusLabel` ends in a colon** — it labels an inline meta row. A column
    heading is `commonStatus`.
  * ⚠️ **`Pipeline`'s stage strip is a `Stepper`, not `Tabs`** — address a stage by
    `pipeline-stage-{key}`; only `SettingsPage`/`RecordPage` strips are `role="tab"`.
  * 🔴 **A gate that matches a LIST OF FIELD NAMES is blind to the next spelling** —
    `check:rendered-stored-values` matched whole names, so `{r.riskType}` slipped past
    `type` for a whole message. It matches any field ending in the word now.
  * ⚠️ **A gate must print its findings through the console's own encoding** — cp1252
    here, and a source line containing U+2212 crashed the run with a traceback instead of
    a finding.
  * 🔴 **Every date control is `DateField` / `DateInput` / `MonthInput` — `check:native-date-inputs`,
    budget ZERO.** The sweep was done in message 72 and nothing held it, so a new screen with a
    bare `<input type="date">` would silently lose the ECHO (the chosen day printed through
    `formatDate`, which is the only thing standing between `03/04` and a date read back as a
    different day).
    * 🔴 **AND SINCE 2026-12-22 THE PRIMITIVE IS NOT THE BROWSER'S BOX — walk pattern ن٧.** The
      owner read «شهر/يوم/سنة» on six screens while this gate was green, because the gate held the
      primitive and the primitive was `<input type="date">`: a placeholder could only MIRROR the
      user agent's order, which on a machine set to US English is month-first. ⟶ `DateBox` draws
      an ordinary text input whose `placeholder` is the owner's own «سنة-شهر-يوم» — the order the
      VALUE is in — and the browser's calendar is kept behind a button on ONE picker-only input
      that is `aria-hidden`, out of the tab order and at zero opacity. ⛔ Nothing invents an
      Arabic month or weekday name, so decision 125 is untouched.
    * ⚠️ **Its non-vacuity floor INVERTED with the change** — «≥2 native inputs in the primitive»
      became «EXACTLY 1, and it must be `aria-hidden`, out of the tab order, wearing the invisible
      picker style, with the visible box carrying `dashDatePlaceholder`». Left at ≥2 the gate
      would have failed the fix; deleted, it would pass a primitive that handed the box back.
    * ⚠️ **A text input has no `max`.** `rangeOverflow` cannot fire on one, so `DateBox`
      re-asserts both bounds through `setCustomValidity` — the path `nativeFieldErrors` already
      prefers over any rule it could derive — with the owner's own «{الخانة} لا تزيد على
      {الأعلى}.» (#13) and «{الخانة} لا تقلّ عن {الأدنى}.» (#12). The six call sites that set a
      bound pass `boundsLabel`, because the control cannot read the words above it.
    * ⚠️ **It resolves a placeholder's KEY against the dictionary, not the literal.** Its first
      version matched `placeholder="YYYY-MM-DD"` and reported zero while SIX hand-typed date boxes
      shipped across four dashboards as `placeholder={t('dashDatePlaceholder')}` — a matcher
      anchored on the call site measures how a placeholder is WRITTEN rather than what it SAYS.
    * ⛔ **And a MONTH is `formatPeriodLabel`, never `toLocaleDateString('ar-JO')`** — a full
      region tag switches every numeral to Eastern Arabic-Indic, which decision 146 ruling 1 rules
      against. `check:date-formatting` refuses it by name.
  * 🔴 **The calendar does not land before the old-assumption report** — module 2 §7 item 3, and
    `docs/module-2-old-assumption.md` is it. `check:business-day-call-sites` refuses a branch in
    which a call site that counts working days is not named in that paper, because a site nobody
    recorded is a date that moves in silence. MEASURED: 11 non-spec importers, 13 call sites, 7
    whose answer changes when each organisation gets its own week, 1 already caller-decided, and 5
    that never read a calendar at all.
    * ⚠️ **That last five is half the report.** `calendarDays` and `months` do not move whatever a
      week looks like, so «13 sites» without them reads as thirteen wrong answers.
    * 🔴 **And a classifier must read the CALL'S OWN ARGUMENTS, not a window.** Testing a
      twelve-line window reported the regulatory fast track as already passing a calendar, because
      four lines below it a different branch builds one. A false «this does not change» is the
      worst answer that report can give.
  * 🔴 **Every deadline names whose days it counts on, and there is NO default** — owner decision
    200 ruling 4. `SlaPolicy.calendarOwner` is `OFFICE`, `COUNTERPARTY` or `CALENDAR_DAYS`, the
    column has no default and the create DTO has no `@IsOptional()`, so a deadline that names
    nobody does not save. ⛔ A default would answer the question on the office's behalf, which is
    the state this exists to leave: the twenty existing rows were back-filled EXPLICITLY (17
    `OFFICE`, 3 `CALENDAR_DAYS`) for the same reason. The refusal carries
    `CALENDAR_OWNER_REQUIRED` rather than class-validator's own sentence, which is accurate and
    useless to somebody reading an Arabic screen.
    * ⚠️ **And `@IsOptional()` skips `null` as well as `undefined`** — so an update carrying an
      explicit null passed the validator untouched and met the column's NOT NULL in Postgres as a
      500 with no named code. `@ValidateIf` reads `undefined` as «I am not changing this» and
      anything else as an answer; the constraint stays, being what makes the guarantee true of
      every writer rather than of one route.
  * 🔴 **`businessDayOptionsFor` in `sla-status.config.ts` reads `customWeekendDays` ONLY under a
    `CUSTOM` calendar type** — so handing an organisation's own rest days to a `JORDAN_STANDARD`
    policy passes them in and they reach nothing. ⚠️ **Every test in the suite passed over that**,
    because they all stub Friday+Saturday: a constant that happens to be right for the fixture is
    indistinguishable from a question actually being asked. The two-office proof — one receipt
    giving a Fri+Sat office `2027-01-12` and a Thu+Fri office `2027-01-11` — is the only thing
    that could see it.
  * ⚠️ **A sweep resolves the counterparty's week INSIDE its loop** — decision 200 ruling 2: one
    quote request goes to several insurers and their reply windows do not run out on the same day.
    The per-company resolve is asserted SEPARATELY from the dates, because a correct pair of
    figures would not notice the read moving out of the loop. ⛔ And an escalation offset uses the
    SAME calendar object as the deadline it warns about, never a second read, or a stage can land
    after the deadline it precedes.
  * ⚠️ **`prettier --check` on a file outside the repo tree resolves no config** — a baseline copy
    probed in a temp directory came back «code style issues found» against this repo's own
    single-quote rule, which reads as pre-existing mess in a file about to be `--write`n. Probe
    inside `apps/api/src/`, and prove a file prettier-clean at `main` BEFORE writing it: over a
    pre-existing mess, `--write` destroys blame for lines nobody touched.
  * 🔴 **An office's working week is ANY set of weekdays, declared as a CHAIN** — owner decision
    200 ruling 1, `/settings/working-calendar`. ⛔ Never a named-pattern enum: an office we had
    not thought of would be unable to say what its week is, and the fourth pattern would arrive as
    a schema change rather than a declaration. Zero rest days is valid (an office open seven days
    a week is a real office); seven is refused, because an office with no working day can meet no
    deadline.
    * ⛔ **And a BACKDATED week is refused.** Ruling 5's «announce and record, do not prevent»
      governs a holiday pushing a deadline FORWARD with a note beside it. A backdated week is the
      opposite: it changes what «three working days» meant in the past, silently re-dating
      deadlines already counted and reported, with nothing on any screen to say so.
    * ⛔ **And declaring never updates.** Each declaration inserts a dated link carrying who and
      when; nothing already computed is recomputed, so an old date can still be explained.
  * 🔴 **A new permission code is granted to NO role, and it moves six pins** — decision 131. The
    counts: the catalogue, the toggle families, the awaiting-ratification set, the
    awaiting-review balance, the new-permission sentence split, and the arrival-date set — plus
    `apps/web/e2e/fixtures/role-permissions.ts`, regenerated from db-test.
    * ⚠️ **Its Arabic NAME goes in `PERMISSION_NAMES_AWAITING_RATIFICATION`, not her map.** A name
      whose noun is sliced from a ruling and whose verb is the engineer's is not her name, and
      `permission-names.test.ts` asserts that none of the awaiting names is in hers.
    * ⚠️ **And if the screen is in the nav map, the entry in `PERMISSION_CONTROLS` must name a
      SCREEN** — `new-permission-mark.config.spec.ts` pairs the two, which is what caught a
      declare-only role that could change the office's week and could not find the page. The read
      route became an ANY-OF: the same defect `consent-text.controller.ts` records one code earlier.
  * 🔴 **A migration and a seed can disagree about one table with both halves correct** — found by
    RUNNING the seed, which printed «Seeded 16 fixed-date Jordanian public holiday(s) across 2
    office(s)» minutes after migration `20270107100000` deduplicated exactly those rows into
    `OfficialHoliday`. No gate here can see it. ⟶ Run the seed after a deduplicating migration and
    read what it prints.
    * ⚠️ **And a holiday calendar seeds THREE years, not two.** A deadline computed in December
      lands in January, so a calendar that stops at the end of next year makes 1 January a working
      day for anything counted across the boundary — correct for eleven months of the year.
  * 🔴 **A `\b` written through a heredoc becomes a literal BACKSPACE byte (0x08)** — the regex
    compiles, matches nothing, and passes every gate. `check:business-day-call-sites` went on
    reporting `follow-up.util.ts` as hard-coded for an hour after its calendar parameter became
    required. Write regexes with the file tools, never a heredoc.
  * ⚠️ **A gate's generated table is WRITTEN as a file, never piped** — `--markdown` raises
    `UnicodeEncodeError` on this cp1252 console, and capturing a run whose `say()` already
    re-encoded gives back mojibake («'utf-8' codec can't decode byte 0x97»). ⛔ Not fixed by
    re-encoding stdout; `--write` replaces the table in the paper and leaves its prose alone.
  * ⚠️ **A `DateField` inside a `Form` needs its `name`** — `Form` words «{الخانة} مطلوبة.» by
    reading the invalid control's `name`, so a required date without one is blocked by the browser
    with nothing under it to say why.
  * 🔴 **An insurer's reply deadline counts on the INSURER's days** — owner decision 200 ruling 2.
    `Insurer.restDays` is a COMPANY field and therefore directory-visible: which days a company is
    closed is true for every broker in the country. ⛔ In the RELATIONSHIP half it would become
    each office's private answer to a question with one answer, and two brokers would compute two
    different reply deadlines for the same insurer on the same quote request.
    * ⛔ **And an unrecorded company week falls back to the OFFICE's, never to «open seven days».**
      The latter makes every reply deadline shorter than the hard-coded week it replaced, which is
      the unsafe direction for a chase; the former moves nothing until somebody records one.
    * ⛔ **And an office's own declared holiday is never lent to a company.** An insurer does not
      answer more slowly because the broker chasing it took a day off.
  * 🔴 **The four fixed national holidays are the PLATFORM's** — `OfficialHoliday`, one row per
    date, written by `packages/db/prisma/seed.ts`. ⛔ No office route writes one, and the «add the
    fixed holidays for this year» button is gone: after the deduplicating migration it would have
    re-created the twenty-four per-office copies, one press at a time.
    * ⚠️ **The office's own calendar is `SlaHoliday`** — the moving occasions, whose dates are set
      by announcement each year and genuinely differ between offices, and private closures.
    * ⛔ **An office holiday is ENDED, never deleted** (ruling 5). `endedAt` is a MOMENT, so a
      deadline computed before it still sees the holiday and stays explainable; the row stays on
      the calendar wearing its badge, and the reason is required — ending one changes what future
      deadlines compute, where declaring a weekly rest day is a fact about the office.
    * 🔴 **And the occasion's name is written in ARABIC**, which is a rule rather than a
      preference: ruling 5 has that string read beside every date it moved, so an English name on
      an Arabic screen explains nothing to the reader it is for. The English half is optional —
      the opposite of most bilingual pairs here.
  * ⛔ **No new permission code for an act a code already covers** — `sla.holiday.create` is held
    by three roles and says exactly this. Minting a second would put a control they can already
    press behind a grant nobody has made, which is decision 131's mechanism used as an obstacle
    rather than as a decision.
  * ⚠️ **A test whose SUBJECT leaves the product is inverted, not deleted** — assert the absence,
    anchored on something still on screen. A deleted test loses the record that the control ever
    existed; a loosened one no longer distinguishes anything.
  * 🔴 **A deadline an office holiday moved records it at the moment it is produced** — owner
    decision 200 ruling 5. `SlaTimer.dueAtWithoutOfficeHolidays` and `extendedByOfficeHolidays`.
    ⛔ Never recomputed: the calendar moves (a holiday is ended, a week is re-declared), so the
    same question asked next year answers about a different calendar. ⛔ And never back-filled —
    the calendar that produced the existing deadlines is gone, so a value there is invented.
    * ⛔ **The occasion names are COPIED onto the timer, not joined.** A holiday later ended or
      renamed must not change what an old deadline says about itself: a relation makes the record
      follow the calendar, a copied name makes it stand still.
    * 🔴 **And the extension is a DIFFERENCE, not a membership test.** A declared holiday landing
      on a day the office already rested moved nothing, and reporting it is a false entry in the
      inspection book; one landing just outside the window can still move the date, because every
      day it covers pushes the whole tail along.
  * ⛔ **Nothing in that feature calls an extension a breach** — `check:extension-is-not-a-breach`,
    budget zero, both languages. Ruling 5 struck «تقويم المكتب لا يطوّل ولا يقصّر مهلة قانونية», so
    a label calling it a violation puts the struck limit back **as a judgement printed beside a
    date** — worse than the refusal, because nothing is refused and the office is told it did
    wrong anyway. ⚠️ `breachedAt` and `/internal-controls`'s violation register are untouched: what
    is forbidden is those words in THIS feature.
    * ⚠️ **A comment exemption reads the BLOCK, not the line.** That gate's first run flagged the
      paragraph explaining the rule it enforces — the marker sat four lines above the word. The
      comment-quotes-the-pattern class, eighth instance; fixed structurally, not by rewording.
    * ⚠️ **And a self-test that re-states its gate's rule goes stale silently.** Making the gate
      block-aware left its cases testing the per-line rule that no longer shipped — green about an
      implementation that had been replaced (measured 2026-12-14). Drive the shipped helper.
  * 🔴 **A mocked path proves nothing about a route** — a client asking for a URL the api does not
    serve passes every Playwright test, because the fixture mocks what the CLIENT asks for.
    `check:unreachable-routes` is what catches it: a declared route nothing calls.
  * ⚠️ **A `*` followed by a `/` inside a block comment CLOSES it** — a note quoting a Playwright
    glob made a spec unparseable, and `tsc` reported it as an unterminated template literal forty
    lines later. Never quote a glob in a block comment.
  * ⚠️ **`db:divergence` catches a default that lives in the migration and not in the schema** —
    «ALTER COLUMN … DROP DEFAULT» is what the next `migrate dev` generates, which is the direction
    that bites.
  * 🔴 **A duration is locked by an ARTICLE, never by a classification** — owner decision 137,
    `durationLockOf`. `sourceType: 'REGULATORY'` is a judgement somebody recorded about where a
    figure came from; an article either appears in the citation or does not. ⛔ Keying the lock on
    the first would take a figure away from the office that wrote it.
    * ⚠️ **Measured: 20 entries, 12 classified REGULATORY, and NOT ONE cites a statute.** Every
      reference is a `PRIV-STD-*` or `PRIV-SOP-*` section — the office's own privacy-management
      documents — so the screen's own intro had been telling a compliance officer twelve deadlines
      are legally required with the office's own standard offered as the proof.
    * ⚠️ **So nothing is locked today, and that is a consequence rather than a gap.** The day a
      real article is recorded against a figure it locks with no code change. The test that pins
      «none locked» pins the population beside it, or an empty table would satisfy it.
    * ⛔ **And a locked row shows the plain figure — no input, no save.** `SlaPolicyRowControls`'s
      own header states the rule: a disabled number box reads as «you could change this if you
      tried harder» where the figure alone reads as what it is.
  * 🔴 **The durations are on «أرقام يقرّرها مكتبك» (decision 138)** — and they are the first entry
    there that no instrument DEFERS. The three before each name the article that hands them to a
    Central Bank decision; a service deadline is the office's because no article states it. ⛔ So
    `article` and `instrument` are null for it and **the absence is the fact**; an invented
    citation would be the over-claim the catalogue exists to prevent. ⛔ And `value` stays null:
    the figures live in `SlaPolicy`, one row per deadline.
    * ⚠️ **An engineer-written legal-value name is DECLARED in `ENGINEER_WRITTEN_NAMES`** and
      checked both ways — it must be in the map and must NOT be in her paper. ⛔ Never by loosening
      the sliced-from-decision-123 check, which would stop telling her words from ours.
    * ⚠️ **A pin that names a distinction sometimes moves by NOT moving** — «the three codes the
      Central Bank has not issued» stays three and filters on «has an article», because raising it
      to four would make it claim the Central Bank deferred a service deadline.
  * ⚠️ **A `<datalist>` puts the OPTION'S VALUE in the box** — so a worded Arabic option leaves the
    stored English token on screen, which is what `/audit-trail`'s type filter did for a whole
    message. Use a `<select>`, whose option TEXT is what a reader sees.
  * ⚠️ **An `<option>` inside a closed `<select>` is NOT visible to Playwright** — `expectNone`
    refuses it as an anchor (rightly: an absence with no visible anchor is satisfied by a blank
    page). Read the options with `anchoredTexts` and compare EXACTLY: «Policy» is a substring of
    «Policies», so a `hasText` match passes against the token being refused.
  * 🔴 **A matcher over SOURCE must tolerate `prettier`** — it wraps a long call and adds a
    trailing comma, so a LINE-ORIENTED scan can never see
    `.slice(`␣`0,`␣`10,`␣`)`. Scan the whole body and count the offset back to a line.
    Twice now: `check:date-formatting` here, and message 68's `dbCheckConstraint` matcher.
  * ⚠️ **`Pipeline` keeps its `filters` slot rendered on a load error** — it replaces the
    TABLE with the error sentence and nothing else. A screen that deliberately withholds its
    filter after a failed read must pass `filters: undefined` itself.
  * ⚠️ **The empty sentence lives INSIDE the table frame**, spanning its columns — so a
    spec asserting «no table when empty» is asserting a layout; assert no `[data-pipeline-row]`.
  * 🔴 **`Form` prevents the browser's submit for EVERY submit, not only the invalid one** —
    it used to prevent only on failure, so every valid submit navigated the page with the
    fields in the query string **after the request had already gone out**. ⛔ Never move
    that call back into the validity branch: three shipped screens pass an eventless
    `onValidSubmit={() => …}` and cannot prevent anything.
  * **A row's machine identifier is `PipelineRow.meta`, never part of its name** — a code
    inside the name's link joins the link's accessible name, so the row can only be
    addressed by «name + code».
  * **`PipelineStage.count` is optional** — ⛔ never compute one client-side: a figure
    derived in the component will eventually disagree with the server.
  * **`ListPage.description` is OPTIONAL, and omitting it is a decision** — decision 169
    ruling 2 rules `/invoices` has no intro paragraph. ⛔ Every other caller passes one; a
    screen with no sentence saying what it is for is a screen nobody can place.
  * ⚠️ **`Pipeline` wraps every row name in its own `<bdi>` and publishes
    `data-pipeline-name`** — so a screen's own name-cell hook is redundant, and the spec
    reads the primitive's.
  * ⚠️ **`SidePanel` is a `role="dialog"`** — so an absence assertion about a
    CONFIRMATION dialog on a list screen must address it by its own test id, or it reads
    the panel it has just opened.
  * ⚠️ **Run `prettier` from `apps/web`, never from the repo root** — the root config
    resolves different quote preferences and rewrites a whole web file.
  * **A list that ends in a totals row uses `Pipeline`'s `totals` slot** — the caller
    supplies every figure already formatted. ⛔ Never summed in the primitive: that would
    be a second arithmetic for a figure the server owns, free to disagree with it.
  * ⚠️ **`Pipeline` publishes its `testId` as `data-pipeline` and `data-pipeline-table`**,
    not as `data-testid` — a spec scoped to the old hook finds nothing.
  * **The data comes first and the create form opens in a side panel** behind a button
    that NAMES its object («+ مطالبة جديدة», never «+ جديد»).
    `npm run check:form-first-viewport` declares the screens that still open on a form and
    refuses a new one by name; a screen leaves that list by being FIXED, never re-declared.
    It started at seven — every one a screen the owner's walk names — and is **three** since
    `/information-assets`, `/vendors`, `/knowledge-base` and `/bcp-dr-plans` moved onto
    their templates.
  * **⚠️ Which of the four a screen is, is a MEASUREMENT.** `npm run check:section-5-worklist`
    declares the template per route from the owner's own table, and one row has been
    corrected against it: `/audit-trail` is `SettingsPage` and not the list template,
    because a row of the staged-list primitive requires a name, a stage and a
    days-in-stage figure and an audit entry has none of the three. ⛔ A correction states
    its measurement in the row; her note about the screen is never edited.
  * **⚠️ `template-adoption.py` strips comments before it matches** — it used to read a
    comment NAMING a template as using one, in both directions: a screen that merely
    mentioned the staged-list primitive read as wearing it, and `/audit-trail`'s comment
    explaining why the list template does *not* fit made the worklist report that it did.
    ⛔ The stripper keeps every newline, because that gate's form-first measurement
    compares the LINE of a create form against the line of a table.
  * **`ListPage` has ONE optional slot, `above`** — for an action-failure banner or a
    figure row between the head and the list. ⛔ Not `Pipeline`'s `loadError` (an act was
    refused, the list loaded fine) and ⛔ never a create form, which is the defect the
    template exists to prevent.
  * **🔴 A RECORD SCREEN'S BACK BUTTON IS THE SHELL'S BREADCRUMB.** `AppNavbar` draws one
    on every screen from `RecordTrailProvider`, so a hand-rolled back control is a second
    affordance beside it. Publish `usePublishRecordTrail([parent, thisRecord])` — and
    **the trail MUST end with the record itself**: `Breadcrumb` links a crumb only while
    `crumb.href && i < crumbs.length - 1`, because the last crumb is the page the reader is
    on (182/6). A one-crumb trail renders as plain text and the reader gets NO link.
    ⚠️ And a crumb names its DESTINATION (`navClaims`), never «back» — so the label and
    the href cannot disagree, which is what the old buttons could do.
  * **🔴 `Pipeline`'s `rows` TAKES `null` FOR «NOT ARRIVED» AND `[]` FOR «NONE» — AND THEY
    ARE DIFFERENT SENTENCES.** `null` renders `labels.busy`; an empty array renders the empty
    state. Measured 2026-12-12: NINE conversions in this message passed `[]` for a list that
    had not loaded, so a reader was told «there are none» while the request was still in
    flight — a false claim, and the loading state the frontend directive requires, gone.
    ⚠️ **Nothing would have caught it**: `check:four-states` reads the source and finds
    `labels.empty`, and every spec mocks its route so the list is there by the first
    assertion. eslint naming `SkeletonList` as an unused import is what surfaced it.
  * **⚠️ A ROW-ACTION BODY THAT READS A DOZEN PIECES OF PAGE STATE IS A LOCAL ARROW CONST,
    NOT A COMPONENT** — the `/employees` call, where a component would need a dozen props to
    say what the closure already says. And it must be an ARROW: a hoisted `function`
    declaration is checked without assuming the `if (!user) return null` above it ran, so
    `tsc` reports every `user.x` inside it as possibly null.
  * **⚠️ `SettingsPage`'s STRIP AND `description` ARE BOTH OPTIONAL.** A settings screen with
    ONE subject passes `tabs: []` and gets the shared head with no band of navigation over
    nothing — the same widening `Pipeline`'s strip earned for `stages: []`. And a screen with
    no intro in the dictionary omits `description`, the identical argument
    `ListPage.description` won under decision 169 ruling 2: a template narrower than the
    `PageHeader` it wraps is a template that gets worked around. ⛔ Omitting either stays a
    decision about a screen, never a default.
  * **🔴 A COMMAND THE CREDENTIAL GUARD BLOCKS MUST BE RE-RUN WHOLE, NOT RE-TYPED.**
    Measured 2026-12-12: `enforce-credential-safety` refused a command because a spec is
    called `password-change` and the word sat beside a `>` redirect — the recorded false
    positive. Splitting the command to satisfy it correctly is right; rebuilding the spec
    LIST from memory dropped that name, and six tests went unrun and were pushed red. A
    guard's restructure is exactly where a name gets dropped.
  * **🔴 A `page.reload()` RESETS THE OPEN TAB** — it is client state, not a URL. Four
    recorded sites now. Re-open the pane after any reload, or the next assertion reads the
    default pane and reports a missing element on a good screen.
  * **⚠️ A HEADING THAT BECOMES A TAB LABEL BREAKS EVERY `getByRole('heading')` ANCHOR** —
    and the failure reads exactly like a page that did not render. Anchor on the screen's
    own title instead; on an ungated route that is the one thing every reader gets.
  * **🔴 AN OPEN COMBOBOX OWNS ESCAPE BEFORE AN ENCLOSING MODAL DOES — AND THE HAND-OFF IS
    AN EXPLICIT FLAG.** `components/ui/escape-claim.ts`. Measured 2026-12-12: the create
    forms moved into `SidePanel`, a modal listening on `document`, so a reader dismissing an
    `EntitySearch` suggestion list lost the whole form. ⛔ Two simpler fixes were built and
    measured NOT to work — the panel reading the target's `aria-expanded` (React flushes a
    discrete event before it reaches `document`, so the attribute already says «false») and
    the control calling `stopPropagation()` (React attaches at the root container). The
    control marks the native event; any modal above it stands down for that keystroke.
  * **🔴 A COMPONENT THAT RENDERS A TEMPLATE MUST NOT RETURN EARLY ABOVE IT.** `KycQueue`
    returned the «nothing needs work» sentence before `ListPage`, so the page's `above` — the
    load refusal and the reduced-capability alert — went with it, and a 403 read as «the queue
    is empty». Let the template render the empty sentence through `labels.empty`.
  * **⚠️ `loadError` GOES TO THE LIST, NOT ALSO TO `above`.** `Pipeline` renders it itself,
    so passing both prints the refusal twice — caught as a strict-mode violation on both
    legal-value screens.
  * **🔴 A CONVERSION MUST RUN EVERY SPEC THAT NAVIGATES TO THE SCREEN, NOT THE ONE NAMED
    AFTER IT.** Measured 2026-12-11: `/employees` moved its create form into the row panel
    and `person-and-login.spec.ts` — five tests sharing a `fillPerson` helper — was left
    red, because that conversion ran `employees.spec.ts` only. `grep -rln '<route>' e2e/`
    is what answers «which specs reach this screen».
  * **⚠️ A COLLECTION TAB'S ACCESSIBLE NAME INCLUDES ITS COUNT.** `Tabs` renders the count
    beside the label, so `getByRole('tab', { name: label, exact: true })` finds NOTHING on
    a tab carrying one — which reads exactly like a missing tab. Keep `exact` where the
    count is `null` and drop it where it is a number, with the reason beside each.
  * **⚠️ AN UNUSED IMPORT OR HELPER AFTER A MOVE IS A BEHAVIOUR QUESTION.** Converting
    `/employees/[id]` dropped ITEM 8's refused-lists line and the `SkeletonList` loading
    state — two of the four states — and eslint naming `listsMissing` and `SkeletonList` as
    unused is the only reason either was noticed.
  * **🔴 A TAB HELPER MUST BE ANCHORED, AND MUST HOLD BOTH LANGUAGES.** `goto` resolves
    before a record read does and the tabs render only once there IS a record — so a bare
    `count()` on a tab returns 0 on a good screen, which `no-restricted-syntax` refuses by
    name. Use `anchoredCount(tab, page.locator('[data-record-tabs]'))`. And a spec that
    runs the screen in Arabic needs the Arabic label: hold both and THROW when neither is
    found, because a helper that quietly does nothing leaves every later assertion reading
    an unopened pane.
  * **🔴 A BILINGUAL TEST THAT READS A RECORD'S NAME PROVES NOTHING ONCE THE NAME IS THE
    RECORD'S OWN IDENTIFIER.** `/policies/[id]`'s `<h1>` is the policy number now, identical
    in both languages — two `part-h` tests had been asserting «Policy Details» /
    «تفاصيل الوثيقة» there. ⛔ Do not swap in the new string: re-point at a word that
    genuinely differs between the two, or the test is bilingual in name only.
  * **⚠️ A RECORD'S NAME IS IN TWO PLACES BY DESIGN — THE HEAD AND THE BREADCRUMB'S LAST
    CRUMB.** `Breadcrumb` REPLACES the screen crumb rather than following it, so the trail's
    tail IS the record. A page-wide `getByText(name)` therefore matches twice and fails
    strict mode on correct code: scope an anchor to `[data-record-head]`.
  * **⚠️ SPLICE AN INTRICATE CELL BYTE-FOR-BYTE; DO NOT RETYPE IT.** Measured twice on
    2026-12-11: rewriting `/prospects/[id]`'s loader from memory invented two dictionary
    keys (`prospdNotFound` against the real `prosdNotFound`), and a first draft of
    `/vendors/[id]`'s DPA cells guessed `vendApproved`/`vendNotApproved` against the real
    `vendYes`/`vendNo`. `tsc` caught the first; only reading the file caught the second.
  * **⚠️ A BASE-SHAPE PROBE WHOSE SUBJECT LEAVES THE POPULATION IS EMPTIED AND RENAMED,
    NEVER DELETED OR LOOSENED.** A loosened probe can no longer tell a `Button` from a
    hand-styled control; a deleted one loses the record. Assert the ABSENCE, anchored on
    whatever replaced it — `/claims/[id]`, `/customers` and `/rfqs` all did this.
  * **⚠️ `vitest --root apps/web` FROM THE REPO ROOT FAILS TWO TEST FILES AT COLLECTION**
    — 880 tests against 889, which reads exactly like a regression. Run it FROM `apps/web`,
    the same rule Playwright already has here.
  * **🔴 `check:typed-identifiers` READ AN ELEMENT AS 8 LINES AND AN ARROW FUNCTION
    TRUNCATED IT.** Measured 2026-12-11: `/consent`'s data-subject id field spread its
    `aria-label` ternary over five lines, so the self-closing bracket fell outside the
    window and the fallback `>` matched the one inside `onChange={(e) =>` — cutting the
    element off before its own `required`, so the REQUIRED budget read 0 while a required
    typed identifier was on screen. **Converting the screen SHORTENED the element, which
    is the only reason it surfaced** — the mirror of that gate's own recorded fear. It
    reads 16 lines now and skips a `>` preceded by `=`; ⛔ still a matcher, not a JSX
    parser. And a site whose reason is already measured in
    `typed-identifier-sources.py`'s `PARTLY_CLOSED` is IMPORTED from there rather than
    re-declared, so the judgement has one home and a stale excuse cannot outlive its fix.
  * **⚠️ MOVING A ROW'S ACTS INTO A COMPONENT CAN DROP A `trim()`.** `/dsr`'s page held
    `val`/`ref` accessors that trimmed before BOTH the guard and the send; reading the raw
    prop in the component would have enabled seven buttons on a whitespace-only entry and
    then sent the spaces. eslint found it by naming the two helpers unused — **an unused
    helper after a move is a behaviour question, not a tidy-up.**
  * **⚠️ A `cells` ARRAY LITERAL NEEDS A `key` PER JSX ELEMENT.** `Pipeline` wraps every
    cell in its own keyed `<Td>`, so the runtime is fine — but `react/jsx-key` is static and
    reads the array, and a FRAGMENT takes a key only as `<Fragment key=…>`, which the `<>`
    shorthand cannot carry. Measured 2026-12-11 converting `/screening-matches`, whose
    matched-name and list-entry cells are each a name plus two quieter lines.
  * **⚠️ A ROW-ACTS COMPONENT'S STYLES BELONG BESIDE THE COMPONENT, NOT UNDER `app/`.** A
    file in `components/` importing from a ROUTE directory is a dependency pointing the
    wrong way; `/screening-matches`' shapes moved to `components/compliance/` with it.
  * **⚠️ `PipelineRow.name` IS A `string`; `meta` IS A `ReactNode`.** So a BADGE beside a
    record's name — decision 128's study-licence stamp on `/documents`, for one — goes in
    `meta`, where it keeps its own style and its test hook. ⛔ Flattening it into the name
    string loses both, and the name is also what a row's `href` wraps.
  * **⚠️ A SPEC THAT SCOPES ITSELF WITH `locator('form').filter({ has: heading })` READS THE
    STRUCTURE, NOT THE BLOCK.** Measured 2026-12-11 on `/documents`: its classification
    heading shipped INSIDE the `<form>`, so that locator worked; putting the screen on
    `ListPage` made the heading a sibling of the form — which is where a heading naming a
    whole block belongs — and the locator matched nothing, failing a correct screen. ⟶ Scope
    an in-block absence by TEST ID: it says which block is meant and survives a re-layout,
    which is the whole reason the assertion is scoped in the first place.
  * **⚠️ A layout claim needs a test that reads the COMPUTED layout.** `/screening-health`'s
    ten cards were moved onto a grid, the grid was then planted away, and all 25 of that
    screen's tests passed — they are about content. Assert the computed
    `grid-template-columns` track count at a wide AND a narrow viewport: that proves the
    columns, the collapse, and that `auto-fit` rather than a media query is doing it.
    `dashCardGrid` is the table-sized grid (26rem floor); `dashSupportGrid`'s 13rem is for
    a figure and `dashHalfRow`'s two fixed tracks put two tables side by side on a phone.
  * **🔴 A page that only MOUNTS a component is invisible to every gate that reads page
    files — three of them, one cause.** Message 70 §5 merged `/settings/users`,
    `/settings/roles` and `/settings/duty-segregation` onto one page, and the three
    routes became one-line mounts: `four-states.py` read them as having no load-error
    branch, `template-adoption.py` read a 1,226-line screen as an 18-line stub on no
    template, and `generate-screen-permission-sets.mjs` rewrote the permission map with
    five codes fewer. All three follow a mount now.
    * ⛔ **But not with a general child walk, and the reason is an access scope.** A
      two-level walk in the permission generator added **50 slots** across many screens —
      each a code those screens really do ask about — and `grantScreen` hands out a
      screen's codes, so widening that map widens what one click GRANTS. The rule fires
      only where the page asks about no permission and mounts exactly one component.
      `four-states.py` may walk freely: it grants nothing, and a deeper walk can only
      remove findings.
  * **Motion is specified, and §2 of message 70 built the four pieces that were not.**
    A side panel slides in (two keyframes — `translateX` does NOT follow the writing
    direction, only `inset-inline-end` mirrors); a hero figure counts up in 700ms through
    `KpiTile`'s `countTo`/`formatValue`; a pressable surface lifts 2px on hover; and the
    sign-in screen's blocks rise in on the board's own 300/420/520/620/720ms stagger
    behind two counter-rotating orbit rings; and a chart draws in over 640ms — a `Ring`'s
    arc, and bars growing from the start edge with an 80ms stagger.
    * **🔴 Anything that grows uses `growFromInlineStart()`, never a `scaleX`.** A `scaleX`
      needs a `transform-origin` and CSS gives that property PHYSICAL keywords only, so
      every `scaleX` growth is right in one writing direction and backwards in the other —
      which the stepper's completed join was, under a comment claiming it mirrored itself.
      `ws-grow-inline` animates `inline-size`, which is logical by construction.
      ⛔ `ws-grow` stays in `globals.css` because it is copied byte-for-byte from
      `docs/design-system/components/bundle.css`; it simply has no callers.
    * ⚠️ **`--transition-draw` already carries its easing** (`640ms var(--ease-out)`), so an
      `animation` shorthand that adds `var(--ease-out)` names a timing function twice and
      the browser drops the WHOLE declaration — present, and doing nothing.
    * **🔴 A hover is a stylesheet class, never an inline style.** `:hover` is not
      expressible in an inline style object, which is why `grep ":hover" globals.css`
      returned exactly ONE match before §2 — a fallback for unstyled buttons — while the
      design system specified a hover for cards, tiles, rows, rail items and inputs.
      `.ws-lift` and `.ws-nav-item` are that layer. ⛔ **And an inline declaration beats a
      stylesheet rule**, so a hover may only touch properties the element does not declare
      inline: the lift is `transform` + `box-shadow` for exactly that reason, and the
      primary button's specified hover COLOUR is still unbuilt because `Button` sets its
      `background` inline.
    * **🔴 An entrance that holds `opacity: 0` makes every axe run racy.** `.ws-rise` plus
      `animation-fill-mode: both` held the sign-in fields invisible for their own delay,
      and axe reported **58 serious contrast violations on a correct screen** — at zero
      opacity the ratio is 1:1. Wait with `e2e/support/entrance.ts`, which keys on
      `ws-rise` BY NAME because the orbit rings are infinite and «all animations finished»
      would hang. ⚠️ It is shared because **`/signup` resolves to `/login`**.
    * ⛔ **Under `prefers-reduced-motion` all of it is instant, not absent** — the global
      block in `globals.css` collapses every duration, and the only piece that has to ask
      `matchMedia` itself is the count-up, because a `requestAnimationFrame` loop has no
      CSS duration to collapse.
* **Every field whose value set is knowable is declared in
  `npm run check:known-domain-fields`** — owner decision 195 ruling 5, «every field whose
  value is known becomes a searchable pick-list». ⛔ That question cannot be matched:
  `legalName` and `sector` are both optional `@IsString()` text, and the difference is
  that one is a name and the other is a classification somebody publishes. So the
  population is DECLARED with each field's official source and one of three states, and
  the gate checks what it can — a `picked` row must name a reference file that exists AND
  its mechanism, and the screen must name both.
  * **`PickList` for a list the screen already has, `EntitySearch` for a table the server
    has.** Using one where the other belongs is the expensive mistake — a `PickList` over
    customers would hold every customer in the browser; an `EntitySearch` over the twelve
    governorates would ask the server for a list that never changes.
  * **⚠️ A closed list over a register you cannot verify is WORSE than the free text.** A
    broker whose bank is missing from the list cannot record the account at all. That is
    why `pcBankNameLabel` is `blocked` — and measured, not for the reason first written:
    the register IS in the product (`GET /reference-data`'s `banks`), but that route is
    gated on `provider.office.register`, which a broker does not hold.
* **No stored value is rendered raw — `npm run check:rendered-stored-values`, budget
  ZERO.** Her walk said it once («و بتطلع في عمود المفتاح انجليزي»), it was fixed on
  `/portfolio-analysis`, and §7's sweep found the SAME column raw on `/planning-export` —
  the identical four breakdowns from the identical api shape. A repair on one screen says
  nothing about its sibling, so the sweep is a gate.
  * ⚠️ **It is not `template-adoption.py`'s column**, which over-reports by design: 9 of
    its 11 hits were a `data-*` test hook, a `<select>`'s `value`, or a React key in a
    template literal. A render is `{x.field}` NOT preceded by `=`.
  * ⚠️ **And the dictionary is clean**: 5,175 Arabic keys, 9 whose Arabic equals its
    English — em dashes, pure interpolations, product names, and the language switcher
    naming each language in its own.
* **Every route is reached by some spec — `npm run check:route-coverage`, budget ZERO.**
  §8's own figure started at 109 of 111, and the two it named — `/cross-sell/[id]` and
  `/up-sell/[id]` — had no spec at all, sitting behind list specs that stopped at the
  list. ⚠️ It reads every path LITERAL rather than `goto(` arguments: a spec driving its
  routes from a loop variable covers them, and a matcher anchored on the call site
  measures how a test is written rather than what it visits.
* **`e2e/every-route-both-themes.spec.ts` is the both-themes proof.** It walks the route
  list off the FILESYSTEM and asserts, per route per theme, that the shell renders and
  that no control paints a colour in no token.
  * ⚠️ **A hard-coded UA-colour list is the wrong shape** — it has to know each element's
    UA default and know it per theme. Two detectors built that way both passed against a
    plant. Resolve the tokens at runtime and ask whether the painted colour is among them.
  * ⚠️ **The DARK run is the one that can tell the difference**: in light,
    `--surface-card` resolves to the same white the UA paints an `<input>` with.
  * ⛔ **And it cannot see a surface that only renders with data** — the fixtures are
    empty by design. That half is `check:ua-default-surfaces`, which reads the source.
* **⚠️ A filter control takes `Field` inside `FilterBar`, never its own label stack.** The
  defect is always the same: a `flex-wrap` row whose children each declare
  `flexDirection: 'column'`, so each sizes itself, a two-line label makes its neighbour
  ride high, and wrapping goes ragged — «بدها تمشي ع قريد واحد و مستوى واحد». ⛔ And a
  control inside a `Field` carries NO `aria-label`: the field owns the accessible name,
  and an `aria-label` replaces it rather than adding to it.
* **⚠️ Gates that read source strip comments first — three of them learnt it the hard
  way.** `check:raw-controls` has been tripped five times by a comment quoting `<button>`;
  `template-adoption.py` read a comment naming a template as using one, in both
  directions; and `check:css-properties` refused a branch over a comment explaining that a
  token's value «can be `var(--other)`». The first two were fixed per-site by rewording,
  which is a fix for one comment rather than for the class. The last two now strip, and
  ⛔ the stripper keeps every newline, because both gates report LINE NUMBERS.
* **Two `.styles.ts` modules are the app's chokepoints** — `components/lead/lead.styles.ts`
  (imported by 83 pages) and `components/auth/auth-form.styles.ts` (87). They became the
  de-facto design system by accident, so a customers page importing `cardStyle` from a
  *lead* folder is normal here. Both now read tokens only, and their **export names and
  shapes must stay stable** — changing one restyles (or breaks) dozens of pages at once.
* **The sidebar renders from permissions, not roles.** `components/app/AppNav.tsx` gates
  each of its 69 links on `user.permissions` from `/auth/me`, grouped under 9 bilingual
  headings, with codes taken from each destination route's own `@RequirePermissions`.
  **`/settings/security` is deliberately ungated**: it is self-service MFA enrolment, and
  `MfaRequiredGuard` 403s every other screen until a user enrols, so gating it on the
  admin-only `security-config.read` would lock out ten of the eleven roles.
* **A status enum becomes readable text in exactly one place.**
  `lib/policy/policy-status.ts` exports a `Record<PolicyStatus, TranslationKey>`,
  so adding a status is a compile error rather than a raw token on a screen.
  The policy list and policy detail pages both read it. They previously did
  not: the detail page carried its own `Record<string, string>` pair listing
  two statuses that do not exist (`PLACEMENT_REQUESTED`, `CHECKED`) and missing
  four that do — including `ACTIVE`, the state every completed policy ends in,
  which therefore rendered as the literal token in both languages.
  `lib/lead/lead-status.ts` is the same fix for `LeadStatus`, whose detail page
  listed four of five statuses and rendered `DISQUALIFIED` raw. Sixteen
  `Record<Enum, TranslationKey>` maps now cover the enums a user reads. Follow
  the same shape for any other one.
* **Every screen is bilingual — 93 of 93**, the 89 under `app/(app)/` plus the four
  `(auth)` screens that render before anyone is signed in. Copy lives in
  `lib/i18n/translations/`, one namespaced dictionary per domain (`auth`, `nav`,
  `leads`, `customers`, `rfq`, `policy`, `complaints`, `customer-service`, `pdpl`,
  `finance`, `compliance-screening`, `compliance-risk`, `dashboards`, `operations`,
  `detail-pages`, plus `common`), merged into one flat `TranslationKey` union by
  `lib/i18n/translations.ts`. **2,705 keys per language, AR and EN in exact parity.**
  Key names are semantic and per-domain prefixed (`leadsAddButton`, never the English
  phrase); Arabic is written as Arabic, not translated from the English, and an
  unsourced term is marked `TODO(arabic-terminology)` in place rather than guessed.
  Add a new screen's copy to the dictionary its domain already owns — a page-local
  `Record<string, string>` of labels is the exact defect the status modules above
  exist to prevent, and `tsc` cannot see it.
  **The 403 permission-denied branch is wired**, at 86 `t('*NoPermission*')` call
  sites across 74 files; no `*NoPermission` key is left unreferenced. The shape is
  always `err.status === 403 ? t('<screen>NoPermission') : err.message`, so the
  translated string is reached only for a permission denial and a real API error
  still surfaces its own message.
  **The merged namespace is now tested, not assumed.** `translations.test.ts` asserts
  three things the prefix convention only promised: every dictionary file on disk is
  covered, every key is declared in exactly one file, and every file is at exact AR/EN
  parity. It was written because four `commChannel*` keys were declared in **both**
  `rfq.ts` and `customer-service.ts` — the later spread won, so `rfqs/[id]` rendered
  the communications screen's "Phone call"/"Customer portal" instead of its own
  "Call"/"Portal". `tsc` cannot see a collision: both sides are `string`, and the
  merged object is simply the last writer's value. The RFQ set is renamed `rfqComm*`.
  **Hint text and accessible names are covered too.** The app holds **27**
  `placeholder` literals: **13 carried English prose and now read from the dictionary**;
  the other **14 are format examples** (`"17500.000"`, `"+962-7-..."`, a UUID sample)
  and are deliberately left alone — `lib/i18n/format.ts` pins Arabic to `'ar'`, not
  `'ar-JO'`, precisely so numerals stay Western, so an AR key would be byte-identical
  to its EN twin. Separately, **30 template-literal `aria-label`s were English**
  (`` `Confirm access for ${name}` ``) and now interpolate through `t()`'s `params`
  argument; these are screen-reader-only, so axe never caught them — it checks that an
  accessible name *exists*, not what language it is in. Keep an `aria-label` and the
  visible label of the same control in the same language: a screen reader and the
  screen disagreeing is the defect this closed. Four `label=` props on
  `/financial-report` (`"1–30 days"` and its siblings) were the last on-screen
  literals, sitting between two `Figure`s that already read from the dictionary.
  English interleaved with interpolations was the last category — **32 sites across
  17 files**, invisible to a bare-JSX-text scan because the text node itself contains
  `{`. All are wired; the app now has **no English left outside the dictionaries**.
* **A validation failure travels as a RULE CODE, and the web owns the words** — owner
  decision 172, 2026-11-29. ⚠️ The claim above was always about LITERALS in the web
  source, and it was true; what it could not cover is text the SERVER sends. Measured:
  `err.message` was rendered at **290 sites across 142 files**, so a mistyped premium
  printed `premium must be a decimal string with at most 3 decimal places` — the
  ValidationPipe naming one of our own columns, in English, on an Arabic-first screen.
  `apps/api/src/common/validation-failures.ts` is the pipe's `exceptionFactory`: it sends
  `code: 'VALIDATION_FAILED'` and `fields: [{ field, rule, params }]`, where `rule` is the
  **decorator's own constraint name** and `params` its arguments read from
  `getMetadataStorage()`. `apps/web/lib/i18n/field-error.ts` is the one map from a rule to
  one of her 34 sentences in `translations/errors.ts`, with `{الخانة}` filled by **that
  screen's own label for that field**. ⛔ Nothing reads `err.message`, because matching on
  prose makes a sentence a wire format; ⛔ `message` stays an array, because three things
  discriminate on its shape. `npm run check:error-sentences` fails if a rule in use has
  neither a sentence nor a written reason — **and, since message 62, if any site renders
  the server's own text at all.** ⚠️ **AND THE 290 ABOVE IS A RAW GREP:**
  `scripts/measurements/raw-server-text.py` masks comments and string bodies before
  counting, because `field-error.ts` and `api-client.ts` carry comments that QUOTE the
  idiom being removed. The figure that could actually reach a reader was **281 across 123
  screens**, and **message 62 took it to ZERO on 2026-11-29** — no screen renders the
  api's prose. Six
  `.message` reads are DECLARED EXEMPT with an asserted COUNT each: the wire boundary
  itself, a password-reset SUCCESS body, and the System/Security Administrator's own
  `diagnostics.view` detail. ⛔ A new site in an exempt file is NOT exempt by
  inheritance — the count is what makes that fail by name.

  🔴 **AND ITS ZERO IS TRUE OF `.message` AND NOT OF THE PRODUCT — measured 2026-11-30.**
  That census hunts reads of an error's `message`. It cannot see the api's own English
  arriving on a **200 body**: `/vendors/[id]` renders `readiness.reasons.join(" ")` through
  `vendNotReadyWithReasons: 'غير جاهز: {reasons}'`, an Arabic frame around sentences
  `computeDataShareReadiness` writes in English — and the gate reports **0 sites and exits
  0** over it. ⛔ The gate is NOT widened here: a 200-body census is a different population
  and declaring it is a ruling rather than a build. What is recorded is that «zero» answers
  the `.message` question, so a screen can still show the server's prose if it arrives as
  data. Decision 172 has no sentence for those reasons and decision 179 does not rule them,
  so they stay an EMPTY CELL.

  **And what falls through to «حدث خطأ ما» is counted, by owner decision 178 — and it is a
  GATE now rather than a measurement, by owner decision 180.**
  `scripts/measurements/domain-refusals.py --check` is the inventory and the ratchet, and
  **the uncoded figure is ZERO as of message 68 §2 (6 December 2026)** — 475 refusals in the
  three statuses with no sentence, **475 of them carrying a code**, `UNCODED_BUDGET = 0`, and
  438 codes declared on each side of the wire. ⟶ **A new 4xx raised with a reason and no
  `refusal('CODE', …)` wrap fails the gate by name.**

  ⚠️ **AND IT NAMES THE SITE IT REFUSES ON** — file, line and the start of the sentence, capped at
  twenty with the remainder counted. It did not until 6 December 2026: a planted uncoded refusal got
  «1 uncoded refusals against a budget of 0» and the rule, with nothing to go on across 103 files.
  `check:load-error-way-forward` exists here to say that an error which does not name what to fix is
  a dead end, and a gate's own output is held to the standard it enforces.

  ⚠️ **AND CODING A REFUSAL CAN INVERT A TEST THAT ASSERTED ITS ABSENCE.**
  `user-admin.e2e-spec.ts` asserted the unknown-branch 422 carried NO `code`, with a comment saying
  the sentence «predates the coded census» — true when written, and false the moment §2 coded it.
  Found by CI, corrected to `UNKNOWN_BRANCH`, and the test is stronger for it: its subject is that
  the two 422s are each distinguishable, and two codes distinguish them better than one code and one
  absence. ⟶ **When you code a refusal, grep the test tree for an assertion that its code is
  absent** — `toBeUndefined()` on a `code` field is the shape to look for.

  The history is kept because the figure's value was making it visible. It read **461 refusals,
  26 coded, and 435 in 393 groups still reaching a reader as her #32** — 400, 403 and 422 all
  fall to `refusalSentence`'s `default` branch, while 401 and 404 have sentences and a 409 gets
  #29, which is right for a concurrent edit and wrong for a duplicate. ⚠️ **390 of the 418
  groups were a SINGLE site and the hundred largest covered only 31%** — the measurement the
  owner read before WITHDRAWING decision 178's answer sheet: **decision 180 ruling 1 hands the
  refusal sentences to the engineer, per site, and ruling 4 records every one in
  `docs/arabic-written-by-engineer.md`.**

  🔴 **AND THE LAST «435» WAS 432, BECAUSE THE MATCHER WAS CASE-SENSITIVE.** Its code test was
  `refusal\(`, and `license-gate.service.ts` imports the helper as `refusal as codedRefusal` —
  it owns a LOCAL `refusal(act, standing)` that composes the English. So message 67-B's three
  licence codes were counted as UNCODED for a whole message: the gate green, the codes right,
  the census saying their reason was lost. **Third instance of this file's own blindness class**
  (`{ code: 'X' }`, then `@RequirePermissions(CONSTANT)` in the permission-mark spec, now an
  ALIAS), and the matcher reads any identifier ENDING in `refusal`/`Refusal` now.

  🔴 **AND THE REGISTER CHECK DECISION 180 RULING 4 RESTS ON WAS A CLAIM IN A COMMENT.** The
  gate's own docstring said it checked that every engineer-written sentence is registered and no
  ratified one is; the code read the file and printed two counts. It is built now — and on its
  first run it read all six RATIFIED codes as claimed, because the register names them in prose
  to DISCLAIM them, so it reads the first CELL of a table row, which is what that file's own
  «كيف يُقرأ «الموضع»» section says a row is.

  ⛔ **AND A SENTENCE CARRIES A SLOT ONLY FOR A FIGURE** — a bound or a minimum, which prints as
  a number. ⛔ Never a state or an enum member: `domainRefusalParams` passes params through
  untouched, so the token would reach an Arabic reader.
  `apps/web/lib/i18n/domain-refusal-slots.test.ts` checks both directions by shape — a slot the
  api never fills, and params sent for a sentence with no slot.

  ⚠️ **AND AN ARTICLE NUMBER INSIDE A REFUSAL SENTENCE IS WRITTEN IN WESTERN DIGITS.**
  `npm run check:eastern-digits` refused eight of message 68 §2's own sentences by name and line
  — art. 15/d/4, 15/d, 15/d/5, 22/s, 4/a and CBJ Instructions No. 9 of 2026, every one a legal
  citation written «المادة ١٥/د/٤» — against decision 146 ruling 1-أ, «كل رقم مكتوب في نصوص النظام غربي».
  ⚠️ The measurement is what settles it rather than a reading of her ruling: the shipped corpus
  already writes an article in Western digits at **fourteen** sites and «رقم 9 لسنة 2026» once, so
  the eight Eastern ones were introduced by that batch alone. Replace the DIGIT character for
  character and change no word, which is the gate's own instruction. ⛔ And the Arabic PROSE of
  `docs/arabic-written-by-engineer.md` keeps its Eastern digits — that document is documentation,
  not system text; only the quoted sentence cells must match what ships.

  ⚠️ **AND `scripts/from-empty.sh` PINS THE CATALOGUE TOTAL, THE PLATFORM-SCOPED COUNT AND THE
  MAKER/CHECKER CONSTRAINT COUNT — three figures one batch can move together.** It is the fifth
  place the total is fixed and the only one the others cannot see, because it counts what a
  database reaches FROM NOTHING. ⛔ Moving only the pin CI printed is how a second red run happens:
  on 2026-11-30 three rulings minted one code each, and the three pins failed across two runs.

  🔴 **AND THE REPORT CALLED A REPAIRED SITE LOST, WHICH IS THIS GATE'S OWN LESSON ONE LAYER
  UP.** It printed «172: NOT COVERED — the reason is LOST» on every uncovered STATUS, including
  on a group that now carries a code AND a sentence: that line is true of decision 172's
  thirty-four FIELD sentences and says nothing about decision 180's per-site map, so 26
  repaired groups were described as lost. A second line now names the mechanism that covers
  each group. ⚠️ The matcher had already made the same mistake once — it looked for
  `{ code: 'X' }` while `refusal()` puts the code FIRST, so every converted site scored as
  uncoded while the gate reported green. **A gate that cannot see the repair reports the repair
  as the regression**, and the REPORT is the harder place to notice it, because nothing fails.

  ⛔ And the JSON is written only with `--json <path>` rather than committed, because a derived
  artifact that goes stale is the one somebody reads instead of re-running.
* **A screen never discriminates on the api's PROSE either.** `/settings/email`
  recognised «this deployment has no OAuth application» by `message.includes(...)`, so
  rewording that sentence for clarity would have silently stopped the screen recognising
  its own case. The api sends `code: 'EMAIL_OAUTH_APP_NOT_CONFIGURED'` now, and
  `apps/web/test/email-gap-code.test.ts` reads BOTH workspaces and compares — ⛔ `apps/web`
  does not depend on `apps/api` and must not start, so a copied literal pinned by a test
  is the most the two can share.
* ⚠️ **AND WHAT THE api's OWN REASON SAID IS LOST, WHICH IS REPORTED RATHER THAN HIDDEN.**
  «art. 3/a» on a refused office registration, which column an import mapping was
  missing, «OFAC is unreachable» (the PROVIDER is down rather than this system), and the
  password pair — «used recently» and «current password is incorrect» — now read alike.
  Her thirty-four contain no sentence for any of them, so #32 is what her own ruling
  prescribes. ⟶ The repair is error CODES on the DOMAIN refusals, the way the email gap
  above got one: a build per refusal, and which ones are worth one is the owner's call.
* **The line above a form, the marking and the focus** — owner decision 176 ruling 2,
  2026-11-29. When **two or more** fields are wrong the form shows
  «بعض الخانات تحتاج تصحيحاً.» above itself, each wrong field keeps its own sentence
  underneath, every wrong control carries `aria-invalid` plus an `aria-describedby` to
  that sentence, and focus moves to the **first** wrong field in document order. ⛔ The
  line never replaces the per-field sentences — her own clarification — and ⛔ the marking
  is not colour alone: `fieldErrorStyle` carries an inline-start BAR, a shape.
  `apps/web/lib/i18n/use-field-errors.ts` is the one home for all four facts, so a form
  cannot ship three of them; `fieldSummaryLine` counts the map that was RENDERED rather
  than recomputing it, which is a stated departure from that ruling's engineer note.
  ⛔ A form uses that hook; `actionErrorText` is for an act with no fields of its own,
  and its body now delegates to `refusalSentence` rather than returning `err.message`.
* **Count-dependent copy goes through `tPlural()`, never a ternary.**
  `count === 1 ? '' : 's'` cannot express Arabic: `Intl.PluralRules('ar')` selects
  between **six** categories (zero / one / two / few / many / other) where English
  selects between two, so a ternary is a wrong answer for four of Arabic's six cases.
  `lib/i18n/plurals.ts` holds `PLURALS` — an object of CLDR-category forms per key —
  with its own `PluralKey` union and its own resolver, deliberately **separate from
  the flat `TranslationKey` dictionary**: a dictionary value is a `string`, a plural
  value is an object, and keeping the unions apart means `t()` cannot resolve a plural
  key to `[object Object]` and `tPlural()` cannot take a key with no forms — both are
  compile errors. `other` is the only mandatory form (CLDR guarantees it for every
  locale and count) and a missing category falls back **straight to `other`, never to
  a neighbour**: borrowing `few` for a missing `many` would hide the gap behind a form
  that is grammatically wrong for that count anyway. The category always comes from
  `Intl`, never from hand-rolled arithmetic. `plurals.test.ts` pins the Arabic
  boundaries (0, 1, 2, **3–10**, **11–99**, 100+) and that six counts produce six
  genuinely distinct strings.
* **Money renders through `formatMoney`, everywhere.** Four dashboards were printing
  `{rawValue} JOD` — an ungrouped, unformatted number with a hand-written suffix,
  bypassing the shared formatter entirely. They now read `JOD 37,500.000` like every
  other figure in the app. **⚠️ CORRECTED 2026-11-19: "everywhere" was NOT true, and the
  word was left standing with a marker beside it rather than quietly edited.** That sweep
  fixed the `{rawValue} JOD` SHAPE; a second shape it never looked at — an amount printed
  bare, with no suffix to grep for — was still on the dashboards, `/dashboards/financial`
  alone printing **nine**. **✅ MADE TRUE THE SAME DAY (message 49 §3 item 1), AND THE
  FIGURE IS STATED SO THE NEXT READER CAN CHECK IT RATHER THAN TRUST IT: 21 bare amounts
  across FIVE of the seven dashboards** — executive 4, financial 9,
  insurer-employee-performance 2, sales 3, kpi-dashboard 3 — now go through `formatMoney`.
  **AND `/dashboards/executive` WAS COMPOSED AGAINST `docs/design-system/components/
  ExecutiveDashboard` ON 2026-12-02 (message 66 §5)** — a hero `KpiTile`, two supporting
  tiles, a `Ring` beside a ranked `BarList` and a `SegmentedBar`, on the 12-column grid.
  ⛔ **The same eleven figures and the same queries**, each rendered exactly once and
  asserted by count; and each now carries its OWN «كما في …» clause from the api's
  `metricScope`, five of whose eleven entries are DERIVED from the sales and policy
  dashboards' own declarations. ⚠️ `scripts/measurements/dashboard-period-honesty.py`
  reads `MIXED / per-figure` for it now, and its report-only list fell from 7 screens to 6.
  **⛔ The other two are not an oversight**: `/dashboards/compliance` and
  `/dashboards/policy` render no money at all, and `/dashboards/claims` already formatted
  all eight of its amounts. ⚠️ AND THE COUNTS ARE DELIBERATELY NOT ROUTED THROUGH IT —
  `totalCustomers`, open claims, policy counts and the SLA timer totals are numbers of
  things, and `formatMoney` would stamp «JOD» on a number of people. **The claim is now
  true of the dashboards specifically**; it is not a claim about every screen in the app,
  and ⛔ it should not be widened into one without a sweep that measures the wider set.
* **A BREAKDOWN'S KEY IS A STORED VALUE, AND NO STRING SEARCH CAN FIND IT.** Three
  dashboards printed the key of a `Record<string, number>` the API sends —
  `COMPLIANCE_REVIEW`, `CONVERTED_TO_PROSPECT`, `EXCEPTION_RAISED` — under Arabic
  headings, in sixteen places. There is no English literal anywhere on those lines, so
  every hardcoded-string sweep was blind to them, and so were both existing shapes of
  `npm run check:raw-values` (one needs a property access, the other an array literal).
  **Fifteen of the sixteen had a shipping Arabic vocabulary the screen simply did not
  use** — no new words were needed. The guard learned the shape (`SHAPE C`) in the same
  commit, and found a fourth site nobody had named.
* **An unreferenced dictionary key is a question, not a verdict.** `policy.ts`'s 98
  orphans were audited one by one rather than deleted as debt: **15 were missing
  wiring** — the string they were written for was still hard-coded in the component
  that owns them — and **83 were genuinely dead**, superseded (`policyStatus*` by
  `policyState*`) or written for a UI that was never built. `policy.ts` is now at
  **zero** unreferenced; app-wide the count is **61, down from 159**. Audit before you
  delete: the cheapest way to lose a translation is to bin the key because nothing
  references it yet.
* **Enum values render through a `Record<Enum, TranslationKey>` map, never raw.**
  `POLICY_STATUS_LABEL_KEY` was the first; `INVOICE_STATUS_LABEL_KEY` and
  `RECEIPT_METHOD_LABEL_KEY` (`components/policy/FinanceSection.tsx`) and
  `DELIVERY_METHOD_LABEL_KEY` (`PolicySection.tsx`) now cover the three that were
  still printing their own tokens — `INVOICED`, `bank_transfer` — on screen, in Arabic
  too. A new enum member is then a compile error, not a token a user reads.
* **`GET /policies` answers three questions.** With `opportunityId`, the one
  policy placed from it; with `customerId`, that customer's policies; with
  neither, the book-wide list behind `/policies` — filtered **in the query** to
  what the caller may see (whole book for Placement / Manager / Executive /
  Policy Checking, own-customers-only for everyone else) and capped at
  `POLICY_LIST_TAKE`. The cap is only safe because the filtering happens in
  SQL; filtering a capped read afterwards lets the cap decide what the caller
  cannot see. Supplying both scopes is still refused.
* **🔴 AND `GET /opportunities`, `GET /rfqs` AND `GET /insurance-programs` ANSWER
  THE SAME WAY NOW (owner decision 150 ruling 1).** All three were
  `customerId`-only, so each screen opened from the sidebar with one sentence and
  nothing on it — the owner's second demo walk reported exactly that. With no
  scope they return the book-wide list, filtered **in the query** on the rule
  `/policies` already uses: a holder of `customer-file.all-owners.read`
  (Placement / Manager / Executive) reaches the whole book, everybody else is
  pinned to Customers they own. **No permission code was minted** — that family
  code is the one `assertCustomerVisible` has always consulted for these records.
  Each returns ONE envelope on every branch (`wholeSet` on the scoped ones), and
  the web clients unwrap `.items`, so every existing caller keeps its shape.
  ⚠️ **The RFQ list's old 422 on "neither filter" was load-bearing** and is still
  enforced, by the SCOPE rather than by a status code: a reader admitted only by
  the customer-file anchor holds no all-owners code and owns no customer, so the
  book answers them nothing. ⛔ Never consult the anchor on the book-wide branch —
  an anchor is per customer, and a list it widened is the blanket key door four
  refused.
* **🔴 A COVERAGE SCHEDULE WITH NO `effectiveTo` IS UNSUPERSEDED, NOT OPEN-ENDED
  (2026-11-26, decision 165 ruling 3).** `PolicySchedule.effectiveTo === null` is this
  model's version-chain terminator: the partial UNIQUE
  `PolicySchedule_one_open_per_policy` keeps at most one open row per policy,
  `policy-checking.service.ts`'s `currentSchedule` resolves what the insurer issued BY
  it, and an endorsement CLOSES it — writing `effectiveTo` — before opening a successor,
  with `assertEffectiveWithinCover` reading the open row's `effectiveFrom` as its floor.
  So null means *nothing has superseded this*, and it never meant *this cover has no end
  date*. The screen read it as the second and printed «بلا تاريخ انتهاء» a few lines under
  the policy's own «تاريخ الانتهاء: …», and the schedule-summary DOCUMENT printed
  «مستمر» / `ongoing` two rows under its own expiry cell — on a paper a customer
  receives. **⟶ An unsuperseded schedule's cover runs to `policy.expiryDate`, so that is
  the date both now show**, and `policySectionScheduleOngoing` keeps its own words where
  they are TRUE: a policy carrying no expiry date, which `Policy.expiryDate` being
  nullable permits. **⛔ THE SEED IS NOT WHERE THIS IS FIXED** — measured on dev, 32 of 32
  schedules are open and 32 of 32 of their policies carry an expiry date, and writing
  `effectiveTo` on the open row to fill the line would blind the policy check, remove the
  endorsement floor, and record every current schedule as superseded by nothing. ⚠️ **Two
  homes that name each other in their comments**: `PolicySection.tsx` and
  `policy-schedule-summary.template.ts`. **⛔ And `ClaimCard` is a third site that is
  already right** — `claimCoverageInForce` names the coverage VERSION and
  `claimCoverageOpenEnd` «مفتوحة» says that version is open, which is a true statement
  about the chain rather than a claim about the cover; its payload carries no expiry date
  to borrow, so do not "finish the sweep" into it. ⚠️ **And the unit test that should have
  caught this asserted the defect** — it pinned `ongoing` over a fixture whose policy
  expires in 2027 — so it is corrected in both directions rather than deleted, and the
  Playwright assertions read the expiry date OFF THE PAGE, because `formatDate` renders in
  the browser's zone and the fixtures are midnight UTC.
* **AND `check:bilingual-names` MATCHES THE INSURANCE LINE, NOT ONLY A NAME (2026-11-18).**
  It shipped covering `insurer.name` / `legalName`, and its own header already said the walk it
  came from was about the insurer *and the insurance line* — so `/rfqs/[id]`'s heading
  interpolated the line AS STORED, printing an English line to a reader who had just chosen the
  Arabic one, with the gate green beside it. A rendered `.insuranceLine` must now go through
  `lineDisplayName`. ⛔ `key=` / `value=` are NOT renders (`/rfqs/new`'s `<option>` is correct
  as written), and the five `LINE_DECLARED` sites are a **debt on the API** rather than an
  amnesty: measured, only `rfq`, `policy` and `insurance-program` send `insuranceLineAr`, so on
  the rest the Arabic name was never on the wire at all.
* **`check:seed-password-in-docs` covers ALL of `docs/` at budget zero (2026-11-18).** It began
  scoped to `docs/first-run.md` with `docs/phase-2-walkthrough.md` reported rather than fixed;
  that file now names `SAMPLE_USER_PASSWORD` and its source file instead of the value, and the
  declaration list is EMPTY. ⛔ Nothing under `docs/` may ever be declared into it.
* **`e2e/fixtures/role-permissions.ts` is generated** from
  `packages/db/prisma/seed-data/permissions.ts`. 71 of 74 Playwright specs mock
  `/auth/me`, and the UI renders off `permissions`, so each spec returns a realistic set
  via `permissionsForRoles(roles)`. Regenerate it when the seed grid changes.

`features/` (web) and `controllers/`, `services/` (api) are still empty scaffolding — no
feature has needed them over its own `modules/` subfolder yet. `modules/`/`repositories/`
(api) and `lib/`/`components/` (web) now also carry the first real business features (Lead
Management — `apps/api/src/modules/lead/`, `apps/web/app/(app)/leads/`, with the office's own
«راكد» threshold in `apps/api/src/modules/office-settings/`; Claims — the queue at
`apps/web/app/(app)/claims/` wears the same «المسار» piece since 2026-12-02 (decision 187
ruling 4), with its stages derived from `WORKFLOW_TRANSITIONS.Claim`; the needs assessment's
and the RFQ's own RECORD FILES at `apps/web/app/(app)/needs-assessments/[id]/` and
`apps/web/app/(app)/rfqs/[id]/` since 2026-12-02 (message 66 §6), with the breadcrumb's record
trail in `apps/web/components/app/record-trail.tsx`; Prospect
Management — `apps/api/src/modules/prospect/`, `apps/web/app/(app)/prospects/`; Customer
Acquisition/Onboarding — `apps/api/src/modules/customer/`,
`apps/web/app/(app)/customers/`; Needs Assessment + minimal Risk Profile —
`apps/api/src/modules/needs-assessment/` + `apps/api/src/modules/risk-profile/`,
`apps/web/app/(app)/needs-assessments/`), alongside the infrastructure modules (auth,
RBAC, audit, SLA, workflow, security) built first. They establish where feature work
lands, per `meta/context/policy-lifecycle.md` and `meta/context/claims-lifecycle.md` in
`ibms-brain`.

## Prerequisites

- Node `22.23.5` (`nvm use`, or match `.nvmrc`) — raised from `20.19.0` on 2026-11-30;
  `.nvmrc` is the single switch every workflow reads, so nothing under `.github/` names a
  version
- Docker (for Postgres locally, and for building the app images)

## Getting started

```bash
# Clone with the ibms-brain submodule included:
git clone --recurse-submodules https://github.com/SHOUQALMAHARBAH/IBMS-APP.git
# already cloned without it?
git submodule update --init --recursive

cp .env.example .env
npm install

# Postgres only, for local (non-Docker) app dev:
docker compose up -d db

# ON A CLUSTER THIS PRODUCT HAS NOT RUN ON BEFORE, THIS LINE COMES FIRST OR THE
# MIGRATIONS FAIL. No migration CREATEs the `ibms_app` role — they only GRANT to it
# by name — and a Postgres role is a CLUSTER object, so it survives the database
# being dropped and recreated. Every machine this has ever run on already had it,
# which is exactly why the gap stayed invisible. On a fresh one the first granting
# migration stops `migrate deploy` dead. Needs `APP_DB_PASSWORD` in the environment.
npm run db:provision-app-role

# `deploy`, NOT `dev` — CORRECTED 2026-11-04 after walking this on a genuinely fresh cluster.
# This line said `npm run db:migrate:dev`, and that command APPLIES all 164 migrations correctly
# and then asks «Enter a name for the new migration» — because `schema.prisma` cannot express
# several things the migrations create, so `migrate dev` reads them as drift to be undone. The
# migration it offers to write DROPS 16 foreign keys (15 of them the cross-tenant
# `*_same_org_fkey` integrity constraints), the 3 GIN full-text indexes, and 6 generated-column
# definitions. Type a name, press enter, and tenant isolation is quietly weakened on your machine.
# `migrate deploy` only applies what is pending: it never prompts and never diffs against
# `schema.prisma`. Verified on a fresh cluster — 164 applied, 138 tables with RLS (12 FORCEd),
# all 15 `same_org` FKs present. RE-MEASURED 2026-12-15 on db-test: **151 tables with RLS, 25
# FORCEd**, after migration `20270107120000` closed the one gap below. ⚠️ And the figure a reader
# should check after any migration that CREATES a tenant-scoped table is `from-empty.sh`'s
# «tenant-scoped tables WITHOUT RLS and a policy», which is pinned at **0** and may not move.
npm run db:migrate:deploy

npm run db:seed   # per-office roles + the global permission catalogue — RBAC needs these

# Everything else, run natively:
npm run dev
```

#### 🔴 `node_modules/@ibms/db` IS A JUNCTION INTO `packages/db` — NEVER RECURSIVELY DELETE THROUGH IT

A workspace install links `@ibms/db` at the package it names, so on Windows
`node_modules/@ibms/db` is a **junction whose target is `packages/db`** (`Get-Item … | LinkType`
reads `Junction`). ⟶ **`node_modules` is not a leaf: anything that deletes through it deletes
source.**

Measured on 2026-12-24: a scratch worktree was given a `node_modules` symlink pointing at this
repository's real one, and `git worktree remove --force` — which deletes recursively, and treats a
reparse point as a directory — walked through the link, into `@ibms/db`, and **emptied
`packages/db`: 270 files, including `schema.prisma`, every migration and the seed.** ⚠️
`node_modules` itself survived with all 643 entries, so nothing failed to resolve and no build
broke; the only symptom was a folder somebody looked at.

```bash
# ⛔ never
ln -s "$PWD/node_modules" /tmp/scratch-worktree/node_modules
git worktree remove --force /tmp/scratch-worktree

# ✅ either install inside the worktree, or unlink BEFORE removing it
rm /tmp/scratch-worktree/node_modules      # unlinks; does NOT follow
git worktree remove --force /tmp/scratch-worktree
```

`npm run check:no-deleted-schema` is the net under this: a commit deleting the schema, a migration
or the seed fails by name. ⛔ It is not the fix — the rule above is.

## Dev DB vs. test DB

Two separate local Postgres instances, never the same database:

- **`db`** (dev) — `docker compose up -d db`, driven by `.env`. Only changes when you
  explicitly run a migrate command against it. This is the database `npm run dev` talks to.
- **`db-test`** — `docker compose up -d db-test`, driven by `.env.test` (copy from
  `.env.test.example`). Everything exploratory happens here first: schema changes and
  `npm run test:e2e` run against this database, never against `db`.

```bash
cp .env.test.example .env.test
docker compose up -d db-test

# Iterate on a schema change and run the integration suite against db-test:
npm run db:test:migrate:dev
npm run db:test:seed
npm run test:e2e

# Once you're satisfied, promote the same migration files to the dev DB:
npm run db:migrate:deploy
```

**The two databases must never share a name, and that is a control rather than a convention.** `db` holds
`ibms` on host port 5433; `db-test` holds `ibms_test` on 5434. On 2026-09-26 both containers restarted on
their own and came back with those host ports **crossed** — 5433 answering the db-test instance. Because the
database names differ, every connection failed immediately with `Database "ibms" does not exist`. Had both
been called `ibms`, the api e2e suite would have run its 105 spec files against the DEV database and passed,
because nothing in the suite knows which database it reached. So "simplify both to `ibms`" is a change that
looks like tidying and removes the only thing standing between a crossed port mapping and a test run
rewriting development data (IMPROVEMENTS § 1.56).

Diagnosing it: `docker exec <container> psql` bypasses the port mapping and looks healthy, and `docker
inspect` reports the mapping as correct. Connect over the PORT and ask the instance what it holds — 5433 must
list `ibms`, 5434 must list `ibms_test`. `docker compose restart db db-test` re-binds them.

### Scheduled jobs are switched OFF in the test environment

`.env.test.example` sets `SCHEDULED_JOBS=disabled`, and `ScheduledJobsGuard`
removes every `@Cron` job at boot when it sees exactly that value. **Keep it
set.**

The e2e suite boots the real `AppModule`, so without it all 19 cron jobs fire
during a run, on wall-clock time, against shared `db-test` state — and the
watchlist sync downloads the real OFAC and UN sanctions lists while it is at
it. A full run starting at 11:59:40 was broken by exactly that: the twice-daily
watchlist cron fired at 12:00:00, published a real ~1011-record generation, and
`watchlist-sync.e2e-spec.ts`'s 10-record fixture was then correctly refused by
the plausibility floor several minutes later. The SLA escalation sweep runs
every fifteen minutes, so it lands inside any run longer than that.

A suite whose result depends on what time of day it started is not telling you
about your code. `watchlist-sync.e2e-spec.ts` asserts the scheduler registry is
empty, so if the variable ever stops reaching the test process you get one
legible failure instead of confusing ones in unrelated specs.

Any value other than the exact word `disabled` — unset, misspelt, `false`,
`0` — leaves the jobs **running**. That direction is deliberate: a deployment
that silently stopped re-screening customers against sanctions lists would be a
compliance failure, not an inconvenience.

`db:test:migrate:dev` and `db:migrate:deploy` apply the same migration files under
`packages/db/prisma/migrations/` to different databases — nothing is copied or
regenerated between them, only re-applied. CI (`.github/workflows/ci.yml`) does the
equivalent against its own ephemeral `ibms_test` container, which is destroyed with the
runner at the end of the job — it never touches either local database.

- `web` → http://localhost:3000
- `api` → http://localhost:4000 (`/health` liveness, `/health/db` readiness)

Next.js reads `NEXT_PUBLIC_*` vars from its own env file for local (non-Docker) dev —
also copy the relevant lines into `apps/web/.env.local` if you're not using
`docker compose` for the whole stack.

### Run the whole stack in Docker

```bash
docker compose up --build
```

## Transferring a customer, lead or prospect to another employee

«نقل العميل لموظف آخر» — **owner decisions 185 and 187**, and the **one permission code**
message 66 minted: `customer.owner.transfer`. Its Arabic name and description are both the
owner's, and `apps/web/lib/admin/permission-names.test.ts` slices both from
`docs/decision-187-transfer-details-and-claims-first.md` at test time, so neither can be edited
in the catalogue.

`POST /owner-transfers/:kind/:id` with `{ toUserId, reason }`, plus a `GET` on the same path for
the record's transfer history. **One code, one button, one route pair for all three records** —
her ruling 2 («صلاحية واحدة وزرّ واحد بالشكل نفسه»). The button is
`apps/web/components/transfer/TransferOwnerAction.tsx` and it is on `/customers/[id]`,
`/leads/[id]` and `/prospects/[id]`.

Five things to know before changing it:

1. **Nothing is copied and nothing is deleted, and that needed no code at all.** Her ruling 3's
   «كل ما للعميل ينتقل معه» falls out of `rbac-visibility.util.ts` reading
   `Customer.ownerUserId`: every record hanging off a customer resolves its visibility through
   that one column, so moving it moves the opportunities, quotations, policies, claims and
   documents **in the same statement**. ⛔ **Do not walk the tree and re-stamp children** — that
   is a second answer to «whose file is this», and the day the two disagree the record is visible
   to one officer in the list and another in the file.

2. **The prospect's column is `salesOwnerUserId`, not `ownerUserId`.**
   `apps/api/src/modules/transfer/transfer.config.ts`'s `OWNER_COLUMN` is a total `Record` over
   the enum, so a fourth record kind is a compile error there rather than a transfer that
   silently does nothing. A path built as `${kind}.ownerUserId` would compile and fail at runtime
   on one of three paths — the quietest of the three, because the other two keep working.

3. **«That employee is in another office» and «there is no such employee» are ONE answer, on
   purpose.** `OwnerTransferRepository.target` reads through the tenant-scoped client, so a
   foreign user is simply absent. Telling the two apart would be an **existence oracle for user
   ids in other offices**, against §4.10.4's rule that one office administrator must not learn
   another office exists. ⛔ Do not reach for `runUnscoped` to "improve" the message.

4. **The grant is the demo office's, and it is BRANCH_DEPARTMENT_MANAGER alone.** Decision 131:
   it lands with no role in any real office. Measured over the twelve seeded roles, exactly two
   hold all four reads this act implies (`customer.all-owners.read`, `lead.all-owners.read`,
   `customer.360-view.read`, `prospect.read`) — the manager and EXECUTIVE_MANAGEMENT — and the
   second is **not** granted, on decision 181 ruling 1's precedent that a grant with no word
   behind it does not ship.

5. **The bell item is the first EVENT source in a derived bell, which is why it needed a
   column.** There is no `Notification` table and every other source is a live count that
   disappears when the work is done; a transfer is finished the moment it happens, so
   `OwnerTransfer.acknowledgedAt` is what makes «has this reader seen it» a query at all. It is
   `severity: 'warning'` and not `'action'` — nothing the reader *does* removes it — and its
   `href` is **home**, because one code moves three record kinds and the payload is a count, so
   it cannot say which. `POST /owner-transfers/acknowledge` is the **sixteenth** declared
   self-service route and the narrowest: it takes no argument at all. ⛔ **Gating it would be the
   defect**, not the safe choice: the code above is a manager's, and the readers this
   notification is *for* are the officers a book moves to.

The audit row is `AuditAction.TRANSFER`, a value added for the reason `DISCARD` and `DEACTIVATE`
were each added: a transfer recorded as an `UPDATE` cannot be told apart from a change of address
in a filtered trail, and «to whom did this customer belong, and why did they move» is a question
asked by filtering.


## The home screen

`GET /home` (owner decisions 182 and 183) is the one read behind «شغلي اليوم», the figures and
«ابدأ جديد». **It is deliberately ungated at the route and gated SOURCE BY SOURCE** — the same
shape and the same reason as `GET /notifications`: a home screen that 403s for most roles is not a
home screen, so `apps/api/src/modules/home/home.config.ts` names the permission guarding each
source's own screen and `HomeService` filters on them BEFORE any query runs. ⛔ **No permission
code was minted for it**; every code that config names gates a shipped screen today, and the route
is DECLARED in `scripts/measurements/unguarded-routes.py` (the figure there is **16** now, not
14 — the sixteenth is `POST /owner-transfers/acknowledge`, below).

Three things to know before changing it:

0. **A SOURCE'S SCOPE IS THE SOURCE'S OWN, AND IT IS MEASURED** — owner message 66 §8.
   `home.config.ts` carries a `scope` per source, and the rule is that **each one asks exactly
   the question its own screen asks**:

   | source | scope | why, measured |
   |---|---|---|
   | the four decision-182 pipeline rows | `mine` | always the reader's own customers |
   | `claim_open` | `all-owners` | `canReadAllClaimOwners`, the same branch `/claims` takes |
   | `policy_awaiting_check` | `all-owners` | `canReadAllPolicyOwners`, the same branch `/policies` takes |
   | `complaint_open` | `office` | `complaint.service.ts` mentions `ownerUserId` **zero** times |
   | `dsr_open` | `office` | that screen has no owner filter — **and `customerId` is NULLABLE** |
   | `collection_overdue` | `office` | the receivables ledger is the office's, not a salesperson's |

   ⛔ **Do not "simplify" this to one rule.** Read literally, §8's own sentence («mine where the
   record hangs from a customer») makes all five mine-scoped, because all five carry `customerId`
   directly — and `scripts/measurements/home-source-ownership.ts` measured what that would mean:
   **3 holders of `policy.check` own 0 customers, and 8 holders of the invoice codes own 0.**
   That is not a seed artefact: `maker-checker-segregation.md` exists so that the person who reads
   a policy's quality check is *not* the person who placed it. Two figures would have read zero
   forever for exactly the people who hold their code — decision 170's empty-beneath-its-own-gate
   defect arriving as a number, and a zero is its quietest form because it looks like good news.

   Measured 2026-12-02 by `npm run check:css-properties`, which reads every declaration in
   `globals.css` and every bare `var(--x)` in the product:
   ⚠️ **`--space-6`, `--space-8`, `--space-10` and `--space-12` DO NOT EXIST.** `globals.css` deletes them and says why; a bare
   `var(--space-6)` drops the whole declaration, which is exactly what happened to the pipeline's
   busy spinner in this message until that gate named the file and line. The scale has **five**
   steps, and the gate is what keeps that sentence true rather than this paragraph.

   The property that matters: a home figure can never be **wider** than the screen it links to
   (which would leak) and never **narrower** (which would say «nothing is waiting» beside a screen
   full of rows). `home-role-coverage.spec.ts` prints the twelve-role table and asserts the four
   §8 names in **both** directions — that they see their work now, and that none of them reached
   any pre-§8 source, so «they see it now» cannot pass against a home screen that showed everybody
   everything.

   ⚠️ And «open» is **derived** from `WORKFLOW_TRANSITIONS` for claims, complaints and DSRs — a
   status with no outgoing edge is terminal. ⛔ Never a hand-written list: that is message 57's
   `OPEN_INVOICE_STATUSES` defect, where a new enum member is treated as closed by default and its
   rows vanish from the screen with nothing failing. `policy_awaiting_check` is the one exception
   and it is stated at the method: «awaiting a check» is not «not terminal», because `ACTIVE` and
   `DELIVERED` are both non-terminal and both past the check.

   🔴 **AND `GET /leads` IS A PAGED ENVELOPE WITH A QUERY STRING, WHICH IS A PLAYWRIGHT TRAP.**
   `listLeadPipeline` always sends `?stage=…`, so a spec routing the EXACT path
   `http://localhost:4000/leads` matches NOTHING and the rows never arrive — a table that looks
   like it rendered empty. And a fixture answering `[]` makes the screen THROW, which unmounts the
   whole tree **including the app shell**: measured 2026-12-02, that produced 43 failures across
   ten spec files, every one of them reading as a missing `<nav>` landmark or a dead control, in
   files named after the shell rather than after `/leads`. ⟶ Use
   `e2e/support/leads-pipeline-fixture.ts`, which is the one home for that shape.

   🔴 **AND `as LeadBody[]` ON THAT BODY IS A CAST, NOT A CHECK.** Three api e2e specs read the
   old array shape and threw at `.every` / `.find` — `tsc` cannot see it, exactly as it cannot see
   `apiGet<T>` on the web side. ⚠️ And a spec wanting a CONVERTED or DISQUALIFIED lead must read
   `GET /leads/:id`: the list defaults to «كل المفتوحين», which excludes every terminal stage by
   construction.

   🔴 **AND AN e2e THAT WRITES TO `OwnerTransfer` OR `LeadStageTransition` MUST DISABLE THEIR
   APPEND-ONLY TRIGGER TO CLEAN UP.** Both raise P0001 on a DELETE, by design and proven in their
   own migrations. Measured 2026-12-02: one unguarded `deleteMany` in a teardown threw on the
   hook's first statement, so `removeSecondOffice` never ran, the fixture office leaked, and **65
   spec files** then failed at `createTestApp` with four different error strings. ⟶ Disable, delete,
   re-enable — the pattern `lead-pipeline.e2e-spec.ts` already uses — and put `app.close()` FIRST.

   🔴 **AND THE `QUALIFIED` ROW'S NEXT STEP NAVIGATES, IT DOES NOT POST.**
   `LeadService.transition` refuses `CONVERTED_TO_PROSPECT` by design — `POST /prospects` is the
   only legal path, because the move must also create the `Prospect` row — so a uniform
   post-the-next-transition button hands the reader a 422. The button opens
   `/prospects/new?leadId=…`, and ⛔ the lead's NAME does not travel in the query string.

1. **«Mine» is `Customer.ownerUserId`** (decision 183 ruling 1), reached through each record's own
   chain — there is no owner column on `Opportunity` and none is added. It is the **User** id,
   which is what that column holds; the Employee id is a different row and would match nothing.
2. **An office-wide figure is the same query with the ownership filter off**, behind the EXISTING
   dashboard permission (decision 182 ruling 3: «لا صلاحية جديدة»). One query, two audiences — so
   they cannot disagree about what is being counted.
3. **It returns counts, never rows.** Reading a claim or a screening match is an
   `isSensitiveDataAccess` audit event, and this surface renders on every sign-in.

⚠️ **And there are TWO empty states, deliberately.** «لا شيء ينتظرك الآن.» is for a reader who is
up to date; `homeNoDestinations` is for one whose role grants nothing and who therefore has no
screens at all. The api cannot tell them apart — all four of its layers can be empty for a reader
with read-only screens — so the destination catalogue answers the second question.

## A record's file

`GET /customers/:id/file` and `GET /opportunities/:id/file` (owner decisions 182 and 183) carry a
record's counted TABS, its JOURNEY bar, the ONE «الخطوة التالية», and «الموظف المسؤول» by NAME.
Each is gated on the SCREEN'S OWN permission, with every TAB gated again inside
`record-file.service.ts` on the code guarding the screen its records live on — so a file can never
show somebody a list they could not have opened directly. ⛔ **No permission code was minted.**

Four things to know before changing it:

1. **A journey stage answers for ITSELF.** A journey can SKIP a stage — a customer with an
   opportunity and no needs assessment is ordinary — so «done if it is earlier than the current
   one» would paint the gap green. `current` is the FIRST stage with nothing in it, and exactly
   one stage is ever current.
2. **It returns counts, never rows.** The records come from the sections already on each screen,
   each of which does its own gated read and writes its own audit row.
3. **⚠️ A zero tab IS shown**, which is the opposite of the home screen's rule. There an empty
   source is omitted because «0 things to do» is noise; on a file the count is the information a
   reader opened it to learn. What disappears is the tab they lack the code for.
4. **«الموظف المسؤول» is the existing `Customer.ownerUserId`** (decision 183 ruling 1), by NAME
   and never an id. ⚠️ It is a BARE column rather than a relation, so a list resolves a page of
   ids through `displayNamesForUserIds` — one query per page, never one per row. ⛔ No owner column
   is added to `Opportunity`, and ⛔ no transfer-of-owner action is built.

5. **🔴 A TAB'S `href` MUST NAME WHERE ITS COUNT COMES FROM, and five of them did not** — fixed
   2026-12-12 under owner decision 197 ruling 1 (message 71 item 3). The needs assessment's
   `opportunities` tab counts `countOpportunitiesFor(CUSTOMER)` and its `activity` tab counts
   `countInteractionsFor(CUSTOMER)`; the opportunity's `quotations` and `comparison` count its own
   rows. **All four pointed at the page the reader was already on**, which holds none of those
   lists — so a tab read «12» and had nowhere to send anybody. ⟶ `FileTabSpec.href` takes the
   RELATED record as a second argument (`tabsFor` passes the record's own id when there is no
   second one, so every unchanged spec is unchanged by construction), and the opportunity's
   `activity` tab is **REMOVED**: its count was `Promise.resolve(0)`, a literal, an opportunity
   having no interaction log of its own.

   ⚠️ **This is `api-hrefs-resolve.py`'s defect class one step in** — that gate asks whether an
   href resolves to a screen that EXISTS, and all five did. They resolved to a screen that exists
   and does not hold the records the tab counts. **A link can be dead without being broken**, and
   `e2e/record-tabs-live.spec.ts` is what holds it now: every tab is PRESSED, and the test reads
   the URL it landed on or the pane it opened.

6. **🔴 AND A COUNTED TAB IS A `<nav>` OF LINKS, NOT A `tablist`** — corrected 2026-12-12 with
   ruling 1. The strip carried `role="tablist"` with `role="tab"` on every child, and once most
   children NAVIGATE that is a lie twice over: `aria-required-children` wants every child of a
   tablist to be a tab, and a link that leaves the page is not one. The REAL tablist on these
   screens is `RecordPage`'s own pane strip, which really does switch panes — **two strips, and
   only one of them was ever a tablist.**

   ⚠️ **A spec that drives `/opportunities/[id]` must OPEN the pane it is about**, with
   `e2e/support/opportunity-pane.ts` — keyed on `data-tab`, which is language-free, because three
   callers run in Arabic and a label-taking helper fails there with «element(s) not found». ⛔ And
   a tab cannot prove a LOADING state: the strip renders from `PANE_KEYS` rather than from a read,
   so it is on screen before anything loads.

⚠️ **And the owner FILTER renders only for a holder of `customer.all-owners.read`** — not for
tidiness: without it the api already forces the filter to the caller's own id, so the control would
return the reader's own customers whoever they picked. A wrong answer rather than a refusal.

## The button's four looks, and why its fill is a custom property

`Button` declares `background: var(--btn-fill)` INLINE, and `globals.css` sets `--btn-fill` per
variant class (`.ws-btn-primary` and its three siblings). Read this before "simplifying" either
half.

1. **The inline declaration still WINS the cascade — that is the point, not a problem.** What the
   stylesheet overrides is the VALUE it resolves, because a custom property cascades like any
   other. So `.ws-btn-primary:hover { --btn-fill: var(--brand-700) }` repaints the button with no
   `!important` anywhere and no caller changed.

2. **⛔ The three look words STAY inline.** `expectBaseShapedPrimitive` asserts that a `Button`
   carries `background`, `color` and `border` inline — *"or it is not the primitive"* — and that
   the painted result still equals the base shape. Moving the fills out, which message 70 §8
   thought was required, would break that probe and touch every button in the product.

3. **⚠️ A disabled button cannot be repainted by the hover layer, by construction** — measured
   2026-12-12. This is why the
   rules carry no `:disabled` guard. `buttonInert` is spread AFTER the variant and sets
   `background: var(--surface-sunken)` DIRECTLY, so an inert button's declaration never reads
   `--btn-fill`.

4. **⛔ Only the two FILLED variants darken.** A ghost keeps its transparent ground — painting one
   on hover would make it a secondary button, which is a different control.

5. **Every property has a fallback equal to the secondary shape**, because a bare `var()` on an
   undefined custom property drops the WHOLE declaration — so a button that somehow reached the
   DOM without its class would otherwise render with no background at all.

## `ibms-brain` submodule

`ibms-brain/` is a git submodule, pinned to a specific commit of
[SHOUQALMAHARBAH/IBM-System](https://github.com/SHOUQALMAHARBAH/IBM-System) — it does
not auto-track that repo's `main`. Claude Code (or any agent) working in this repo reads
it automatically via the `@ibms-brain/CLAUDE.md` import at the top of this repo's own
`CLAUDE.md`. To pull in newer brain rules:

```bash
cd ibms-brain && git pull origin main && cd ..
git add ibms-brain && git commit -m "ibms-brain: sync to latest"
```

### The decision register — what an `OWNER DECISION <n>` comment means

**`docs/decision-<n>-<slug>.md` says what each one is; `ibms-brain/meta/decision-index.md`
indexes all of them.** Landed 2026-11-08, **48 files and 48 rows** — 47 of each on the day it landed, and decision 33's closed the same day (see below).

It exists because `OWNER DECISION 48` is cited **74 times across 57 files** and, until that
date, there was no file anywhere saying what decision 48 was — so the only way to learn one
was to ask the owner, whose standing instruction is that nobody should have to. Each file is
five sections: the decision in one sentence, a worked example, **the rejected alternative and
why**, where it is live today, and what somebody changing it must know. The index carries each
decision's own sentence beside its number, so a reader who only needs the gist never opens a
file, and a «قُرِّر ولم يُبنَ» column marks the four that are decided-but-not-built —
decisions **9, 20, 46 and 122**.

**The split is deliberate and it is one home per fact: the texts are here, the index is in the
brain, and the index links rather than restating.** `docs/` is where the precedent already
lived (eight `decision-*.md` files predate this); the brain is what gets read first.

Three things worth knowing before touching any of it:

- **`npm run check:decision-index` gates it in both directions** and is part of
  `npm run check:docs`, so it runs in CI. A number cited with no file is a defect, not a
  backlog item.
- **A decision paper may state its rulings ONLY as a table, with no `## القرار بجملة`
  section — two do now (150 and 151), and such a paper is declared in
  `RULINGS_TABLE_ONLY` with the spans its index row is pinned to.** ⛔ Her heading is
  never edited to suit the matcher, ⛔ the declaration does not go in `SLUG_ONLY` (that
  set is for a decision file with no NUMBER), and ⛔ it is not an amnesty: the row is
  pinned harder than the ordinary path pins one, and the declaration itself goes stale
  the day the paper gains a sentence. **🔴 And that pin had a hole until 2026-11-18: it
  stripped `**` from the body and from the index row and left the ANCHOR as written**, so
  a declared span carrying the owner's own inner bold could never be found in a body that
  had just had every `**` removed — the gate reported *zero occurrences of a span plainly
  in the file*. Decision 150's five anchors happen to carry none; **four of decision 151's
  seven do, and all four were reported missing from a file they are in.** ⛔ The fix is
  not to declare the anchors with their bold stripped out — a declared span would then be
  one the paper does not contain. `--self-test` is **24** conditions.
- **Decision 33 had no file for the whole life of the register, and the reason was a matcher's shape rather than anybody's oversight.** It is cited in **ten places** and appears ONLY inside the phrase `decisions 32 and 33`, never once on its own — so every matcher anchored on the word `decision` immediately before a number read the `32` and was blind to the `33`. **Never narrow `CITE_TAIL` back to the first number.** Its file landed 2026-11-08 (the owner's words; it is register content, not engineering), and the gate then went red naming its own `KNOWN_MISSING` declaration as stale, which is the one proof a declaration list cannot rot. **And one of those ten sites hid the same way, one level down**: `retention-notice.config.ts` breaks the citation across a line inside a block comment, so every literal search finds nine. **Its file's figure of ٩ is therefore CORRECT and not a typo** — nine is what the method it declares finds — and
  `WRAPPED_CITATIONS` declares the tenth site and asserts it, so joining that line makes
  the ٩ a real error and the gate names it. `CITED_ONLY_JOINTLY` carries the method itself,
  needed because the narrow `decision 33` measures zero.
- **Decision 98 has a file and deliberately no row** —
  `docs/decision-98-widened-and-concentration.md` is a 288-line English measurement record
  rather than a five-section decision file. It is the one place the index's own *every number
  has a row* sentence covers **48 of 49**. Whether 98 gets a five-section file and a row or
  the sentence names it as the exception is the owner's — both answers need Arabic written.

**A citation count stated inside a decision file is gated, so correct the digit and never
re-word the noun around it.** **Twenty** files declare their own counting method and close
it with «ورقمُ من يُعيدُه يغلب رقمي» — *the figure of whoever re-runs it beats mine* — which
is the authority for changing one. But crossing 10 → 11 changes «مواضع» to «موضعاً», and
that is Arabic morphology, which is the one operation nobody here may perform on the
owner's behalf.

Two things about that gate are worth knowing before you trust a figure it passed:

- **It was blind to every count below 11 until 2026-11-08.** `CLAIM_FOOTER` hardcoded the
  singular accusative «موضعاً», which only the 11–99 band takes, so a correct figure of 3 to
  10 — which takes the genitive plural «مواضع» — was never checked at all. Every figure
  corrected in the batch that built the gate happened to be ≥ 11, so the gap never showed;
  decision 33's was the register's first count in the lower band. **The gate whose own error
  message says *correct the digit and never re-word the noun* could not see the other noun
  form.** Both are read now and `--self-test` plants the plural shape.
- **«٢ موضعاً» in decision 52 is WRONG AND KEPT, by the owner, 2026-11-08.** Two takes a
  DUAL. It was reported rather than corrected because correcting it is morphology, and her
  answer was *«ما بيفرق، خليه زي ما هو»* — leave it. **So it is a recorded decision, not an
  uncorrected error: do not "fix" it.** The gate does not and must not check grammar — it
  checks that a stated figure equals the measurement — so nothing flags it, deliberately.

### The module papers — what gets built, module by module

**`docs/modules/` holds 22 papers: one index plus one per module** — م١–م١٩ plus two
cross-cutting ones, م-أ (validation, Arabic refusals, UI) and م-ب (currencies and reference
lists). Landed 2026-11-08. Each paper is seven sections in the same order: what the module is
with a worked example, where it sits in the dependency order and why, **its open questions with
who answers each and whether it blocks the module or one item**, what gets built item by item,
its screens, what "done" means and what must fail if the fix is removed, and what is forbidden
in it.

**Filenames are English kebab-case; each paper's title inside is Arabic with an English line
under it.** `00-index-order-assignment-and-questions.md` carries the filename-to-module map, so
start there rather than guessing which file is which module.

Three things to know before you use them:

- **They are register content. Report an error; do not correct it.** The papers are the owner's
  and are byte-identical to the archive they arrived in. A measurement in them that disagrees
  with the code is reported with the counting method beside it, which is why § 2-ب of the index
  carries a *measured from the code* table at all.
- **No gate reads them, and none needs to.** `check:decision-index` cannot see them:
  its file discovery is a non-recursive `os.listdir(docs)` filtered on `startswith("decision")`,
  and its citation scan is `git ls-files apps packages`, so `docs/` is never read. Verified
  2026-11-08 — the gate's figures are unchanged by these papers (it reads **49 cited / 49 files /
  49 rows** as of 2026-11-08, once decision 98 gained its row). Do not add an exclusion for them;
  there is nothing to exclude.
- **Six rows of the index's measured table were re-derived, disagreed, and are now CORRECTED IN
  THE PAPERS** — with what each row said before and what it says now, each beside its command, in
  the index's own dated block. The two worth knowing before you plan from the table: **module 15's
  screening has run** (six succeeded watchlist syncs, 61,434 entries, one screened KYC record with
  an OFAC hit, measured on the dev database 2026-11-08), and **`RFQ` is a built entity** at
  `packages/db/prisma/schema.prisma:2481` with 89 rows on dev, not a gap. Re-measured 2026-11-08
  and both reproduce.
- **Every paper names its holder in an empty table at the top, and an empty one is a signal**
  rather than an oversight. Until a name is written there, that module has nobody accountable for
  its decisions — and the module holder is the person who asks the outside questions (a practising
  broker, a lawyer, the Central Bank) and writes each answer up as a decision file, rather than
  waiting for management to answer an operational question.
- **`docs/modules/` holds 26 `.md` files, of which 22 are the module papers** (the index plus one
  per module). **Corrected 2026-11-10: this said 24, which was stale by one before this batch and
  by two after it** — `ls docs/modules/*.md | wc -l` is the figure. The other four are
  `00a-day-one-setup-and-verification.md` and `00b-start-here-from-zero.md` (both below),
  `module-walkthrough-provider-to-first-policy.md`, a 3,001-line field-by-field walkthrough of the
  built system measured on 2026-11-03, and `module-01-opening-measurement.md` (next bullet).
  **That walkthrough is the fastest-rotting document here** — it names specific Arabic labels, and
  one had already changed before it landed — so whoever closes module م-أ re-measures it as part of
  that delivery.
- **A module's FIRST delivery is a measurement paper, not code, and module 1's has landed:
  `module-01-opening-measurement.md` (2026-11-10).** The module's own rule is
  «كل مديول يفتح بقياس، والقياس أول تسليم», and the template is `00a` § 5 قالب ١. **Read it beside
  `module-01-declared-action-and-legal-values.md`, never instead of it** — it re-measured that
  paper and three of its items came out differently: **§4.5's declared duty-segregation mode is
  fully built and guarded in CI** (16 CHECK constraints each with one escape disjunct, a trigger on
  `CombinedDutyAct`, a 713-line design doc), **~~half the legal-values table already exists as
  `SlaPolicy`~~ — CORRECTED 2026-11-11, and the correction is the whole of module 1's first build:
  `SlaPolicy` has all four of the columns §4.2 asks for and still CANNOT hold a legal value.** It is
  tenant-scoped NOT NULL, so a PROVIDER row cannot exist in it, and decision 123's subject is whose
  row this is; its `@@unique([organizationId, policyCode])` stops a superseded value sitting beside
  its replacement, which is precisely what criterion 3 needs. So the table is `LegalValue`
  (migration `20261216100000`), with `organizationId` NULLABLE and NULL meaning provider-owned —
  **13 provider rows seeded, each carrying its article AND the printed page it was read on**, and
  three office-owned codes with their shape, their guards and NO VALUE. The departure from the
  12-October intention («التاسع من عائلة الجداول المرجعية، لا نمطاً ثانياً») is recorded in the
  module-1 paper with its three measured reasons. And **the geographic partial
  suspension of art. 21/b/6 is not expressible at all** because `branchId` is carried by
  `Employee`, `SalesTarget` and `User` only and `Branch` has no country. **The papers stay the
  owner's to correct** — the measurement reports against them and changes none of their text, which
  is why the corrections live in that file rather than in theirs.

### Day one — `docs/modules/00a-day-one-setup-and-verification.md`

**Read it before installing anything.** It routes to this README for setup rather than restating
it, and spells out in full only the two steps where a wrong move is silent: `db:provision-app-role`
before the first migration, and `migrate deploy` rather than `migrate dev`. Every figure in it
carries the command that produces it, so a figure that disagrees with your machine is the paper
being wrong, not you. Re-run its commands rather than quoting it.

### The source documents — `docs/legal/`, `docs/forms/`, `docs/answers/`

**Every law, instruction, form, dictionary and verbatim answer this product was built from.**
23 files, landed 2026-11-08; until then they lived outside the repository, where nothing in CI
could see them and nothing could tell you one had gone stale. `docs/legal/00-index-sources.md` is
the map — what each paper is, which module needs it, and the standing rules.

- **They are SOURCE TEXTS. Report an error; never correct one in place.** Editing a source makes
  it lie to the next reader while still looking original. OCR garbling, typos and spoken dialect
  are preserved deliberately — they are the record.
- **Three gaps bound what can be built, and all three are stated up front in the index.** Eight
  numbers in Instructions No. 9 of 2026 are unreadable in the extraction — including the
  instrument's own effective date, on which every Article 23 transition deadline is computed, so
  **an unreadable number is built configurable and never hard-coded**. Article 15(e)(2) is missing
  from the extraction entirely, and 15(e) is the mandate rule, so nothing may be built on it until
  a text copy is obtained. And **14 provisions are referred by the instrument itself to a later
  decision of the Central Bank** — commission bases and caps, professional-indemnity terms, every
  application form, the periodic-return dates — which belong in configuration, because
  hard-coding them builds something that will be rebuilt.
- **`check:markdown-tables` declares two of them** in `SOURCE_TRANSCRIPTIONS` with their measured
  malformed-row counts, because their commentary cells quote scanner output containing literal
  pipes. The declaration is checked in both directions, so it cannot go stale — and a bare
  path-prefix skip was deliberately not used, since it would have swallowed every future table
  anybody writes in `docs/legal/`.

### `.claude/` — agents, commands, hooks

Claude Code only discovers `.claude/agents/`, `.claude/commands/`, and `.claude/settings.json`
at a session's own project root — not inside a nested git submodule — so this repo carries
its own `.claude/` rather than relying on `ibms-brain/.claude/`:

- `.claude/agents/{code-reviewer,software-developer}.md`, `.claude/commands/brain-gap.md` —
  mirrored from `ibms-brain/.claude/{agents,commands}/` by
  `.claude/hooks/mirror-brain-agents.sh` (a `PostToolUse` hook on Write/Edit). Don't hand-edit
  these files — the hook overwrites drift on the next Write/Edit.
- `.claude/settings.json` wires **four** of `ibms-brain`'s six `PreToolUse` hooks directly
  against the submodule path. **Run `npm run check:hook-registration` rather than reading this
  paragraph** — it is the authority, it fails in both directions, and it carries the measured
  reason for every hook that is *not* wired along with the command that proves the claim.
  As at 2026-11-07:

  | Hook | Here? | Measured before the decision |
  |---|---|---|
  | `enforce-credential-safety.sh` | **runs** | `PreToolUse/Bash`. Untouched by owner instruction — nobody reads credential values and nothing may weaken it. |
  | `enforce-workspace-updates.sh` | **runs** | `PreToolUse/Bash`. Blocks a commit staging developer-facing files without `CLAUDE.md` + `README.md`. |
  | `enforce-money-decimal.sh` | **runs** (new) | Blocks **0 of 1,712** tracked `.ts`/`.tsx` files, so it refuses nothing already correct. Wired only after `tax` and `fees` were added to its word list. |
  | `enforce-sensitive-data.sh` | **runs** (new) | Blocks **0 lines in 1,861** tracked files, raw or tokenised. No CI gate answers this question. |
  | `enforce-state-transitions.sh` | **no** | Would block **63 of 1,861** files, none of them a violation: ~40 test fixtures, 2 filter builders (`where.status = filter.status`), the rest writing `status` on entities the lex does not govern. Structural — the lex names the governed entities and a hook seeing one edit cannot resolve that list. Gated properly in CI by `apps/api/src/modules/workflow/status-writes.inventory.spec.ts`. |
  | `enforce-evidence.sh` | **no** | Blocks `git push` unless `artifacts/<sha>/gates.json` exists; `scripts/verify.sh` never writes it and there is no `artifacts/` directory, so it would block every push with no way to satisfy it. |

- **A configured guard that is missing now FAILS the action rather than passing it.** Every
  registration used to end `[ -f "$script" ] && exec bash "$script" \|\| true` — so a deleted or
  renamed hook exited 0, indistinguishable from a clean pass. They now exit **2** with a named
  message. The one deliberate exception, decided 2026-11-07, is an **uninitialised submodule**:
  if `ibms-brain/.claude/hooks/` is absent entirely (measured 2026-11-07 — the directory is the
  signal, not the individual file) the wrapper warns and exits 0, because exiting 2 there would
  block the very `git submodule update --init --recursive` that fixes it.
- **And they run through `bash "$script"`, never `exec "$script"`.** Every hook in the brain was
  recorded in git as `100644` until 2026-11-07 — `core.filemode` is `false` here, so the local
  `rwxr-xr-x` is not what a fresh clone gets. The brain's own registrations tested `[ -x ]` and
  fell through to `\|\| true`, which means **on CI or a colleague's machine all six of its guards
  would have silently done nothing.** The modes are recorded `100755` now and
  `check:hook-registration` fails if one regresses.
- **Known gap, narrowed:** `enforce-credential-safety.sh` still parses the tool-call JSON with
  an inline `python3` whose failure path is `2>/dev/null`, so on a machine where `python3` is a
  stub and no real `python` exists it no-ops instead of blocking. The other three wired hooks
  now refuse to run without an interpreter. That one is left exactly as it is **by owner
  instruction** — it is one of the two guards that has always run, and this batch may not
  weaken it; changing how it parses is a separate, deliberate decision.

## Scripts (run from repo root; Turborepo fans them out per workspace)

| Command | Does |
|---|---|
| `npm run dev` | `next dev` + `nest start --watch`, in parallel |
| `npm run build` | Production build of every workspace (`@ibms/db` generates the Prisma client first) |
| `npm run lint` | ESLint, per workspace |
| `npm run typecheck` | `tsc --noEmit`, per workspace. **RUN IT ON A SPEC FILE TOO — NEITHER VITEST NOR ESLINT TYPECHECKS, and this repository has paid for that twice.** Batch 1's first red CI run was a `TS2339` in a spec whose local body type was missing a field, with the suite green and lint clean. Measured again 2026-11-05: `cookies.util.spec.ts` compiled to **three `TS2307` errors** while 13/13 tests passed and eslint reported nothing. **The cause is worth knowing because it is invisible by inspection**: `apps/api` sets `module`/`moduleResolution` to `nodenext`, which applies **ESM resolution rules to a DYNAMIC import only** — so `await import('./x')` demands the `./x.js` extension while the `import … from './x'` at the top of the same file resolves fine. In a test, prefer **`vi.importActual<T>('./x')`**: TypeScript performs no module resolution on its string argument, its generic gives the result a real type (removing the `any` the type-aware lint rules object to), and *load the real module bypassing mocks* is the right semantics for re-reading a constant frozen at module load. **And plant it** — three passing re-import tests prove nothing if the module was cached; dropping `vi.resetModules()` must kill one of them. **AND THIS GATE DOES NOT SPEAK FOR TypeScript 6 OR 7 — measured 2026-11-15.** The workspace resolves **5.9.3**; under `npx -p typescript@6.0.3` the api has **10 pre-existing errors** (9 vitest-mock typings in specs, 1 `Express.Multer` namespace), none of them new and none visible here. ⛔ **A `tsconfig*.json` EDIT MUST BE VERIFIED UNDER TS6 WITH AN EMIT PROBE**, not just `--noEmit`: `rootDir` diagnostics (TS5011/TS6059) only fire when an output layout is computed, which is why the owner's editor showed two errors the whole CI pipeline could not. `apps/api/tsconfig.json` now STATES `rootDir: "../.."` — what it already inferred, because one spec imports a seed file out of `packages/db` — and `tsconfig.build.json` overrides it back to `./`; ⛔ **do not delete that override**, or `dist/src/main.js` becomes `dist/apps/api/src/main.js` and the Dockerfile CMD, `start:prod` and `ci.yml`'s DAST step all break at once |
| `npm run test` | Vitest unit tests (web + api). **RUN THE WEB UNIT SUITE LAST, AFTER ANY PLAYWRIGHT SPEC YOU WROTE — IT IS WHAT STATICALLY GOVERNS EVERY `e2e/*.spec.ts` IN THIS REPOSITORY.** `apps/web/test/` holds static guards that READ the e2e specs as text rather than running them: `e2e-anchored-reads.test.ts` (an absence assertion must have a positive anchor before it, in the SAME test block), `negative-nav-assertions`, `page-wide-absence`, `status-code-only-assertions`, `data-attributes.test.ts`. **So the web unit suite is a gate on test code, and running it before you write a spec answers a different question from running it after.** Measured 2026-11-05: CI went red at `frontend` step 22 on a new Playwright test whose anchor sat inside a helper — invisible to a block-scoped guard — after a local run of the same suite had passed because it was taken BEFORE the spec was written. **For an absence, use `expectNone(target, anchor)` from `e2e/support/anchored`, and take the anchor FROM THE SAME RENDER as the absent thing** (for a conditional swap, the element that appears is the anchor for the element that goes) — that is the rule that helper's own comment states and explicitly cannot enforce for itself. An anchor hidden in a helper also disappears silently the day the helper is edited |
| `npm run test:e2e` | API integration tests (Vitest + Supertest) — needs a reachable `DATABASE_URL` |
| `npm run test:contract` | API contract tests — validates real responses against the OpenAPI schema generated from `@nestjs/swagger` decorators (`apps/api/test/contract.contract-spec.ts`) — needs a reachable `DATABASE_URL` |
| `npm run test:security` | Dependency audit. **Fails on advisories in what SHIPS** (`npm audit --omit=dev`), and **reports** dev-only ones without failing. Takes npm flags: CI passes `-- --workspace api` / `-- --workspace web` so each job audits what it is named for. See `scripts/audit-check.mjs` for the rule and its stated cost |
| `npm run test:smoke` | `bash scripts/smoke.sh api` — dispatches to the api service's smoke test (see below) |
| `npm run e2e` | Playwright functional e2e (web) — **excludes** `@a11y`-tagged specs (`--grep-invert @a11y`) |
| `npm run test:a11y` | Playwright + axe-core accessibility checks (web) — **only** `@a11y`-tagged specs. A separate gate: a green `npm run e2e` says nothing about accessibility, so run both and report both counts |
| `npm run db:validate` | `prisma validate` — schema is internally valid. **Not** a drift check, and `db:migrate:status` is not one either — see the two rows below, which are |
| `npm run db:migrate:dev` | Create/apply a migration against the dev DB (`packages/db`) |
| `npm run db:migrate:deploy` | Apply existing migrations to the dev DB, no schema drift (also used for CI/prod) |
| `npm run db:migrate:status` | Whether every migration has been APPLIED to the dev DB. It does **not** read `schema.prisma` and does **not** compare checksums — measured: with a drifted migration present it prints "Database schema is up to date!" and exits 0 |
| `npm run db:checksums` | Every applied migration's stored checksum vs its file, WHOLE SET. Catches a migration edited after being applied — which `migrate resolve` makes easy, since it stamps the hash of the file as it is at resolve time |
| `npm run db:divergence` | Whether `schema.prisma` still describes what the database enforces. Asserts the diff is exactly 20 NAMED statements (generated columns, GIN-on-tsvector, ten composite tenant FKs, one identifier-truncation rename) — the number grows only when a migration adds an object Prisma genuinely cannot express, and each entry carries its reason and fails in **both** directions. This is what caught a `SetNull` declared over an enforced `RESTRICT`, and six real indexes the schema never declared |
| `npm run db:test:migrate:dev` | Create/apply a migration against `db-test` — where schema iteration happens |
| `npm run db:test:migrate:deploy` | Apply existing migrations to `db-test`, no schema drift |
| `npm run db:divergence` note | It does **not** see partial indexes, CHECK constraints or ROW-LEVEL SECURITY — the RLS half verified 2026-09-27, when adding a table with a policy left the gate at "20 statements, 20 expected" — measured: two live UNIQUE partial indexes on `CommissionAgreement` have never appeared in its output. Where a partial index carries a real invariant, assert it in its own migration's `DO` block (as `20261020100000` does, reading `pg_index.indnullsnotdistinct`) or in a test |
| `npm run db:privileges` | Whether the runtime role can read past row-level security: five attributes (SUPERUSER, BYPASSRLS, REPLICATION, CREATEROLE, CREATEDB) **and membership in no role at all**. The membership half is the one that matters — `GRANT ibms TO ibms_app` leaves `rolsuper` FALSE and hands the runtime role the owner's privileges, and Postgres exempts a table's owner from its own RLS policies. Measured on a planted grant: an unfiltered cross-office read returned 13,774 rows where 1 was expected. Migration `20261018100000` carries the same assertion, because a migration runs on the database being DEPLOYED to; the script is the recurring half, since a migration runs once |
| `npm run db:test:migrate:status` | As above, against `db-test` |
| `npm run db:test:checksums` / `db:test:divergence` / `db:test:privileges` | The two real checks above, against `db-test`. `scripts/verify.sh` runs the `db-test` variants; CI runs the dev ones against its own service container |
| `node scripts/plant.mjs <plants.json> <name>` | **Plant a deliberate regression, run the suite, watch the named test die, revert.** This is how a guard in this repo is shown to be non-vacuous, and it is not optional discipline: a test that passes is evidence only once its failure has been observed. The tool refuses a missing or unknown name, an anchor that is absent (the code moved — the plant is STALE), an anchor matching more than once (ambiguous site — it cannot say which guard it is testing), and a no-op replacement; then it RE-READS the file and will not print `PLANTED` unless the bytes changed. `--revert` restores from the backup taken at apply time. Plant definitions live in `scripts/plants/*.json`, one file per feature |
| `npm run test -w web` → `permission-descriptions.test.ts` | **THE COVERAGE OF THE PERMISSION DESCRIPTIONS, both directions, and a RATCHET rather than a fail-on-any.** The office manager decides a grant by reading the line under each checkbox; 214 of 219 codes have none yet. So the budget fails if the gap GROWS and fails if it SHRINKS without `MISSING_DESCRIPTION_BUDGET` coming down — at 0 it becomes fail-on-any-gap with no switch to throw. The reverse check (a line for a code the catalogue lacks) is fail-on-any today. **The text lives in `lib/i18n/translations/permissions.ts` under `perm:<code>` keys**, the code VERBATIM, because every transformation is lossy — strip separators and `customer.360-view.read` collides with `customer.360.view.read` — and verbatim also makes a RENAME loud in both directions instead of silently serving a stale sentence. Four plants in `scripts/plants/permission-descriptions.json`, including both halves of the ratchet separately |
| `node scripts/plant.mjs --self-test` | A plant ON the plant mechanism — 11 cases, including the original defect where `process.argv[2]` was empty under `node -e` so three plants reported PASSING having touched nothing. **It also verifies that every plant in `scripts/plants/` STILL APPLIES**, which is what makes a committed proof evidence rather than a claim: on the run that added the check, **11 of 115 had silently expired** — 9 long before, 2 that same day. Most of that rot is the FORMATTER rather than the code (three anchors broke on prettier quote style, two on a reflow), so anchor a plant on a short distinctive fragment of the thing it is about, never on prose beside it or on a multi-line span. Gated by `verify.sh`, because every other proof in this repo rests on this tool being honest. See `IMPROVEMENTS.md` § 1.51 for the six ways a guard can fail to be worth its cost |
| `python scripts/measurements/server-message-identifiers.py` | **A REPORT, NOT A GATE** — every server refusal that puts an INTERNAL IDENTIFIER or a RAW ENUM MEMBER in front of a reader. The screens render the SERVER'S own sentence rather than a generic one (decision 90), which is right — so an api message carrying a uuid is a uuid ON A SCREEN, and none of the web's gates can see it, because `rendered-identifiers.py` reads `.tsx` and this text lives in the api. Three classes: **IDENTIFIER** (a reader handed a value they cannot act on, at the moment they are already stuck), **ENUM** (a machine word where the product mostly has an Arabic one), and **VOCABULARY** (a field, a permission code or a route — mostly DELIBERATE and mostly correct, reported so the other two are not inflated). Measured 2026-10-29 over 877 call sites: **424 / 43 / 142** of 609 readable messages across 129 files. **READ THE ROWS, NEVER THE COUNTS**: the matcher reads TEXT, so a message interpolating a `reference` may be carrying a human-readable receipt reference (correct) or a surrogate key (not), and nothing tells those apart without reading it. Rows go to a gitignored UTF-8 file because this host's console is cp1252 and the first run died on a single arrow |
| `python scripts/measurements/em-dash-placeholder.py` | **A REPORT, NOT A GATE** — every place that renders an em dash where a fact would go. **145 sites** (measured 2026-10-29), and the number is a list of CANDIDATES TO READ rather than a count to drive to zero: owner decision 60 gives a word to exactly three cases — «لم يُقيَّم بعد» (not done yet), «لا ينطبق» (does not apply at all), «غير متوفّر» (held, unresolvable) — **and her instruction with them was that a site which does not fall cleanly into one of the three KEEPS ITS DASH and is recorded**. A count cleared by stretching a word onto a site it does not fit is worse than a count that stands. **ONE CLASS IS MECHANICALLY RECOGNISABLE and the script marks it `NAME?`**: decision 48 settled that `displayNamesForUserIds` and its three siblings take IDS and return a Map where a MISSING KEY MEANS NO NAME AND NEVER THE UUID, so a `<something>Name` falling back to a dash is exactly *held and does not resolve*. 16 such sites converted; still a candidate list, because `titleAr` is a name and is not this case. **AND THIS SCRIPT IS THE ONE HOME** — a second one (`em-dash-sites.py`) was written in the design batch without finding it, the two disagreed **145 against 91**, and the second was deleted with its one contribution folded in. Do not write a third |
| `python scripts/measurements/b7-survey.py <out.json>` | **A MEASUREMENT, NOT A GATE.** B.7's seven consistency rules across all **102** screens (not 103 — measured), for the three a script can decide — create form above the table, the four non-data states, and the glossary's forbidden synonyms. **Its rule 1 result of "0 violations" was wrong and is corrected in the record**: batch 6 found two, and this script cannot see them BECAUSE it correctly stopped counting a filter form as a create form — once it does, a filter form above the list satisfies the check and the create form below is never examined. Use `four-states.py` below for rule 1 now. The other four (identifiers, refusal wording, AR/EN MEANING parity, one-name-per-action) are declared UNMEASURED rather than guessed at, which is the first result of the pass. See `docs/b7-consistency-record.md` § THE FORMAL PASS for the triage, and read rule 1's output per (form, table) PAIR before calling anything a violation: a multi-section screen has several, and two correct screens were flagged by comparing the wrong two |
| `npx dotenv -e .env -- npx tsx scripts/measurements/aggregate-name-figures.ts` | **A MEASUREMENT, NOT A GATE — DO THE ARABIC NAMES MOVE ANY FIGURE?** Contents §أ row ١١ put the insurer's and the line's Arabic name on the claims dashboard, the financial dashboard, the financial report and `/insurer-accounting`, and the standing condition was that **every figure reads exactly as before, asserted on a seeded database**. All four surfaces are PURE functions over repository rows, so this runs each one TWICE over the SAME REAL ROWS read from the dev database — once as they arrive and once with every Arabic name nulled, which is byte-for-byte the input the code before them produced — and compares every field but the new name. ⟶ **Stronger than diffing one dataset against one earlier run**: it holds for whatever the database contains and localises the claim to the only new input. **Measured 2026-11-25: 18 written policies, 8 obligations, every figure identical.** ⚠️ **AND IT CANNOT SEE A CHANGED QUERY PROJECTION**, which is the one thing a pure-function invariance misses — the obligations raw SQL's name moved from a `COALESCE` to a `CASE` on the chosen source, so both forms were run side by side over every `Insurer` row instead: **19 rows, 15 master-linked, 4 office-local, 0 differing**. ⚠️ **AND AN EMPTY POPULATION IS PRINTED LOUDLY AND NEVER COUNTED AS A PASS** — dev holds **0 `CommissionLedgerEntry` rows and 0 remittances**, so `/financial-report`'s commission-by-insurer table is covered by the unit specs alone there and the script says so on every run. 🔴 Its own first version reported «3 comparison(s) FAILED» — two of them the by-customer and by-policy groupings behaving exactly as the owner's scope requires, the third an empty table — so each case now declares what it is ENTITLED to find. ⛔ Read-only; it opens no transaction and writes nothing. |
| `npx dotenv -e .env -- npx tsx scripts/measurements/licence-standing-two-screens.ts` | **A MEASUREMENT, NOT A GATE — WHAT STANDING DOES EACH SCREEN PRINT FOR THE SAME OFFICE?** The full walk of 2026-11-27 reported `/provider-offices` showing office B's licence — expiry 2025-12-31 — as «ساري», the word `/regulatory-compliance` reserves for a term inside its printed dates. **Decision 167/17, as the owner amended it, says to MEASURE FIRST**: if the state is «قيدَ التجديد» after the declaration recorded on 25 November then the block is lifted BY RIGHT (decision 128) and only the provider screen's WORD is wrong; if there is no declaration and it still reads «ساري», that is the defect. ⟶ This reads every office's REAL licence row and REAL regulatory acts and runs the three SHIPPED functions over them side by side — `deriveRenewalUnderStudy`, `deriveLicenseStanding` (what the licence screen prints and the gate enforces) and `isBrokerLicenseCurrentlyLapsed` (the DATE-ONLY lapse the provider screen negated to decide on «ساري») — so the disagreement is COMPUTED and attributed to a named function rather than observed on a screen. **It also answers the block question without issuing anything**: `mayPractise` is the field `assertMayPractise` reads before each of the six gated acts, so printing it per office IS the answer, taken from the gate's own input rather than from a POST that would leave a policy or an RFQ behind. **Measured 2026-11-28: 3 offices with a term, 1 disagreeing — `demo-office-b` is `UNDER_STUDY` → `RENEWAL_PENDING`, `mayPractise: true`, the licence screen reading «قيدَ التجديد» and the provider screen «ساري».** ⚠️ **AND AN EMPTY POPULATION IS PRINTED LOUDLY AND NEVER COUNTED AS A PASS** — a run over a database with no past-expiry office proves nothing about the branch this is about and says so. ⛔ Read-only; it opens no transaction and writes nothing. |
| `npm run check:absence` | **A RATCHET ON THE ONE ABSENCE SHAPE THAT CAN MATCH AN UNRELATED ELEMENT** (exits non-zero; a CI step in the `frontend` job). A page-wide `expect(page.getByText(x)).toHaveCount(0)` matches any text anywhere: a role-name absence loop on one notice matched "Compliance" in the NAV SIDEBAR and failed on a correct tree — the FOURTH time that trap was paid for, one commit after the rule forbidding it was written down. Measured: **191 page-wide absence assertions**, so a flat ban is a red build across 54 files, and `getByTestId`'s 58 are unique by construction and not the trap. The ratchet is the TEXT class alone — **41 across 23 files** (42 until message 72 item 19, when thirteen bare page-wide absences in this message's own specs became `expectNone`) — failing in BOTH directions so the budget cannot become a ceiling. **COMMENTS ARE BLANKED BEFORE MATCHING as of 2026-11-07 (module 0-c batch 6b), because a comment that QUOTES a page-wide absence was counted as one** — found by tripping the gate: a comment explaining an `expectAbsentWithin` fix, written beside the fix, took the class to 43, so the only way to satisfy the gate was to stop explaining the fix. Same blindness already recorded against a JSX depth counter and a `$queryRaw` call-site count, and `literal-colours.py` already had the treatment. **AND A CORRECTION OF MY OWN, THE SAME DAY: this briefly read 38, with a claim that the ratchet had carried four units of slack. Both were wrong.** The first stripper was two regex substitutions and the line-comment one ate `//` inside STRING LITERALS — `rfq.spec.ts` is full of `"http://localhost:4000/..."` — so it truncated real code at every URL and the four "false positives" it seemed to remove were four real assertions it had destroyed. With a tokeniser the class reads 42, which is the figure that was there before anything was touched. The diagnosis about the quoting comment stands; the arithmetic around it did not. Use `expectAbsentWithin(scope, build)` from `apps/web/e2e/support/anchored.ts`: `scope` is a `Locator`, so passing `page` is a COMPILE error, and it asserts the scope VISIBLE first — scoping fixes the wrong-element failure and NOT the not-yet-rendered one, because `toHaveCount(0)` passes on its first poll. **Do not raise `TEXT_LOCATOR_BUDGET`**; lower it as sites convert |
| `npm run check:docs` | **THE DOCUMENTATION GATE CHAIN — FIVE OF THEM, AND IT IS A CI STEP** (exits non-zero). Runs `check:undated-absence-claims`, `check:whats-new-cap`, `check:markdown-tables`, `check:hook-registration` and `check:decision-index`. **CORRECTED 2026-11-08 ON TWO COUNTS, both the doc rot this chain exists to catch.** It said *runs LOCALLY only — no CI step*: it has run in CI since the owner landed `ci.yml:382` (`backend`, *Every document gate runs*), between the maker/checker step and `prisma validate`, and it passed on both commits of batch 8 — its first runs for anybody. And it said **THE TWO** documentation gates and *runs the two below*, which stopped being true when batch 7 added `check:hook-registration` to the chain and is now five. It deliberately does NOT include `markdown-table-columns.py`, which exits non-zero on 3 DECLARED pre-existing malformed rows — bundling it would make a gate that can never pass, and a permanently red gate is one everybody learns to ignore. Run that one by hand. |
| `npm run check:undated-absence-claims` | **EVERY ABSENCE CLAIM IN THE DOCUMENTATION MUST CARRY THE DATE IT WAS MEASURED** (exits non-zero). **AN ABSENCE ROTS AND A PRESENCE DOES NOT**: *"X is not built"* goes false the day somebody builds X, silently, with nothing failing, while *"X is built"* stays true — so the script reads only the negative direction. **THE PATTERN IS DECLARED IN THE SCRIPT AND THE FIGURE IT PRINTS IS THE ONLY ONE TO QUOTE**: two greps a week apart gave 36 and 62 over the same file, and a count whose method is not written down is the defect this gate exists to remove. Measured 2026-10-30: **167 undated of 385 matched, 13 declared shapes.** `never` (1,399 hits) and `cannot` (1,019) are deliberately EXCLUDED, measured before being excluded — both are overwhelmingly instructions and invariants, which do not rot; so is a claim inside QUOTATION MARKS, because it is being quoted rather than made (9 instances, each one checked). **A REPORT WITH A RATCHET, NOT A GATE AT ZERO** — a gate at zero forces a rushed sweep over 11,000 lines of register, which is how the wrong sentences got written. The budget MAY ONLY FALL, and it fails if it is left ABOVE the real figure. **AND `VERBATIM_OWNER_TEXT` DECLARES A HIT INSIDE ONE OF HER PAPERS, ADDED 2026-12-01.** `docs/decision-171-grant-whole-screen.md` says «report codes that belong to **no screen**» — her engineer note INSTRUCTING a measurement, which `no screen` matches and the claim class does not describe at all. ⛔ Her papers are copied byte for byte and `check:decision-index` pins each one's sentence to its index row, so «add a date beside the claim» is not available. ⛔ **And the budget was NOT raised instead** — «may only fall» exists so a ceiling cannot absorb new rot, and an unedited owner document is the opposite of rot. ⚠️ **It is NOT a `docs/decision-*.md` skip**: other papers carry REAL undated claims today (`decision-98-...` has three) and those are engineer measurement notes, exactly the class that rots. Checked in BOTH directions — a declaration whose line no longer matches FAILS the gate as stale, before the figure is even compared. |
| `npm run check:message-72` | **MESSAGE 72's PLAN HAS NO OPEN ROW, AND EVERY `done` ROW HAS A PICTURE -- OWNER DECISION 199** (exits non-zero). `docs/message-72-checklist.md` is the plan; nineteen rows, three states as a CLOSED SET (`open` / `in progress` / `done`, and a fourth word is refused rather than read as something -- a free-text state column is how «mostly done» and «n/a» get in, each an open row wearing a word that reads as closed). **IT IS NOT `check:message-71` WITH A NEW NUMBER.** That gate refuses a closing claim written over unfinished work and it worked: message 71 closed 17/17 honestly against it. Then the owner opened the product and found it unacceptable. 🔴 **BOTH FIGURES WERE TRUE OF WHAT THEY MEASURED** -- `template-adoption.py` reads a page's SOURCE for the four template names and `check:form-first-viewport` reads a create form's position BY LINE, so neither can see a form sitting above its table at RENDER time, a rail whose icons are hidden inside a scroll box, or a sign-in that is not the board. ⟶ So a `done` row names a commit, a proof **and a SCREENSHOT**, and the screenshot must exist, be a real PNG by its magic bytes, and carry at least the ordered **1400x900 in its own IHDR header**. ⚠️ **That size is READ OFF THE FILE rather than trusted from the run that made it**: a screenshot is evidence, and evidence whose dimensions are asserted by the person submitting it is not checked at all -- so a crop, a thumbnail or a half-rendered capture is refused by the picture itself. ⛔ **IT CANNOT LOOK AT THE PICTURE**, and says so: a screenshot of a broken screen passes every check here. The coordinator reads the pictures; this gate only makes sure there are pictures to read at the size that makes them readable. ⚠️ **AND ITS OWN OUTPUT CRASHED ON ITS FIRST REAL RUN** -- the recorded cp1252 fault in a gate's own failure list, for the third time here, because two item names quote the owner's Arabic; fixed at the PRINT SITE through one `say()` helper (the message 70 item 17 repair), ⛔ never by re-encoding stdout, and ⛔ **the item names are NOT romanised to suit it** -- an item that cannot print the words it is about is the worse gate. `--self-test` plants **14** conditions in two halves: seven on the table (an open row, a fourth state word, a DELETED row, a `done` row missing each of its three cells) and seven on real bytes on disk (missing, not-a-PNG, too small, outside the shots directory, a markdown link to a good one) |
| `npm run check:message-74` | **MESSAGE 74's PLAN HAS NO OPEN ROW, EVERY `done` ROW HAS A DISTINCT PICTURE, AND NO ROW OF PART A HAS BEEN REWORDED** (exits non-zero). `docs/message-74-checklist.md` is the plan; twenty-five rows, the same closed set of three states. **IT IS NOT `check:message-73` WITH A NEW NUMBER.** That gate holds three things and holds them well — no row quietly left behind, no `done` row without a picture, no two rows proven by one capture — and message 73 closed twenty-three rows against it. 🔴 **THEN THE COORDINATOR AUDITED MODULES 1 AND 2 AGAINST MESSAGE 70 LINE BY LINE AND FOUND SEVEN REQUESTS THAT WERE NEVER BUILT AND APPEAR IN NO REPORT** — with no gate red about any of them, because each was green about a DECLARED LIST that was shorter than the MESSAGE it came from: `check:known-domain-fields` said «6 declared, 0 blocked» against a walk naming ~45 fields, and `check:section-5-worklist` said **76 of 76** against **117 `page.tsx` files**. ⟶ So the new half is that **Part A's six rows are checked against the owner's own sentences**, pinned here, each row's item cell having to CONTAIN its sentence. ⚠️ **Containment rather than equality, deliberately** — a row carries a prefix and may carry a note; what must not happen is a word of hers going missing, and equality would force the pin to carry the table's formatting, which is how a pin starts being edited to suit the gate. ⛔ **And it cannot be satisfied by a summary**: «a wizard she can navigate freely» is a fair summary of row 1 and does not contain «each step saved as she goes», the half that was never built. ⚠️ **The Arabic spans are held separately from the English spine and checked by name**, so the pin itself stays pure ASCII — the recorded heredoc fault put a literal backspace byte inside a regex once — while her words still have to be present. 🔴 **IT CAUGHT ITS OWN AUTHOR TWICE ON ITS FIRST REAL RUN**: row 4 typed with a hyphen where «office–insurer» carries an EN DASH, and a containment check that stripped backticks from the ROW and not from the PIN. ⚠️ **An asymmetric normalisation reports a correct row as rewritten**, which is the one answer this check must never give. ⛔ **It still cannot look at the picture**, and it cannot tell whether rows 7 and 9c were really generated rather than hand-listed again — those are held by `check:known-domain-fields` reading the census and `check:section-5-worklist` reading the filesystem. `--self-test` plants **26** conditions in three halves: eight on the table, eight on the verbatim pin (a summary, a dropped clause, a translated Arabic span, a romanised button label, a row missing altogether) and ten on real bytes on disk |
| `npm run check:whats-new-cap` | **`CLAUDE.md`'s What's New table is capped at 12 ROWS** (exits non-zero). It reached 136 rows in 923 KB — about 7 KB a row, which is the right length for a row and the wrong container for 136 of them in the one file loaded into every session, and it grew by 5 rows and 38 KB in the six days before this cleanup started. When the table passes 12 the OLDEST row moves to `docs/whats-new-history.md`, unchanged, **in the same commit**. It counts rows and reads nothing — it cannot tell whether a row is TRUE, which is what the gate above is for. |
| `npm run check:guards` | **ONE COMMAND FOR THE TWO GATES THE GUARDS BATCH ADDED, AND IT IS A CI STEP** (exits non-zero). Runs `check:hook-registration`, `check:declaration-floor`, **`check:legal-numbers`**, `check:unguarded-routes`, `check:rls-proof-shape` and — added 2026-11-14 for OWNER DECISION 131 — **`check:permission-migrations`**, which refuses a migration that grants a permission it adds. Historically it ran `check:hook-registration`, `check:declaration-floor`, then **`check:legal-numbers`** (added 2026-11-10 — it reads source only, so it inherits this chain's CI step at `ci.yml:378` without a workflow edit, which is how module 1's first quality criterion reached CI at all). **CORRECTED 2026-11-08: this said *LOCAL ONLY — neither has a CI step yet, and that is owed*, and the owner landed it** at `ci.yml:378` (`backend`, *Every brain guard is present, registered where the code lives, and executable*), beside `check:docs` and ahead of `prisma validate` — it reads source and needs no database, so a cheap refusal sits in front of a twenty-minute suite. Green on both commits of batch 8. **A `ci.yml` step for each is the owner's to land**, for the recorded reason: the push authenticates as an OAuth App without `workflow` scope, which is why the two steps that landed on 2026-10-30 were edited in the browser. Until then this is the unwired-script state this repository already records against itself — stated rather than left to look like coverage. |
| `npm run check:hook-registration` | **WHICH `ibms-brain` GUARDS ACTUALLY RUN HERE, AND WHICH DELIBERATELY DO NOT** (exits non-zero; also part of `npm run check:docs`). **The brain ships six enforcement hooks and this repo registered TWO**, so four guards — including the money-arithmetic and sensitive-data ones — did not run while anybody worked on the system. The absence WAS recorded, in prose, in § `.claude/` above, and it was correct; **prose does not fail a build**. **AND THE REGISTRATION SHAPE MADE ABSENCE LOOK LIKE SUCCESS**: every entry ended `[ -f "$script" ] && exec bash "$script" \|\| true` — `\|\| true` on the line that DECIDES whether the guard runs, so a deleted or renamed hook exited 0, indistinguishable from a clean pass. Same family as the missing `jq` binary that turned two CI watches into silence while the build was red. **FIVE ASSERTIONS, AND THE DECLARED SET FAILS IN BOTH DIRECTIONS** — a guard APPEARING is as much a finding as one disappearing, because it means somebody wired a hook without measuring what it refuses. It also checks the git-recorded file mode: **all seven brain hooks were `100644` until 2026-11-07**, and with `core.filemode=false` the local `rwxr-xr-x` is not what a fresh clone gets, so the brain's own `[ -x ]` registrations would have skipped every guard on CI in silence. **EVERY UNREGISTERED HOOK CARRIES THE COMMAND THAT PROVES THE CLAIM**, because an item recorded as not-built must carry its own disproof — a deferred row once called a gate *"sized, not attempted"* when it was built and already running in CI. `--self-test` plants all five conditions |
| `npm run check:declaration-floor` | **ONE MINIMUM FOR A DECLARATION'S WRITTEN REASON, AND EVERY PLACE THAT ENFORCES IT MUST AGREE** (exits non-zero; part of `npm run check:guards`). `apps/api/src/common/declaration-reason.ts` holds `DECLARATION_REASON_MIN_LENGTH = 10` and calls itself the one home, quoting the owner: *"Two different minimums for one concept is the drift we keep paying for."* Nine files import it. **What nothing checked is the two places the same number is enforced in SQL** — `CombinedDutyAct.reason` and `IncidentContainmentAction.description` both `CHECK (length(btrim(...)) >= 10)`, where no importer can reach, and the second migration's own comment names the constant by path. **A COMMENT INSIDE A MIGRATION IS WHERE AN ENFORCED RULE GOES TO NOT BE READ** — in the owner's words, *"nobody reads it except whoever already decided to change it"* — and the symptom of drift is a **500 from a CHECK violation where a 400 belongs**, because the DTO would accept what the database then refuses. **AND THE FILE'S OWN CITED EVIDENCE DID NOT READ FROM IT**: it names *"the commission override's `reason`"* as one of its two homes, and that DTO wrote a literal `@MinLength(10)` — so the file that exists to stop a third `10` cited, as proof of its rule, a second one. Now pointed at the constant. **THE GATE FOUND A FOURTH LITERAL THAT A HAND-READ MISSED**: `draft-recommendation.dto.ts`'s `rationale`, invisible to the constant's own sweep because that sweep was scoped to fields named `reason`. Three literal sites remain in `UNCLASSIFIED` with the question recorded — **whether a complaint resolution, a reconciliation resolution and a recommendation rationale are declarations is the owner's call, not a refactor.** Both passes TOKENISE; the SQL reader has its own `--self-test` and the TypeScript one is `blank_comments`, imported from the absence gate rather than copied. **EXTENDED 2026-11-12, AND THE EXTENSION WAS THE GATE'S OWN IDEA.** Module 1's declared-act record added a THIRD SQL home of the ten (`DeclaredAct.reason`, now in `DB_FLOORS`) and also three floors that are deliberately NOT ten — the shown article text, acknowledgement and responsibility sentence, which must be PROSE rather than the word «نعم». The gate refused them with its own message, *«a second number for a different concept needs its own home»*, and it was right twice: the first version used 40 for the long texts and 20 for the short one, and **the owner's responsibility sentence is 32 characters — so applying the longer floor to all three by symmetry would have refused her own sentence.** `OTHER_LENGTH_FLOORS` now declares such a floor as (table, column) -> (the TypeScript constant that is its one home, the reason), checks the SQL against **that constant's value read out of the source** so the list cannot become a second copy of the number, and fails in BOTH directions. **AND IT FORCED A SECOND IMPROVEMENT TO THE MIGRATION**: its SQL reader attributes one column per CHECK, so a single constraint naming three columns was visible as ONE floor — the constraint is three now, which is better regardless, because a failure names WHICH text was short |
| `npm run check:seed-password-in-docs` | **THE FIRST-RUN GUIDE MAY NOT PRINT A PASSWORD A SEED SCRIPT ASSIGNS** (exits non-zero; part of `npm run check:docs`, so it runs in CI). **Budget ZERO.** `docs/first-run.md` is the document handed to somebody who does not read code — the owner, a presenter — and until 2026-11-18 it printed the shared password of the eleven `sample.` accounts, in a code span, in **both** language halves. **A rule a document states and breaks about itself is worse than one it never states**: the guide's own §2 says *"Do not use the password written in the requirements document"*, and four hundred lines later it printed a different one, so a reader who had met §2 had no reason to doubt §7. The guide now says **where the value is set** — `SAMPLE_USER_PASSWORD` in `packages/db/prisma/seed-data/sample-users.ts` — which is what a reader can act on. **THE SECRETS ARE DERIVED, NOT LISTED**: a list would make this script the fourth place that password lives, so it reads every string literal a seed script assigns to a variable whose name contains `password`. **🔴 AND A BUDGET-ZERO GATE THAT MATCHES NOTHING PRINTS A CONFIDENT GREEN OVER ITS OWN SUBJECT** — this repository shipped that once already in `check:process-prefix` — so `EXPECTED_SECRET_COUNT` makes a derivation that stops matching **fail** rather than pass, proven by the `blind-the-derivation` plant. **The same literal is also in `docs/phase-2-walkthrough.md` (4 occurrences), DECLARED and asserted in both directions** rather than hidden: message 46 §1.1 asked for that to be reported by file, not changed, and the declaration fails the day it goes stale. ⛔ The subject may never be declared away, which is itself a case. `--self-test` plants **9** conditions, and ⛔ it does **not** `git init` — the recorded `Win32 error 299` flake. |
| `npm run check:process-prefix` | **NO SHIPPED STRING OPENS BY NUMBERING A BACKLOG PROCESS — OWNER DECISION 150 RULING 3-أ** (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). **Budget ZERO.** Twenty-five Arabic descriptions opened «العملية 11 — …» / «العمليات 23-30 — …» — the BACKLOG's own index, which means nothing to the person reading the screen. It is our build order leaking into their product, at the top of the paragraph meant to say what the screen is for. There is no correct instance, so a ratchet would only record how long the next one survived. It matches the **VALUE**, not the key, and **both noun forms** (the one plural, `claimIntro`'s «العمليات 23-30 —», would have slipped a singular-only matcher — the Arabic-agreement blindness `decision-index-fit.py` already records). **🔴 ITS FIRST VERSION REPORTED ZERO WITH THE DEFECT PLANTED IN FRONT OF IT**: it matched key and value on ONE line, so every prettier-WRAPPED entry was invisible — and the real `rfqNewIntro` is wrapped. The entry is read to its terminating comma now, and both wrapped shapes are permanent self-test cases. **EXTENDED 2026-11-18 TO THE ENGLISH — OWNER DECISION 152 §٢.** Ruling 3 could reach only the Arabic (every row of decision 150's annex names an Arabic span), so twenty-five ENGLISH values went on opening «Process 11 — » beside Arabic twins that no longer did — recorded as an EMPTY CELL rather than decided for her. 🔴 **And measuring it caught its own author: a singular-only sweep counts TWENTY-FOUR and the figure is twenty-five**, because `claimIntro` opens «**Processes** 23–30 — » and `Process\s` does not match `Processes` at all — the Arabic number-agreement blindness this gate's header already records, in a language that has nothing to do with Arabic agreement. `--self-test` plants **15** conditions, including that «العملية» and «Process» as ordinary words, a process number mid-sentence, and ⛔ a parenthetical «(Process 17)» inside a permission description are NOT findings. **EXTENDED 2026-11-19 TO INTERNAL CLAUSE REFERENCES — OWNER DECISION 151 RULING 2-أ.** Seven shipped strings cited one of OUR OWN documents by clause — «(الجزء 5.1)», «(البند 10.6، يُسجَّل)», «وفق الجزء 4.2 —» — which is the same defect one document over: an internal index leaking into the product, and a customer has nowhere to look «البند 10.6» up. ⚠️ **Searched ANYWHERE in the value, not anchored like the process prefix**: FIVE of the seven carried it MID-SENTENCE and only two opened with it, so a `^` matcher would have caught two of seven and printed a clean tree over the rest. ⛔ **The ONE exemption is `iassetIntro`’s «البند 8.1 من معيار ISO 27001»**, because a reader CAN look up an external standard — declared by KEY AND SPAN in `CLAUSE_EXEMPT`, never inferred from the words «من معيار», which would let the next internal reference through the moment somebody wrote them. **It is checked in BOTH directions**: a declared exemption whose span has gone is reported STALE, so the list cannot outlive the string it describes. `--self-test` is **15 → 21**, the six new cases being the three mid-sentence shapes, a wrapped one, ⛔ «بند» as an ordinary word (which `acrIntro` itself uses, «أكّد كل بند أدناه»), and the stale direction. |
| `npm run check:eastern-digits` | **NO SHIPPED ARABIC STRING WRITES A NUMBER IN EASTERN ARABIC-INDIC DIGITS — OWNER DECISION 146 RULING 1-أ** (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). **Budget ZERO.** «كل رقم مكتوب في نصوص النظام غربي», and annex §٣ names the **fifty-three** strings it applied to plus the rule for the next one: *«الرقم وحده يتبدّل، حرفاً بحرف. لا تتغيّر كلمة»*. There is no correct instance, so a ratchet would only record how long the next one survived. **THIS IS THE SECOND HALF OF A RULE THE PRODUCT ALREADY HALF-ENFORCED**: `check:date-formatting` guards every number the PROGRAM formats (`format.ts` uses the bare `ar` locale precisely because `ar-JO` switches `Intl` to Eastern digits); this guards every number a HUMAN TYPED INTO THE DICTIONARY, which no locale tag can reach — a literal «٣٠ يوماً» inside a permission description is formatted by nothing. The fifty-three were invisible to every existing sweep for exactly that reason: the locale gates read CALLS, and these are CHARACTERS. **🔴 ITS FIRST RUN REPORTED A BLOCK COMMENT EXPLAINING THIS VERY RULING**, which quotes «١٥ يوماً» while doing so — the comment-quotes-the-pattern blindness for the **NINTH** time in this repository, found again inside the sentence warning about it. Both `//` and `/* */` are stripped now, ⛔ **WITH EVERY NEWLINE KEPT**, because a stripper that deletes comment bodies renumbers everything below it and reports real findings at wrong lines — the recorded `check:bilingual-names` defect. **U+06F0–U+06F9, the EXTENDED (Persian) block, is matched too and measured at ZERO** everywhere, in both language halves: a rule saying every number is Western that then passed ۳۰ because it is a different code range would be a rule nobody could state. ⛔ **`docs/` IS OUT OF SCOPE BY DESIGN** — the owner’s own decision papers are written in Eastern digits throughout («٥٣ نصّاً», «الحكم ١-أ»), and a gate reading them would demand the one thing this repository never does, which is editing her text to suit a matcher. The unit is a string the PRODUCT SHIPS. ⛔ And it does **not** `git init` — the recorded `Win32 error 299` flake. `--self-test` plants **12** conditions, including a WRAPPED value, one joined with `+`, both comment forms, ⛔ Arabic with no digits at all, and **a finding below a nested object** — the non-vacuity floor for the brace-counted `AR` block, because a counter that returned nothing would print a confident zero over the whole file. |
| `npm run check:date-formatting` | **EVERY DATE A PERSON READS IS FORMATTED IN ONE PLACE — OWNER DECISION 146 RULING 1** (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). **Budget ZERO**, not a ratchet. `lib/i18n/format.ts` formats Arabic under the BARE `ar` locale precisely because the region tag `ar-JO` switches to Eastern Arabic-Indic numerals (٠١٢٣…) — and seven sites called `toLocaleDateString` themselves and passed `ar-JO`, so a reader in Arabic met Eastern digits on a policy date and Western digits in the money beside it, on one screen in one language. 🔴 **Three of the seven hid behind a DICTIONARY KEY**: `t('poldEnUs')` looks like a translated string, its VALUE was the locale name, and its own name says `EnUs` while it returned Arabic — invisible to anybody scanning for locale tags. Those five keys were DELETED rather than corrected: a locale is not a translation. ⛔ `apps/web/e2e` is out of scope BY DESIGN — a spec building an expected string must not be routed through the helper it is testing, or it agrees with the implementation by construction. `--self-test` plants **7** conditions, including that `format.ts` itself is the one home and not a finding, and that a comment discussing the call is not the call. |
| `npm run check:loaders` | **A SCREEN THAT GATHERS TWO LISTS MUST NOT DISCARD THE ONE THAT ARRIVED** (exits non-zero; **a CI step of its own, and in NEITHER `check:guards` NOR `check:screen-pass`** — which is how message 45 §3 passed a full local gate sweep and was refused by CI). `Promise.all` rejects on the first failure, so a 403 on one list throws away the other and the reader gets an empty form plus one sentence about neither. `loadIndependently` is `Promise.allSettled`: keep what resolved, and NAME what did not, with a label in BOTH languages. ⛔ There is no allow-list, by design. **RUN IT BY NAME** — or run every `check:*` script, which is the habit message 45 adopted after this. |
| `bash scripts/from-empty.sh` | **🔴 2026-12-15 — IT CAUGHT A CROSS-OFFICE LEAK NOTHING ELSE COULD SEE.** `OrganizationWorkingWeek` (message 73 row 9) carries `organizationId` and shipped with **no row-level security at all**, while `ibms_app` already held SELECT/INSERT/UPDATE/DELETE on it through the blanket grant — so one office could read and write another's working week, and every `BUSINESS_DAYS` deadline in the system is computed from that row. Its pin *«tenant-scoped tables WITHOUT RLS and a policy»* expected 0 and measured 1. **No spec could have seen it**: a spec runs as ONE office, where a missing tenant filter is invisible — the gap only shows when you ask the DATABASE which tenant-scoped tables have no policy. ⟶ Migration `20270107120000` adds `ENABLE` + `FORCE` + the `tenant_isolation` policy; ⛔ a NEW migration and never an edit to the applied one, whose checksum both dev and db-test already carry. **So: a migration that CREATES a tenant-scoped table must carry its RLS in the same migration, and this script is what proves it did.** **THE ONLY GATE THAT SEES THE SHAPE A DATABASE REACHES FROM NOTHING** (exits non-zero; a CI step in the `backend` job, *Database from empty*). **RUN IT BEFORE PUSHING ANY MIGRATION.** It creates a throwaway database, runs all 175 migrations from empty (**CORRECTED 2026-11-17: this said 165**, true when written and stale by ten), seeds, checks twenty-odd pins and drops it — it does NOT touch the dev or db-test databases and never runs `prisma migrate reset`. **`db:divergence` cannot answer its question**, by construction: a composite tenant FK is a DECLARED expected statement there, so that gate says nothing about the COUNT, and only this pin notices the shape has moved. **It has now fired in CI twice for the same reason — somebody ran the six database gates and not this script** — the second time on 2026-11-10 with art. 21/b/5's scope-line FK, after `db:validate`, `db:divergence`, three unit suites and six targeted e2e specs were all green. The pin's own comment had recorded that failure mode and it did not prevent the repeat, which is why the instruction is here too. |
| `bash scripts/from-empty.sh` — module 6's pins | **2026-12-24.** Module 6 moved two of this script's pins, and it is the only place the shape a database reaches FROM NOTHING is checked: the permission catalogue **244 → 249**, and the tenant-scoped tables **153 → 161** (eight new tables, each with RLS and a policy in the migration that creates it; the «without RLS» floor beside it held at zero). It runs **220 migrations** now. ⚠️ Its migration also carries a DEFERRED trigger (`RFQInsurer_no_send_without_transfer_row`) that refuses a commit marking a company sent with no data-transfer row — so a seed or a fixture that writes `RFQInsurer.status` directly fails here first, which is the point. Three measurement scripts gained declarations in the same change, each with its reason beside it: `module-b-field-census.py` (eleven free-text or date fields of the module's panels), `server-prose-in-body.py` (the insurer form's own option words are vocabulary the office typed), and `legal-numbers.py` (the fourteen working days of Law 11/2026 art. 4/ب is one code constant until its `LegalValue` row can cite the article's page — `docs/questions-for-owner-module-06.md` question 2). |
| `bash scripts/from-empty.sh` — module 19's pins, and `seed:demo`'s two insurance companies | **2026-12-24.** Module 19 part 1 moved two of this script's pins and added two checks. The permission catalogue is **249 → 256** (seven `gate.*` codes, scope `INSURANCE_COMPANY`, module `insurer-portal`). Tenant tables with RLS enabled, forced and a policy are **161 → 164** (`CompanyQuotationDraft`, `CompanyRequestNote`, `InsuranceApplicationCorrection`). 🔴 **And six tables are a NEW population the tenant count cannot see:** the gate tables carry `officeOrganizationId` + `companyOrganizationId` and no `organizationId`, so the script now counts «two-party gate tables with RLS ENABLEd, FORCEd and a policy» = **6** and asserts that it FOUND six at all — a seventh shipped without its policy fails here by name. ⚠️ `scripts/generate-role-permissions-fixture.mjs`, `scripts/measurements/legal-numbers.py` and `scripts/measurements/module-b-field-census.py` moved with it (the fixture's company roles, the 14 working days declared as a register row, and twelve free-text portal fields declared with their reason). **`npm run seed:demo -w api` now also writes TWO DEMO INSURANCE COMPANIES** — `apps/api/scripts/seed-demo-insurer-companies.ts`, one import and one call in the existing seeder, under the existing `DEMO_PASSWORD`: `demo-insurer-one` (prices with two persons) and `demo-insurer-two` (one person), each with `demo.admin` · `demo.underwriter` · `demo.approver`, names that say «(وهمية)», linked to office A's insurer rows so a request can be sent through the portal. `demo:release` reaches them: it matches the `demo.` prefix. ⛔ The seven codes are granted there and nowhere else. ⚠️ **And `scripts/live-e2e.sh` released its two ports with `ss` only**, which this cloud container does not have: the api kept port 4100 after every run and the next was refused nine minutes into rebuilding its database, three times. It falls back to `lsof` now — still only what LISTENS on the two ports the runner refuses to share. See `apps/api/scripts/README-SEED-DEMO.md` § The two demo insurance companies. |
| `npm run seed:demo -w api` — a THIRD demo insurance company and a sample form | **2026-12-25.** Module 19 part 1 «what is left». `apps/api/scripts/seed-demo-insurer-companies.ts` now also writes `demo-insurer-three` — «شركة التأمين التجريبية الثالثة (وهمية)», three accounts, **linked to no office**, so the insurer file's new «ربط بشركة مسجَّلة» has a registered company to link to that the seed did not link. Each demo company carries a registration number that says what it is («تجريبي-0001» …), because the link screen shows it to confirm. Company ONE's insurer record gets a clearly fictional sample form with boxes for the national number, establishment number, phone, e-mail and address, so decision 221/3 has a live act. ⚠️ `db:seed` gained one narrow branch: a database that still holds the deemed-acceptance row starting 6/5/2026 has it MARKED corrected and a new row written from 4/8/2026 — never an edit. Details: `apps/api/scripts/README-SEED-DEMO.md`. ⛔ No new permission code and no grant. |
| `npm run seed:demo -w api` — the demo's claims in the light form | **2026-12-25.** Module 10. `apps/api/scripts/seed-demo-claims.ts` (its own file; one import and three calls in `seed-demo-core.ts`) replaces `settleClaim`, whose six routes — registration, the three assessment routes and the two settlement routes — all answer a named refusal now. A demo claim is SENT to its company, and from there: left unanswered (the old ones read «لم يتم الرد في الوقت المحدد»), papers asked, papers complete, the company's decision recorded as it arrived, the customer told, closed — so every state the claims screens can show exists in the demo. Once per office, before any claim: eight required papers over three lines (one medical), the office's «راكد» limit of 30 days, and three companies with three different claim response periods (5 · 7 · 12 working days) on their agreements. ⚠️ `claimsSettled` in the report keeps its name and counts claims the company DECIDED. ⛔ No settlement is written by the seed any more, no new account, and the six new claim codes are held by the demo offices' seeded roles only. Details: `apps/api/scripts/README-SEED-DEMO.md` § The demo's claims, in the light form. |
| `npm run seed:demo -w api` — a floor of one motor policy per office | **2026-12-25.** Module 10. A chain's insurance line is a draw, and a database built from nothing gave office A no motor policy at all, so the vehicle-claim periods had nothing to be shown beside. The first full chain of each office whose programme and insurers allow it takes `Motor Fleet` (`runFullPipeline` in `seed-demo-core.ts`); every chain after it is the same draw as before. And `scripts/measurements/unreachable-routes.py` declares the seven claim routes that have no button on purpose (`CLOSED_BY_A_RULING`), asserted in both directions. `bash scripts/from-empty.sh` moves its tenant-table pin 164 → 169 for the five tables module 10 adds, and reads **224 migrations** and **262 permissions**. After the rebase onto message 78 the two screen ratchets read `check:raw-controls` 156 and `check:inline-styles` 525, and `check:absence` reads 38. |
| `npm run check:unreachable-routes` — two routes declared by owner decision 229 | **2026-12-25.** Module 10, decision 229. `CLOSED_BY_A_RULING` in `scripts/measurements/unreachable-routes.py` holds eight routes now. `POST /claims/:id/documents` moved from «not closed, question 9» to closed (`CLAIM_DOCUMENT_ROUTE_REPLACED`, answer 9). `POST /claims/:id/follow-up-alerts/:alertId/resolve` is new there: live, and offered nowhere by answer 12 — the «حلّ» button left the screens, so a button that returns fails by name. Both budgets are unchanged (7 by path, 15 by verb). |
| `POST /claims/:id/reopening` — a closed claim opened again | **2026-12-27.** Module 13 part 0, owner decision 231. On `claim.close`, with a written reason of ten characters; the claim returns to «قرّرت الشركة» (or to where its follow-up had reached), and `ClaimReopening` keeps the closure it undid. Tests: `apps/api/test/module-10.e2e-spec.ts` § «module 13 part 0» and `apps/web/e2e/module-13-part-0.spec.ts`. |
| `npm run check:unreachable-routes` — a closed route is proved, not wildcard-matched | **2026-12-27.** Module 13 part 0. `POST /claims/follow-up-sweep` lost its button; for a route in `CLOSED_BY_A_RULING` a web wildcard stands only for an api parameter, and `unreachable-routes-by-verb.py` reads the same declaration. `scripts/from-empty.sh` counts 170 tenant tables (`ClaimReopening`). |
| `/settings/needs-questionnaire`, `POST /office-search` — the closing stage, owner decision 252 | **2027-01-01.** The office writes its own needs-assessment questions in versions (`needs-questionnaire.manage`, demo offices only), and one box above every screen finds a customer, a policy, a claim, an invoice, a request or an application under each kind's own read code. `docs/requests-ledger.md` is the list the system is closed on. Cheques, transfers and refunds take another currency with its rate, day and source (`/cheques`, `/insurer-transfers`, `/refunds`, `/trust-account`). A premium the office carried is paid to its insurer from the office's own money: asked, approved by a second person, paid on a voucher (`/unpaid-premiums?state=carried`, `carried-premium.pay.request` and `.approve`). An office brings its opening balances from Excel (`/ledger`, tab «الطلبات»), shares one expense between life and general, and opens a closed month with two people. An insurer's two figures explain their difference (`GET /insurer-accounting/differences`), and commission reports show the partner's share and the office's net. A policy whose check found a difference has its cover corrected by whoever issues it (`POST /policies/:id/issuance/correction`) and is checked again; before an office or a company is suspended the operator reads what it touches (`GET /provider/brokerage-offices/:id/affected`, `GET /provider/insurance-companies/:id/affected`). A data subject's request is handed to a colleague chosen by name on `/dsr`. Every request of the owner's was measured row by row in `docs/requests-ledger.md`: 344 requests and 130 decisions, each with its state, its screen, its account and the name of its test; what is not built stands there with its size. |
| `/broker-moves`, `/co-brokerage`, `/license-wind-down` — module 13 part 1 | **2026-12-27.** Customers arriving from or leaving for another broker, policies held through another broker, the sole-broker appointment letter, co-brokerage agreements (CBJ Instructions 9/2026 art. 16/ط) and the contracts served after the licence stops (art. 22/ي). Api: `apps/api/src/modules/broker-relations/`; proof: `apps/api/test/module-13.e2e-spec.ts`. Six codes, demo offices only. Sharing the commission (part 2) is not built. |
| `bash scripts/from-empty.sh` — tenant-table pin 170 → 177 | **2026-12-27.** Module 13's seven tables, each with its own forced tenant policy. The same script pins the permission catalogue's size, **262 → 268** for the module's six codes — CI's first run failed on that pin. |
| `npm run seed:demo -w api` — customers moving between brokers | **2026-12-27.** Module 13. `apps/api/scripts/seed-demo-broker-relations.ts` (its own file; one import and one call in `seed-demo-core.ts`, one in `seed-demo.script.ts` for the held-policy renewal sweep). Through the real routes as the branch manager; every paper and every other broker's name is marked as a sample. The wind-down list is not seeded: it would need a demo office with a stopped licence. |
| `/office-records`, `/retention-disposal` (blocked files, erasure requests), `/settings/office-copy`, `/dpia-assessments`, `/dsr/:id`, `/audit-trail` — module 11 | **2026-12-28.** The nine records of art. 17/أ with their rows and what is missing; a customer's file in three stages (in use, blocked, erased); an erasure approved by two people, seven days to change one's mind, and one database function that does it; the official DPIA form word for word; the two breach clocks; a data-subject request with its outcome and a copy of his data; a copy of the office's own data for the day it leaves; and an audit trail that carries ids and the names of the changed fields only. Whoever signed in a while ago is asked for a second proof in ONE window (`components/auth/IdentityWindow.tsx`, opened by `lib/auth/api-client.ts` on `STEP_UP_REQUIRED`), and the same request goes on. Walk: `docs/module-11-walk.md`. |
| `/renewal-cases` (work list, one case, its notices, its 29/ج request, its outcome), `/renewal-cases/rate`, `/renewal-settings`, `/policies/:id/end-notices` — module 18 | **2026-12-29.** The renewal of policies. A nightly sweep (`POST /renewal-cases/detect` on demand) opens a renewal case with its renewal opportunity for every policy in force whose end falls inside the OFFICE's own window — its durations row `renewal_workflow_start`, or the figure it named for one line. The law's two dates are computed backwards from the end date out of the legal-values register and are moved by nothing the office sets. The insurer's notice is recorded with the day it arrived; the customer being told his end date is recorded per policy; art. 29/ج's state is shown with its article and issues nothing; the terms in force on the last day stand beside the offered ones; and a renewal ends only by its outcome. Rules: `apps/api/src/modules/renewal/renewal-rules.config.ts`. ⚠️ An office with no window row opens nothing; `20270204130000_module_18_window_row` gives the row to every office that lacked it. API test: `apps/api/test/module-18-renewal.e2e-spec.ts`. **2026-12-30:** the period is read at this instant and not at midnight, so an office registered today has one today; the day of an insurer's notice is the FIRST notice's and its terms are the LAST's; `docs/module-18-walk.md` is the walk. |
| `/company-gate/requests/:id/issuance` (and `/start`, `/draft`, `/issue`), `/company-gate/policies`, `/company-gate/changes/:id/answer`, `/company-gate/card`, `/company-gate/policy-figures` for a company; `/rfq-gate/…/issuance`, `/rfq-gate/policies/:id/receive`, `/return`, `/rfq-gate/endorsements/:id/send` for an office — module 19 part 2 | **2026-12-30.** Issuing through the insurer's portal. A company issues only against a quotation the customer chose, still valid, and an application it accepted; eight checks compare the policy with that quotation and a difference stops the issue until an amendment the customer agreed to. The policy reaches the office by itself, a failed delivery is kept and sent again, and the office receives it as an ordinary module 7 policy with its file, persons, instalments and an invoice of the company's own three figures (gross). The office edits none of it: a mistake goes back with a reason. Changes, papers, receipts, renewal notices and the company's card take the same way. Rules: `apps/api/src/modules/gate-policy/gate-issue.config.ts`. API tests: `apps/api/test/module-19-issuing.e2e-spec.ts`, `module-19-after-issue.e2e-spec.ts`, `module-19-part-2-isolation.e2e-spec.ts`. Two gates' budgets for the shared primitives fell with it: raw controls **15 → 13**, inline styles **119 → 117**. |
| `/office-staff`, `/settings/job-titles`, `/employees/:id` (two new tabs), the vacancy window — module 16 | **2026-12-28.** The office's own job titles beside the regulated capacity; qualification, experience and exam shown against the articles' own words with no verdict; approval per type and line with its expiry; vacant posts with the three clocks of art. 22/ج; one window (`VacancyWindow`, opened by `lib/auth/api-client.ts` on `VACANCY_ACT_NEEDS_DECLARATION`) that asks a reason before six acts while a post is vacant and writes it to the declared-acts register; the data-protection officer inside or outside the office; and a leaver's open work handed over in one act. It declares and records and blocks nothing. Walk: `docs/module-16-walk.md`. |
| `/regulator-returns`, `/regulator-correspondence`, `/daily-activity-report`, `/training` — module 12 | **2026-12-27.** What the Central Bank is given (yearly submissions, the yearly statement of brokerage business, insurer concentration, idle licensed lines, insurers' violations), correspondence with it under two codes, the next-day report from the audit trail, and one training register with the fifteen hours a year. Complaints gained a serial number, a channel, a complainant, three levels and a mechanism that is printed in the office's name and stands on the customer's own page; a customer request has a responsible employee. `check:inline-styles` SCREEN 491 → 488; the two dead-helper route budgets fell by one (5 → 4, 12 → 11). Walk: `docs/module-12-walk.md`. |
| `/invoices`, `/invoices/[id]` — module 7 | **2026-12-28.** An invoice is premium + tax + fees; the office's commission stands beside it and is never subtracted, and the insurer is sent the whole premium. Each invoice has a number issued by the database — one series per office, per type (general, life) and per year — and is cancelled with a written reason, never deleted. Invoices raised net before this change keep their old figures and are listed for a person to look at. |
| `POST /papers`, `DELETE /papers/:id`, `components/paper/PaperUpload.tsx` | **2026-12-28 — walk 3, part 2.** One upload for every paper an act names: the file is stored encrypted the moment it is chosen, and the act sends its `paperId`, which files it once under that record. A row written before this has a typed reference and says that no file is stored. |
| `lib/auth/api-client.ts` `isPermissionRefused`, `components/auth/StepUpHost.tsx` | **2026-12-28 — walk 3.** Five routes ask for the password again when the sign-in is old. The panel asks, the act goes on, and a missing permission is told apart by its code and never by 403. |
| `InvoiceInstalment`, `MoneyMovement` — module 7 | **2026-12-28.** Every receipt and remittance hangs on an instalment with its three dates; every movement of money names the side it left and the side it reached. |
| `PolicyContractContent`, `PolicyParty`, `PolicyIssuanceDeclaration`, `POST /policies/:id/issuance/check` — module 7 | **2026-12-28.** What the law asks a contract to hold is listed before issuing and declared with a reason when it is missing; an exact duplicate and a zero premium are refused, a near duplicate takes a reason; the policy's page shows the terms that count today and those before and after them. |
| `POST /opening-balances`, `components/finance/OpeningBalancePanel.tsx` — module 7 | **2026-12-28.** A debt from before the office worked on the system, due before today and with a reason; it takes no invoice number and stands beside the figures of new business in every report, never inside them. |
| `RecordNamesRepository` — module 7 | **2026-12-28.** The deadlines board and the self-approval report show a record by its own number or its day, never by its uuid. |
| `GET /invoices/policies-to-invoice`, `components/finance/InvoiceIssuePanel.tsx` — module 7 | **2026-12-28.** Finance issues an invoice from `/invoices`: the issued policies that have no invoice in force, then the invoice. A placed policy is issued from `/policies/[id]` by whoever holds `policy.issue`. |
| `/screening-coverage`, `/watchlist-national`, `/aml-program`, `/suspicion-reports` — module 15 | **2026-12-27.** Know your customer and anti-money-laundering: who is screened and who is not, the national list imported by hand and how old a list may be, the notification officer and the yearly assessment with the instructions' figures, and suspicion reports. The customer file's «اعرف عميلك» pane carries the screening results, the question about public positions and the risk rating's history. `docs/module-15-walk.md`. |
| `bash scripts/smoke.sh api` — waits up to 120 seconds | **2026-12-27 (module 15).** `nest start` compiles the api before booting it; `main` was healthy at second 27 of the old 30 and module 15 crossed it. The loop ends when the service answers; `SMOKE_WAIT_SECONDS` overrides. |
| `GET /vouchers/:id/paper`, `GET /cheques/:id/paper`, `POST /claim-money/:id/hand-over` with its `partId`, and `npm run census:module-b` | **2026-12-31 (module 9, left from module 8).** A voucher is printed from its number wherever it is seen; claim money and a direct payment come in parts; a returned cheque of the office's own reopens what it paid. |
| `/commission`, `/commission/insurers/[id]`, `/commission/settlements/[id]` | **2026-12-31 (module 9).** The commission as the insurer's debt: two ledgers, the statement of due and late commission (Excel, PDF), settlements with their tax invoice, policies waiting for a rate, and the rates table. Not built: sharing the commission with another broker (module 13 part 2), a connection to the national invoicing system. |
| `npm run seed:demo:topup -w api` — module 9's settlements | **2026-12-31.** `apps/api/scripts/seed-demo-module-9.ts` (its own file, called by the top-up before the renewals) leaves, through the real routes and as the office's own employees, one settlement per insurer that owes a commission of general insurance: one paid with its tax invoice recorded, one that came short and is open, one that waits, one closed with a reason; the last insurer is left unsettled so the form has something to gather. One fee taken from a customer beside a commission is declared. A second run adds nothing. |
| `POST /invoices` with `endorsementId`, `/insurer-transfers/premiums-for-office`, `/trust-account/voucher-cancellations`, `POST /commission/settlements/:id/withdraw` | **2026-12-31 (module 14, left from module 9).** An endorsement that raised the premium has its own invoice; a premium the insurer had taken off the commission goes to the office's money by one act; a voucher is cancelled by two people and an opposite movement; a settlement nothing was paid of is withdrawn. |
| `npm run seed:demo:topup -w api` — the four legal periods | **2026-12-31 (module 14).** `apps/api/scripts/seed-demo-legal-periods.ts` enters the seven, three, seven working days and the ten free-look days as the provider, through his own service, on the demo database only. The base seed still plants none: `docs/go-live-list.md` row 6. |
| `npm run seed:demo:topup -w api` — one life annuity | **2026-12-31 (module 14).** `apps/api/scripts/seed-demo-module-14.ts` leaves in the first demo office one life annuity concluded on the day of the seed, so its ten free-look days can be seen on the commission. No demo office is given a chart of accounts: whoever walks the ledger enters one, and `docs/walkthrough/chart-of-accounts-example.xlsx` is an example to import. |
| `/ledger`, `/ledger/setup`, `/ledger/reports` | **2026-12-31 (module 14).** The double-entry ledger: entries, hand-written entries with a second person, what waits without an account; the office's own chart of accounts (typed or imported from Excel, never planted), posting rules, financial years and months; trial balance, income statement, balance sheet, one account, an insurer's statement and net equity, added up from the entries. Code in `apps/api/src/modules/ledger/`; the movements are read by the database function `ledger_parts()` in migration `20270216120000_module_14_the_ledger`. |
| `npm run check:inline-styles` — UI budget 119 → 118, and `apps/web/test/sentence-slots-are-filled.test.ts` | **2026-12-30 (module 8).** The reason box of an act done by one person is the shared `TextArea`, which removed one inline style from a primitive. The new test reads every `t('key', { … })` of the web and fails when a sentence's `{slot}` is given by nobody: a picture had shown one drawn with its braces. |
| `npm run check:inline-styles` — UI budget 121 → 120 | **2026-12-27 (module 15).** The customer box's star moved beside its label, which removed one inline style from the primitive; the ratchet only falls. |
| `npm run check:ltr-identifiers` | **2026-12-27 (left from module 13).** A phone number, an e-mail or a reference drawn without `Ltr` / `ltrIsolate` fails by name (`textIsolate` since module 11, for a reference a person words himself: `ltrIsolate` turns the words of an Arabic one round). Part of `npm run check:guards`. |
| `npm run check:phone-tables` | **2026-12-28 (module 16, left from module 12).** On a phone a list writes its column's word before the value, and an Arabic word re-orders a date or a percentage. A label drawn without `unicode-bidi: isolate`, or a labelled cell outside a `data-pipeline-table`, fails by name. Part of `npm run check:guards`. |
| `npm run check:legal-numbers` — the scanner reads the whole catalogue | **2026-12-27 (module 15).** Its line cap was 400 and the legal-values catalogue is 505 lines, so two rows read as «removed». The cap is 5000. |
| `bash scripts/from-empty.sh` — pins 178 → 186 tables, 270 → 278 codes (after module 3) | **2026-12-27.** Module 15's eight tenant tables, its seven new permission codes and the one the split of `aml.monitor` adds. |
| `npm run seed:demo -w api` — office D and module 15 | **2026-12-27.** `seed-demo-office-d.ts` writes «مكتب بيان للوساطة (تجريبي)» (licence «تجريبي/004», suspended, one account, three policies moved to «سارية» through the workflow engine). `seed-demo-module-15.ts` writes a sample national list, the screening it causes, answers about public positions, a risk review, the notification officer and deputy, last year's assessment and two suspicion reports — every name marked fictional. ⚠️ It does not assume an APPROVED file: where the automatic lists have never synchronised every file is held at «قيد الفحص», so approved files come first and a screened file with a rating serves otherwise. Its licence term begins in the year its contracts were made, so the suspension is an act on that term in January too. |
| `/trust-account`, `/cheques`, `/unpaid-premiums`, `/refunds`, `/settings/money` — module 8, parts 1–4 | **2026-12-30.** The money that is not the office's. Every movement touches the trust account with a name on it (`heldFor`), so the sum of the customers' and insurers' accounts is the bank's balance; `POST /trust-account/accounts/:id/statements` takes the bank's own file (Excel, CSV, or a paper whose lines are typed) and `…/matching` pairs its lines with the numbered papers, gross to gross. A cheque becomes money at the step `COLLECTED`. The seven working days to an insurer and the three to a claimant are read from the legal-values register; where it holds no figure the screens say so. One bank statement is a record page (`/trust-account/statements/[id]`) with three tabs: lines waiting, lines matched, vouchers the bank did not see. The live acts are `e2e/live/module-8-money.live.spec.ts` and `module-8-leftovers.live.spec.ts`. The walk paper is `docs/module-08-walk.md`, the questions `docs/questions-for-owner-module-08.md`. **A form that takes a paper says where it is opened**: `PaperUpload`'s `formAddress` is required, and its screen opens that form on arrival (`lib/navigation/arrival.ts`), so the bell can offer the paper back. |
| `/insurer-transfers`, the remittance form on an invoice, `bash scripts/from-empty.sh` — module 8, part 0 | **2026-12-29.** What goes to an insurer is premium + tax + fees per instalment, from the one rule in `apps/api/src/modules/finance/insurer-share.ts`; a transfer is a numbered paper (`Voucher`) with its real day and the bank's reference, and one transfer covers several instalments of one insurer and one type of insurance. `from-empty.sh` pins **255** tenant tables after the module's seventeen. The bank's reference is declared free text in `scripts/measurements/module-b-field-census.py`. |
| `GET /company-gate/transfers`, `POST /company-gate/transfers/:id/answer`, `GET /rfq-gate/transfers`, and `bash scripts/from-empty.sh` — module 17, left from module 19 | **2026-12-31.** An insurance company on the portal reads the transfer an office made to it — amount, reference, day, and each policy and instalment in premium, tax and fees — and confirms it with its day or writes what differs (`gate.receivable.record`). A confirmation writes the company's own receipts; a difference stands in `/money-differences` until a person of the office closes it. The office reads its own side on `/insurer-transfers?tab=sent` (`remittance.record`). Three two-party tables, so the script's gate pin rose by three. API test: `apps/api/test/module-17-transfer-to-insurer.e2e-spec.ts`. |
| `POST /company-gate/policies/:id/change-notices`, `GET /rfq-gate/company-notices`, `POST /rfq-gate/company-notices/:id/recording` and `/decline`, `GET /company-gate/change-drafts`, `POST /policies/:id/end-notices/send`, `POST /mandates/:id/link`, and `bash scripts/from-empty.sh` — module 17, left from module 19 | **2026-12-31.** An insurance company sends a notice of cancellation or change; the office records it as an ordinary act or answers with a reason. A second person at the company is its own setting. A message to a customer is written «being sent» before it leaves: one whose result was never recorded answers 409 `CUSTOMER_MESSAGE_MAY_HAVE_ARRIVED`, and only `evenIfArrived: true` sends another. Pins: tenant tables **260**, gate tables **15**. API tests: `module-17-company-notice`, `module-17-company-unsaved-paper`, `module-18-left-d` and `module-4-mandates` (`apps/api/test/*.e2e-spec.ts`). |
| `GET`/`POST /customer-statements`, `GET`/`PUT /customer-statements/schedule`, `POST /customer-statements/customers/:customerId/email-consent` and `/withdrawal`, `GET /customer-statements/:id` and `/file`, `POST /customer-statements/:id/send` and `/hand-overs`, `GET /customer-messages`, `POST /customer-page/statement/open` and `/view`, and `bash scripts/from-empty.sh` — module 17 | **2026-12-31.** The statement of account a customer receives, from his own movements; its one-time link; the list of everything sent to customers. The two customer addresses take no session and use the link up. Pins: codes **331**, tenant tables **264**. API tests: `module-17-statement` and `customer-papers-accessibility`, which opens every paper a customer receives in a browser with `axe-core` and reads the PDF's own tags (`apps/api/test/*.e2e-spec.ts`). |
| `npm run seed:demo -w api` — module 11's sample data | **2026-12-28.** `seed-demo-module-11-life.ts` writes six people who left the office, five of them more than five years ago, one of those under a court's hold; part F then names three of them on erasure requests at three depths. In office C the file left waiting for approval is opened for a customer the manager himself answers for: another employee's customer is a 404. A step that fails is named and the seed ends with an error. ⚠️ Nobody in the demo is ERASED: the seven days after an approval are counted by the database. `seed-demo-module-11-dpia.ts` writes the official forms and a breach with its notices; `seed-demo-module-11-rights.ts` writes the requests of a customer about his data. All through the real routes. One customer agrees that his file is kept longer. ⚠️ A demo company always answers that it has a fleet, premises or a medical scheme, so that every chain has a line three companies write. A step that fails is named at the end and the command ends with an error; a refusal that is right on this data is declared with its code and counted apart. Steps that write on a customer skip blocked files (`demo-open-file.ts`). |
| `npm run seed:demo:topup -w api` — module 18's renewals | **2026-12-29.** `seed-demo-module-18.ts` (its own file, called by the top-up after the renewal sweep) leaves a renewal in every state a reader meets, through the real routes as the branch manager: a request deemed accepted and one awaiting the insurer (art. 29/ج), one renewed through its own opportunity to an issued policy that begins the day the old one ends, a late notice with dearer terms, one lost on price, one the customer did not want, one the insurer does not wish to renew, and the rest as the sweep opened them. No state is a draw, and a state that found no case is named in the run's report. ⛔ `seed-demo-core.ts` no longer writes `Opportunity.isRenewal` by hand: the sweep is its only writer. Chains two, three and five of each office are six-month policies concluded after Law 11 of 2026, because art. 29/ج is not judged on an older contract. **2026-12-30:** an office whose book is too small for the ten states (the third one) is given short policies of its own through the real pipeline first, on new companies where its own are too few, and a state the demo cannot show is named in the run's own error — except in the second office, whose licence awaits a declaration on purpose and which therefore issues nothing. The seed stops one insurer on purpose, so a line with three writers may be left with two: a demo company's answers (`randomQuestionnaire`) always design a line that still has three. The policies held through another broker are numbered `OB-2026-…`, because the renewal list shows them on an Arabic screen. |
| `npm run seed:demo:topup -w api` — what the customer receives, module 17 | **2026-12-31.** `seed-demo-module-17.ts` (its own file, called by the top-up after the portal's policies) leaves, through the real routes: three transfers to the demo companies (one unanswered, one confirmed, one that differs) · a company's notice of cancellation waiting at the office and one answered with a reason · one change that waits for a second person at the second company, whose setting is put back to one person afterwards · six statements of account (prepared, handed over in person, in large type by post, one whose customer agreed to e-mail, one that did not leave because a demo has no mailbox, and one CUT while it was leaving, which every screen reads as «may have arrived»). An office that holds a statement is left alone. |
| `/insurance-applications` and `/insurance-applications/forms/[id]`, `/office-forms`, `/application-forms`, `/operation-papers`, `npm run seed:demo:topup -w api` and `bash scripts/from-empty.sh` — closing stage 1 | **2027-01-02.** The office's forms, what is filled in them, and the printed paper of a record. `seed-demo-closing-1-forms.ts` (its own file, called by the top-up after what the customer receives) leaves, through the real routes: a travel form the office brought itself beside the default, a scanned paper that is only printed, a form still under review, and applications of every kind and state, one of them shared with a company the customer agreed to, and two vendors examined on PRIV-FRM-07: one approved, one waiting for the data-protection officer (office C has only the first). An office whose commissions are all owed by one insurer has them settled (`seed-demo-module-9.ts`), so its partner is always owed something. Offices B, C and D are given the fourteen forms by `ensureRetentionDefaults`, as a registration gives them. `seed-demo-part-c.ts` answers the office's own sharing form (`apps/api/test/utils/sharing-answers.ts` does the same for the tests). `/office-standards`, `/privacy-report` and «الأدوات» (every field against the four grades) come with it. `check:seed-sweeps` reads what a function of the database writes (`plant_office_forms`), and a test office's forms go with it. So do `/privacy-rounds`, `/access-requests` and the tab of cycles on `/access-recertification`. `/settings/forms` is where an office brings its own Word form, checks it beside its own paper and switches it on. The certificate of destruction is signed by two people or carries the outside party's own, and each of the workbook's seven registers is an Excel file. An incident in doubt is treated as material (`POST /incidents/:id/eradication`), a data-subject request closes only once he was answered (`POST /dsr/:id/answer`), and consents a contract does not need are withdrawn together (`POST /consent-records/withdraw-not-for-contract`). Whoever holds `privacy-round.record` reads an application that was drawn into a sample, and no other. Ten new codes, demo offices only. `from-empty.sh` expects 352 codes and 302 tenant tables. What is walked, with every new route and the button that presses it, is in `docs/closing-1-forms-walk.md`. |
| `GET /partner-shares`, `GET /partner-shares/partners/:id` and `/file`, `POST …/payments` and `/given-back`, `PUT …/tax-number`, `POST /partner-shares/payments/:id/invoice`, `GET`/`POST /co-brokerage-agreements/:id/policies`, `npm run seed:demo:topup -w api` and `bash scripts/from-empty.sh` — module 13, part 2 | **2027-01-01.** A signed co-brokerage agreement shares this office's commission on a policy; what the partner is owed follows what the office receives, and a payment to him has a voucher. `seed-demo-module-13b.ts` (its own file, called by the top-up after module 9's) leaves, through the real routes, two partners marked «(وهمي)», a policy shared 60/40 with half of his part paid and his invoice recorded, another shared 70/30, and one shared before it is issued. Two new codes, demo offices only. `from-empty.sh` expects 342 codes and 286 tenant tables. |
| `npm run seed:demo -w api` and `npm run seed:demo:topup -w api` — a system account for every demo insurance company | **2026-12-31.** Module 17. `seed-demo-insurer-companies.ts` writes it with the company, and the top-up gives one to a company an earlier run created without it, as it already did for offices. Without it nothing the system does by itself is recorded for the company: a transfer whose cheque came back left its policy saying the money was received. |
| `npm run seed:demo:topup -w api` — policies through the portal, module 19 part 2 | **2026-12-30.** `seed-demo-module-19-issuing.ts` (its own file, called by the top-up after the renewals) signs in as the office's employees and as the two demo companies' own persons and leaves requests in every state of issuing: waiting to be issued, being prepared with one difference, arrived, returned, received, with a change waiting for the company's answer, and one ending in sixty days with the company's renewal notice. An office that already holds a policy from the portal is left alone; the second office issues nothing while its licence awaits a declaration. The demo offices are linked to the two demo companies first (`linkDemoCompaniesIn`), office C included, or nothing of theirs could go through the portal. The company accounts are released again at the end, as the office accounts are. |
| `npm run seed:demo -w api` — module 16's sample data | **2026-12-28.** `seed-demo-module-16.ts` (its own file, called by the seed and by the top-up; an account it creates takes the office's first department and branch, and an office that has none is given «الفرع الرئيسي» and «خدمة العملاء» through `POST /admin/branches` and `/admin/departments`; a step that fails ends the seed with an error that names it, since module 11) writes job titles, three employees' files, one filled vacancy, one open vacancy with a matching substitute, an outside data-protection officer and a leaver, through the real routes. ⚠️ The open vacancy HAS a matching substitute: without one, every quote, issue, renewal and certificate of the demo office would ask a declaration. |
| `npm run seed:demo -w api` — module 12's sample data | **2026-12-27.** `seed-demo-module-12.ts` (its own file) writes complaints, training courses, yearly submissions, an insurer's violations and letters through the real routes. It writes the day in Jordan: with the UTC date, a database seeded after midnight there had no complaint that went up a level. |
| `npm run check:decision-index` — 229 is no longer a declared phantom | **2026-12-25.** `scripts/measurements/decision-index-fit.py` declared 229 a matcher false positive («DECISION 36 — 229 -> 230», the permission catalogue's size). The owner gave decision 229, and a number cannot be both: the two producing sentences were reworded («the catalogue went from 229 to 230») and the declaration removed, so every 229 the matcher finds is the ruling. 145 files / 145 rows. |
| `node scripts/make-word-form-samples.mjs` | **2026-12-24 — module 5's last part (owner decision 215).** Re-writes `docs/samples/word-forms/`: three INVENTED Arabic insurer forms, one per shape the Word reader recognises (a table of labels and empty cells · underlined blanks · checkboxes), a document with no field, one with an ordinary hyperlink (which is NOT refused), and under `hostile/` one file per refusal — not a Word file, a macro, an outside picture, an outside template, a `DOCTYPE`, an over-packed archive, too many parts, and a `.docx` that is really a spreadsheet. ⚠️ They are committed, so the live acts and the api e2e read the SAME bytes the coordinator uploads by hand; run this only to change a sample, and commit the result. No dependency: it writes the zip itself. ⛔ Nothing in them is a real insurer's form or a real customer's data. |
| `bash scripts/live-e2e.sh` — the two ports, on Linux | **2026-12-24 (module 6).** The runner's cleanup releases its two declared ports (`LIVE_API_PORT`, default 4100; `LIVE_WEB_PORT`, default 3100) BY PORT on Linux too, as it already did on Windows. Measured after a twelve-act run that exited **rc=0**: the api was still listening, re-parented to pid 1, because the wrapper between it and the pid the script holds had already exited and `pgrep -P` had nothing to follow — and the next run was refused nine minutes into rebuilding its database. ⚠️ The two FAILING runs before it had been cleaned up properly, so the tree walk was proven on the failing path only. ⛔ Only those two ports: the script refuses to start when either is already in use, which is what makes a listener there its own. |
| `bash scripts/live-e2e.sh` — the locale | **2026-12-24.** The runner exports `LC_ALL=C.UTF-8` when BOTH `LC_ALL` and `LANG` are empty, and only then. A cloud container has neither, and without a UTF-8 locale Chromium cannot write a non-ASCII file name: a download the product named in Arabic reached the live act as the literal `download`, while an ASCII name from the same code arrived intact — which read as a product defect about Arabic names and was the harness. ⛔ A machine that already has a locale keeps it. |
| `npm run check:legal-numbers` | **A LEGAL NUMBER MUST NOT BE HARD-CODED, AND THIS IS THE GATE THAT SAYS WHEN A NEW ONE IS** (exits non-zero; part of `npm run check:guards`, so it runs in CI). Module 1's first quality criterion. The unit is a **numeric constant DECLARATION whose OWN comment cites a legal source** — never *numeric literal* — so a page size of 50 is not flagged (nothing cites it) and a `LEGAL_VALUES.x` lookup is not flagged (not a literal). **It reads the declaration's own comment BLOCK, not a window**, which is the measured fix for its one false positive: a 12-line lookback dragged in a NEIGHBOUR's art. 11 citation and flagged `SECOND_NOTICE_DAYS_BEFORE_EXPIRY = 30`, whose own comment says *«NO ARTICLE — stated plainly»*. A gate that reads somebody else's citation is attributing a legal source to a number nobody claimed one for — the exact defect it exists to prevent, committed by the gate. **Its declared list is a LIST, not a count**, each entry carrying why the figure is still a literal, and it fails in BOTH directions: a new cited literal fails, and a declared one that is gone fails until its line is deleted. **It caught its own author on the first run** — a third entry written from memory named a constant that does not exist, and the gate refused as declared-but-not-found. `--self-test` plants 10 cases including the CAPITALISED `Art.` that took the first version to 5/7, and the `Part.` word-boundary case. Reads 149 declarations / 2 cited / 2 declared. **CORRECTED AND WIDENED 2026-11-10: it read `149 scanned / 2 cited / 2 declared / ok` over a population that could not contain its subject.** `CAPITAL_BANDS` carries art. 4/a's FIVE figures and was invisible twice over — the three amounts are STRINGS (because `money-decimal-jod.md` forbids a JOD figure as a JS number, so **the right rule for money hid the figures from the right rule for legal numbers**), and the `ART. 4/a's BANDS` comment was stacked above the WRONG declaration, two above the figures. **It reads STRUCTURED literals now** — an array or object whose values carry figures, with its type annotation allowed to span lines — and `DECLARED_FIGURES` pins each declared structured literal's figure SET, because a seventh band added to an already-declared array **changes no key** and a name-only declaration would have passed the plant. **`NOT_A_LEGAL_NUMBER` is the third list**: a declaration whose comment cites an article ABOUT ANOTHER FIGURE, each with its reason, checked in both directions — added because the alternative was to delete a citation and make the documentation worse, which is the recorded *stop explaining the fix* shape. `--self-test` is **19** cases and keeps the stacked-comment shape, the CAPITALISED `Art.`, the `Part.` word boundary, and **a lex FILENAME not being a citation** (`pdpl-sla-timers.md` had made a drafted dashboard heuristic read as a legal figure). **AND AS OF 2026-11-11 IT READS ZERO LITERALS AWAITING THE TABLE**, which is what OWNER DECISION 123's build earned: art. 4/a's five figures, art. 11's 45 days and art. 14/c's two years are `LegalValue` rows, and the gate REFUSED when they were deleted from source and left in `DECLARED` — the half of the ratchet that makes progress stick. A fourth list, **`SEEDS_THE_TABLE`**, now holds the two declarations that are the table's own SOURCE (the seed catalogue, and the api's test double pinned to it by `legal-values-parity.spec.ts`) — a DIFFERENT claim from *still a literal*, named rather than skipped by path, and the three lists are asserted disjoint. `--self-test` is **21**. Reads 147 declarations / 1 cited bare / 2 structured / **0 declared** / 2 the table's own source / 1 not-a-legal-number. **Its stated weakness: an UNCITED legal number is invisible to it**, so it rides on the standing rule that a regulatory obligation cites its source — and a figure in PROSE is deliberately out of scope (measured 2026-11-10: 101 citations in `.prisma`/`.sql` and 18 in `apps/web/app`+`components`, all prose or provenance, none a figure a program reads). |
| `npm run check:rls-proof-shape` | **A SPEC THAT CLAIMS ROW-LEVEL SECURITY REFUSES SOMETHING MUST PROVE IT ON A CONNECTION RLS APPLIES TO** (exits non-zero; part of `npm run check:guards`, so it runs in CI at `ci.yml:378` with no workflow edit). **MEASURED 2026-11-11: on db-test the e2e suite's own role `ibms` is `rolsuper = t, rolbypassrls = t`, and on dev the same role NAME is `f, f`.** A superuser bypasses RLS entirely — **even `FORCE ROW LEVEL SECURITY`** — so a refusal asserted through `prisma`/`rawPrisma` passes with every policy dropped. The PRODUCT was never in doubt: `ci.yml`'s *Verify privileges* step has always checked the runtime role and stays exactly as it is. **The TESTS' proof of it was.** **THE UNIT IS THE FILE, AND THAT IS A CORRECTION MEASUREMENT MADE.** The first version asked, per `expect()`, whether the subject came from the suite's own client — and named **nine assertions in `tenant-isolation.e2e-spec.ts` where every one was correct code**. Asserting *office A's activity never wrote an audit row against office B* REQUIRES a client that can see office B's rows; through a filtered connection that query returns empty whatever the application did, and the test would pass against the very defect it exists to catch. **For an ORACLE the bypassing client is the point, and for a REFUSAL it is the flaw** — a difference no per-`expect` rule can read. So it asks whether a spec CLAIMS RLS refuses something (the mechanism and a refusal word in ONE sentence, read from comments AND from assertion failure messages, which are prose a reader meets at 3am) and, if so, requires a connection opened on `APP_DATABASE_URL`. **Otherwise the spec is DECLARED with what it actually proves**, which is a more useful artefact than a pass: five of the six specs measured claimed RLS and proved the application layer. **ITS SECOND CHECK IS THE ONE THE PLANTS FOUND**: a spec that opens that connection must assert `rolsuper`, `rolbypassrls` AND table OWNERSHIP are clear for **`current_user`** — of the CONNECTION, never of a role looked up by name. `tenant-isolation` already asserted all of that for the role NAMED `ibms_app`, correctly, and **that is a different claim**: point `APP_DATABASE_URL` at the owner and every one of those assertions still passes while every refusal below it goes hollow. Three of the four app-role specs had no such assertion and now do. **IT CORRECTED ITSELF THREE TIMES, EACH A RECORDED BLINDNESS** — its own self-test found the 17 real policy NAMES missing from the vocabulary (so *«the `tenant_isolation` policy refuses a cross-office read»* went undetected); the sentence splitter broke on `:`, which split one spec's claim into a mechanism half and a refusal half so the file read as claiming nothing; and **the sentence written to explain one of these fixes put both halves in one sentence and read as a claim**, which is this repository's comment-quotes-the-pattern blindness committed inside the correction. It is DECLARED with that account rather than reworded, because dodging the words would satisfy the gate by making the documentation worse. **`--self-test` plants 11 conditions** including a `//` inside a URL not blinding the scanner, a `prisma.` inside a string literal not counting as a call, and both stale directions of the declared list. **AND THE THING IT CANNOT ASK FOR, recorded so nobody adds it by reflex: an HTTP assertion cannot prove RLS and no rewrite makes it able to.** `tenantScopeExtension` adds `organizationId` before the query leaves the application, so the database is never asked a question it could refuse — measured by replacing a policy with `USING (true)`, which left `provider-self-administration.e2e-spec.ts` at 10/10. |
| `npm run check:permission-migrations` | **A MIGRATION THAT ADDS A PERMISSION MUST NOT GRANT IT TO ANYBODY — OWNER DECISION 131** (exits non-zero; part of `npm run check:guards`, so it runs in CI at `ci.yml:378` with no workflow edit). «إحنا بنطلّع كل صلاحيات النظام بالمصفوفة وما بنعطي ولا وحدة لحدا» — we expose every permission in the matrix and grant none; the office decides, from a mark and a notification. **MEASURED 2026-11-12 over every migration that has ever added a `Permission` row: EIGHT OF EIGHT also backfilled its grant** to the roles that already held some broader code. Which answers a question decision 131 §5 asks and nobody had measured — *does any permission today guard a button that used to be open?* **No**, and the reason is exactly the mechanism 131 removes. `20261212100000`'s own comment says it out loud: *«every office that has one of these three roles gets it, which is what the seed would have done»*. ⟶ **So the next such code is the first in this product's life that will actually close a button**, and from that moment the notification's «تتحكّم في: [الشاشة أو الزر]» line is the only thing between an office's staff and a control that silently vanished. **The eight are DECLARED as history and ASSERTED**, so a stale declaration fails too — the `legal-numbers` / `unguarded-routes` property one level down, and what stops the list rotting into an amnesty. ⛔ **They are left alone rather than corrected**: a migration records what was done to a database, not what should have been, and rewriting one would make the file disagree with every database that has already run it — `db:checksums` would be right to refuse. Undoing those grants is a separate decision about taking capability away from offices that have it, which is the owner's. **It strips SQL comments before searching**, because a migration may legitimately DISCUSS `INSERT INTO "RolePermission"` — this decision is exactly the sort of thing a migration explains — and a gate that read a comment as code would refuse the file documenting why it does not do the thing. **It does NOT look at the seed**, deliberately: `seed.ts` writes grants from the catalogue's own `roles: [...]` arrays and must keep doing so, and those arrays reach `DEFAULT_ORGANIZATION_ID` — the DEMO office — and nowhere else (`seed.ts:1222`, measured). Decision 131 is about what a RELEASE does to a REAL office, and a migration is the only thing that touches one. **🔴 ITS SECOND DIRECTION CAUGHT ITS OWN AUTHOR IMMEDIATELY**: the first version computed the repo root with two `dirname`s instead of three, pointed at `scripts/packages/db/...`, found no migrations at all — and **a gate whose root is wrong would otherwise have printed a confident green over an empty population.** Only the asserted declaration list made it fail, naming all eight as stale. `--self-test` is **6** cases and keeps the two that matter permanently: a backfill named only in COMMENTS is not a finding, and a migration that writes grants while adding no code is out of scope. Reads 8 migrations that add a permission / 8 writing a grant / 8 declared. |
| `npm run check:unguarded-routes` | **A ROUTE HANDLER WITH NEITHER A PERMISSION NOR `@Public()` IS COUNTED, AND THERE ARE FOURTEEN** (exits non-zero; part of `npm run check:guards`, so it runs in CI at `ci.yml:378` with no workflow edit). `docs/module-1-design-reports.md` §6.3 measured the api's **531 route handlers: 505 permission-guarded, 12 `@Public()`, 14 neither** — eleven in `auth.controller.ts` plus `company-record`, `conflict-of-interest` and `notification` — and closed with the sentence this gate answers: *a fifteenth unguarded route that is NOT self-service is the defect, and nothing counts them today.* Nothing did, so a handler written with no decorator at all — the easiest mistake in a Nest controller, because it compiles, serves and looks finished — joined the fourteen in silence. **Every one of the fourteen is by decision, on ONE principle: it acts on `@CurrentUser()`'s OWN row** — your own password, your own trusted devices, your own TOTP enrolment, your own notifications, your own conflict-of-interest disclosure, your own company's registry record. A permission answers *may you act on the OFFICE's data*, and none of these touches it; gating them would let a role be configured to hide a person's own alerts from them, or lock them out of enrolling MFA. The declaration is BY NAME with each one's reason, never a count: a bare count passes the day somebody guards one of the fourteen and adds a new unguarded one. **It fails in BOTH directions** — an undeclared unguarded route fails, and a DECLARED route that has since been guarded, deleted or made public ALSO fails, demanding its line be deleted, because a stale amnesty is where the next unguarded route hides. **`@RequireStepUp` is deliberately NOT a guard here**: `StepUpGuard` asks *did this person re-authenticate*, never *may this person act*, and the two refuse with the same 403 — the recorded 2026-11-07 guard-order finding. A class-level `@RequirePermissions` DOES count, because Nest applies it to every route in the class. **IT CAUGHT ITS OWN AUTHOR ON THE FIRST RUN**: six of the fourteen declared method names were written from memory and wrong, and the second direction named every one — `enrollMfa`, `disableMfa`, `setLanguage`, `verifyMfaEnrollment` and `getOwnRecord` do not exist, and `revokeAllTrustedDevices` is not a route at all. `--self-test` is **15** cases and keeps the ones that matter permanently: a block comment QUOTING `@RequirePermissions` must not guard the handler below it (this repository's comments quote decorators constantly), a decorator inside a string literal must not count, and a guard on one handler must not leak to the next. **Plants: a new unguarded route → exit 1 naming file, line and method; guarding a declared one → exit 1 demanding the declaration be deleted.** |
| `npm run check:decision-index` | **79 ROWS AS AT 2026-11-17** (146, 149 and 150, the last two each with an ANNEX; was 76 on 2026-11-16 with 147 and 148; was 74 earlier the same day with 144 and its ANNEX, plus 145; was 59 on 2026-11-12, when 123 was replaced by its third form, 125/126/127 were added and decision **60 was marked STRUCK**, its row kept because a struck decision is marked and never erased). **EVERY OWNER-DECISION NUMBER CITED IN THE CODE HAS A FILE THAT SAYS WHAT IT MEANS, AND A ROW THAT POINTS AT IT** (exits non-zero; part of `npm run check:docs`, so it is a CI step). `OWNER DECISION 48` is cited **74 times across 57 files** and until 2026-11-08 nothing anywhere said what decision 48 was — the only way to learn one was to ask the owner, whose standing instruction is that nobody should have to. The texts are `docs/decision-<n>-<slug>.md`; the index is `ibms-brain/meta/decision-index.md`. **It fails in BOTH directions**, because the two failures have different fixes: a number cited with no file means somebody cited a decision nobody wrote down, and a file with no citation means the decision left the code and the file is stale. It also checks that **every index row repeats its own file's first sentence** — an index that drifts from its files answers wrongly instead of not answering — and that **every citation figure a file states is the measured one**, since 20 of the 48 files declare their own counting method and close it with *the figure of whoever re-runs it beats mine*. **IT WALKS A MULTI-NUMBER CITATION ON PURPOSE AND THAT IS NOT AN EMBELLISHMENT**: decision 33 is cited in TEN places and appears ONLY inside `decisions 32 and 33`, never once alone, so every matcher anchored on the word before a number read the 32 and was blind to the 33 — it had no file and no row for the whole life of the register, and ONE OF THOSE TEN SITES hid the same way one level down, because the citation breaks across a line inside a block comment, which is why the file's own figure of nine is correct under the literal method it declares and `WRAPPED_CITATIONS` has to carry the tenth. **Never narrow that matcher back to the first number.** Six matcher phantoms are DECLARED and each is ASSERTED, so one becoming real raises rather than reporting a missing file; `KNOWN_MISSING` HOLDS **DECISION 87** AS AT 2026-11-11, and it was emptied once by the gate doing exactly what that list is for — decision 33 was declared there on 2026-11-08 and the gate went red the day its file landed. **TWO REAL OWNER DECISIONS ARE CITED IN THIS CODEBASE AND HAVE NO FILE: 82 and 87.** 82 is cited only inside decision 128's own section 8; 87 is cited where the declaration floor is recorded as struck on its 15-character point. Both are REPORTED rather than invented — a decision file is the owner's text, and writing one on her behalf is the one thing this gate must never provoke. A decision cited only jointly declares its own wrap-tolerant method in `CITED_ONLY_JOINTLY`, asserted stale the day the narrow form appears. **🔴 AND IT IS BLIND TO AN UNTRACKED FILE, MEASURED 2026-11-12 WITH A PLANT.** Its citation scan is `git ls-files apps packages` — TRACKED files only — so a brand-new file's decision citations are invisible until it is staged: a new `apps/api/src` file citing a decision number with no file left the gate GREEN while untracked, went RED on `git add`, and green again when removed. **So `git add` comes BEFORE `check:docs`**, and *«I ran it after my last edit»* is not sufficient — the gate's unit is the INDEX, not the working tree, and those differ for exactly the files most likely to carry a new citation. ⛔ It is deliberately NOT changed to scan the working tree, which would make it fail on scratch files and throwaway plants. **AND IT WAS WIDENED TWICE ON 2026-11-12, BOTH TIMES BECAUSE THE OWNER'S TEXT IS THE AUTHORITY.** Decision 132 is headed «القرار بجملتين» — the DUAL, *in two sentences* — which the one-sentence matcher did not accept; and `_norm` stripped `*` and backticks but **not the blockquote `>`**, so a sentence she wrote across a two-line quote normalised to `> one > > two` and could never equal a one-line table cell. ⛔ **The alternative in both cases was editing her heading or reformatting her file so the matcher would match, and that is the one thing this repository never does** — a matcher is a tool. **AND IT WAS WIDENED AGAIN ON 2026-11-16, FOR A HOLE AN ANNEX FOUND.** `on_disk[number] = name` was filled in sorted filename order, so a SECOND numbered file for a number silently REPLACED the first and vanished from every check below. Decision 144 is the first decision to ship with an annex (`decision-144-ratified-strings.md`, the table every Arabic string is sliced from) and `ratified` sorts after `answers`, so the annex became «decision 144's file» and the index row was compared against a document with no one-sentence section at all. `ANNEXES` declares it and is checked in BOTH directions — a declared annex whose file is gone, and one whose parent decision has no file — and **an UNDECLARED second file for a number now fails by name**. ⛔ It is NOT `SLUG_ONLY`: that set is for a decision file with no number and its error message says exactly that. **AND ON 2026-11-17 IT MET A NEW SHAPE OF FILE RATHER THAN A NEW SHAPE OF HEADING.** Decision 150 answers two demo-path walks as EIGHT rulings in a TABLE and has **no one-sentence section at all** — the first of 79. Every other multi-ruling paper (141, 144, 146) opens with `## القرار بجملة`, so the ordinary pin had nothing to pin to and that row would have gone UNCHECKED in the one direction that matters. ⛔ Her paper is not re-headed to suit a matcher, and ⛔ the row is not left unpinned either: **`RULINGS_TABLE_ONLY` pins it to FIVE anchor spans sliced from the table**, so a row written from memory still fails — five spans where the ordinary path pins one. Checked in THREE directions: an anchor gone from the FILE (the paper moved under the row), an anchor missing from the ROW (the row drifted), and **the declaration itself going stale the day the paper gains a one-sentence section**, so a weaker check cannot outlive its reason beside a stronger one. Comparison strips `**` from both sides, because a ruling cell may carry its own inner bold and normalising one side only reports zero occurrences of a span that is plainly there — measured while writing it. `--self-test` plants **23** conditions, and `check:decision-index` runs it BEFORE the gate so a broken gate says so rather than printing a plausible pass |
| `npm run check:maker-checker-pairs` | **THE PAIR COUNT IS DERIVED, NOT PINNED** (exits non-zero; a CI step in the `backend` job). Compares `MAKER_CHECKER_REGISTRY` to the `*_maker_checker_distinct` CHECK constraints the migrations create, BY NAME and in BOTH directions — so a pair registered without its constraint fails, a constraint no entry claims fails, and a seventeenth pair properly built moves both sides together and the gate stays quiet. It replaced `assert pairs == 15`, which had been exiting 1 before it measured anything since the sixteenth pair landed, in a script nothing ran. Running it also prints the ordinary report, which is how the one pair WRITING the act and showing nobody was found. **Its declared limit:** the projection figure is a REPORTED column, not a gate — a pair that stops projecting is caught by the e2e wire assertion, and both plants are committed. |
| `npm run check:seed-sweeps` | **EVERY PER-ORGANIZATION SEED SWEEP MUST BE CLEARED BY THE FIXTURE CASCADE HELPER** (exits non-zero; a CI step in the `backend` job, before the migrations). `seed.ts` has functions that walk `organization.findMany()` and write a row into EVERY organization. A disposable e2e fixture organization is one of those rows, every FK involved is RESTRICT, and one `db:test:seed` run after a leak makes that fixture **permanently undeletable** — which takes down every later spec at `createTestApp` with a fault that looks like its own. **This happened twice**: once when decision 25's `PasswordResetToken` broke two teardowns (CI red, eleven leaked organizations), and again when the comment written to prevent it listed the sweeps as "branches, departments and holidays" — two sweeps counted as three models, missing `ensureBrokerLicenseTerms` and its certificate `Document` entirely. It did not fire only because eleven of the twelve leaks were `INSURANCE_COMPANY` and that sweep filters on `BROKERAGE_OFFICE`: **the type spared us, not the code.** So it is a **DERIVATION, not a list** — it reads the sweeps out of `seed.ts` and the cleared models out of `tenant-prisma.ts`, and **derives the denominator too**: every occurrence of the sweep shape is ATTRIBUTED to the top-level `async function` containing it, and an unattributable one **fails by line**, because a fourth sweep written as an arrow function would otherwise clear a count-based floor and pass. **ITS LIMIT IS DECLARED**: it proves a model is cleared SOMEWHERE in the helper, not that the rows go — `apps/api/test/fixture-cascade.e2e-spec.ts` is the other half, and a committed plant that mentions a model while clearing nothing passes the gate on purpose and dies in that test |
| `npm run check:hardcoded-english` | **NO ENGLISH STRING RENDERS ON AN ARABIC SCREEN** (exits non-zero; **WIRED INTO `npm run check:screen-pass` ON 2026-12-05, so it runs in CI — and that is the finding, not the gate**). 🔴 **THE SCRIPT HAS EXISTED FOR WEEKS AND NOTHING RAN IT.** Measured 2026-12-05: `scripts/measurements/hardcoded-ui-english.py` was named in `CLAUDE.md`, in five `docs/` registers and in a plant fixture — and in **no npm script and no CI step**. So it was a hand-run measurement, which is why its own STALE declarations survived and why closure B item 31's list of English strings went unwatched between the batches that read it. A guard with teeth that nothing invokes is a guard nobody is holding. **TWO CLASSES, AND ONLY ONE OF THEM FAILS.** The FAILING class is a flat ban and is at **0 files / 0 strings** as of message 67-B §2 (it was 3 / 6); the REPORT-ONLY class — modes 15 to 19, the shapes whose repair needs a word rather than a wiring — is printed on every run and stands at **11 files / 20 strings** (it was 14 / 33). ⚠️ **The report-only figure is PRINTED rather than gated on purpose**: the gate's own header records that promoting a mode to the failing set is done WITH a ruling, not without one. **AND `DECLARED_PARENTHETICALS` IS CHECKED IN BOTH DIRECTIONS**, which is the half that earns its keep: a declaration whose string no longer occurs is reported **STALE BY NAME** and fails the run, so a row cannot outlive the debt it describes. It named all six of its own rows stale in message 67-B and refused the batch until they were removed — the mechanism working on its author. ⚠️ **AND THE SET IS WRITTEN `set({...})`, NOT `{...}`**: emptying a brace literal in Python yields a **dict**, which turned the two set operations into a TypeError. That is the loud failure and the lucky one — the quiet version is a dict that still answers `in` and leaves every declaration silently true. ⚠️ **Mode 18 reads `lib/` as well as `app/` and `components/`**, which is why `label: 'Pro-rata'` reached an `<option>` on an Arabic screen for months; and message 67-B found twelve more there that were **DEAD** rather than untranslated — both consumers already called `t(...)`, so the fix was deletion and translating them would have turned this gate green with the English still in the file. `--self-test` runs first, so a broken gate says so rather than printing a plausible pass |
| `npm run check:labels` | **A FLAT BAN ON A LABEL THAT NAMES A COLUMN INSTEAD OF SAYING WHAT THE FIELD IS FOR** (exits non-zero; a CI step in the `frontend` job). The owner's decision 21: the hiding of displayed ids became a BUILD RULE rather than a backlog row — every new screen from module 1 onward shows a NAME, not an id — and this is the half a script can police. "Branch ID" tells a person the column's name; *"Show one branch only"* tells them what the field does. **Classified by USAGE, not by key name**, because a text matcher over-reached twice: a key rendered inside `<th>` is a table HEADING (which names the column by design), inside `<label>` is a PROMPT, and one rendered by no screen at all is DEAD. The PROMPT budget is **0** — a flat ban with no switch to throw — and the other kinds are **PRINTED rather than filtered**, since an exclusion nobody can see is one nobody can argue with. **A real-world identifier is NOT the defect**: "National ID" says exactly what data will be in the field, because a national ID is a document in somebody's hand; "Owner user ID" names our surrogate key and says neither whose nor what for. `/audit-trail`'s two required fields and its browse filter are POLYMORPHIC (`wfEntityId` addresses any of fifteen workflow entities, `documentId` a `Document` with no search route), so they are declared BY NAME in `DECLARED_POLYMORPHIC` — **adding a row there needs the owner's decision, and must never be used to absorb an ordinary prompt** |
| `npm run check:bilingual-names` | **A NAME THAT EXISTS IN BOTH SCRIPTS IS NOT PRINTED IN ONE OF THEM BY HAND** (and §P3's companion change: the RFQ line field became a CHOICE fed by `GET /rfqs/available-lines`, gated on `rfq.create` — the same code as the request it feeds) (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). Budget **ZERO** in `apps/web/app` + `apps/web/components`. **THE INSURANCE LINE IS COVERED BY THE SAME RULE, AND ITS ARABIC NAME IS SENT WITH THE RECORD** — `GET /insurance-lines` is gated on five codes and `policy.read` is not one of them, so two roles that may read a policy could not resolve its line name; ⛔ widening that gate was not the answer. **MEASURED ON THE OWNER'S DEMO-PATH WALK, 2026-11-17 (§W3 + §P4): the Arabic names were already on the wire and the screens were printing the English ones** — `/insurers` and `/insurer-directory` rendered Arabic while the RFQ, quotation, comparison, recommendation and policy blocks rendered the Latin name beside it, in the same language on the same screen. 🔴 **And one of them rendered NOTHING AT ALL**: the submissions table on `/rfqs/[id]` read `submission.insurer.name` against a payload carrying `legalName`, so React printed an empty cell. **🔴 THE SHARPEST PART IS THAT THIS DEFECT HAD ALREADY BEEN FOUND AND FIXED THREE TIMES** — `comparison`, `quotation` and `recommendation` each flatten through `insurerIdentity()` and each carries an API-side wire-shape assertion, and `quotation.e2e-spec.ts` even records why (*«no API test read this field, and the web e2e mocks the endpoint with the flattened shape it wishes for»*). **The RFQ's three reads were never added to that set**, so a fourth site shipped unchecked under a fixture comment saying the problem was solved. The rule is a **CALL, not a string**: `insurerDisplayName` takes the INSURER, so any surviving `.insurer.name` is a hand-written answer to a question with one home. ⛔ It does NOT ban the `language === 'AR' ? … : …` ternary — that shape was the RIGHT answer on three screens already and banning it would ban the fix for being written twice. **Scoped to the INSURER deliberately**: widening `legalName` caught 20 customer/office sites the owner has ruled nothing about, so those are REPORTED rather than declared. One declaration — `InsurerEditPanel`, which POPULATES AN EDIT FORM and must seed each input from its own field, or one name would land in both boxes and the next save would overwrite the other language. **🔴 Its own comment stripper was wrong first**: blanking a block comment with `" " * len(match)` collapses the NEWLINES too, so line numbering shifted and it reported fourteen findings that were all comment prose. **⚠️ And its self-test no longer calls `git init`** — that failed intermittently on this host with `cygheap read copy failed … Win32 error 299`, exiting 1 on three runs in five while reporting 8 of 8 cases passed, and a self-test that fails for an unrelated reason teaches everybody to re-run it. A tree with no `.git` is walked; a tree WITH one must still answer `git ls-files`, because a silent fallback there would change the population measured. `--self-test` plants **8** conditions, including that a COMMENT discussing the defect is not the defect and that the same shape on a CUSTOMER is out of scope |
| `npm run check:css-properties` | **EVERY `--custom-property` A SCREEN REFERENCES MUST BE DEFINED IN THE STYLESHEET** (exits non-zero; a CI step in the `frontend` job). `--surface-raised` was referenced at three sites and defined NOWHERE, and a bare `var()` on an undefined property is invalid at computed-value time — the browser drops the WHOLE declaration, so all three blocks rendered with no background at all. One of them is the DPO assignment section, carrying the owner's own Arabic notice. **Nothing else in this repository could see it**: no compiler reads a stylesheet against a `.tsx` string, the CSS was never invalid, every Playwright assertion passed because the text still rendered, and axe passed because a missing background is not a contrast failure but a contrast ACCIDENT. This is a text-level join, like the AR/EN parity guards. **IT KEEPS TWO CLASSES APART**: a reference WITH a fallback (`var(--x, y)`) renders the fallback by design — 5 of those exist and are REPORTED, never gated — while a BARE one is the defect; merging them would bury thirteen real findings under six deliberate ones. **A DECLARED SET, not a count**, because a count survives a substitution: it fails by name on a bare reference nobody declared AND on a declared row that no longer occurs, so a fix is recorded by deleting its row rather than left to cover the next regression. **`DECLARED_BARE` IS EMPTY — a FLAT BAN with no switch to throw.** It held three rows for one batch (`--border` at 5 sites, `--line` at 4, `--shadow-raised` at 1) and all three were closed on the owner's ruling, each resolved to a property that ALREADY EXISTED rather than by inventing one: `--border-default` for a panel outline or a table header rule and `--border-subtle` for a row separator, which is this repository's own measured convention; and `--shadow-md` for the `EntitySearch` dropdown, decided one component over — `NotificationBell`'s panel is the app's only other floating overlay and is the exact comparable, so the two now look like one product. Re-populating the set needs a reason beside the name, because a row there means shipping an element with no background, border or shadow — register entry 128 |
| `npm run check:literal-colours` | **NO HAND-WRITTEN COLOUR OUTSIDE THE TOKEN SET** (exits non-zero; part of `npm run check:screen-pass`). **IT RUNS IN CI, confirmed 2026-10-30 from the run and not the file** — `960d236`, run `41014740507`, `frontend` step 15 *No hand-written colour outside the token set*, `success`. Two pushes of it were refused naming `workflow` scope; the step landed by being edited in the browser, because **the push authenticates as an OAuth App** and no personal token, however scoped, was ever on that path. §4 of the design pass said in its own words that a literal colour in a screen is a defect, and named `#b91c1c` BY NAME — and for months **nothing could see one**: `check:inline-styles` counts style SITES rather than what is in them, `check:css-properties` resolves bare custom-property references, and `check:token-contrast` reads hex only for the 32 pairings it is handed. **THE DEFECT IS ARITHMETIC RATHER THAN TASTE.** Measured against the two card surfaces when the sweep ran: `#b91c1c` is 6.47:1 on light and **2.33:1 on DARK**, where `--danger-ink` is 6.76; `#15803d` 3.01; `#b45309` 3.00; `#c00` 2.56 — and **`#2a7` fails the OTHER way round at 2.96:1 in LIGHT**, so a policy that passed its QC check rendered its own *no discrepancy* marker below AA for every light-theme reader. **The a11y suite is structurally silent**: axe reads RENDERED contrast and Playwright runs one theme, the same hole `check:opacity-muting` exists for. **THE WORST SITE WAS FOUND ONLY BY WIDENING THE MATCHER FROM `.tsx` TO `.ts`** — every `*.styles.ts` chokepoint was invisible — and it was the SIGN-IN button's own label at **2.34:1** in dark against `--on-brand`'s 7.70, on the first screen this product shows anybody, with `Button`'s own `primary` variant already carrying a comment naming that exact defect. **IT FAILS IN BOTH DIRECTIONS** — an undeclared literal, and a DECLARED exception that no longer occurs, so the list cannot become a ceiling. **NINE ARE DECLARED WITH WHAT EACH IS FOR**, because `rgba()` is not automatically a defect: a solid badge the semantic set has no step for, a modal scrim that must NOT follow the theme, two decorative gradients needing a colour at ALPHA, and white at alpha on the one surface that stays dark in both themes. **DO NOT ADD A TOKEN TO EMPTY THE LIST** — `--danger-solid` is owed and needs a light value and two dark ones. **AND ITS FLOOR IS A `--self-test`, NOT A COUNT**: `FLOOR = 10` guarded a real 26 and then REFUSED A CORRECT TREE AT 9, because a count floor goes stale every time the work it guards gets done |
| `npm run check:token-contrast` | **EVERY DECLARED TOKEN PAIRING CLEARS ITS WCAG FLOOR, IN BOTH THEMES** (exits non-zero; a CI step in the `frontend` job, and part of `npm run check:screen-pass`). 32 declared pairings. **It exists because the a11y suite is structurally blind to a ramp step no screen has reached**: axe runs over 84 Playwright specs and reads RENDERED contrast, so a palette change that breaks a token nothing currently paints is invisible to it until somebody uses that token — which is exactly the hole a brand re-anchor falls into. This gate measures at the TOKEN layer instead, resolving each `var()` chain in `globals.css` for both themes and computing the ratio. **THREE CLASSES, NOT ONE, AND THE SPLIT IS WHAT MAKES IT CREDIBLE**: `TEXT` at 4.5, `UI` at 3.0, and `SEPARATOR` REPORTED rather than gated — the first version held every border to 3.0 and produced SIX reds on a palette whose whole a11y suite is green, which is the cry-wolf direction that gets a gate ignored within a week. A decorative hairline is neither 1.4.3 text nor a 1.4.11 UI component. **Non-vacuity floors on both the token count and the pairing count**, so a parser that stops parsing refuses rather than reporting a clean nothing; and it fails in BOTH directions — an undeclared pairing and a declared one that no longer resolves. **RUN IT AFTER ANY PALETTE CHANGE** |
| `npm run check:design-tokens` | **THE DESIGN SYSTEM AND `globals.css` STILL AGREE — OWNER DECISION 183 RULING 5** (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). `docs/design-system/` is the owner's own source, committed byte-identically from `waseet360-design-system-source.zip` (39 files, verified by hashing the tree). Its README makes a CHECKABLE claim about itself — «ألوان المنتج وخطّه ومسافاته كما هي في الكود اليوم», `meta.source = globals.css @ abf868fd` — so the system is not a second palette to reconcile, it is supposed to BE this product's tokens. **MEASURED: 116 values EQUAL byte for byte, 2 differences and both DECLARED, 0 undeclared, 24 `globals.css`-only properties each declared as expected.** ⚠️ The two differences are NOT value differences: `font-sans` and `font-mono` are the same faces reached through next/font's own variables, and the product's fallback stack is a SUPERSET. ⛔ **Nothing was renamed to make them agree** — the design system's own adoption rule is to report a difference, and a script that rewrote `globals.css` to match a JSON file would make the product's appearance a property of a document nobody re-reads. **It fails on an UNDECLARED difference in BOTH directions**: one appearing, and a DECLARED one going stale — the second half being the one that matters, or this becomes a list of excuses that outlives what it excuses. It also asserts the TYPE SCALE agrees style by style (`h1` 1.75rem = `--text-2xl` …) and that each motion token leads with the duration the README names, because the design system expresses both as prose rather than as variables and «not in `tokens.json`» would otherwise read as «not checked». **🔴 ITS FIRST RUN REPORTED 114 MISSING TOKENS OVER TWO EMPTY DICTIONARIES** — the `:root` matcher was anchored at `^` with no `re.M`, matched nothing, and every token was duly reported absent. The count was large, confident and meaningless. ⟶ It now REFUSES TO REPORT when either side reads implausibly few, and that is its own first self-test case. `--self-test` plants **7** conditions |
| `npm run check:raw-controls` | **HOW MANY CONTROLS BYPASS THE PRIMITIVE SET, AND IS THAT NUMBER STILL FALLING** (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). The design system names this as THE gap between itself and the product, with a figure: «about 40 uses of `Button` against about 420 raw `<button>`s». **MEASURED 2026-12-01: 425 across 132 files**, which confirms her designer's figure rather than restating it. A screen that renders its own `<button>` is not a variation — its focus ring, disabled treatment, hover, busy state and height are all decided locally and none of them is the system's. **TWO BUDGETS, the shape `inline-styles.py` established here.** SCREEN is improvisation and MAY ONLY FALL — **417 → 410** in the commit that converted eight one-click irreversible acts to `ConfirmButton`. UI is the primitive set and is **EXACT at 11**, gated in BOTH directions with each site's reason declared in `UI_SITES`, because a raw `<button>` is what a primitive is FOR (`Button.tsx` has to render one) while a RISE means a primitive is hand-rolling what `Button` provides and a FALL means a named one stopped rendering its own element. ⛔ **It does not count `<input>`, `<select>` or `<table>`** — those have their own primitives and their own migrations, and folding four counts into one would let a fall in one hide a rise in another. ⚠️ **It prints the inline-style figures without owning them**, by IMPORTING `inline-styles.py`'s budgets rather than copying the numbers: a copied budget is two homes for one fact and the second goes stale the first time somebody tightens the first. ⚠️ And the matcher is `<button` rather than an element-closing pattern, because a prettier-WRAPPED control puts its attributes on the next line — the shape `check:process-prefix` already paid for. `--self-test` plants **9** conditions including both ratchet directions and the wrapped shape **AND A THIRD, EXACT BUDGET LANDED THE SAME DAY: `CHROME_SITES` AT 2.** Message 65 §3 put two controls on the navy rail — a group heading and the collapse toggle — and this gate refused them, 410 → 412, which is it working. **MEASURED: `Button`'s four variants are all defined for a CONTENT surface** (`brand-600`, `surface-card`, `danger-bg`, and ghost's `ink-brand` text) while the rail is `nav-bg`/`nav-ink`, so a `variant="secondary"` there paints a WHITE CARD ON NAVY. ⟶ One file is declared with that reason and counted EXACTLY in both directions. ⛔ **It is not a `components/app/` skip** — `AppNavbar`, `NotificationBell` and `ThemeToggle` keep their raw buttons in the SCREEN figure, because converting those is real work somebody should still have to do. ⚠️ **And the real fix is a fifth `Button` variant, which is a design decision rather than a build**: `docs/design-system/` does not define one for the rail, and inventing `variant="nav"` here would put a look in the product that the committed source does not contain. |
| `npm run check:section-3-defects` | **§3's FOURTEEN DEFECTS, DEFECT BY DEFECT** (exits non-zero on a MALFORMED list, never on an open defect). 🔴 **IT EXISTS BECAUSE §5 HAD ALREADY BEEN WORKED FROM THE WRONG LIST ONCE** — the owner corrected that and the difference was seventy-three rows; §3 was heading the same way, with two defects closed and twelve living in a message rather than in the repository, so «the fourteen defects» was a number nobody could check. Each row carries the owner's own sentence SLICED from `IBMS-DOC/walk/owner-walk-findings-2026-12-10.txt`, the cause as measured, and one of three states. ⚠️ **The state column is WRITTEN rather than measured, and that is stated rather than hidden**: a screen's template can be read off its imports and `template-adoption.py` does exactly that, but «the correspondence does not save under the customer's name» is a BEHAVIOUR and the only honest machine answer is the test that proves it. ⟶ So a `fixed` row must NAME its test and `--check` refuses one that does not, and a row that is not fixed must name NO evidence — which would read as fixed. ⛔ It is a worklist and not a gate on the work: an open defect is the job. |
| (reading §3's list) | **8 FIXED · 1 MEASURED-AND-REPORTED · 5 OPEN**, and the third state is why the file has one: finding 6 («حسابات العملاء و شركات التأمين … بتطلع أصفار فيهم») was read off the owner's own dev database and the zeros are **correct arithmetic on absent data** — `/client-accounting` has 3 genuinely outstanding invoices, all due **27 days in the FUTURE**, so every OVERDUE bucket is zero by construction and the money sits in the `current` bucket `AR_AGEING_BUCKET_KEYS` already carries; and the `Remittance` table holds **zero rows**, so `/insurer-accounting`'s two remittance columns are zero for the same reason. The raw query, its `HAVING` clause and the bucketing were all read and are right. ⟶ The remedy is §4's seed, which the OWNER runs. ⛔ A worklist with only `open`/`fixed` would have forced that row to lie in one direction or the other. |
| `npm run check:ua-default-surfaces` | **🔴 A PRESSABLE SURFACE STATES ITS OWN GROUND, OR THE USER AGENT'S SHOWS THROUGH** (exits non-zero; part of `npm run check:screen-pass`, so CI reaches it). Self-test **5/5**. Her walk: *«برامج التأمين الوانها في الوضع الداكن مش واضحة نهائيا يعني لون الديف رمادي و اللون الخط ابيض»* — and her sentence describes the CAUSE: `programListCardStyle` is on a `<button>` and declared neither `background` nor `color`, so it rendered with the **user agent's own grey** against the page's near-white ink. ⚠️ **AND IT IS NOT A DARK-THEME BUG, WHICH IS WHY THE THEME BLOCKS WERE THE WRONG PLACE TO LOOK** — no redefinition of `--surface-card` can reach an element that never asked for one. ⚠️ **AND HER OWN GROUPING WAS THE MEASUREMENT**: she wrote «و نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين», and `rfqCardStyle` carried the identical defect across `/opportunities`, `/opportunities/[id]` and `/rfqs`. **Two style objects, five screens, one cause — 5 sites → 3.** ⛔ The three remaining are DECLARED with **the element each is on** (a `<label>`, a `<summary>`, a `<div>` — none of which has a button's ground), and the check runs both directions, so a declaration whose style later gains a ground fails too. |
| (§2 motion — a `transition` on a MOUNTING element never fires) | 🔴 **AND IT HAD BEEN SHIPPED THAT WAY, WITH EVERY TOKEN CORRECT.** `sidePanel` declared `transition: transform var(--transition-open)` and `SidePanel` returns `null` while closed — so the element mounts at its final position, and **a transition needs two states on a LIVING element where a mounting one has only the last**. The panel appeared instantly with the duration, the easing and the token all right beside it: the `--space-6` class of defect, a declaration nothing can see doing nothing. ⟶ A keyframe, which is what animates a mounting element. ⚠️ **AND TWO KEYFRAMES, because `transform: translateX()` IS NOT DIRECTION-AWARE** — `SidePanel`'s own header claimed the browser flips the X axis in RTL and that is FALSE. What mirrors is `inset-inline-end`; positive X is rightward in both. So in Arabic the panel docks LEFT and one `translateX(100%)` would slide it in from the wrong edge. `e2e/panel-motion.spec.ts` asserts the keyframe NAME per direction, that it does not loop, and that reduced motion stops it — and a plant proves the shipped transition animated nothing. |
| (§3 CLOSED — 13 fixed · 1 reported · 0 open) | 🔴 **THE LAST WAS TWENTY SLA PROCESS NAMES, AND WHY THEY ARE WRITTEN RATHER THAN SLICED IS THE JUDGEMENT WORTH KEEPING.** Decision 180/1 says to USE a shipped sentence first, and the search was made: Arabic for several of these processes DOES exist — scattered through **permission descriptions** and individual screens' copy. ⛔ But composing a label out of fragments of those is decision 125's own prohibition, and **a permission description is a sentence about who may act, not a name for the act.** ⟶ One coherent set in `lib/sla/sla-process-names.ts`, registered in the engineer register §١٥. ⚠️ **And the vocabulary was CHECKED before writing**: thirteen of the fourteen nouns used already ship elsewhere in the product, so a reader meets the same word here as on the screen that owns each subject — a second vocabulary for the same twenty things being the defect this would otherwise create. |
| (§3 finding 14 — why a spacing assertion is STRUCTURAL) | ⚠️ **A TEST MUST NOT PIN A TOKEN'S CURRENT VALUE.** «عمود الحالة الازرار الي فيه ملزقة في بعض» — the three invoice controls were siblings, two spacing themselves with their own `marginTop`. A Playwright assertion on the computed gap would have measured `--space-3` and gone red the day that token is retuned, which is the opposite of what a design system is for. ⟶ The assertion is that **ONE element owns the spacing**, which is the property that was actually wrong and the one that stays true across a retune. ⚠️ And a `gap` rather than margins, because a gap applies BETWEEN children only — at most two of the three controls are ever on screen, so no single per-child margin can be tuned against the others. |
| `npm run check:bilingual-names` (its declared list shrank) | 🔴 **IT CHECKS THE STALE DIRECTION, AND THAT IS WHAT FORCED A DELETION INTO THE COMMIT THAT EARNED IT.** `/commission` was declared as rendering a line with no Arabic on its wire, with the reason «the commission wire sends no `insuranceLineAr`» — and this gate's own comment predicted the day: «the day a payload gains `insuranceLineAr`, its row comes off this list and the call goes in». §3 finding 10 was that day: `CommissionAgreement.insuranceLineId` is a real FOREIGN KEY the repository simply did not select, so the debt was ONE `include` wide rather than a payload redesign. ⚠️ The gate then REFUSED the branch — «the declaration is STALE, remove it rather than leaving an exemption nothing uses» — which is the half that keeps the list trustworthy. |
| (§3 finding 9 — why two of the three audit-trail id fields STAY typed) | ⚠️ **MEASURED, AND THE EXISTING ARGUMENT WAS RIGHT.** Of the two roles that can read `/audit-trail`, **neither holds `policy.read`, `claim.read` or `claim.all-owners.read`** — so a Policy or Claim picker would be a control whose every search 403s (decision 170's empty-beneath-its-own-gate defect), and ⛔ granting a code to make a field work is forbidden (131). `picker-search.config.ts` already said «the audit trail's three are each a different kind of gap that must not be closed». ⟶ The entity TYPE is the one that moved, as a **`datalist` and not a `<select>`**: `AuditLogEntry.entityType` is a bare `String` with no enum, so a closed list would make the field NARROWER than the data it searches. |
| `npm run check:load-error-way-forward` (its population moved) | **🔴 A GATE THAT BANS A SENTENCE SHAPE MUST READ EVERY KEY OF THAT SHAPE, NOT EVERY KEY NAMED FOR IT.** §3 finding 7: `commonListsMissing` — the sentence **thirteen** screens show when some of their lists do not arrive — named what failed and never what to do, which is the exact class this gate refuses. ⚠️ **It sat outside the population**, because that was keys whose NAME ends in a load-error word and this one is named for what it IS. The owner met it on `/retention-disposal` and asked «بتطلع هاي الرسالة شو قصدك فيها؟». ⟶ **122 → 123 keys.** |
| `npm run db:divergence` (named here for the reason to RUN it) | **AN INDEX A MIGRATION CREATES AND `schema.prisma` DOES NOT DECLARE IS AN INDEX THE NEXT MIGRATION DROPS** — this repository's recorded `_idx` trap, and §3 finding 5 walked into it again. Migration `20270106100000` added `CommunicationLog.opportunityId` with `CREATE INDEX`, and this gate printed `DROP INDEX "CommunicationLog_opportunityId_idx"` as **what the next `prisma migrate dev` would generate** — so the index would have been committed away by the following schema change, silently, with every test green. ⟶ Declared in the model; **27 statements, 27 expected and named**. ⚠️ Run it after ANY migration that creates an object by hand, not only after a column rename. |
| `npx playwright test e2e/every-route-both-themes.spec.ts` | **THE FOUR EYE-GATES, AT BUDGET ZERO — OWNER DECISION 199, MESSAGE 72 ITEM 17** (a Playwright spec rather than an `npm run check:*`, because the only place these are answerable is a rendered page). It walks every route under `app/(app)` **off the filesystem** — never a typed list — and measures four things at **1400x900 in BOTH themes**: **(1)** no create form rendering above the data it sits on (195/2), **(2)** no page taller than a screen and a half, **(3)** no visible input or select under **120px** and none overlapping by more than 4px, **(4)** no two columns of one table with the same heading. 🔴 **IT EXISTS BECAUSE EVERY OTHER GATE READS SOURCE.** `check:form-first-viewport` reads a create form's position BY LINE and `template-adoption.py` reads a page's SOURCE for four template names — so two reports of 76/76 and 17/17 were both true of what they measured while the screens were still wrong, which is the finding message 72 opens with. ⚠️ **ITS BOUNDARY IS STATED**: the fixtures are EMPTY by design, so the scroll gate is conservative in the honest direction (a page already over 1.5 viewports with no rows is certainly over with rows) and it cannot see a page that only becomes long once data arrives — which is why `check:form-first-viewport` stays and is not replaced by it. ⛔ **AND IT DOES NOT LOOK AT THE PICTURE**: a screen can pass all four and still be wrong; the coordinator reads the screenshots, which is decision 199. ⚠️ Two of its own defects were closed STRUCTURALLY rather than by naming a route — a **visually-hidden** control is not a crushed one (`/settings/customer-import` clips its `<input type="file">` on purpose, because the native control shows the browser's English words and no stylesheet can reach them), and a **wizard** is not a list with a form on top of it (a screen drawing a step chain is walking a reader through an act). **On its first runs it found: a layout primitive rendering 74px controls with a 49x41px overlap on two screens, two unconverted hand-drawn filter rows at 117px and 119px, and `/payment-channels` heading its action column with the status word.** ⛔ `DECLARED` is empty and a stale declaration fails too, so a screen leaves by being FIXED. 🔴 **AND THEY LIVE ON THE PAINT SWEEP'S OWN WALK RATHER THAN IN A FILE OF THEIR OWN**, which CI decided: they had one, it COPIED this harness, and `fullyParallel: true` then raced the two files — 222 route renders became 444 on two vCPUs and BOTH sweeps failed their non-vacuity floor on a branch whose only change was one line of markdown. That is the argument this spec's own header already makes about its two THEME tests («running them together buys nothing and doubles the load the sweep itself creates»), one level out. ⟶ One walk, five measurements; ⛔ not a wider timeout, which treats a number as the problem when the cause is a sweep competing with a copy of itself. |
| `npm run check:section-5-worklist` | **§5's OWN LIST OF SCREENS, AND EVERY ROW NAMES A REAL ROUTE — OWNER DECISION 195 RULING 1** (exits non-zero; part of `npm run check:screen-pass`). **76 rows**: message 70's whole table plus every screen the owner's walk names. 🔴 **IT EXISTS BECAUSE §5 WAS FIRST WORKED FROM THE WRONG LIST.** `check:form-first-viewport` answers ONE question — does this page open on a create form — and four routes were declared there, so that looked like the worklist. The owner corrected it: *«the form-first gate's list is not §5's list … about seventy routes, most of which that gate cannot see (long stacked pages, dashboards without charts, lists without a pipeline, filters off the grid, paging below the table)»*. ⟶ **The difference is 73 rows.** ⚠️ The list is DECLARED from the message and the measured columns are IMPORTED from `template-adoption.py` rather than re-derived — and `--check` refuses a row naming a route that does not exist, **which caught thirteen names transcribed wrongly in its own first version** (`/renewals` is `/renewal-cases`, `/users` is `/settings/users`, `/dashboards/policies` is `/dashboards/policy`, and ten more). ⛔ **It is a worklist and not a gate on the work**: an unconverted screen is the job, not a defect, and a check that refused it would refuse the branch doing it. What makes the work finishable is that the list is complete and fixed. The generated table lives in `docs/module-1-closure.md` §٥ and is re-made with `--markdown`, never edited by hand. ⚠️ **AND A SCREEN WHOSE TEMPLATE IS DRAWN BY THE COMPONENT IT MOUNTS IS A DECLARED DELEGATION** — `DELEGATED`, checked in BOTH directions: the named file must exist and must really render one of the four, so a stale declaration fails by route and by file rather than quietly counting a screen as converted. It exists because `template-adoption.py` measures the PAGE file and its child walk is narrow BY CONSTRUCTION — `/customers/kyc-queue`s page holds the permission read, the load, the filter state and two template slots, while the 260 lines of per-row logic that decide the layout live in `KycQueue`, which renders `ListPage` itself. ⛔ Widening that walk is refused: it is shared with `generate-screen-permission-sets.mjs`, whose own widening was built and REVERTED for changing what one click grants. |
| `npm run measure:template-adoption` | **WHICH SCREEN WEARS WHICH TEMPLATE** (a report, not a gate). Per route: the template it imports, whether it wears `Pipeline`, whether a create form precedes its first table, the file's LINE COUNT as a proxy for «ولا صفحة أطول من شاشة ونصف» (195/2), and renders that look like a stored value reaching the screen. **Measured at the start of §5: 111 routes, 3 on a template, 5 wearing `Pipeline`, 39 longer than 400 lines, 20 with a raw-looking render.** ⟶ **13 of the 76 declared rows are on their template now** — `/information-assets`, `/vendors` and `/knowledge-base` on `ListPage`, `/bcp-dr-plans` on `SettingsPage`, `/claims-analytics`, `/portfolio-analysis`, `/kpi-dashboard`, `/insurer-performance`, `/employee-performance`, `/sales-performance`, `/sla-dashboard`, `/dashboards/compliance` and `/dashboards/policy` on `DashboardPage`. ⚠️ **The private-`Stat` class is closed at six screens** — `grep -rc 'function Stat('` over `apps/web/app` now returns nothing. ⚠️ **And `--markdown` takes an output PATH now**: every one of the 76 notes is the owner's own Arabic, and `print` raised `UnicodeEncodeError` on row three of a cp1252 console — so the table it exists to regenerate could not be regenerated. It is written as UTF-8 bytes through a temp file, because `write_text` truncates before it encodes. ⚠️ The longest three are `/retention-disposal` **1807**, `/settings/roles` **1213** and `/audit-trail` **730** — exactly the three her walk says «بدي اضل انززززززززل لتحت» about, so the line count is a proxy that happens to agree with the reader. ⛔ No column here is a pass or a fail: a detail page has no pipeline, a settings pane has no table, and a short screen can still be wrong. It removes the guessing about WHICH screens to read. |
| `npm run check:form-first-viewport` | **NO SCREEN OPENS ON ITS CREATE FORM — OWNER DECISION 195 RULING 2** (exits non-zero; part of `npm run check:screen-pass`, so it runs in CI). Her full walk of 10 December names the defect and the remedy together: *«الشاشات بتستنى انا اعمل اشي عشان تتعبى»* — the screens sit there waiting for me to do something before they fill up — and *«الاضافة و كلشي عملية انشاء مش تكون مفتوحة بداية الصفحة … يكون زي زر بأول الصفحة ع الطرف لما نضغطه تظهرلي شاشة الانشاء»*. It is a GATE rather than a sweep because a screen fixed by hand today is a screen the next batch re-breaks. ⛔ **Both matchers are COPIED from `four-states.py` rather than re-invented**, because that file's header records two bugs paid for in earning them — a FILTER form is not a create form, and correcting for that once hid two real violations. **It closes the other inherited false positive**: offsets are measured inside the DEFAULT EXPORT's body, so a rendering helper above it cannot shift them (`/audit-trail`'s table reads at line 93 and its form at 300, *«which reads as "form below table" and is not»*). ⛔ **A form in a `SidePanel` is the FIX, not a violation** — a gate counting it would refuse exactly the screens that had been corrected and push the next engineer to delete the form rather than move it; the panel test is positional and ⚠️ declared to UNDER-report rather than pretend to be a JSX parser, which is this repo's recorded defect class. **🔴 ITS VALIDATION IS THAT IT INDEPENDENTLY REPRODUCED HER LIST: 7 of 111 pages on the branch that introduced it, and every one is a screen her walk names** — `/bcp-dr-plans`, `/employees`, `/employees/[id]`, `/information-assets`, `/knowledge-base`, `/settings/roles`, `/vendors` — most of them as the worst thing she saw. **SIX of the seven have since been fixed and the figure is 1** — `/information-assets`, `/vendors`, `/knowledge-base`, `/bcp-dr-plans`, `/settings/roles` and `/employees` each left the list by moving their create form into a `SidePanel` behind a button that names its object, in the commit that lowered the budget. ⚠️ **The one still declared is `/employees/[id]`.** Each is declared with her own sentence about it, so the list is a worklist rather than an excuse. ⛔ **Nothing may be added to it** and a STALE entry fails too, so the figure falls in the commit that earns it; a screen leaves by being FIXED, never re-declared. `--self-test` plants **11** conditions including both ratchet directions, the helper-offset case and the panelled-form case. 🔴 **AND ITS OWN HELPER BLIND SPOT WAS CLOSED ONE LEVEL IN, message 72 item 14.** Its header already records that a helper defined ABOVE `export default` shifts every offset, and closes that by measuring inside the export's body — and a helper defined INSIDE the component does exactly the same thing. `/settings/org-units` writes its create form in `renderCreateForm(kind)` and CALLS it inside the `SidePanel`, so a form a reader only ever meets in the panel read as «above the table» and the gate refused a screen that already obeys 195/2. ⟶ A create form inside a nested named helper now resolves to that helper's FIRST CALL SITE, which is where the reader meets it; ⛔ an UNCALLED helper keeps its declaration line rather than this function guessing. ⚠️ It surfaced only when that screen's rows became a `<Table>`: with no table in the file the comparison never ran, so the false reading sat dormant. ⚠️ **AND THE GATE DIED PRINTING THE FINDING FIRST** — `UnicodeEncodeError` on this cp1252 console, the recorded fault in a gate's own output; fixed at the print site, ⛔ never by re-encoding stdout. ⚠️ **AND ITS POPULATION HAS TWO MEASURED BLIND SPOTS, BOTH STATED RATHER THAN IMPLIED.** (1) A form whose `onSubmit` only calls `preventDefault()` is outside it — `/privacy-notices` opened on a three-control publish form and sat outside the gate written to find exactly that. (2) A form behind a permission guard WITH a wrapper between the guard and the `Form` is also outside it — measured 2026-12-11 on `/communications`, whose six-control log `Card` sat above the register inside `{canSend ? … }` and was never reported. ⛔ Neither is a reason to widen the matcher speculatively: both screens were found by CONVERTING them, and the gate is declared to UNDER-report rather than pretend to be a JSX parser, which is this repo's recorded defect class. |
| `npm run check:browser-refusal` — and what it cost elsewhere | ⚠️ **A NOTE RATHER THAN A GATE, kept because the cost is the lesson.** Converting every bare `<form>` to the `Form` primitive moved three things that no reader would predict: **(1)** `check:form-first-viewport` went blind, because its matcher named the TAG; **(2)** `check:absence` rose 41 → 44, because a converted form invites a «the browser's English is nowhere» assertion and the page-wide shape is banned; **(3)** `check:four-states` found an empty state `/insurers/new` never had, because a `PickList`'s `commonNoMatches` had been standing in for one; **(4)** the module B census gained three field IDENTITIES, because a control inside a `Field` is identified by its LABEL KEY where a bare `<input name=…>` is identified by its name. ⛔ None of the three is a reason not to convert — they are the shape of a primitive being adopted, and each was found by a gate rather than by a reader. |
| `npm run check:module-closures` | **THE THREE CLOSURE WORKLISTS — MODULES 1, 2 AND B — GENERATED, WITH EVERY PROOF RESOLVED** (exits non-zero; part of `npm run check:screen-pass`). 🔴 **`docs/module-1-closure.md` ALREADY EXISTED AND IS A PAPER**: its state column is prose («✅ مبنيّ», «⛔ مُبلَّغٌ ولا يُبنى»), its proofs are NAMES, and nothing checked that any of them still existed — which is message 74 row 9d's shape exactly. ⟶ These three are built from a table in the script, and every row's proof is **resolved**: a `path` must exist on disk, a `script` must be a key of root `package.json`, and a `moved` line must name the module paper that now owns it AND that paper must really carry its «قرارات مسجَّلة لهذا المديول» copy. ⛔ **A row whose proof does not resolve is NOT written as «built»** — it fails by name, with what was looked for and where; **six paths written from memory were refused on the first run**. ⚠️ And «built» includes a line that MOVED, which is not a dodge: the move is the end and the register copy is what makes it real. ⛔ What is not an end is a line merely REPORTED. Measured: **23 + 11 + 7 lines, all built**; `--self-test` **9/9**. |
| `npm run check:messages-70-74` | **MESSAGES 70–74, RE-READ AGAINST THE TREE** (exits non-zero; part of `npm run check:screen-pass`). Message 75 row 7e asks for those five messages to be re-read «line by line», with the count read and the count found unproven STATED — and a person reporting «all fine» has produced exactly the kind of claim this repository keeps catching. ⟶ It reads every row of those messages from `CLAUDE.md` and `docs/whats-new-history.md` and resolves every artefact they NAME inside backticks: **41 rows · 98 file names · 46 gate names · 0 unproven**. 🔴 **Its first run found one**: a history row names `check:opacity-as-muting` where the gate has always been `check:opacity-muting` — ⛔ declared with the correction rather than by editing a row that belongs to its own commit. ⚠️ **Its boundary is in its own header**: it can see a dead path, a gate that no longer exists and a deleted screen; ⛔ it CANNOT see a sentence that is wrong about behaviour, and claiming otherwise would be the failure it exists to measure. ⚠️ A path is tried under each workspace prefix, because 14 of 21 «missing» names on the first run were real files written without one. `--self-test` **8/8**. |
| `npm run check:message-75` | **MESSAGE 75's PLAN HAS NO OPEN ROW, AND IT READS STATE COUNTS RATHER THAN FILES** (exits non-zero). 🔴 **IT IS NOT `check:message-74` WITH A NEW NUMBER.** That gate holds the TABLE — no row left behind, no `done` row without a picture — and it held all of it while message 74 closed **row 9d with fifty-seven of its sentences unbuilt**, because row 9d's deliverable was *a document listing them* and the document existed. ⟶ So this one asks «does `walk-acceptance.py` report zero rows in progress?», which cannot be answered by writing a better document. ⛔ **AND THE STATES ARE TWO**: `done` with a commit, a capture and a proof, or `owner` with a question in her own file — `in progress`, `partly`, `reported`, `measured`, `documented`, `n/a` and `blocked` each fail BY NAME with their own sentence, rather than falling through as an unknown word. ⚠️ **ROW 5's POPULATION IS PINNED** at the forty-two walk sentences that were «in progress» when the message opened: read live, the list would EMPTY as the work landed, and a gate whose population shrinks as you close rows passes when you close none of them. ⚠️ **AND A ROW WHOSE PROOF IS NOT A PICTURE IS DECLARED BY NUMBER** — a merge's run ids, a gate's own output, a count per office on the owner's database, or `globals.css`'s reduced-motion block (⛔ a still picture cannot show motion, nor its absence). Checked in BOTH directions: a declared row that NAMES a capture fails too. |
| `npm run check:message-77` | **MESSAGE 77's PLAN HAS TWO STATES AND «done» IS NOT ONE OF THEM** (exits non-zero). 🔴 **IT IS NOT `check:message-75` WITH A NEW NUMBER.** That gate refused `in progress` and demanded a capture per row, and it held all of that while message 75 reported «65 of 65» over a claims officer who cannot notify a claim, an insurer form whose save drops the page and a home button linking to the page it is on — **every one with a capture, and every capture drawn on a `page.route` fixture**. ⟶ **Decision 206**: a row's two ends are `open` and `ready for the walk`, and the word «done» belongs to the coordinator after the act has been done in the owner's browser — an event outside this repository and therefore outside its table. ⛔ `done`, `complete`, `finished`, `built`, `fixed`, `✅`, `shipped`, `ready`, `in progress`, `owner`, `blocked` and `n/a` each fail **BY NAME** with their own sentence, because a reader who meets «unknown state: done» learns they mistyped and one who meets the sentence learns what changed. ⚠️ **A `ready` ROW CARRIES THREE THINGS**: a commit, an act e2e that EXISTS under `apps/web/e2e/live/`, and the clicks that reproduce it — and it is checked in BOTH directions, so an `open` row that names a spec fails too (which it caught on row 9, correctly: the cell means «this row is reproducible» and three quarters of that row is not). ⚠️ **AND EVERY WALK FINDING ID IS RESOLVED**, read out of `docs/walk-all-roles-2026-12-22.md`'s own bullet openings rather than taken on trust — message 76's lesson, where six paths written from memory were refused. |
| `npm run check:live-e2e` | **A LIVE ACT e2e DRIVES THE REAL API, AND NOTHING IN `apps/web/e2e/live/` MAY ANSWER A REQUEST FOR IT** (exits non-zero). Decision 206 clause 3. `page.route`, `context.route`, `route.fulfill`, any import from `e2e/fixtures/` and any import of `e2e/support/shot` each fail with their own sentence. ⚠️ **AND THE REVERSE DIRECTION IS THE ONE THAT WOULD ROT**: a spec OUTSIDE that directory importing `e2e/support/live` is refused too, because it would run in the ordinary Playwright suite where there is no api and no seeded database — failing for everybody, or being given a `test.skip` and silently never running again. ⛔ **An empty `e2e/live/` fails as well**: a gate reporting zero over zero files is `check:section-5-worklist`'s own defect, true and meaning nothing. ⛔ Comments are stripped first — `e2e/support/live.ts`'s own header necessarily contains the words «page.route» while explaining why they must not appear. Self-test 9/9. **🔴 AND ITS SIBLING `check:live-e2e-database` HOLDS THE ONE THING IT CANNOT SEE: WHICH DATABASE THE API ON 4000 IS TALKING TO.** A live run started the wrong way signs in, finds the demo accounts (they exist in both databases), passes every assertion — and writes walk records into the owner's dev database. ⟶ `scripts/live-e2e.sh` reads the database NAME out of the URL and refuses anything but `ibms_walk`, and refuses when this shell and the env FILE disagree; this gate asserts the runner keeps doing it. ⛔ It reads a NAME and never a credential, and never opens a connection. |
| `WALK_ENV=<path> bash scripts/live-e2e.sh` | **THE LIVE ACT e2e RUN** — Playwright against a RUNNING api and web, on a database built from nothing and seeded and topped up. ⛔ It REFUSES an env file whose `DATABASE_URL` points at the dev database (`…/ibms`): these specs create and delete records, and the owner's development database is not a test fixture. It then pings both servers and refuses with the URL if either is down. 🔴 **AND IT RELEASES EVERY DEMO ACCOUNT'S SECOND FACTOR FIRST, WHICH IS A STEP OF THE RUN RATHER THAN A NOTE IN A README**: `seed:demo` leaves each actor with `mfaEnabled = false` and no credential, the harness pairs an authenticator and keeps the secret for that run, and on the NEXT run the account is already enrolled with a secret encrypted at rest that no test can recover — so login answers `mfaRequired` and every spec fails at sign-in, which reads as a product defect. ⚠️ **And the harness presents the code for the next time-step it has not spent**, because walk finding A0's replay guard correctly refuses a code whose step has already been accepted — it waits only when it has run out of the api's ±1 window. ⛔ Passwords are untouched by any of it. **MODULE 5, 2026-12-24 — TWO REPAIRS, BOTH FOUND BY RUNNING IT ON LINUX FOR THE FIRST TIME.** (1) `stop_tree` killed the `npx` wrapper and left `node dist/src/main.js` and `next-server` alive, re-parented to pid 1, so a failed run made the next refuse to start; it collects every descendant with `pgrep -P` BEFORE it kills anything now. (2) A second run on a database that was not rebuilt stopped at the provider operator's second factor, which the release step did not reach (it matched the `demo.` prefix only); the runner releases it through `release-operator-login.vitest.config.ts` on `$WALK_ENV`, ⛔ never `npm run operator:release`, which reads `../../.env`. And `check:sla-numbers-in-code` gained a third declared shape, a ROW WRITER — the file that writes a new office's `rfq_quote_response` baseline row is neither a deadline reader nor a display reader. What the coordinator walks for module 5 is `docs/module-05-walk.md`. |
| `npm run check:browser-refusal` | **NO FORM REFUSES IN THE BROWSER'S OWN LANGUAGE — HER WALK, SENTENCE 37** (exits non-zero; part of `npm run check:screen-pass`). *«و لسا بتطلع رسالة please fill out this field»*. 🔴 **THE MECHANISM IS THE WHOLE GATE:** a `<form>` with a `required` control and **no `noValidate`** never reaches its own `onSubmit` — the browser raises its bubble first, in ITS language. `components/ui/Form.tsx` is the one answer: `noValidate`, then `checkValidity()` (which still WORKS under `noValidate`; the attribute suppresses the UI and the blocking, not the validity state), then her sentence under the field. ⛔ **`noValidate` ALONE IS NOT THE FIX and a gate asking only for it would make things worse** — added to a raw form it removes the message AND the blocking, so an empty required field submits. **BUDGET 0, and it was 75 for one commit.** 🔴 **33 OF THOSE 75 WERE `<form>` INSIDE A COMMENT** — `/dashboards/claims` explains «AND THE `<form>` BECOMES `Form`» in its own docblock and `/audit-trail` describes the bare form it used to be; a comment has no `</form>` to stop at, so the scan ran on and found a `required` further down. ⟶ It strips comments (keeping every newline, because it reports a line number) — **the tenth instance of that class here**, and ⛔ the fix is the READER, never the comment: a screen whose docblock explains its own conversion is a screen doing the right thing. ⚠️ **AND IT COUNTS PER FORM ELEMENT, not per file** — a screen can hold a filter bar with no required field and a create form with three. ⛔ **The budget may not rise**: zero is the only honest ceiling, so the next form that refuses in English is a defect on the day it lands rather than a number to argue down. `--self-test` plants **12** conditions including all three comment forms and both ratchet directions. |
| `npm run check:dashboards-are-charts` | **A DASHBOARD DRAWS — OWNER DECISION 204 RULING 3** (exits non-zero; part of `npm run check:screen-pass`). **The population is the FILESYSTEM** — every `app/(app)/dashboards/*` plus four named analysis screens — so an eleventh dashboard is covered the day it lands, never a declared list that can quietly shrink. **MINIMUM 3 distinct charts** per route. ⛔ **A `KpiTile` is a figure in a box, not a drawing.** 🔴 **ITS OWN FIRST RUN EXPOSED A BLIND SPOT:** `/dashboards/compliance` factors seven breakdowns into one local component, which an opening count read as ONE chart — so a chart drawn through the screen's own component counts **per CALL SITE** (subtracting the definition's own opening), or the best-factored screen is refused and seven copy-pasted blocks rewarded. ⚠️ `/financial-report` is DECLARED tables-only with her ruling beside it. Measured: **11 routes · 10 drawing · 1 declared**. `--self-test` **12/12**. |
| `npm run check:screen-purpose` | **EVERY SCREEN SAYS WHAT IT IS FOR** — her walk says it on THREE screens (3, 87, 88), which is what makes it a rule rather than three fixes (exits non-zero; part of `npm run check:screen-pass`). **111 routes · 81 say · 17 record files EXEMPT STRUCTURALLY** (a record page's subject is its own name, so an intro paragraph would say the name twice) **· 13 declared**. 🔴 **AND ITS FIRST RUN ALMOST MADE ME OVERTURN A RULING:** it named `/invoices`, where **decision 169 ruling 2 says the intro-paragraph cell is REMOVED, not filled** — so that route and `/provider-offices` are declared **with her ruling as the reason**, which is the difference between an exemption and an excuse. |
| `npm run check:inline-styles` | **INLINE STYLING MAY ONLY FALL** (exits non-zero; a CI step in the `frontend` job, and part of `npm run check:screen-pass`). **TWO BUDGETS, NOT ONE, and the split earned itself in the commit that added it**: `SCREEN_BUDGET` counts improvisation — everything outside `components/ui/` — and `UI_BUDGET` counts the primitive set, where a style is SUPPOSED to live. A single total would let the migration itself look like a regression, because moving a screen's styling into a primitive moves the site rather than removing it; it is the same argument `typed-identifier-inputs.py` already records, that one total lets a class be traded for another behind a green gate. **MEASURED AT THE START OF THE DESIGN BATCH: 1,511 sites across 169 files, against 18 unused primitives and 140 unused tokens** — which is the whole diagnosis in one line. **IT FIRED ON ITS OWN AUTHOR**: `AuthFrame` and `IconField` were first written into `components/auth/`, where the gate counted their 14 sites as a screen REGRESSION — correctly, by its own rule — and what it refused was leaving a shared frame in the bucket that measures improvisation. **MEASURED AT THE END OF THE DESIGN BATCH: 1,132 — down from 1,455, with every one of the 111 screens off `pageStyle` and 101 of them composing from `components/ui`.** **CORRECTED 2026-10-29: 106 authenticated screens, 104 composing.** The 111 counted every `page.tsx` under `apps/web/app`, which includes the five `(auth)` screens that render before sign-in; the two authenticated screens that compose from nothing are the home launcher (a grid of destination cards) and `/settings/security` (the one screen that must stay reachable before MFA enrolment), and both are correct as they are. **CORRECTED 2026-10-29: 1,100.** The screenshot batch took it further — `/customers/[id]` and its two correction components (the record shape, which had kept its own markup and which `design-pass-sections.py` had REFUSED with *nothing changed*) and then `/screening-health`, which carried a local `card` style with its own `1px solid` border and a `6px` radius off the scale. **Both moves were produced BY the ratchet rather than reported to it**: it refuses a budget left ABOVE the real figure, because a ceiling that absorbs the next regression silently is worse than no gate. 1,132 -> 1,115 -> 1,100 -> **1,083**, the last fall being the sixteen redundant table scrollers — one site per wrapper, which is what made it reconcile — and the ratchet refused the stale budget first, as it is built to. **`SCREEN_BUDGET` MAY ONLY FALL. `UI_BUDGET` RISES ONLY FOR A GENUINE NEW PRIMITIVE**, in the commit that adds it, with the reason written beside the number — never to absorb a screen's own styling **Measured 2026-12-12 (message 71): SCREEN 750, UI 129, both exactly at budget.** The last screen site to go was `ClientDecisionSection`'s pane intro, which stated `{ opacity: 0.7, margin: … }` inline and reads the shared `sectionIntroStyle` now. ⚠️ And CI is where that fall was DEMANDED, because the 54-gate sweep had been run before the change and pushed after it — a sweep belongs immediately before the push, or it is stale for exactly the files just edited. **🔴 AND IT STRIPS COMMENTS BEFORE IT SCANS, SINCE 2026-12-22 — THE ELEVENTH INSTANCE OF THAT CLASS HERE.** It refused walk pattern ن٣'s own work by counting `style={{` inside an `EntitySearch` docblock that explains why that style is a NAMED CONSTANT rather than a literal — the pattern quoted in the sentence saying not to write it. ⛔ Fix the reader, never the comment. ⚠️ **And both ratchets FELL to the truth in the same commit: SCREEN 597 → 593, UI 122 → 121** — four and one of the sites this gate had been counting for months were docblocks QUOTING a style object rather than writing one. **⚠️ AND A SISTER FINDING ON THE SAME DAY, worth keeping beside it: `every-route-both-themes`'s paint gate was sampling a button's background WHILE ITS HOVER TRANSITION RAN**, reporting two different non-token colours on two runs, both lying between `--surface-card` and `--surface-hover`. ⛔ Not absorbed by widening the token set — the pointer is moved off and the page settles first. A measurement taken mid-transition is not a measurement. |

> **2026-10-29 — TWO GATES WERE WIDENED TO SEE THE PRIMITIVES, and the reason is worth more than the change.** `typed-identifier-inputs.py` matched `<input` on the line carrying `value={…Id}`; a screen converted onto `Field` + `TextInput` no longer contains `<input`, so a field STILL asking a person to type a record id by hand went invisible and the budget fell 12 → 11, reporting the blindness as progress. `four-states.py` had the same exposure on `<table` for its rule 1. Both now match the primitive AS WELL AS the raw element. **A FALLING RATCHET IS NOT AUTOMATICALLY PROGRESS**: any gate keying on `<input`, `<select>`, `<table` or `<p role="alert">` has this exposure while the design pass converts more screens, and the failure is silent because it is indistinguishable from the work being done.
>
> **2026-11-06 (module 0-c batch 6) — `RENDERED_IDENTIFIER_BUDGET` FELL 12 → 11, and the note above
> is why the fall is recorded with its cause rather than merely lowered.** The cause is a real
> removal rather than a blinded matcher: rows 16, 69 and 71 routed three screens' money through
> `formatMoney`, and one of the values that had been printed raw was identifier-shaped. **Lowered in
> BOTH places — `scripts/measurements/rendered-identifiers.py` and
> `apps/web/test/screen-copy.test.ts`, which carry the figure independently** — so a later reader
> comparing them does not find two answers. The web unit test is what caught it, in its own words:
> *"The budget is stale — only 11 identifiers remain … A budget that stays above the real count stops
> being a ratchet."*
>
> **2026-11-29 (message 59, OWNER DECISION 170) — `TYPED_IDENTIFIER_BUDGET` FELL 12 → 11, and this
> one is the REAL version of the fall the 2026-10-29 note warns about.** The note above records a 12
> → 11 that was a BLINDED MATCHER reporting itself as progress. This fall is a field genuinely
> leaving the class: `/complaints`' «معرّف المطالبة محل النزاع» — the claim a complaint disputes — is
> `EntitySearch kind="claim"` now, served by a NEW `GET /claims/search`. **The two are told apart by
> the same evidence either way**: the companion report
> `scripts/measurements/typed-identifier-sources.py` no longer lists the screen AND its `claimId` row
> was deleted from `NEEDS_A_ROUTE` in the same commit, which is the staleness direction that a
> blinded matcher cannot satisfy — a matcher that stopped SEEING the field would leave that row
> standing and describing a finding that still occurs. ⚠️ **And that row's measurement was right and
> had only got stronger**: it said `claimNumber` was null on 78 of 82 claims, and re-measuring on dev
> before the route was built found **0 of 22 carrying one**. So the route could not be built on the
> number alone and is not — it matches the claim number AND the customer's legal name, and displays
> the LOSS DATE beside them, which is the third field that old note predicted would be needed. **The
> one thing it got wrong was treating "hard" as "not yet".**
>
> **2026-11-29 (message 60 §2, OWNER DECISION 170) — `TYPED_IDENTIFIER_BUDGET` FELL 11 → 10, AND
> THAT IS THE LAST TYPED ENTITY IDENTIFIER IN THE PRODUCT.** `/data-sharing-approvals`' «معرّف
> المورّد» — the vendor a data share is requested WITH — is `EntitySearch kind="vendor"` now, served
> by a NEW `GET /vendors/search`. It passes the same two-sided test the claim row did: the companion
> report no longer lists the screen AND the `vendorId` row was retired from `SOURCE_NOTES` in the
> same commit, which a blinded matcher cannot satisfy. ⚠️ **And that row's measurement was right on
> every count, INCLUDING the remedy** — it said *"a vendor has a name, so this is the most ordinary
> of the six"*, and the route does match the name and nothing else. **What it could not say is that
> the hard part was the GATE**: measured on the seeded grid, FOUR of the five roles that may request
> a data share — CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER,
> SALES_RELATIONSHIP_OFFICER — do NOT hold `vendor.read`, so "the most ordinary of the six" was also
> the one where the register's own read code would have handed the picker to a reader and then
> refused it. Decision 170 ruling 1 settles that; the admitted set is **5 → 9**, pinned BY NAME in
> `route-role-reach.spec.ts` in the seeded grid and in a real new office. **The remaining ten are
> all OPTIONAL FILTERS**, and `REQUIRED_TYPED_IDENTIFIER_BUDGET` stays a flat 0.

> **2026-12-12 (message 71 item 7, OWNER DECISION 197) — IT FELL 10 → 9, AND THE ONE THAT WENT
> IS NOT THE ONE YOU WOULD GUESS.** That message put choosers on `/audit-trail` as well — a
> document, a claim and a customer picker, each following the chosen entity type — and the
> figure did NOT move for them. Measured at `ee05bbff`: audit-trail 3, consent 2,
> operational-pi-risk 1, retention-disposal 4. The one that went is `/operational-pi-risk`'s PI
> policy box, now a `PickList` over the list that page already loads — `GET /pi-policy` exists
> on `pi-policy.manage`, that tab's own code, so it needed no route and no grant.
>
> ⚠️ **AND THE AUDIT TRAIL'S THREE BOXES ARE KEPT ON PURPOSE**, which is a data fact rather
> than a permission one. The chooser FILLS the id field instead of replacing it, and that is
> what keeps an arriving `?entityType=&entityId=` link working: a prefilled uuid is already
> correct and has no name to display, and `EntitySearch` can only show a name it fetched
> itself. And **fifteen of the eighteen workflow entity types carry no human-readable column
> at all** — an `Endorsement`, a `DisposalBatch`, an `RFQInsurer`, a `NeedsAssessment` have no
> name, no number and no title — so a chooser over them would search nothing. A box a chooser
> fills is not the defect decision 41 banned; a box with nothing behind it is.

| `python scripts/measurements/design-pass-convert.py <screen>…` | **THE MECHANICAL HALF OF A SCREEN'S DESIGN PASS, APPLIED WITH REFUSAL RATHER THAN TOLERANCE** (exits non-zero; NOT a CI gate — it is a tool you run deliberately). It converts the shape 99 of 106 screens share: `<main style={pageStyle}>`, an `<h1>` over a `<p style={{ opacity: 0.75 }}>`, a hand-rolled `<table>` with its own borders and minimum width, `<p role="alert" style={errorStyle}>`, and a bare `<p>` for loading. **EVERY TRANSFORM IS A REAL DEFECT RATHER THAN A RENAME** — `opacity` as muting is what `globals.css` itself bans and is the cause of this product's recorded contrast regression; a hand-rolled table carries its own `minWidth`, so no two screens agreed when one starts scrolling and some had NO scroll container at all; the raw spacing values are off the owner's five-step scale. **IT IS EXACT-MATCH AND IT REFUSES**: a file where a transform it was told to apply does not match is handed back WHOLE rather than half-converted. **WHEN IT REFUSES A SCREEN, CONVERT THAT SCREEN BY HAND — do not loosen a transform to make it land.** Every one of its five recorded defects was a pattern crossing a boundary it should not have: a non-greedy DOTALL body that ate three neighbouring declarations, a quote style taken from the file's JS when JSX attributes use double quotes whatever the surrounding code does, two table shapes that could both partially fire, a cell pattern that skipped every ATTRIBUTED cell while still converting its closing tag, and a row closer that assumed the line above it. **It does NOT do the judgement half** — what a screen is for, what belongs in which group, which badge carries a meaning — and must not grow to. **DRIVE A GROUP WITH REVERT-ON-FAILURE**: convert, typecheck ONCE, revert exactly the screens `tsc` names, repeat until it is quiet. That covers the half refusal cannot — a file the converter RECOGNISES and gets wrong — and leaves it untouched for hand work rather than half-converted |
| `python scripts/measurements/design-pass-sections.py <screen>…` | **A SCREEN'S `<section>` BECOMES A `Card` WITH A TITLE, AND ITS TABLES BECOME `Table`** (exits non-zero; a tool, not a gate). The crowded screens are a different shape from the list screens its sibling handles: SIX sections on one page, each a bare `<h2>` over a table that brought its own borders and its own minimum width, so a reader met three different horizontal behaviours on one page. **BOTH CLOSING TAGS ARE FOUND BY PAIRING WITH A DEPTH COUNT, never by a blanket replace** — `</section>` and `</tr>` both nest, and a screen where one converts and another does not would get a `</Card>` closing a `<section>`; it REFUSES if the number closed does not equal the number opened. **It does not touch imports** — run `design-pass-imports.py` after it. **THE ORDER IS `convert` → `sections` → `imports`**: the first two each add their own `components/ui` block and neither is idempotent, while the third MERGES and is |
| `python scripts/measurements/design-pass-imports.py <screen>…` | **ADDS WHAT A CONVERTED SCREEN NOW NEEDS AND DROPS WHAT IT NO LONGER DOES** (exits non-zero). Separate from the converter deliberately: a tool that rewrites markup AND imports has two ways to go wrong per file and only one of them is visible, because an unused import is a lint WARNING while a missing one is a compile ERROR. What it adds is measured from the file's own markup, so a screen with no empty state does not acquire an unused `EmptyState`. **THE REMOVAL SWEEP ITERATES**, because these declarations depend on each other — removing `head` is what MAKES `cell` unread, so a single pass clears one and leaves the other. Comments are stripped before counting |
| `python scripts/measurements/design-pass-dead-consts.py` | **STYLE CONSTANTS NOTHING READS ANY MORE** (exits non-zero if it matches nothing). **Run 2026-11-07: it REFUSES — *nothing matched, the declaration shape has changed* — so it currently measures nothing and reports no dead constant.** That date is here because the claim became UNDATED by accident: the note above this table grew by ten lines in module 0-c batch 6, which pushed this row outside `undated-absence-claims.py`'s twelve-line dating window and took the repo-wide figure 167 → 168 — **a gate going red because dated text was inserted ABOVE a claim, not because anybody wrote one.** The honest repair is to answer the question the gate was asking, which is what the run above does. Once a screen's cells become components, its local `const cell: CSSProperties = {…}` has no reader — and an unread constant is a lint WARNING rather than an error, so it ships quietly and tells the next reader the screen still hand-rolls its table. **REMOVAL IS CONDITIONAL ON A MEASUREMENT, never on the name**: the identifier must appear exactly once in the file, which is its own declaration, so a constant another constant spreads into is never touched. **COMMENTS ARE STRIPPED BEFORE COUNTING** — a comment quoting the name defeated the first version, which is `check:css-properties`'s own recorded limit recurring in a second tool |
| `node scripts/playwright-specs.mjs <filter>…` | **A GUARD ON YOUR OWN TEST COMMAND** (exits non-zero). Resolves Playwright spec filters and refuses any that matches no file. `npx playwright test a.spec.ts settings` runs `a.spec.ts` and SILENTLY IGNORES `settings` — the screens are at `app/(app)/settings/…` but the specs are `roles.spec.ts`, `users.spec.ts`, `org-units.spec.ts`… Playwright does not warn, the run passes, and the coverage claim is false. That happened in three reported runs before CI caught the one real regression hiding behind it (IMPROVEMENTS § 1.85). Feed it to Playwright: `cd apps/web && CI=1 npx playwright test $(node ../../scripts/playwright-specs.mjs roles users org-units)` ⚠️ **AND ITS LIMIT IS STATED: a filter that matches A file is not a filter that matches the SCREEN you mean.** Measured 2026-12-11 — `renewal` resolves to `license-renewal-declaration-path.spec.ts`, so the guard passes it and the run is green while `/renewal-cases` is never opened; that screen's four-states live in `part-g-core-screens.spec.ts`. ⟶ `grep -rl '<route>' e2e/` is what answers «which spec covers this screen»; the guard only answers «does this filter hit anything». |
| `npm run db:permission-catalogue` | **A GENERATED DOCUMENT, not a gate.** Writes `docs/permission-catalogue.md` — all 219 codes with the stored English description and **the roles that hold each one**, read from the seeded database. Built for the owner, who writes the Arabic descriptions and has no repository access: a hand-listed catalogue drifts the first time a code is added, which happened twice in one week (`customer.read`, `diagnostics.view`). The roles column is the point — a code held by one role is described differently from one held by ten. Its sibling `docs/permission-catalogue-for-descriptions.txt` is the file to TYPE INTO; this one is for reading |
| `python scripts/measurements/b7-coverage.py` | **A GATE-SHAPED MEASUREMENT** (exits non-zero). Every screen under `app/(app)` against the screens `docs/b7-consistency-record.md` NAMES in a batch — currently 102 of 102, batches 4-9. It exists because batches 1-3 reported coverage in conversation and never wrote it down, producing a "76 of 102 remain" figure that could not be substantiated: files TOUCHED is recoverable from git, screens READ is not, because a screen read and found correct touches nothing. Its own first version could not match `(home)` and reported 101 — a verification instrument with a false negative is worse than none, because the number it produces looks like a finding |
| `python scripts/measurements/four-states.py [<screen>…]` | **A MEASUREMENT, NOT A GATE.** Rules 1 and 3 per screen: which of the four non-data states each has, and every form/table offset so rule 1 can be read per PAIR. **Supersedes `b7-survey.py` for rule 1**, because it tells a CREATE form from a FILTER form and compares them separately — the distinction that hid two real violations. Its header carries four false-positive classes, every one found by READING rather than by the script: a table inside a rendering helper above `export default`, an error state not named `loadError`, a state living in a child component, and the filter-masks-create case. It follows local component imports one level deep, which fixes the empty-state count without making it reliable — a state two components down is still invisible |
| `python scripts/measurements/load-error-way-forward.py` | **GATED** (via `apps/web/test/screen-copy.test.ts`). Rule 3's fourth state is TWO things — "something went wrong" AND the way to retry — and only the first half had ever been measured. Every load-error message must name a way forward in BOTH languages; 109 of 109 do. **Zero screens in the app have a retry CONTROL**, so the sentence is the only way forward there is. Its first version keyed on the shared `commonTryAgain` and reported 4 of 102 — true and useless, because 98 screens use a screen-specific key and almost all say "try again" in their own words |
| `npm run check:unreachable-routes` · `npm run check:unreachable-routes-by-verb` | **BOTH ARE CI GATES** (exit non-zero). `ci.yml` runs each script's `--check` DIRECTLY, as the `frontend` steps *Screen pass — no route unreachable by path* and *… by method*. **NOT through `npm run check:screen-pass`** — that is the LOCAL chain, and `ci.yml` names the scripts itself, so the two lists must be kept in step by hand. **CORRECTED 2026-11-05, AND THE CLAIM THAT STOOD HERE WAS IN THREE PLACES.** This row said *"A MEASUREMENT, NOT A GATE — nothing runs it automatically"*, and both scripts opened with the same sentence. All three were true when written and became false when the scripts were wired into `check:screen-pass`. A file — or a README row — telling its reader a check is harmless while CI fails on it is the worst version of a stale claim, because these are exactly what somebody opens to find out why a build went red. The reasoning behind the old sentence was sound and is kept where it belongs: it needed **four corrections** before it stopped reporting live screens as unreachable (nested template literals put all six dashboards in the list), so **read the OUTPUT rather than the count**, and the protection against that history is the non-vacuity FLOORS on both sides plus budgets gated in BOTH directions — not the absence of a gate. **FOUR FIGURES, NOT TWO.** By path: **14 routes across 8 controllers** addressed by no web code at all — 13 across 7 until 2026-11-11, when module 1's three `/legal-values` routes landed with no screen above them — **and 16 → 14 on 2026-12-02, when message 67 built both of those screens: `/office-legal-values` (owner decision 138) reaches `GET` and `POST /legal-values`, and `/provider-legal-values` (decision 135) arrives with its own three routes already reached, so a route and its control landed in one commit. ⛔ `GET /legal-values/:code/history` STAYS unreached deliberately: a client for it was written and removed the same hour because the dead-only figure named it as «a client function written with no control», and the ROUTE stays because `legal-value.read`'s shipped description promises the whole history to an office calling the api**, then 16 across 8, then 17 across 9 on 2026-11-14 when OWNER DECISION 131's dismissal route landed with no BUTTON above it. **🔴 AND THAT RISE HAS HAPPENED TWICE, WITH THE SAME CREDITOR BOTH TIMES: ONE RATIFIED ARABIC WORD.** Decision 131 names two ways an office decides — grant the code to a role, or rule on it without granting — and the first needs no control at all, because the grant IS the existing matrix checkbox. The second needed a button, and the button needed a label no decision then contained; decision 125's rule is that a word is sliced from text already shipping ON THAT SAME SCREEN or it is hers, and the permission matrix shipped nothing meaning *the office looked at this and chose not to grant it*. **PAID 2026-11-15: OWNER DECISION 134 ratified «إزالة علامة جديدة», the button shipped, and the figures came back to 16 and 8.** Raised again the same day to 17 and 9 by decision 139's evidence route, built and enforced with no control above it because «إرفاق المراسلة» shipped nowhere and composing «إرفاق» with «المراسلة» is the one thing decision 125 forbids. **PAID 2026-11-16: OWNER DECISION 143 ratified that label, the button shipped on the marked exemption, and the figures are 16 and 8 again.** **AND RAISED AND PAID A THIRD TIME ON THE SAME DAY:** OWNER DECISION 142's `GET /documents/:id/content` shipped built and enforced with no download control, because «تنزيل» ships on seven sibling buttons and «الملف» on that screen's own column heading — and joining two shipped words into a third is what decision 125 forbids. OWNER DECISION 148 ratified «تنزيل الملف», the button shipped, and **the DOWN direction failed on the commit that wired it**, naming both figures to lower — for the third creditor in three days. **AND RAISED A THIRD TIME THE SAME DAY, TO 17 AND 9, BY THE SAME KIND OF DEBT:** OWNER DECISION 142's `GET /documents/:id/content` reads a stored certificate back byte-for-byte with its sha256 in a header — built, enforced on `document.read`, and with no DOWNLOAD BUTTON above it, because «تنزيل» ships on nine sibling screens and «الملف» on this one, and joining two shipped words into a third is exactly what decision 125 forbids. ⚠️ **No criterion of hers is unmet by its absence**, which is why the route ships rather than waiting: criterion 3 asks that the STAMP show on the screen that displays the certificate and it does, and criterion 1 asks that the file be readable back and it is. ⛔ The alternative in both cases was to delete the route, which would drop half a decision to satisfy a gate — leaving an administrator who has decided NOT to grant a code with no way to say so, and an exemption marked «بلا إثبات» that no employee could ever clear. **AND THE DOWN DIRECTION IS WHAT MADE EACH OF THOSE A DEBT RATHER THAN A HOPE**: the gate FAILED on the commit that wired each button, naming both figures to lower. **And note what the PAIR of figures says that neither alone could**: the legal-values move added THREE routes in ONE new controller; each of these added ONE route to an OLD controller that was fully reached before, so the controller count moved with the route count — and a controller keeping a second unreached route would have moved one figure and not the other, which is a different codebase. That rise is DELIBERATE and the budget moved WITH its reason and its owed-back condition: the legal-values screens ship only once the owner has ratified every Arabic string on them, and the budget returns to 13 and 7 in the commit that lands them. **The DOWN direction failing is what makes that a debt rather than a hope** — wire the screens and leave the budget at 16 and the gate names it. By verb: **9** addressed by path but not by method (unchanged on 25 December: the two reactivate routes were addressed by neither) — the half the by-path pass is structurally blind to, because it is verb-agnostic. And, new on 2026-11-05, **9 by path and 18 by verb addressed ONLY from inside a client helper nothing calls** — **7 and 15 since 25 December**, lowered in the commit that earned the fall: `/settings/org-units` grew the control that brings a retired department or branch back, so `POST /admin/departments/:id/reactivate` and its branch sibling leave both buckets together, and ⚠️ **the two figures moved by the SAME two**, which is the check `unreachable-routes-by-verb.py` asks for in its own words: if only one moves, read the matcher before the code. ⛔ The four helpers are NOT deleted — `user-admin-api.ts`'s own paragraph predicted this exact fall and says why deleting them would re-break the route gate. **THAT THIRD CLASS WAS A BLIND SPOT DECLARED IN PROSE FOR WEEKS**: both scripts read the path and verb out of every resolvable call site INCLUDING the one inside a helper's own declaration, so a route counted as REACHED the moment a helper addressed it — measured, writing `clearFinancialStrengthRating` and nothing else took the by-path count 14 → 13 before any screen called it. The blind spot was written down in a comment in each file, which a reader of `--check` output never sees, while the gate printed *at its declared budget* and stopped. **`PATCH /insurers/:id` IS THE PROVEN CASE AND IT LANDS IN THE VERB-AWARE PASS ONLY** — `insurers/*` reads as addressed by path because `GET /insurers/:id` genuinely is — which is why fixing the by-path pass alone would have left it invisible, and why the verb-aware figure is the one to read first. A rise in that bucket is a client function written with no control; a fall is one wired or deleted, and the two are different facts from *nobody wrote a client*, which is why they are four budgets rather than one total |
| `npm run check:screen-permissions` | **THE SCREEN → CODES MAP IS STILL WHAT THE CODE SAYS** (exits non-zero). 🔴 OWNER DECISION 171 puts «أعطِ الشاشة كاملة» on the roles screen — one control grants a screen WHOLE and another takes it away — and says the map it works over is **derived from the code**, with a guard that fails if a page's code is missing from it. ✅ **171's PAPER LANDED 2026-12-01** at `docs/decision-171-grant-whole-screen.md`. This line read *⚠️ 171 has no paper in `docs/` yet … the citation is DECLARED in `decision-index-fit.py`'s `KNOWN_MISSING`, which goes red the day the paper lands* — and that is what happened: the file landed, the gate named the stale declaration BY NAME, and `KNOWN_MISSING` is empty again. **HALF THE MAP COULD BE DERIVED AT RUNTIME AND HALF COULD NOT**, which is why there is a generator at all: `destinations.ts` is data, so a screen's sidebar gate can simply be read — but a screen's CONTROLS ask `hasPermission(user, '…')` inside React components, and a component's source is not a value the browser can inspect. ⟶ `scripts/generate-screen-permission-sets.mjs` writes `apps/web/lib/admin/screen-permission-sets.generated.ts` (**90 screens, 225 code slots** as at 2026-12-05; was 86/212 when it was built) and `--check` is this gate. **MEASURED BEFORE IT WAS BUILT, and the measurement is why the set is the UNION rather than the gate**: 107 pages, 86 with a sidebar entry, and **23 screens asking for codes BEYOND their gate — 42 (code, screen) pairs**. `/invoices` is the clearest, gated on `client-accounting.read` alone with two collection controls on `receipt.record` and `remittance.record` — the pair message 57 found rendering a button that could only 403. Granting the gate alone would hand a reader the page and none of its buttons, which is decision 170's own defect one level up. ⚠️ **AND 21 PAGES HAVE NO SIDEBAR ENTRY** — `/opportunities/[id]` asks about THIRTY codes — so each folds into the longest destination href that prefixes it, and a page that folds nowhere is REPORTED by the generator rather than dropped. **THE GUARD IS TWO DERIVATIONS AGREEING, DELIBERATELY**: this `--check` regenerates and compares, and `apps/web/lib/admin/screen-permissions.test.ts` walks the pages ITSELF and asks the question directly — because *a generator's output is not evidence about the generator*, the rule `generate-role-permissions-fixture.mjs` learned by silently dropping an export 86 spec files imported. A `--check` that re-runs the same code proves only that nobody hand-edited the output. **Plant: `remittance.record` removed from `/invoices` reds BOTH, the page walk naming «/invoices asks 'remittance.record', missing from /invoices».** ⛔ **AND THE MAP IS NOT A SUBSCRIPTION** — the control ticks boxes at the moment it is pressed and stores nothing, so a code added to a screen next month lands with no roles (decision 131) rather than joining every role that took the screen before it existed; the test asserts that as the ABSENCE OF A MECHANISM, reading the module's own source and proving it free of `localStorage`, `fetch`, `useState` and `apiFetch`. ⚠️ **Three screens have no codes at all and are listed BY NAME with each reason** — `/` (every signed-in reader), `/company-record` (gated on the ORGANIZATION TYPE) and `/settings/security` (deliberately ungated, because it is where a reader enrols in MFA) — so a FOURTH appearing there is a screen that lost its gate. ⚠️ **An empty set emits `codes: []` on one line**, because the first version emitted a blank line inside the brackets and prettier would have reflowed it, turning this gate red on FORMATTING rather than on a real change |
| `npm run check:dead-helpers` | **THE DEAD-HELPER MATCHER STILL BEHAVES AS DECLARED** (exits non-zero; part of `npm run check:screen-pass`, **ordered BEFORE the two reachability gates that consume it**, so a broken module says so rather than letting them print a plausible wrong number). **IT IS NOT IN `ci.yml` AND THAT IS SAID RATHER THAN IMPLIED**: measured 2026-11-05, `ci.yml` does not call `check:screen-pass` at all — it names six `npm run check:*` scripts plus a handful of measurement scripts directly — so the two consumers are CI gates and this self-test is local only. **A `ci.yml` step is OWED and is the owner's to land**: the push authenticates as an OAuth App without `workflow` scope, which is why the two steps that landed on 2026-10-30 were edited in the browser. Until then this is the unwired-script state this repository already records against itself. `scripts/measurements/dead_helpers.py` answers one question — *is this exported client helper's name referenced anywhere outside its own declaration, under any name it can be imported as?* — and **that needs no call graph**, which is the measurement that decided the approach. Both reachability scripts decline cross-file resolution because it *"would need a real import graph"*, and they are right for THEIR question: resolving what a path IS means following values across modules. This one is name-reachability, and in ES modules a name can be renamed in exactly three textual places — `import { X as Y }`, `export { X as Y }`, and `import * as ns`. **All three were MEASURED rather than assumed**: across `app`/`components`/`lib` there are **0 namespace imports**, **0 `lib/**` re-exports** (the one barrel re-exports sibling components), and **exactly 2 aliased imports**. So one mechanism is live and resolving it is ten lines — and the module **ASSERTS the two absent ones**, raising the day either appears, because the alternative is reading a live helper as dead, which in a gate is a red build on a correct tree. **ITS BIAS IS STATED AND IS NOT TASTE**: LIVE when in doubt. Under-reporting leaves the gates where they already were — an upper bound — while over-reporting invents a failure, and those costs are not symmetric. **THE GUARD IS A `--self-test` OVER 6 PLANTED INPUTS, NOT A COUNT FLOOR**, because a count floor goes stale the moment the work it guards gets done: `FLOOR = 10` once guarded a real 26 and then refused a correct tree at 9. The planted set covers both directions including the one real false positive a hand triage of all 21 rows actually found — a helper called under an alias — and the case a comment creates, since a name in a comment is not a call. **ALL 21 ROWS WERE READ BY HAND on 2026-11-05: 1 CALLED, 1 MENTIONED-ONLY, 19 ABSENT.** The MENTIONED-ONLY row is `updateInsurer`, whose only two occurrences in `apps/web` were the comments recording its absence — so the file documenting the defect is what made a name-counting matcher read it as used. **AND THE FIRST RUN DISPROVED A SPOT-CHECK THE OLD INSTRUMENT HAD RECORDED ABOUT ITSELF**: `listSlaHolidays` was written down as dead code whose route *"is still perfectly reachable, through that other helper"*. It is not — `getHolidayYear` addresses `GET /sla/holidays/year/:year`, a different route — because the spot-check compared helper NAMES rather than the paths they address. `dead-client-helpers.py` is the hand-triage view and **carries no matcher of its own any more**: a question measured twice is this repository's own recorded defect, the em-dash script having been written twice and the two copies answering 145 against 91 |
| `npm run db:studio` | Prisma Studio (dev DB) |
| `npm run db:seed` | **It also gives EVERY organization a default branch and a default department (item 1 half b), by sweeping `organization.findMany()` rather than naming ids — the call that named ids sat inside an `if (!existing)` branch, was unreachable on every seeded database, and produced nothing for days. `from-empty.sh` asserts it as a ZERO: organizations with no branch = 0. Re-run after changing seeded data and MEASURE THE DELTA — the last two runs touched only Branch +3, Department +3 and SlaHoliday +8, leaving users, customers, policies, audit rows and the one paired authenticator untouched.** **🔴 AND SINCE 2026-12-06 IT REVOKES A GRANT THE GRID NO LONGER GIVES (message 68 §4).** It was entirely `upsert` with ZERO `deleteMany` and ZERO `delete` — the property that makes running it on a live office safe — and the cost was measured by message 67-D: a grant decision 167/7 removed on 30 November stayed in the database for ever, and the generated fixture faithfully reported it. ⟶ It now removes a `(role, code)` the grid lacks, scoped FOUR ways: the DEFAULT office only · seeded `isSystem` roles BY NAME (so an office's own role is untouched even inside it) · only couples the grid lacks, ⛔ never a sweep-and-regrant · and it names each revocation in its output. ⚠️ **And the safety ceiling is a tenth of the GRID, not of what the database holds** — the first version was the latter, so planting 54 stale grants raised the ceiling to 57 and all 54 were revoked in silence, which is a database with more rot being granted a higher licence to delete. Seed the dev DB — the default office's roles + the global permission catalogue (`packages/db/prisma/seed.ts`), idempotent. Roles are OFFICE-SCOPED as of 2026-09-18; a role name is unique per `Organization`, not globally |
| `npm run db:test:seed` | Same seed, against `db-test` |
| `npm run db:fixture:permissions` | Regenerates `apps/web/e2e/fixtures/role-permissions.ts` — the THIRD copy of the role→permission grid, which Playwright mocks `/auth/me` from — by reading the **seeded database** rather than `permissions.ts`. The database is what `/auth/me` answers from, and the two differ exactly when something has gone wrong (a code added after an office was created; a grant the seed upserts but never removes). The fixture header claimed to be generated for months while no generator existed. **🔴 AND ON 2026-12-05 THAT SECOND SENTENCE STOPPED BEING HYPOTHETICAL.** The owner added `db:fixture:permissions:check` to CI right after the seed, and it went red: the fixture carried `commission-rate.manage` on COMPLIANCE_OFFICER, a grant **decision 167/7 removed on 30 November**. It survived because this generator reads the DEV database and `seed.ts` is upsert-only BY DESIGN — 0 `deleteMany`, 0 `delete`, re-measured — so a database seeded before a ruling keeps the revoked grant for ever, and the generated copy kept it too. Measured: dev **522** grants against a fresh seed's **521**, the difference exactly that one line, and a Playwright test asserting «Compliance sees the add form» had been passing on it for five days. ⟶ **REGENERATE FROM A DATABASE SEEDED FROM NOTHING** — `npm run db:test:seed` then `npm run db:test:fixture:permissions`, which is the shape CI reads. ⚠️ And an ambient `DATABASE_URL` BEATS `dotenv -e .env`, which is why the dev-variant `--check` CI runs reads the test database there and the dev one here |
| `npm run db:fixture:permissions:check` | The same, writing nothing and failing if the fixture is stale — a `verify.sh` gate (the `db:test:` variant, run straight after the seed gate). A stale copy renders an empty nav, because the sidebar helpers fail CLOSED, and has already broken four Playwright tests in three unrelated files. **Read the first `git diff` of any regeneration:** this generator's own first run silently dropped `permissionsForRoles()`, an export 86 spec files import, and passed `tsc` doing it |
| `npm run seed:demo -w api` | Demo data for two Organizations — employees, leads, ~500 customers, full sales-to-policy pipelines, insurers registered BOTH ways (catalogue-linked and office-local), and one insurer deactivated while holding live commitments — created through the real HTTP API, **dev DB only** (never `.env.test`). **`DEMO_PASSWORD` is required and has no default**; the run refuses to start without it and no longer writes it into `seed-demo-report.json`. Scale is env-configurable; accounts come back with MFA off, so sign in with the password and pair an authenticator at Settings → Security — the run **fails, naming accounts**, if any is left enrolled with a secret nobody holds. It also re-asserts the duplicate-spelling refusal that `docs/first-run.md` § 9 asks a reader to try. **MESSAGE 46 §2 — WHAT A PRESENTER NEEDS:** both offices take the owner's own names (decision 150 ruling 6); **eight chains per office HALT ON PURPOSE** (two each at an approved needs assessment with no programme, a finalized programme with no opportunity, an opportunity at `NEEDS_CONFIRMED`, and an RFQ to fewer than three insurers marked «بلا إثبات» with a message waiting to be attached) and **the stage table naming which customer sits where is written into `seed-demo-report.json`** — vitest swallows the console summary, measured; **office B's licence is past expiry, filed and proved, with NO seeded role holding `license-renewal.declare`** (decision 151 ruling 6 — the presenter grants it live, which is the demonstration); a linked `Employee` now carries the SAME person's name as its account; and a share of invoices is collected and of claims settled, so the commission and loss-ratio tiles are not all zero. 🔴 **AND IT REFUSES TO RUN TWICE ON ONE DATABASE SINCE 2026-12-06 (message 68 §4 row 1)** — «هكذا صار عندك ٥١٢ عميلاً مكرّراً». Everything here is created through the real API, so there is no key to upsert on and a second run creates a SECOND set; the guard counts the customers owned by this script's own `demo.*` actors, ⛔ not «any customer» and ⛔ not an id prefix (the ids are the API's own and carry no marker). Its refusal names the way out, `DEMO_SEED_AGAIN=yes` included. ⚠️ **AND TWO DATA DEFECTS NOTHING COULD HAVE CAUGHT:** the vendor types were shifted by one step — two parallel arrays indexed independently, so FIVE of six vendors carried another trade's type while both arrays held the right values and `tsc` was happy — now one list of COUPLES with `seed-demo-vendor-pairing.spec.ts` pinning the pairing; and the quotation POST never sent `limits`, so **225 of 225** quotations carried `{}` and message 60's prefilled policy-check table could be demonstrated on no row (owner decision 175 ruling 3). ⚠️ **RUN IT BEFORE BELIEVING IT** — three defects passed tsc, eslint and 36 gates and were named only by the seeder's own failure tally, on a run that exited green. 🔴 **AND ITS PURE LAYER IS `apps/api/scripts/seed-draw.ts` SINCE 2026-12-10 (message 70 §4)** — `randomInt`, the date helpers and `adjusterProgressDates`. ⚠️ **`seed-demo-core.ts` CANNOT BE IMPORTED BY A UNIT TEST**: it resolves `DEMO_PASSWORD` in an IIFE at MODULE SCOPE and throws when it is unset, so a spec importing it fails during COLLECTION with «DEMO_PASSWORD is not set» and runs nothing at all. ⛔ And setting one to satisfy a test is the one thing forbidden around that variable, because `ensureActor` re-hashes every demo password on every run. ⟶ So anything testable lives in `seed-draw.ts`, which core **re-exports** — no call site changed, and the top-up still imports `randomInt` and `isoDateDaysAgo` from core. ⚠️ This also qualifies message 69 §5's claim that the split made the library importable: it is importable **only with a credential set**. ⚠️ **AND ITS BODY IS `apps/api/scripts/seed-demo-core.ts` SINCE MESSAGE 69** — `seed-demo.script.ts` is the vitest harness alone, because importing a vitest file RUNS it and the top-up had to reuse this machinery rather than own a second copy of a 650-line chain carrying art. 15/d and five halt stages. The split was proven mechanical by rebuilding the original from the two halves to a byte-identical sha256. See `apps/api/scripts/README-SEED-DEMO.md` |
| `npm run seed:demo:topup -w api` | 🔴 **AND SINCE 25 DECEMBER IT BUILDS THE THIRD DEMO OFFICE — OWNER DECISION 220, «PART 0».** Since module 10 it also leaves one claim there in each of four states (reported · sent · decided and not told · closed), through the claim routes. A KYC file approved there by one person shows his reason in the queue. «مكتب أمير للوساطة» (`office-c`), with TWO accounts: `demo.manager@office-c.ibms.internal` («أمير الخطيب») holding every code a brokerage office may hold in one role, and `demo.officeAdmin@office-c.ibms.internal` («لينا الحداد») holding exactly what a newly registered office's administrator gets. Her reason is the whole of it — «بدل ما ادخل ع ال 9 حسابات بدخل ع حساب واحد» — a walk needs nine sign-ins and she wants one. ⚠️ **ONE ACCOUNT ONLY WORKS BECAUSE THE OFFICE *DECLARES* MERGED DUTIES**: the administrator posts `COMBINED` to `PATCH /duty-segregation/mode` with a written reason, ⛔ never a column write, and each two-person act is then permitted AND recorded with its reason on the record. ⛔ **THE PERMISSION SET IS DERIVED, NEVER LISTED** — the catalogue minus `PLATFORM`- and `INSURANCE_COMPANY`-scoped codes, which are the two classes the api itself refuses a brokerage office — so ruling 3's «يأخذ كل صلاحية جديدة تلقائياً» holds with nobody editing a list, and `scripts/seed-demo-office-c.spec.ts` FAILS BY NAME if a permission code is ever quoted in that file. ⚠️ **It runs the SAME stages as offices A and B at eight customers instead of 250** — `seedOrganization` takes its actors and its counts from the caller now — rather than a second copy of four hundred lines that the next module would leave behind. ⛔ **And the pipeline runs ONCE**, guarded on office C's own customer count, because every other step here reads before it writes while `seedOrganization` creates: «a second run adds nothing» is her ruling 4. ⛔ Offices A and B are untouched by every line of part 0, which is ruling 4's other half — what each role sees and the separation between two people are tried only from them. **The ADDITIVE top-up — message 69, made re-runnable in message 71 item 12.** Run it on a database `seed:demo` has already seeded, with the same `DEMO_PASSWORD`, **as often as you like**. 🔴 **It used to refuse every second run and that was the defect** — `seedPaymentChannels` guarded the WHOLE script on a count of `PaymentChannel` rows anywhere in the database and threw unless `DEMO_TOPUP_AGAIN` was set, an environment variable that was undocumented and reached the owner nowhere, so everything added to this script after 7 December reached her database NEVER. Every step is idempotent BY READ now rather than by one flag over all of them, proven by **four consecutive runs on a probe copy whose last three wrote nothing** (17 tables, identical counts, one sha256). 🔴 **IT EXISTS BECAUSE THE OWNER'S OWN 6 DECEMBER SEED RUN BUILT ZERO POLICIES:** all 48 needs assessments stopped at `REVIEWED` with **48 `SECOND_PERSON_REQUIRED`** refusals — decision 193 ruling 1, the eighteenth maker/checker pair, forbids one manager recording a review and then approving it, and the seeder handed both halves to `actors.manager`. Measured on her database: InsuranceProgram 0 · Opportunity 0 · RFQ 0 · Quotation 0 · **Policy 0** · Claim 0 · Invoice 0. **PART A** carries those 48 chains forward **from exactly where they stopped** (`runFullPipeline`'s `resumeFrom`) — ⛔ never by restarting one on the same customer, which would leave 48 orphan `REVIEWED` rows behind every working chain — honouring the seeder's own 15-full / 9-halted split so the five deliberate halt stages survive. **PART B** seeds the rows `docs/message-68-seed-measured.md` listed as missing: payment channels, policies inside the 90-day renewal window, four internal-audit findings (one closed), insurer performance scores **computed** through the screen's own route — 🔴 **which it had never actually computed until 2026-12-10**: it sent `periodLabel: '2026-H2'` alone, and `ComputeInsurerPerformanceDto` **422s a PARTIAL override** (some but not all three period fields), so every insurer was refused. It now sends NO period fields, taking the documented default «score the UTC calendar month that just ended» — the same thing `InsurerPerformanceScheduler` does, so the stored label is the shape the real monthly job writes. ⛔ Not a half-year label: `InsurerPerformanceScore` stores only `periodLabel` (no start/end columns), so that string IS what a reader sees, and `2026-H2` is the shape the owner's walk names as unreadable. ⚠️ **And an adjuster date could precede its own claim's loss** — two independent draws, `lossDaysAgo` thrown away and `surveyCompletedAt` drawn from `randomInt(2, 10)`; a loss one day old could carry a survey ten days old. Derived now, pinned by `scripts/adjuster-progress-dates.spec.ts`, and ⚠️ it was a DRAW rather than a constant, so most runs looked right, the office manager's name, readable policy numbers and e-mails. ⚠️ **It does NOT apply the eleven `sample.` accounts' Arabic names** (decision 194 ruling 2): those are built in `packages/db/prisma/seed-data/sample-users.ts`, but importing them from `apps/api` reaches outside its `rootDir` and **CI refused it with TS6059** — so the BASE SEED applies them, `npm run db:seed`, which already rewrites `fullName` on every run by design. 🔴 **AND IT PUBLISHES THE TWO «تجريبي» TEXTS SINCE 2026-12-10 (owner decisions 195/3 and 196)** — which reverses the line that stood here. It used to read «⛔ no consent text and no privacy notice … `consent-text.publish` is granted to nobody», and that was decision 194 ruling 4 correctly applied: those are legal texts each office writes (189/3) and «لا يوجد نصّ منشور» was the day-one state ON PURPOSE. ⟶ **195/3 amends it for the two demo offices alone** — a sample consent text and a sample privacy notice, marked «تجريبي» — because the consent card and the notices screen were empty on every walk. And **196** grants `consent-text.publish` to `OFFICE_ADMINISTRATOR` in the demo seed, without which nothing could publish one. ⛔ **Outside the two demo offices nothing changed**: a real office's administrator still does not hold the code, so decision 173's rows 28/29 are still every office's day one. ⚠️ Every sample string opens with «نصّ تجريبي» from one constant and says that the office's own text replaces it; SEVEN notices, one per touchpoint, because `GET /privacy-notices/current` is asked per touchpoint and one notice leaves six empty. ⛔ Idempotent by READ, because a consent text is append-only by design (189) — a second run would stack a duplicate version rather than fail. ⛔ **It drops, resets and empties nothing** — zero `delete` and zero `deleteMany` in the file. **It refuses a second run** on `PaymentChannel` in the demo offices, the one row class only it writes, and its refusal names the way forward (`DEMO_TOPUP_AGAIN=yes` included). ⚠️ **AND IT RE-HASHES EVERY DEMO PASSWORD, LIKE `seed:demo`** — `ensureActor` resets each actor to `DEMO_PASSWORD` and clears its MFA credential, so running it with a different value silently changes all 20 demo logins. ⛔ No new permission code and no grant: measured, every code it needs is already held by an existing demo actor. 🔴 **AND ITS BOOT EXPECTS TWO OFFICES SINCE 2026-12-07 (message 69-B)** — it called `createTestApp()` bare, so the owner's first run died in **246ms at the boot, before writing anything**: «2 Organizations exist in the database "ibms" … Leftover: Al-Hayat Insurance Office (demo-office-b)». The demo database holds two brokerage offices BY DESIGN, so the one-Organization guard was right and the CALL was wrong; it passes `{ multipleOrganizationsAreExpected: true }` now, as `seed-demo.script.ts` always has. ⛔ **The fix is never to delete office B** — the refusal calls Al-Hayat a «Leftover» and it is the owner's own demo office, its licence expired on purpose for the §2.2 demonstration. `apps/api/scripts/demo-seed-boot-guard.spec.ts` fails if a third script in that directory repeats it, and pins the value as `true` because `: false` type-checks **PART C — message 71 items 10 and 11** writes the money the accounting screens read and the rows her walk asked for: remittances against invoices already at `RECONCILED` (the `Remittance` table held **ZERO** rows, which is why `/insurer-accounting`'s two columns were zero and why re-seeding had not fixed them), renewal cases, DSRs, data-sharing approvals, the risk register, PI policies and one PI risk event, reconciliation exceptions, service requests and consents. ⛔ **And it reports rather than fakes what the api will not let it write**: `/client-accounting`'s OVERDUE ageing buckets stay zero because the create route refuses a past `dueDate` by name and nothing corrects one, so the run prints a `NOTE:` carrying the measured count. `apps/api/scripts/seed-demo-part-c.spec.ts` reads the library as text and asserts every POSTed path is a declared `@Post` route, every `rawPrisma` model is in the schema, nothing deletes, and every step reads before it writes — it caught `/renewal/detect` and `/reconciliation/detect`, both of which would have 404'd at runtime. |
| `npm run demo:release -w api` | Clears `MfaCredential` rows and `mfaEnabled` for `demo.*@*.ibms.internal` accounts, so the next sign-in takes the ordinary forced-enrolment path. The repair for *"I entered the correct code and it says the code is wrong"* — an account the seed enrolled with a TOTP secret that lived only inside that process. Refuses to run against `ibms_test`, and deliberately does NOT touch passwords |
| `npm run sample:release -w api` | **MEASURED 2026-10-19: NOTHING IS LOCKED ON DEV — all eleven `sample.*` accounts hold ZERO `MfaCredential` rows with `mfaEnabled=false`, so this is a no-op there. What makes them cost TWO steps is `mustChangePassword=true` — the schema default this script deliberately does not touch: login answers `MUST_CHANGE_PASSWORD` with an onboarding token and no session, and `POST /auth/password/force-change` is the second step, proven 28/28 over HTTP. The EIGHTEEN `demo.*` accounts cost ONE step.** The same repair for `sample.*@ibms.internal`, which `demo:release` **cannot touch** — its `where` clause matches the `demo.` prefix only, so against a database where only `sample.*` is locked it reports *"No demo account is locked"* and changes nothing. Different cause, same symptom: these credentials came from real enrolments during the build (`UserSession` shows Chrome 151/152 sessions 2026-08-26 → 2026-09-09), not from the seed — `sample-users.ts` sets no MFA at all. Matches on the email SHAPE so it is repeatable; refuses `ibms_test`; does not touch passwords or `mustChangePassword` |
| `npm run operator:release -w api` | **The same repair for the PROVIDER OPERATOR, which neither of the two above can reach** — `docs/first-run.md` § 7 carried that as a stated gap from 2026-10-26, and every clause of it was true: `demo:release` matches the `demo.` prefix, `sample:release` matches `sample.`, `operator@ibms.local` is neither, and there is still no reset-MFA screen in the product. 🔴 **And this one matches EXACTLY, not by shape, which is the opposite of its two siblings and deliberate**: they release a seeded COHORT, where this deletes one person's second factor and kills their live sessions, so an `operator2@ibms.local` created tomorrow with the same role must not be touched. Three conjuncts — the address compared whole, the PROVIDER organization, an unrevoked `PLATFORM_OPERATOR` assignment — live as pure functions in `scripts/release-operator-login.match.ts` and are driven in both directions by `scripts/release-operator-login.spec.ts` in the unit suite. Revokes that account's sessions and refresh tokens and writes one audit row; prints the provider accounts it did NOT touch; prints `Nothing to release` when there is nothing. ⛔ Refuses `NODE_ENV=production` before it reads anything else, and refuses `ibms_test`; ⛔ touches no password |

**`migrate dev` is still not the way to add a migration here, and the reason has changed.**
It used to be blocked by checksum drift (five drifted migrations, now normalised — IMPROVEMENTS.md
§ 1.29), so "the drift is fixed" reads like an invitation to go back to it. It is not:
`schema.prisma` deliberately describes LESS than this database enforces, because Prisma's schema
language cannot express a STORED generated column, a GIN index on an `Unsupported("tsvector")`
field, or a composite tenant foreign key. `migrate dev` would generate a migration containing
exactly the statements `db:divergence` enumerates — dropping four GIN indexes and un-generating
five columns, `Insurer.canonicalName` among them. Hand-write the migration, apply it, then
`prisma migrate resolve --applied`; run `db:checksums` afterwards, because resolve stamps the
file's hash at that moment and any later edit to it drifts.

## `scripts/`

- **`scripts/smoke.sh <service>`** — dispatches to a single backend service's smoke
  test. Today that's just `api` (`bash scripts/smoke.sh api`), which boots the real
  service via `npm run start` and calls `/health` and `/health/db` — proving it can
  reach Postgres, not just that the process started. Add a `case` for a second service
  the day one exists; see `apps/api/scripts/smoke.sh` for what a real per-service smoke
  test looks like.
- **`scripts/verify.sh`** — runs every gate in `ibms-brain/meta/context/verification-contract.md`
  § Backend/frontend gate commands against `db-test` and prints each gate's real evidence
  (exit code, and a test count where the tool reports one), ending in a summary block.
  Precondition: `.env.test` exists (`cp .env.test.example .env.test`) and `db-test` has
  been migrated at least once (`npm run db:test:migrate:dev`). Run it before opening a PR
  to get the evidence block for the PR description in one shot — claims aren't evidence,
  this is.
- **`scripts/provision-app-role.mjs`** (multi-tenancy Phase 2 step 8) — creates
  `ibms_app`, the NON-OWNER database role the running API connects as. Postgres
  exempts a table's owner from that table's own row-level security policies, so
  connecting the API as the migration role would leave all 118 policies silently
  inert; this role owns nothing and is therefore subject to every one of them.
  Deliberately a script rather than a migration: a Postgres role is
  cluster-level, creating one needs `CREATEROLE`, and its password is a
  credential that must come from the environment.
  `APP_DB_PASSWORD=... npm run db:provision-app-role`. Idempotent — re-running
  updates the password. Must run BEFORE the migrations, which GRANT to the role
  and refuse to run without it. See `docs/multi-tenancy-rls.md`.
- **`scripts/generate-sla-policy-seed.ts`** — regenerates
  `packages/db/prisma/seed-data/sla-policies.ts` from `sla-policy-source.config.ts`, so
  the seeded SLA baseline and the governing-source table it is derived from cannot drift
  apart by hand-editing one of them. Arrived with the configurable SLA engine.
- **`scripts/backup-restore-drill.sh`** (A.10, Part 10.4/10.5) — dumps a database
  (`db-test` by default — never dev/prod automatically), encrypts the dump
  (AES-256-CBC), decrypts and restores it into a throwaway database, verifies the
  restored row count matches the original, and fails if the whole cycle exceeds the RTO
  target (`RTO_TARGET_SECONDS`, default 900s). Requires `BACKUP_ENCRYPTION_KEY` in the
  environment. `npm run db:backup:drill` runs it. See
  `ibms-brain/meta/lex/backup-rpo-rto.md` for the RPO/RTO targets this is testing.
  The row-count check counts **every row per table** (`query_to_xml` + `count(*)`).
  It used to sum `pg_stat_user_tables.n_live_tup` after an `ANALYZE`, on the stated
  grounds that this made the comparison exact — it does not. `ANALYZE` samples, so
  that number stays an estimate, and the drill was comparing two estimates and
  reporting any drift as data loss. Measured on a single database with no restore
  involved: the estimate said 4,142,466 rows and the true count was 4,141,630. The
  exact count runs after the RTO clock stops, so verification time is never charged
  against the restore target.
- **`packages/db/scripts/reapply-erasures.ts`** (owner decision 240) — after a restore and before
  the system opens: `npm run db:erasures:reapply` reads the list of erased record ids kept outside
  the database (`ERASURE_LEDGER_PATH`, no identity in it) and erases each one again. The nightly
  job writes that list. Whoever asks for a backup to be deleted is not the office manager who approves
  it: the nineteenth maker/checker pair the database holds (`scripts/from-empty.sh` pins the count). Without the variable there is no list and the command refuses to say it
  succeeded. A line that cannot be read is skipped, every other one is applied, and the command ends
  with an error that names it. It also takes back the right to make temporary tables, which is a right
  on the database itself and is in no copy of one. `npm run db:test:erasures:reapply` runs it on the test database. See
  `docs/go-live-list.md`.

## CI

`.github/workflows/ci.yml`, three jobs, plus two standalone workflows:

1. **frontend** — installs, then: typecheck → lint → unit/component tests (Vitest +
   Testing Library) → installs Playwright's Chromium → accessibility (`test:a11y`,
   axe-core, `@a11y`-tagged specs, evidence is 0 serious/critical violations) → e2e
   (`e2e`, functional Playwright flows) → build → security (`test:security --workspace web`
   — dependency audit, LAST in the job and `!cancelled()`, so it can neither hide a gate nor
   be hidden by one). Uploads the Playwright HTML report as an artifact on every run
   (including failures).
2. **backend** — installs, then: typecheck → lint → unit tests → security
   (`test:security --workspace api` — dependency audit, SCOPED to this job's own workspace
   since 2026-10-11; unfiltered it audited the whole monorepo, so a front-end dev
   dependency's advisory failed a check named `backend` while the `frontend` job audited
   nothing) → spins up an ephemeral `postgres:18-alpine` service container
   (database `ibms_test`, ports/network scoped to the job — distinct from both local
   `db` and `db-test`, and destroyed with the runner when the job ends) → database schema
   (`db:validate` — `prisma validate`, schema is internally valid) → migrate deploy →
   schema-drift check (`db:migrate:status`, fails on drift) → integration tests
   (`test:e2e`) → contract tests (`test:contract`, OpenAPI-validated responses) → smoke
   tests (`bash scripts/smoke.sh api` — boots the real service and hits `/health` +
   `/health/db`) → build → boots the built service again and runs an OWASP ZAP baseline
   scan against it (DAST, A.10/Part 10.4-10.5) — passive-only, informational
   (`fail_action: false`) for now, see `docs/scope-and-gaps.md` § Known gaps, A.10.
3. **docker** — builds (does not push) the `api` and `web` images, to catch Dockerfile
   regressions. No registry/push step exists yet — the production deployment target is
   still TBD, so there's nowhere authorized to push to.

**`.github/workflows/codeql.yml`** (A.10, SAST) — GitHub CodeQL static analysis over
`apps/web`/`apps/api` TypeScript source, on every push/PR to `main` plus a weekly
schedule (catches a newly-published query matching old code no PR touched). Separate
from `test:security` in the backend job above, which is SCA (known-CVE dependency
scanning), not SAST (this repo's own code).

**`.github/workflows/backup-drill.yml`** (A.10, Part 10.4/10.5) — runs
`scripts/backup-restore-drill.sh` against `db-test` weekly and on manual dispatch.

It generates an **ephemeral per-run passphrase** when no
`BACKUP_DRILL_ENCRYPTION_KEY` repository secret is set, which is the normal case
and the right one: the drill proves the round trip (dump → encrypt → decrypt →
restore → exact row-count parity, inside the RTO target) against a throwaway
database holding nothing but the seeded role/permission grid. A long-lived repo
secret would add a credential to a job with no real data to protect and still
would not exercise the production key-management path. Setting the secret
overrides the ephemeral passphrase if you want that path exercised too. See
`ibms-brain/meta/lex/backup-rpo-rto.md`.

**This drill failed every scheduled run from 2026-08-31 to 2026-09-14** — three
stacked, independent faults, each hidden behind the one before it:

1. **The seed crashed.** Nothing in this job ever ran `prisma generate`: `npm ci`
   has no postinstall hook, and unlike `ci.yml` this workflow runs no turbo task
   (turbo's graph builds `@ibms/db`, which is where `ci.yml` quietly gets its
   client). `RoleName` was `undefined` and the seed died on
   `Cannot read properties of undefined (reading 'SALES_RELATIONSHIP_OFFICER')`.
2. **No passphrase existed.** `BACKUP_DRILL_ENCRYPTION_KEY` was never set on this
   repository, so the drill step would have exited 1 even once the seed was
   fixed.
3. **The verification compared estimates**, not counts — see the
   `backup-restore-drill.sh` entry above. This one only became visible once the
   first two were fixed and the drill could reach its own summary.

### First end-to-end verification

Confirmed 2026-08-25 via `chore/initial-ci`, the repo's first real PR: every gate above
runs and passes on a clean diff, and a deliberately broken unit test correctly blocks
the PR (red ❌) until reverted. This is what makes `definition-of-done.md` mechanically
enforced rather than documentation.

## Vercel preview

Not yet connected to a live Vercel project. To wire it up: create a Vercel project from
this repo with **Root Directory = `apps/web`** — `apps/web/vercel.json` already tells
Vercel to install and build from the monorepo root via Turborepo. Set
`NEXT_PUBLIC_API_URL` in the Vercel project's environment variables to wherever the API
is reachable from that preview (there is no hosted API yet, so this is a placeholder
until one exists). The `ibms-brain` submodule isn't needed for the build (it's not an
npm workspace member) and both repos are public, so no submodule-auth setup is required.

## Security — encryption & key management (Part 10.2)

Field-level encryption, TLS enforcement, and key management live in
`apps/api/src/modules/security/` (`EncryptionService`, `KeyRegistryService`,
`encrypted-fields.ts`). Design rationale:
`ibms-brain/meta/designs/2026-08-a3-encryption-key-management.md`.

- **Field-level encryption.** Every `-- ENCRYPT` schema field
  (`Customer.nationalIdEnc/contactPhoneEnc/contactEmailEnc`,
  `UltimateBeneficialOwner.nationalIdEnc`, `InsuredPerson.nationalIdEnc`,
  `Employee.nationalIdEnc`, `ThirdPartyClaimant.contactDetailsEnc`,
  `CustomerOnboardingDraft.payloadEnc`) is covered by
  `encryptEntityFields`/`decryptEntityFields` in `encrypted-fields.ts`, AES-256-GCM via
  `EncryptionService`. `MfaCredential.secretEnc`/`webauthnPublicKeyEnc` keep their own,
  separate encryption path (`apps/api/src/common/crypto.util.ts`,
  `MFA_ENCRYPTION_KEY`) — a deliberate second key pool, not an oversight; see the design
  doc.
- **🔴 Art. 21/b carries TWO partial sanctions and both say «فرع»** (message 74 row 9b).
  (5) stops an insurance branch, (6) closes an office branch, and an act may carry both. Two
  tables, two folds, two gate questions, two refusal pairs and two lists on the screen —
  ⛔ never one table with a `kind` column. ⚠️ «الإصدار في فرع التأمين» against «الإصدار من
  فرع المكتب»: one preposition carries the whole difference for a reader.
- **⚠️ A same-org foreign key needs `@@unique([id, organizationId])` on the parent** (row 9b).
  `Branch` had none and the migration failed with «there is no unique constraint matching
  given keys» — without the FK, one office's act could name another office's branch and RLS
  would not see it.
- **⚠️ The deferred register is measured against itself** (row 9e) — `docs/deferred-with-no-reason-left.md`
  applies its own standing rule («derived from the code and not from memory») and reports which
  items' stated BLOCKER has arrived. ⛔ That is not «built»: it says nobody is waiting any more.
- **⚠️ The api e2e is the only place `/recommendations` is driven over HTTP** (message 74
  row 10). Row 7k changed `rationaleFactors` from six free sentences to `{ code, note? }`
  (decision 167 ruling 12) and ten e2e fixtures still sent the old shape — 57 of 60 failures
  in one suite, found by CI because that suite needs db-test and a session that cannot run
  it cannot see them. ⛔ Change a request body's shape and `grep -rln` over `apps/api/test`.
- **🔴 Unlocking a locked session handles FOUR refusals, not one** (walk finding 1).
  `IdleLockOverlay` carries a declared set — `SESSION_IDLE_TIMEOUT`, `SESSION_REVOKED`,
  `ACCESS_WINDOW_EXPIRED`, `ORGANIZATION_NOT_ACTIVE` — because expiry REVOKES the row, so
  only the FIRST attempt gets the idle code and every one after it gets `SESSION_REVOKED`.
  ⛔ Never a `SESSION_*` prefix, and ⛔ a wrong code is not in the set: that reader stays and
  tries again. `e2e/idle-lock-escape.spec.ts` drives both directions.
- **✅ `docs/design-system/DESIGN.md` is the design system in nine sections** — the format the
  owner's link (`VoltAgent/awesome-design-md`) collects, filled from this product's OWN CSS and
  gates. ⛔ No other brand's look was taken: decision 195 ruling 1's four boards and sampled
  palette are hers. It carries the two things our README lacked — the TWO breakpoints (64rem,
  720px) and an Agent Prompt Guide to paste when asking for a screen.
- **🔴 A figure quoted in PROSE goes stale and no gate sees it.** The design system's own
  adoption numbers were wrong by roughly 2× — and `PageHeader` falling 26→20 of 111 was the
  board conversion WORKING, which the old paragraph would have had a reader read as regression.
  Date every number you write into prose.
- **🔴 `bash scripts/from-empty.sh` RUNS LOCALLY and is the gate a migration owes** (row 10).
  It needs only the docker postgres: 209 migrations from nothing, then the seed, then 28 pins.
  ⛔ `db:validate` and `db:divergence` cannot answer what it answers, by construction — both
  local databases are already populated, so a migration that only works on a database with
  rows passes them and fails on a deploy. Three of its pins moved in message 74 and five rows
  had each run everything EXCEPT this script.
- **⚠️ `scripts/from-empty.sh` is the only thing that sees a new CHECK constraint** (row
  10). Its reference-description pin moved **8 → 11** because rows 7b, 7g and 7h each added
  a reference list; every one of those rows ran its own suites green. Move the pin WITH the
  reason, which is that script's own printed instruction.
- **🔴 A worklist's population is the FILESYSTEM, never a declared list** (message 74 row
  9c). `check:section-5-worklist` reads every `page.tsx` under `app/(app)` and refuses a
  route that is neither on one of the four boards nor declared with its reason — checked in
  both directions, so a declaration left behind after a conversion fails too. It used to
  carry a declared list of 76 and report «76 of 76» while **thirty-five screens wore no
  board and were not in the table at all**.
- **🔴 `letterSpacing` on an Arabic heading breaks the letter joins** (row 9c). Arabic is
  cursive; tracking forces the joins apart, so «شغلي اليوم» and every nav group label were
  drawn with broken ligatures. ⛔ Removed rather than reduced — there is no correct amount of
  tracking for joined script. `textTransform: uppercase` goes with it: Arabic has no case, so
  one declaration was giving the two languages different emphasis.
- **🔴 `Pipeline` renders `loadError` IN PLACE OF the table** (row 9c). Pass it only the
  failure that means the LIST did not load — `/risk-profiles` passed its consolidated
  roll-up's refusal and blanked the site list, which is the state item 8 exists to prevent.
- **⚠️ Her walk is `docs/walk-acceptance.md`, one row per sentence** (row 9d). The quoted
  column is sliced from `docs/owner-walk-2026-12-10.txt` at run time, so a row cannot
  shorten, merge or soften what she wrote; a `done` row that names no proof is refused.
- **⛔ The recorded register is copied into each module's paper BY SCRIPT** (row 9e) —
  `docs/modules/*.md`, section «قرارات مسجَّلة لهذا المديول». A hand copy is a second home
  for one fact. ⚠️ Prose sections count too, or «ينتظر الاستضافة» and its two siblings are
  the three that vanish.
- **🔴 No live deadline is computed from a number in this source** (message 74 row 9, module
  2 quality criterion 5). `SLA_REGISTRY` is the SEED's baseline; `resolveDueAt` REFUSES
  (`SLA_POLICY_NOT_IN_FORCE`) when no policy row is in force rather than falling back to it.
  ⚠️ `check:sla-numbers-in-code` declares the two DISPLAY readers and checks the seed
  baseline structurally — a number beside a bar is a label, a number a date is counted from
  is the defect.
- **⛔ Module 2 §٤.٥'s four deadlines have a PLACE and no figure** (message 74 row 8).
  `statutory-deadline-places.config.ts` carries the code, the name and the act that starts
  the clock; the figure and the article are the OWNER's to enter on the provider's screen.
  ⚠️ And the KIND is not asserted either where the paper does not state the unit — «٣
  للمطالبات» says only «٣», and working days against calendar days is a Thursday against a
  Sunday. ⛔ The screen says «لم تُدخَل بعد», never a dash: «—» reads as «there is none».
- **🔴 The repo's comment markers never reach a reader** (message 74 row 7l).
  `check:seeded-arabic-markers`, budget ZERO: five seeded descriptions carried ⛔ or ⚠️ into
  Arabic a broker reads on a picker, where ⛔ is a prohibition sign beside a description.
  ⚠️ A marker in a COMMENT is what they are for and is not a finding.
- **⚠️ And a placeholder must not suggest a value the api refuses** (row 7l): `licensedRole`'s
  example was verbatim the string module 0 item (g) migrated out of that column.
- **🔴 A per-factor ready list is checked PER FACTOR** (message 74 row 7k, decision 167/12).
  A single union over all six lists accepts the deductible's reason under coverage, which
  relocates the defect a ready list removes. The check lives where the factor's NAME is in
  hand — the normaliser, not `class-validator`.
- **⛔ And `rationaleFactors` has TWO stored shapes with nothing migrated** (row 7k): six
  strings before the ruling, `{ code, note? }` after. `rationaleFactorView` resolves both and
  is shared by the document and the screen, so the two cannot describe one recommendation
  differently. ⚠️ A code the list no longer carries reads as the code, never as blank.
- **🔴 A COMPUTED `type` on an input is still a native date control** (message 74 row 7j).
  `check:native-date-inputs` matched a literal `type="date"` and reported ZERO against a
  budget of ZERO while four screens shipped `type={opts.type ?? 'text'}` and drew the
  browser's `mm/dd/yyyy` on an Arabic page. ⚠️ Found by reading a SCREENSHOT. ⛔ The three
  remaining computed types are a DECLARED SET, each kept honest by a closed union in `tsc`.
- **⚠️ A capture of a PLATFORM screen needs `shotAuth`'s `extraCodes`** (message 74 row 7j):
  `permissionsForRoles` is generated from the seeded OFFICE roles, and an office-scoped grid
  cannot express `provider.office.register`. ⛔ Never a way to hand a role a code it lacks.
- **🔴 A rating grade is meaningless without its agency** (message 74 row 7i, measured
  2026-12-16). AM Best's «A»
  is its third grade and S&P's is its sixth; the grade picker is empty until an agency is
  chosen, and changing the agency BLOCKS the save until a grade on the new scale is picked —
  a blank field here means «leave it alone», so the stale symbol would otherwise survive.
- **🔴 A Latin symbol inside Arabic text needs a directional isolate** (message 74 row 7i).
  «A++» renders as «++A» under RTL because bidi gives a trailing `+`/`-` the paragraph's
  direction. Wrap it in U+2066…U+2069 (or `<bdi>` where a node is allowed) and ⚠️ assert the
  isolate, not the text: the DOM string is identical either way and only the rendering differs.
- **🔴 A reason and the state it explains are ONE write** (message 74 row 7h). Two writes is a
  window in which a submission is `DECLINED` with no reason, and the database CHECK cannot
  catch it because the second write is the one that sets it. ⟶ The decline panel collects the
  reason BEFORE the transition.
- **🔴 And a reason nobody can find on the screen is a column, not a record** (row 7h): the
  read-back resolves through the same retire-able register, and shows the stored CODE when no
  row answers to it — otherwise a decline WITH a reason reads exactly like one without.
- **⛔ A closed list never replaces a narrative a person reads** (message 74 row 7g).
  `Claim.causeOfLoss` is HIGHLY_CONFIDENTIAL and may name an injured person; the picker is a
  reporting CATEGORY beside it, optional where the narrative is required, and ⛔ not validated
  against the register — a retired code would make a correctly-filled form unsubmittable.
- **🔴 A new reference list goes into `reference-tables.spec.ts` in the same commit**
  (message 74 row 7g). `BUSINESS_SIZES` was added to the schema and the seed in row 7b and not
  to that spec, so its rules were silent about one of the nine for two rows. ⚠️ A
  no-consequence description must carry the clause «لا يترتّب», which that spec checks by name.
- **🔴 The country register is GENERATED from ISO 3166-1, and its Arabic is CLDR's**
  (message 74 row 7f). `packages/db/prisma/seed-data/countries.generated.ts`, 249 rows,
  derived by `generate-countries.mjs` from Node's own ICU. ⛔ Never edit it by hand —
  `check:iso-3166-countries` re-derives it and refuses a drifted row by name. ⚠️ It compares
  ROWS, not bytes: prettier formats a generated file like any other, and a gate that fails on
  formatting gets re-run and then ignored.
- **🔴 A field that becomes a `PickList` keeps decision 176's mark** (message 74 row 7f).
  `fieldProps` is an `<input>` spread and cannot go on a picker, so pass `invalid` and
  `describedBy` by name — otherwise a refused field renders its sentence under an unmarked
  control, and only a decision-176 test can see it.
- **⚠️ A placeholder row is a CODE and a NAME** (message 74 row 7f). `NA` is Namibia, and the
  code-only guard in `reference-tables.spec.ts` was refusing a real country. ⛔ Narrow such a
  guard structurally, never by exempting the list it fires on.
- **🔴 `PickList` draws NO visible label** (message 74 row 7e). Its `label` prop is an
  `aria-label` on the option group and a visually-hidden label on its search box — a field that
  replaces an `<input>` with a `PickList` must keep a visible `<span>` above it, or the options
  sit between their neighbours with nothing naming them. ⚠️ A `<span>`, not a second `<label>`.
- **🔴 A NARROW PICKER ROUTE IS PINNED IN `route-role-reach.spec.ts`** (message 74 row
  7e). Three were not — `business-sizes`, `cities` and `currencies` — while `banks`' own
  docblock had said since message 71 that the admitted set is pinned BY NAME «because who can
  read the office's bank register is the kind of answer a count cannot hold». ⚠️ Two routes
  with the same gate get two rows: a set written once for both is a count wearing a set's
  clothes.
- **⛔ Every reference-data route that feeds a picker filters `isActive`** (message 74 row 7e):
  `banks()`, `cities()`, `currencies()` and `all()`. It was in one of the four, which made
  «a reference row is RETIRED, never deleted» true of one of the nine lists.
- **⚠️ A pick-list over a register the engineer cannot verify FALLS BACK to typing**
  (message 74 row 7d, `bankName`). The CBJ's licensed-bank list moves with every merger and
  licence, so a closed list over a register nobody populated is a field a reader cannot fill AT
  ALL — where before they could type it. ⚠️ The empty-register case gets its own test, not a
  comment: measured 2026-12-15, `GET /reference-data/banks` answering `[]` leaves
  `[name="bankName"]` visible and typable.
- **🔴 A prospect's location is two levels** (message 74 row 7c): the GOVERNORATE is picked from
  the twelve (`GET /reference-data/cities`) and `Prospect.locationArea` beside it stays typed. The
  recorded reason for leaving the whole thing free — «a closed governorate list would drop
  العبدلي» — was right about the wrong level: العبدلي is an AREA of Amman. ⛔ Nothing is migrated,
  and the DTO stays `@IsString()`, because a narrowing of what the SCREEN offers must not make
  every pre-existing row unsaveable.
- **🔴 A reference row is RETIRED, never deleted** (message 74 row 7b). All nine reference tables
  carry `isActive`, default true: a bank that merges, a currency that is withdrawn or a legal form
  a law retires is still on records already written, so the picker stops offering it and everything
  recorded keeps reading. ⛔ And `BusinessSize` ships its four tier NAMES without thresholds — the
  products instruction art. 2/ب defers the definition to Central Bank circular 2513/3/28, which is
  not in this repository, so each row's description says whose the figure is and none is invented.
- **🔴 Module B's field census is GENERATED, not declared** (message 74 row 7).
  `npm run census:module-b` writes `docs/module-b-field-census.md` from the screens —
  **measured 2026-12-15: 413 control sites, 250 distinct fields, 0 undecided, 62 of them pick-lists
  (52 already, 10 owed)** — and `check:module-b-census` refuses both an undecided field and a stale
  file. ⚠️ The population is every text control AND every `<Select>`: a select IS a field whose
  value set is known, and leaving them out made the first census silent about the half of the work
  already done. ⛔ The unit of decision is the FIELD, with its routes listed, and every `free text`
  row says why.
- **🔴 What the hosting decision unblocks is `docs/waiting-on-hosting.md`** (message 74 row 6) —
  eight items, measured from the code rather than transcribed, each with its site and what the
  system does today while it waits. Not one of them is broken: every one is built and says it is
  waiting. ⛔ It also names what waits on the OWNER instead (the mandatory certificate's form, the
  GitHub plan, the hosting place itself), which is what the paper is usually asked.
- **🔴 `Button` emits `data-variant`** (message 74 row 6), so «which control is the primary one» is
  assertable. The fill is a CSS custom property resolved by a class, and the eye-gates measure
  size, overlap and position rather than hierarchy — so until this there was no way to prove a
  screen's own sentence («verify first») was matched by its controls. ⛔ No styling reads it.
- **🔴 A pressable card is `OpenableCard`** (message 74 row 5), not a bare `<button>` on a screen
  and not `Button` or `Tile`. Decision 195 ruling 2 — «every stage and every card is pressable» —
  and `check:raw-controls` refusing a screen's improvisation is what produced the primitive. The
  insurer directory's card opens a `SidePanel` whose values are a `<dl>`: every value labelled by
  the markup, the e-mail as `mailto:`, the phone as `tel:`, the website in a new tab with
  `rel="noopener noreferrer"`. ⛔ A website with no scheme is shown and NOT linked — a bare host in
  an `href` is a relative path, and the browser navigates inside this product.
- **🔴 «+ إضافة شركة تأمين» is at the top edge of `/insurers` AND `/insurer-directory`** (message
  74 row 4). The capability was never missing — `OFFICE_ADMINISTRATOR` holds `insurer.create` and
  `POST /insurers` shipped with the insurer CRUD batch — but the control was a bare link INSIDE the
  filter bar, which is why the owner's walk reads «بس في بحث ما في طريقة أضيف اي شركة». ⛔ And the
  per-line insurer forms do NOT exist: **measured 2026-12-15** on `schema.prisma`, there is no
  `FormTemplate`, no `FormField` and no table linking a company to a form by insurance line, so
  nothing is shown on an insurer's record. That measurement is recorded in
  `docs/modules/module-05-insurers-agreements-and-forms.md`, not fixed here.
- **🔴 The national-ID reveal is an action in the record, not a sidebar destination** (message 74
  row 3). `/employees/reveal` is gone. The reveal lives in `/customers/[id]` and `/employees/[id]`
  for a reader who can open the file; the one reader who CANNOT — `employee.national-id.reveal` is
  held by a role with no `employee.read` — gets `EmployeeRevealSearch` on `/employees`, whose nav
  entry is an ANY-OF over the two codes (decision 170 ruling 1). ⛔ It is an early return rather
  than a section: everything below it reads `listEmployees()`, which 403s for that reader, and an
  empty register frame would tell a compliance officer the office employs nobody.
- **A customer's mandate (module 4) is asked for by a link to the customer's own page**, `/customer-page#<token>`.
  Without a connected mailbox nothing is sent; `ENABLE_DEV_RESET_TOKEN=true` outside production returns the
  link in the answer of `POST /mandates` (`devLink`), which is how a walk opens the page. The link's life is
  the office's own row `SLA-MANDATE-LINK-EXPIRY` on the durations screen. The office reads it on
  «التفويض» in the customer's file, `/mandates`, and the text tabs of `/consent-text`; the demo seeder and the
  top-up both leave papers, waiting requests and one withdrawal (`seed-demo-mandates.ts`), and never an answer
  given in the customer's place. ⚠️ Placement and claims read mandates and may not open the customer's file: `/mandates?customer=<id>` is the same tab
  without the file round it. `GET /mandates` answers `counts` for its three views with every page.
  The walk is `docs/module-04-walk.md`. `scripts/live-e2e.sh` exports `APP_BASE_URL` so the link opens on its own web server.
- **🔴 A customer's consents and DSRs are panes IN the customer file** (message 74 row 2).
  `CustomerConsentsPane` and `CustomerDsrPane` are gated on `consent.manage` and `dsr.log` — the
  codes `GET /consent-records` and `GET /dsr` already require — so a reader without the code never
  sees the tab, and the pane itself refuses a hand-typed `?pane=consents` as well. `/consent` and
  `/dsr` stay as the office-wide queue. ⚠️ Both of those screens now read `?customerId=` as their
  initial filter: the customer file's counted `consents` tab has linked to `/consent?customerId=`
  since message 71, and that screen never read it — so the reader arrived at the whole office's
  register with a count beside the tab that belonged to one customer. A link can be dead without
  being broken, and `api-hrefs-resolve.py` cannot see it because the screen does exist.
- **🔴 A half-filled customer form never goes in browser storage** (message 74 row 1).
  `CustomerOnboardingDraft.payloadEnc` is the onboarding wizard's resumable draft, and it is a
  TABLE rather than `localStorage` because the form collects `nationalId`, the contact pair and
  every UBO's national ID — Highly Confidential by name in
  `ibms-brain/meta/lex/sensitive-data-handling.md`, whose rationale refuses "an unencrypted,
  wide-retention, wide-access channel". Browser storage is all three at once, and `sessionStorage`
  would have passed a reload test while failing the request that produced the feature ("later, at
  leisure"). ⚠️ It is **one encrypted column for the whole payload**, not a mirror of `Customer`'s
  three: this register encrypts COLUMNS, and a draft's nested UBO array is not one — so the
  mirrored shape would leave every beneficial owner's id in the clear inside the Json beside the
  three that were encrypted.
- **Key management.** `PII_ENCRYPTION_KEYS` (`keyId:base64key,...`) and
  `PII_ENCRYPTION_ACTIVE_KEY_ID` — see `.env.example` for the exact format and a
  rotation walkthrough. `GET /security/encryption-keys` (SYSTEM_SECURITY_ADMINISTRATOR
  only — the key-custodian role) returns key ids and active/retired status, never key
  material. Every encrypt/decrypt call writes an `AuditLogEntry`
  (`AuditAction.ENCRYPTION_KEY_USED`) recording which key/field/operation was used —
  never the plaintext or ciphertext.
- **TLS.** `securityHeaders()` middleware (`apps/api/src/common/`) sets HSTS and rejects
  any request that didn't arrive over HTTPS; `main.ts` refuses to boot if
  `DATABASE_URL` lacks `sslmode=require`/`verify-ca`/`verify-full`. Both gate on
  `NODE_ENV=production` only — local dev and CI have no TLS termination in front of
  them.
- **Encryption at rest (database + document store).** Not yet configurable — this repo
  has no chosen deployment platform (see § Deployment below) and no document-upload
  service behind `Document.storageRef` yet. Tracked as a deferred requirement in the
  design doc above: whichever managed Postgres/object-store this project deploys to
  must have encryption at rest enabled as part of that provisioning decision.

## Data masking, secure sharing & environment separation (Part 10.4-10.6)

- **Masking + justified drill-down.** `maskTrailing()` (`apps/api/src/common/masking.util.ts`)
  produces a last-4-visible masked string for list-view display.
  `SensitiveFieldRevealService` (`apps/api/src/modules/security/`) wraps that together
  with `EncryptionService.decrypt()` and a required, audited justification (`READ`
  `AuditLogEntry`, `isSensitiveDataAccess: true`, reason recorded — never the plaintext)
  — the only sanctioned way to get a real (unmasked) value back.
- **Secure data-sharing channel.** `DataSharingApproval.classification`/`channel`
  (new columns, migration `20260826140000_...`) plus `assertSecureChannel()`
  (`apps/api/src/modules/security/secure-channel.util.ts`) reject a CONFIDENTIAL/
  HIGHLY_CONFIDENTIAL share picked over `UNENCRYPTED_EMAIL`/`POSTAL_MAIL`/
  `OTHER_UNSECURED`.
- **Watermarking + export/print restriction.** `assertExportAllowed()`/
  `buildWatermarkText()` (`apps/api/src/modules/security/document-export.util.ts`)
  enforce that a HIGHLY_CONFIDENTIAL `Document` export/print carries a watermark, using
  the existing `AuditAction.EXPORT`/`PRINT` values.
- **Privacy-by-default forms.** `assertNoPresetSensitiveDefaults()`
  (`apps/web/lib/forms/privacy-by-default.ts`) throws if a form's initial values
  pre-populate a listed sensitive field.
- **Non-production data.** `synthesizeEntityFields()`/`synthesizeSensitiveValue()`
  (`apps/api/src/modules/security/synthetic-data.util.ts`) replace `-- ENCRYPT` field
  values with same-shape random data, for seeding Dev/Test/UAT without real PII.
  `.env.uat.example` + docker-compose's `db-uat` service give UAT its own local
  database, separate from `db`/`db-test`.

## Logging (Part 10.3/10.4)

`apps/api` uses **pino** (`nestjs-pino`) for structured operational logs — request
traces, debug output, error stacks. Config is one pure, unit-tested function,
`buildLoggerParams()` in `apps/api/src/common/logging/logger.options.ts`
(wired by `LoggingModule`, and `app.useLogger()` in `main.ts` so every
`@nestjs/common` `Logger` call routes through it too).

- **This is not the audit trail.** The immutable business `AuditLogEntry`
  (`apps/api/src/modules/audit`, Postgres, DB-level immutability trigger) is the
  legal/compliance record. These logs are for engineering incident triage.
- **Bodies are never logged.** The custom `req`/`res` serializers emit only
  `id` / `method` / `url` / `remoteAddress` / `user-agent` and `statusCode` — no
  headers, no request/response body, ever. On top of that, `redact` scrubs
  `Authorization`/`Cookie` and known secret/national-ID/contact-field keys to
  `[redacted]`. This is the mandatory `ibms-brain/meta/lex/sensitive-data-handling.md`
  rule ("a logging pipeline is exactly such an unencrypted, wide-retention,
  wide-access channel").
- **No customer in it.** A request's address is logged as its path and the NAMES of its filters
  (`/customers?search&page=2`); what was typed into a search never is. An e-mail, a telephone or a
  national number inside a sentence or an error is cut out on the way (2026-12-28).
- **Correlation.** Every request gets an `x-request-id` (reused from the inbound
  header if present, else generated) echoed on the response and attached to every
  log line for that request, plus `userId` (id only, never email) once
  authenticated. `/health*` probes are not logged.
- **Where it goes.** Console only in local dev (pretty-printed). `NODE_ENV=production`
  — or `LOG_TO_FILE=true` anywhere — also writes daily-rolling JSON to
  `LOG_DIR` (default `<repo>/logs`): `api.<date>.<n>.log` (all levels, ~14 kept)
  and `api-error.<date>.<n>.log` (errors, ~30 kept). `LOG_LEVEL` (default
  `debug` dev / `info` prod) sets the floor. Under vitest the logger is forced
  silent with no transports or files. See `logs/README.md`.

## Scope status & known gaps

**Both sections moved to [`docs/scope-and-gaps.md`](docs/scope-and-gaps.md) on 2026-10-30** — 11,434 lines, 94% of this file, which a person who had just cloned the repository had to scroll past to reach anything useful.

Read it before assuming anything is or is not built, and read its opening box first: **every absence claim there carries the date it was measured, and one older than the current module is re-measured rather than believed.** This file once said the Policy module was not built while it shipped twelve routes.

🔴 **A GENERATED DOCUMENT IS STREAMED AND NEVER STORED — measured 2026-11-15.** All three of
`policy_schedule_summary`, `recommendation_report` and `certificate_of_insurance` render a PDF and
return a buffer; the routes return a `StreamableFile`, and **none of them writes a `Document` row,
an audit entry, or any other record.** On dev the `Document` table has never held a
certificate-of-insurance row, because the act has never created one. ⟶ So *"the row the
`ISSUE_CERTIFICATE` act creates"* does not exist, which is what stopped OWNER DECISION 128's
renewal stamp from shipping (message 40 §1.2): its sixth issuance act has nothing to stamp.
⛔ **Do not add a `Document` write to make a feature fit** — persisting certificates is a product
decision with a retention consequence, and it is the owner's.

**And decision 128's server half is built and UNMERGED on `module-1/decision-128-wip`**, stopped at
exactly that point. Resume there rather than starting again, and read
[`docs/module-1-decision-128-sizing.md`](docs/module-1-decision-128-sizing.md) first. Neither
database holds its migration.

🔴 **AND NOTHING IN THIS API STORES BYTES AT ALL — measured 2026-11-15.** `Document.storageRef` is
supplied by the UPLOADER (`document.service.ts`, `create-document-version.dto.ts`), so **every
`Document` row today is a pointer with no content behind it.** OWNER DECISION 142 rules that every
issued certificate is stored as a file with a `Document` row carrying the renewal stamp, and that
until a storage service exists **the bytes live in the database itself** — which makes it a new
capability rather than a column. Not built; it ships with decision 128, whole or not at all.

🔴 **A SHORTLISTED INSURER IS NOT A SENT REQUEST — OWNER DECISION 167/11, 2026-11-30.**
`RFQInsurer.status` starts `READY_TO_SEND` («جاهز للإرسال») and `sentAt` is **NULL** until an
officer presses «وضع علامة أُرسل» for **that company** (`POST /rfq-insurers/:id/mark-sent`).
Before this, shortlisting an insurer recorded the request as SENT to them at that second, so every
figure built on «sent» — the follow-up clock, the insurer response time, the performance report —
started at the moment of SHORTLISTING.

Three things somebody touching this has to know:

- ⛔ **`sentAt` is nullable and `RFQInsurer_sent_carries_its_time` makes the pairing structural**:
  `READY_TO_SEND` ⟺ no send time, every other status ⟺ a send time. A direct insert naming a
  status must name the time — thirteen api e2e fixtures did not, and the column DEFAULT that used
  to cover them is gone.
- ⛔ **SENT is not a target of `POST /rfq-insurers/:id/transition`.** Reaching it there would
  produce the status with no send time, which is the one state the constraint exists to refuse.
- ⛔ **A quote cannot be captured against an unsent row** (`QUOTE_NEEDS_A_SENT_REQUEST`), and the
  capture does NOT auto-mark the request sent: that would record a send which may never have
  happened. ⚠️ Art. 15/d still counts the **shortlist**, not the marked-sent set — the minimum is
  about how many companies the request GOES to, decided at creation.

🔴 **AND CLEARING A SANCTIONS MATCH AS A FALSE POSITIVE TAKES TWO PEOPLE — OWNER DECISION 167/6,
2026-11-30.** It is the **seventeenth** maker/checker pair: one holder of `sanctions-pep.screen`
records «مطابقة خاطئة» with the basis (`POST /screening/matches/:id/propose-clearance`) and a
SECOND records it, or a COMBINED office does both with a declared act.

- ⛔ **The CLEARANCE only.** A CONFIRMED match keeps the customer escalated and is the
  conservative outcome; requiring two people for it would leave a one-officer office unable to
  record a real hit.
- ⚠️ **Both halves are `sanctions-pep.screen`** — there is no second sanctions code, and minting
  one would land it with no roles (decision 131), leaving nobody able to clear a match. The
  consequence is recorded at `checker-roles.config.ts`: the DETECTIVE signal cannot fire for this
  pair, and `/settings/roles`'s dual-control table is what tells an office it is one person short.
- ⚠️ **A proposal can be WITHDRAWN, by its own author alone.** Without that, the wrong officer
  recording a false positive in a two-person office strands the match for good.

🔴 **AND `check:error-sentences`' ZERO WAS TRUE OF `.message` AND NOT OF THE PRODUCT — measured
2026-11-30.** `raw-server-text.py` counts `.message` reads and its budget is zero, so decision 172
read as finished. It was not: `/vendors/[id]` rendered `readiness.reasons.join(" ")` — the api's own
ENGLISH sentences — inside `vendNotReadyWithReasons: 'غير جاهز: {reasons}'`, and that census saw
nothing, because those reasons ride a **200 body**.

⟶ `scripts/measurements/server-prose-in-body.py` is the other half, wired into
`check:error-sentences`. It censuses every place a screen JOINS a server-sent array into visible
text and requires each to be declared **VOCABULARY** (codes, catalogue names, the office's own
words) or **PROSE** (sentences the server composed). 25 sites; the broker-facing PROSE budget is
**1** and may only fall.

- ⛔ **The kind is DECLARED, not detected.** «Contains a space» fails on
  `record.licensedCategories`, which joins «تأمين الحريق والأخطار الإضافية»; «ends in a full stop»
  would have passed `health.thresholdProblems`.
- ⚠️ **The one broker-facing survivor is `KycQueue`'s `hold.configurationProblems`** — sentences
  naming environment variables, on the queue a KYC officer works all day. NOT translated: her
  sentences are a broker's and these are a deployer's, so what that officer should be told when
  the hold policy is misconfigured is a **ruling**, not a build.

🔴 **AND THE OFFICE MANAGER MAY BE THE DATA PROTECTION OFFICER, WITH A WARNING AND A WRITTEN
REASON — OWNER DECISION 167/2, 2026-11-30.** The system warns in yellow, records an
acknowledgement AND a reason, and refuses nothing. ⚠️ The last three words of her ratified sentence
(«واكتب السبب») reverse a judgement this schema had recorded — that a reason box here would be
answered «I am one person» every time and become wallpaper. `dpoManagerCombinedReason` joins the
all-or-none CHECK, so a declaration is **five columns or none**. ⛔ The legal adviser's own written
answer still says the combination is impermissible, and that departure stays recorded in
`dpo-designation.config.ts` and `docs/deferred-register.md` — nobody should read this system as
compliant on the point.

🔴 **AND AN ACTIVE CUSTOMER WITH NO ONBOARDING CONSENT IS WARNED ABOUT ON THEIR FILE — OWNER
DECISION 167/8, 2026-11-30.** Yellow, above the consent control, and ⛔ it blocks nothing.
⚠️ Measured on dev the day it shipped: **697 active customers, 0 with a granted `KYC_AML`
consent** — so it fires on every active file in the demo, which is the warning working rather than
being noisy. The flag is a BOOLEAN on the customer's own payload, because `GET /consent-records` is
`consent.manage`'s and four holders of `customer.360-view.read` do not have it.

🔴 **A DOMAIN REFUSAL TRAVELS AS A CODE AND ARRIVES AS AN ARABIC SENTENCE — OWNER DECISIONS 178
AND 180, 2026-11-30. AND THE COUNT IS NOT YET ZERO.**

`apps/api/src/common/domain-refusal-codes.ts` declares the codes and a `refusal(code, message,
params)` helper (so `tsc` refuses an undeclared code at the throw); `apps/web/lib/i18n/domain-refusal.ts`
maps each to the sentence the engineer wrote for it. ⛔ The code travels and the sentence never
does — nothing on a screen may discriminate on the api's prose.

**Measured 2026-11-30, and `npm run check:error-sentences` prints it on every run: 460 refusals sit
in the three statuses decision 172 has no sentence for; 25 carry a code; 435 in 393 groups do
not,** and reach a broker as «حدث خطأ ما». The budget may only fall.

- ⚠️ **The mechanism is complete; the remainder is 393 sentences.** Every conversion is now a
  one-line `refusal(...)` wrap plus a sentence for that site.
- ⚠️ **A parametrised sentence is not a generic one** — that is decision 172's own device. A family
  shares a sentence only where the SLOT carries the specific fact; where it cannot, the site gets
  its own code (every customer-import refusal does).
- ⛔ **Six refusals carried a code before this** and have their own screen treatment; the gate
  counts them as coded and does not demand them in the two lists.
- 🔴 **AND `npm run check:demo-arabic` COUNTS THE REGISTER'S OTHER HALF — the Arabic
  that is neither a refusal nor a dictionary key.** Decision 180 ruling 4 is what keeps the
  words the owner's, and nothing checked the demo content the seeders post, which is what she
  actually reads on a screen. Measured when it was written: `docs/arabic-written-by-engineer.md`
  §٢٦ had registered its 24 sentences BY GROUP, quoting one member of each with «and four
  others» after it — **16 of the 24 had no row**. The table is generated from the seeder now,
  one row per sentence, and the gate fails in BOTH directions at a budget of zero: a sentence
  with no row, and a row quoting a sentence no seeder carries any more. ⚠️ Its population is DECLARED
  — `seed-demo-core.ts`'s Arabic predates the register and is named as out of scope with that
  reason printed on every run, so the figure is never quietly about older work.

🔴 **AND THE ARABIC FOR A REFUSAL IS THE ENGINEER'S NOW — OWNER DECISION 180, 2026-11-30.** The
standing rule against inventing an Arabic word is amended for **refusal and error sentences and
the small labels attached to them**, and decision 178's answer sheet is withdrawn. Every sentence
written under it is recorded in
[`docs/arabic-written-by-engineer.md`](docs/arabic-written-by-engineer.md) — site, cause, sentence
— for the owner's final walk. ⛔ The amendment stops there: legal article text, decided terms,
customer-facing printed paper and anything already ratified stay hers.

🔴 **AND `POST /auth/signup` IS CLOSED IN PRODUCTION — OWNER DECISION 140, 2026-11-15.** It was
`@Public()` and protected only by arithmetic: `soleOrganizationIdOrThrow` refuses while the
platform holds *more than one* brokerage office, and dev holds four. **On the one-office platform
this product is sold as, anyone on the internet got an account inside it.** The closure is in
`AuthService.signup()` via `selfSignupOpen()`, where it covers every caller rather than one
handler; production is a hard override that no environment variable reopens, and
`CLOSE_SELF_SIGNUP=true` closes it anywhere so the refusal is testable without pretending to be
production. ⛔ **Do not remove `@Public()` from the route** — 117 api e2e files create their users
through it, and removing the decorator would answer them 401 instead of telling them the door is
shut.

## Deployment

**Not decided.** Docker images build correctly and can run anywhere that accepts a
container; nothing here assumes AWS, Azure, Fly, Render, or any other target. Record the
decision in `ibms-brain/meta/designs/` the day it's made, and update this section in the
same change — including enabling encryption at rest on whatever managed database/object
storage is chosen (see § Security above).

  * 🔴 **Two checklist rows cannot be proven by one picture** — `check:message-73` compares the
    screenshots by BYTES, not by path, and it caught two of this message's own rows photographing
    the same pane. A second row needs a genuinely different state; the DARK theme is one the
    eye-gates already measure and a light capture cannot show.
  * ⛔ **The demo seeder's working week is declared effective TOMORROW, with the days unchanged** —
    a backdated week is refused by name, and changing the days would silently change what every
    deadline computed from tomorrow means for the owner's own demo office.
  * ⛔ **The inspection book is never seeded.** A row there is a deadline an office holiday
    actually moved, recorded on the timer at the moment the deadline was produced; writing one
    directly invents a record of an extension that never happened, on the one screen an inspector
    reads. Report the count instead.
  * ⚠️ **A seeder-part exemption is a SHAPE, not a name** — `seed-demo-part-c.spec.ts`'s «reads
    before it writes» check exempted one reporter BY NAME, so the second reporter to arrive was
    refused for not reading before a write it does not do. A step with no `postAs(` writes nothing.
  * ⚠️ **`seed:demo:topup` is the owner's to run** — it needs `DEMO_PASSWORD`, and `ensureActor`
    re-hashes every demo password on every run, so an invented value changes twenty credentials in
    silence. Name it and build everything around it.
