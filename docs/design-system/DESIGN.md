# وسيط 360 — DESIGN.md

> **Why this file exists, and what was and was not taken from the link the owner sent.**
>
> Her walk, sentences 163–165: *«في عندي رابط بدي اشوف التصاميم الي فيه … بتشوف أنسب تصميم ممكن
> ناخذه للنظام أو ممكن مش كل التصميم كامل ممكن جزء بيزبط ع النظام الي ناخذه و نطبقه عليه.»*
>
> The link resolves to **`github.com/VoltAgent/awesome-design-md`** — a collection of 134+
> `DESIGN.md` files extracted from well-known brands (OpenAI, Stripe, GitHub, Tesla…), each with a
> `preview.html`. Its own README states the purpose: *«Drop one into your project and let coding
> agents generate a matching UI»*, and *«Markdown is the format LLMs read best, so there's nothing
> to parse or configure.»*
>
> ## ⛔ WHAT WAS **NOT** TAKEN: ANYBODY ELSE'S LOOK
>
> Dropping another brand's `DESIGN.md` into this repository would overturn **owner decision 195
> ruling 1**, which approves FOUR boards — قائمة · ملف سجل · لوحة · إعدادات — committed as working
> pages at `docs/design-system/templates/`, and a palette sampled from a real comp. That decision
> is the owner's and is not an engineer's to replace with a palette borrowed from a car company.
> ⚠️ Her own sentence allows for a PART rather than the whole, which is what this is.
>
> ## ✅ WHAT WAS TAKEN: THE FORM
>
> The nine-section layout. Measured against it, `docs/design-system/README.md` already covered
> **seven** of the nine in its own words — and two were missing entirely: **Responsive Behavior**
> and the **Agent Prompt Guide**. Both are written below, from this product's own CSS and its own
> ratified rules. ⛔ Not a line of another brand's content is in this file.
>
> ⚠️ **AND READING IT CAUGHT A STALE MEASUREMENT OF OUR OWN.** The README's «Adoption rules»
> quotes figures taken at commit `abf868fd`, and every one of them is now wrong — see §7.

---

## 1 — Visual Theme & Atmosphere

**Calm and exact.** A navy structure, one blue for action, one amber mark at a time, generous
white space and tabular numbers. The product is Arabic-first and right-to-left for a licensed
insurance brokerage in Jordan; its reader is an employee doing regulated work, not a visitor being
persuaded.

Three sentences govern the whole system:

- **One system, every screen.** Every screen is built only from these tokens and components. A
  screen that styles its own button, table or input is a defect, not a variation.
- **Work, not navigation.** The rail is the only navigation. A home or a dashboard never repeats
  the rail as a grid of cards; it shows the person's work and the figures that matter.
- **Show the shape, then the number.** A figure with a trend gets a sparkline, a share gets a
  Ring, a ranking a BarList, parts of a whole a SegmentedBar. A wall of equal tiles is not a
  dashboard.

⛔ **No emoji, anywhere in the product.**

---

## 2 — Color Palette & Roles

Every value is a custom property in `apps/web/app/globals.css` (**215** of them). Both themes are
defined, and `check:token-contrast` holds every declared pairing to its WCAG floor in BOTH.

| role | token | used for |
|---|---|---|
| page ground | `--surface-page` | behind everything |
| content ground | `--surface-card` | cards, tables, panels |
| inset | `--surface-sunken` | wells, disabled fills |
| hover ground | `--surface-hover` | a hovered interactive surface |
| primary text | `--ink-primary` | the thing being read |
| secondary text | `--ink-secondary` | descriptions, quiet lines |
| caption | `--ink-muted` | provenance, captions |
| structure | `--brand-800` | the rail, headings |
| the one action fill | `--brand-600` + `--on-brand` | primary buttons, focus ring |
| brand text | `--brand-700` (`--ink-brand`) | links and brand-coloured words |
| the single mark | `--accent` | ONE at a time: the logo point, the active rail marker, the current stepper hub, a ring's end-point |
| status | `--{danger,warning,success}-{bg,ink,border}` | always with a WORD beside it |
| charts | `--chart-1` … `--chart-4` on `--track` | in order, never cycled |

⛔ **`--accent` is never text and never an area.** ⛔ **A status colour never stands alone** — the
word is what a colour-blind reader and a screenshot both carry.

⛔ **Muting is a colour, never an `opacity`.** `check:opacity-muting` holds that class at a budget
that may only fall (**50** today). Opacity composites text into whatever is behind it; a token
says what the colour is.

---

## 3 — Typography Rules

**Tajawal** (`--font-sans`) for everything. **Geist Mono** (`--font-mono`) only for a machine
reference under its own label.

| step | size | used for |
|---|---|---|
| `--text-display` | 36 / 800 | the ONE hero figure of a dashboard |
| `h1` | 28 | the record or screen name |
| `--text-2xl` | 24 | a figure that leads its card |
| `h2` / `--text-xl` | 22 | a section, a board's own heading |
| `h3` / `--text-lg` | 18 | a work card's subject |
| `h4` / `--text-md` | 16 | a sub-heading |
| `--text-base` | 14 | body |
| `--text-sm` | 13 | a quiet line under a subject |
| `--text-xs` | 12 | a caption or provenance line |

- Headings take `text-wrap: balance`.
- Numbers take `font-variant-numeric: tabular-nums`, so a column of figures lines up.
- 🔴 **`letter-spacing` IS NEVER APPLIED TO ARABIC.** Arabic is cursive — its letters join — and
  tracking forces the joins apart, so a tracked Arabic heading is drawn with broken ligatures.
  There is no correct amount of tracking for joined script. `text-transform: uppercase` goes with
  it: Arabic has no case, so one declaration would give the two languages different emphasis.

---

## 4 — Component Stylings

The primitive set lives in `apps/web/components/ui/`. A screen uses it; a screen does not
re-create it.

- **Button** — `primary` (`--brand-600` fill), `secondary` (the base shape: `--surface-card`, 1px
  border), `ghost` (transparent ground; what changes on hover is its ink), `danger`. Hover is
  moved through a CSS variable (`--btn-fill`), never an inline override, so a stylesheet rule can
  win against an inline declaration without `!important`.
- **Table** — sticky header, tabular numbers aligned to the end, status as a Badge, row actions
  behind «⋯», count and paging ABOVE the table, EmptyState and Skeleton inside the frame.
- **Pipeline** — the staged list the قائمة board renders: a stage strip, a paging line, a row that
  opens its detail beside it. A stage-less register omits `labels.stage` and the stage and
  days columns switch off; ⚠️ omitting `labels.action` switches the ACTION column off too, so a
  row carrying an action with no label is a control the product builds and never draws.
- **Field + TextInput / Select / DateField / MonthInput / PickList** — a labelled control. ⚠️
  `PickList` draws **no visible label**: its `label` prop is an `aria-label`, so a field that
  becomes a picker keeps a visible `<span>` above it.
- **KpiTile** — `hero` (the first tile is the subject, `1.4fr 1fr 1fr 1fr`) or `peers` (four
  equals). `peers` is not a style choice: under `hero`, the first of four peers is rendered 40%
  wider and asserts an importance nobody decided.
- **SidePanel** — where every create form opens (decision 195 ruling 2). ⛔ The data comes first.
- **WorkQueue** — the «شغلي اليوم» board: one card per piece of work, a 4px urgency rail on the
  leading edge, the COUNT as the figure, the subject at `--text-lg` clamped to two lines, the
  elapsed line quiet beneath it, and the act as a named pill.

**States, for every control:**

| state | what happens |
|---|---|
| hover | surface → `--surface-hover`, border → `--border-strong`, an interactive card lifts 2px |
| focus | a 2px `--brand-600` outline, offset 2px, on everything focusable |
| disabled | `--surface-sunken` fill and `--ink-muted` text — ⛔ readable, never faded with opacity |
| loading | a Skeleton at the real content's height; a busy Button keeps its label beside its spinner |
| empty | a sentence saying what is absent and what to do — ⛔ never a blank frame |
| refused | the sentence says what happened and what the reader does next, and names no id or code |

---

## 5 — Layout Principles

**Four boards and no fifth**, approved by owner decision 195 ruling 1 and committed as working
pages in `docs/design-system/templates/`:

| board | file | for |
|---|---|---|
| قائمة | `Main.dc.html` | a population: list first, create in a side panel |
| ملف سجل | `Record.dc.html` | one record: its name, status, facts, acts, then panes |
| لوحة | `Dashboard.dc.html` | figures: a period control, filters on one line, tiles, then charts |
| إعدادات | `Settings.dc.html` | a tab strip over several panels |

`check:section-5-worklist` reads every `page.tsx` under `app/(app)` and **refuses** a route that
is neither on a board nor declared with its reason, in both directions. Measured: **111 routes ·
100 on a board · 11 declared.**

**Spacing — five steps only:** `--space-1` 4 · `--space-2` 8 · `--space-3` 12 · `--space-4` 16 ·
`--space-5` 22. Lay out with grid/flex `gap`, ⛔ never per-element margins. Content sits on a
12-column grid up to `--content-max`.

**The shell.** The navy rail on the START side (right in Arabic), `--sidebar-width` open and
`--sidebar-width-collapsed` closed; a top bar with breadcrumb, bell, language and theme; then the
board. ⛔ A page is never longer than a screen and a half — a long record becomes tabs.

---

## 6 — Depth & Elevation

| radius | on |
|---|---|
| `--radius-md` | controls |
| `--radius-lg` | cards, tables, work cards |
| `--radius-xl` | KPI tiles |
| `--radius-full` | badges, pills, stepper nodes |

| shadow | on |
|---|---|
| `--shadow-sm` | a card at rest |
| `--shadow-md` | a hovered interactive card, a menu |
| `--shadow-lg` | dialogs and toasts |

Borders: `--border-default` for a frame, `--border-subtle` for a row divider,
`--border-strong` on hover.

**Motion — it explains, once.**

| duration | for |
|---|---|
| 120ms | colour and border changes |
| 180ms | a hover lift |
| 320ms `cubic-bezier(0.2, 0.8, 0.2, 1)` | anything that opens, unfolds or collapses — the rail, a rail group, a side panel, a toast |
| 640ms | a chart drawing in on first view (bars grow from the start edge, 80ms stagger) |
| 700ms | a KPI figure counting up |
| 900ms | a sparkline drawing |

⛔ **Nothing loops** except the current-step hub. The logo draws itself on the sign-in screen only.
⛔ **Under `prefers-reduced-motion: reduce` all of it is instant** — a single block in
`globals.css`, not a per-component opt-in.

⛔ **A lift is a shadow and a border, never a `transform`.** A `translateY` on a link inside a
scrolling list drags the row out from under the pointer on slow hardware, and reduced-motion would
then have to undo it; a shadow needs no exception.

---

## 7 — Do's and Don'ts

**Content**

- ✅ Arabic first. Every string comes from the dictionary or a ratified annex.
- ⛔ **No Arabic word is invented in a component or a screen.** Where a label has no approved
  Arabic, leave the cell empty and report it. Refusal and error sentences are the one exception
  (decision 180 ruling 1) and every one is registered in `docs/arabic-written-by-engineer.md`.
- ⛔ **Never show an internal id or a permission code.** Name a record by what a person
  recognises: the customer's name, the policy number, the insurer's Arabic name.
- ✅ Western digits. Money `JOD 12,447.000`, never broken across lines. Dates `31/12/2028` on
  screens; printed documents keep the month name. Provenance under every figure: «كما في …».
- ✅ A button is a verb that says what happens — «تسجيل الإقرار», not «حفظ». A create control
  names its object: «+ مطالبة جديدة», ⛔ never «+ جديد».
- ⛔ **A missing legal figure says «لم تُدخَل بعد», never a dash.** «—» reads as «there is none».

**Structure**

- ✅ The data comes first; the create form opens in a side panel from a control at the top edge.
- ✅ Filters on ONE grid line at ONE level — `FilterBar`, never a row of hand-stacked labels.
- ⛔ A control a role cannot use **does not exist on their screen** — not greyed, not disabled.
- ⛔ Two copies of one fact never share a viewport (decision 153 ruling 1).

**Measured adoption — 2026-12-16, and these figures replace the ones taken at `abf868fd`:**

| | at `abf868fd` | today | |
|---|---|---|---|
| raw `<button>` in screens | ~420 | **216** | `check:raw-controls`, a falling budget |
| inline `style={{…}}` in screens | ~1,190 | **609** | `check:inline-styles`, a falling budget |
| `Button` | ~40 uses | **78** screens | |
| `FilterBar` | «no page at all» | **24** screens | |
| `Ring` · `BarList` · `SegmentedBar` · `Pagination` | «no page at all» | 2 · 2 · 1 · 1 | still the thinnest adoption |
| `PageHeader` | 26 of 111 | **20** of 111 | ⚠️ it FELL, and that is correct |

⚠️ **`PageHeader` falling is the interesting one.** The four boards draw their own heading, so a
page that still calls `PageHeader` is a page not yet on a board — the figure going DOWN is the
conversion working, and a reader of the old paragraph would have read it as regression.

---

## 8 — Responsive Behavior

⚠️ **Two breakpoints, and they were documented nowhere until this file.** Both live in
`apps/web/app/globals.css`.

| breakpoint | what changes | why |
|---|---|---|
| `max-width: 64rem` (1024px) | `[data-app-shell]` stops being a fixed-height scroll container (`height: auto`, `overflow: visible`) and `[data-app-content]` scrolls with the document | below a laptop the shell's own scroller traps the page; the document should scroll |
| `max-width: 720px` | every `[data-form-cell]` spans all 12 columns | a two-column form at phone width gives each field half a line, which no label survives |

Everything else is fluid by construction rather than by breakpoint: the content grid is 12 columns
up to `--content-max`, cards are laid out with `grid`/`gap`, and a wide table scrolls inside its
own container so the page body never scrolls sideways.

⛔ **The rail does not become a drawer at a breakpoint.** It collapses by the reader's own control
(`--sidebar-width-collapsed`), which is a choice they keep, not a width guessing for them.

---

## 9 — Agent Prompt Guide

Paste this when asking an agent for a screen in this product.

> Build this screen for **وسيط 360**, an Arabic-first (RTL) system for a licensed insurance
> brokerage in Jordan.
>
> **Use only the design system.** Every colour, size, radius, shadow and spacing value is a CSS
> custom property from `apps/web/app/globals.css`. A literal value is a defect. Every control is a
> component from `apps/web/components/ui/` — `Button`, `Field` + `TextInput`/`Select`/`DateField`,
> `Table`, `Pipeline`, `SidePanel`, `Badge`, `KpiTile`. ⛔ Do not write a raw `<button>`,
> `<input>` or `<select>`.
>
> **Pick ONE of four boards** from `apps/web/components/templates/` and build the whole screen on
> it: `ListPage` (a population), `RecordPage` (one record), `DashboardPage` (figures),
> `SettingsPage` (a tab strip). There is no fifth board. If none fits, say so rather than
> inventing one.
>
> **Shape:** the data comes first; the create form opens in a `SidePanel` from a named control at
> the top edge («+ مطالبة جديدة», never «+ جديد»); filters sit on one grid line via `FilterBar`;
> the count and paging go ABOVE the table; a page longer than a screen and a half becomes tabs.
>
> **All four states, always:** loading (a Skeleton at the real height), empty (a sentence saying
> what is absent and what to do), refused (a sentence saying what happened and what the reader
> does next), and populated. ⛔ Never a blank frame.
>
> **Words:** every string comes from `apps/web/lib/i18n/translations/`. ⛔ Do not invent an Arabic
> word; if a label has none, leave it and report it. ⛔ Never render an internal id or a permission
> code — show the name a person recognises. No emoji. Western digits; money as
> `JOD 12,447.000`; dates `31/12/2028`.
>
> **Typography:** ⛔ no `letter-spacing` and no `text-transform: uppercase` on Arabic — the script
> is cursive and tracking breaks its joins.
>
> **Motion:** 320ms `cubic-bezier(0.2, 0.8, 0.2, 1)` for anything that opens; 180ms for a hover
> lift, done with shadow and border rather than `transform`; everything instant under
> `prefers-reduced-motion`.
>
> **A control the reader's role cannot use must not be on their screen at all** — not disabled,
> not greyed.

---

## How this file is kept true

⛔ **It is not a wish list.** Every figure in it is measured, and the gates that hold them are
named beside them: `check:section-5-worklist`, `check:raw-controls`, `check:inline-styles`,
`check:opacity-muting`, `check:token-contrast`, `check:four-states`, `check:labels`. Run
`npm run check:screen-pass` and the whole bundle answers.

⚠️ **A figure here that has gone stale is the defect this file was written after finding.** The
«Adoption rules» paragraph in `README.md` carried numbers that were wrong by roughly 2× for an
unknown number of weeks, and nothing could see it, because no gate reads prose. If you quote a
number in this file, date it.
