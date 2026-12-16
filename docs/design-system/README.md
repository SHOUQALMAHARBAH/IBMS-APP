وسيط 360 نظام عربي أولاً لمكاتب وساطة التأمين المرخّصة في الأردن. هذا هو نظام الشكل الواحد الذي تُبنى منه كل شاشة: ألوان المنتج وخطّه ومسافاته كما هي في الكود اليوم، ومكوّنات بشكل واحد، وحركة هادئة لها معنى. القواعد التالية بالإنجليزية للمهندس.

## Principles

- **One system, every screen.** Build every screen only from the tokens and components here. A screen that styles its own button, table or input is a defect, not a variation.
- **Work, not navigation.** The sidebar is the only navigation. A home page or a dashboard never repeats the sidebar as a grid of cards; it shows the person's work and the figures that matter.
- **Show the shape, then the number.** A figure that has a trend gets a sparkline; a share gets a Ring; a ranking gets a BarList; parts of a whole get a SegmentedBar. A wall of equal tiles is not a dashboard.
- **Motion explains, once.** Things move to show where something came from or what changed: a group opens, a panel unfolds under the answer that caused it, a figure counts up the first time it appears. Nothing loops except the current-step hub. Everything respects `prefers-reduced-motion`.
- **Calm and exact.** Navy structure, one blue for action, one amber mark at a time, generous white space, tabular numbers.

## Content fundamentals

- Arabic first, right to left. Every string comes from the translation dictionary or a ratified annex; **no Arabic word is invented in a component or a screen**. Where a label has no approved Arabic yet, leave the cell empty and report it.
- Address the person by role and name as the product already does («مرحباً، رامي ناصر جميل الخوالدة»). Buttons are verbs that say what happens («تسجيل الإقرار», «إرفاق المراسلة»). After a save, a Toast says «تم الحفظ».
- Western digits everywhere. Money: `JOD 12,447.000` (code, thousands separator, three decimals), never broken across lines. Dates on screens `31/12/2028`; printed documents keep the month name. Provenance under every figure: «كما في 22/11/2026».
- Never show an internal id or a permission code. Name records by what a person recognises: customer name, policy number, insurer name in Arabic.
- No emoji.

## Visual foundations

**Color.** `surface-page` behind everything; content on `surface-card`; insets on `surface-sunken`. Text is `ink-primary`, descriptions `ink-secondary`, captions `ink-muted`. Headings and the rail are `brand-800`. The one interactive fill is `brand-600` with `on-brand` text; brand text is `brand-700` (`ink-brand`). `accent` (amber) is ONE MARK AT A TIME — the logo point, the active rail marker, the current stepper hub, a ring's end-point — never text, never an area. Status uses the semantic pairs (`*-bg` + `*-ink` + `*-border`) and always carries a word. Charts use `chart-1`…`chart-4` in order, never cycled, on `track`. Both themes are defined; every pair above holds contrast in both.

**Type.** Tajawal (`--font-sans`) for everything; Geist Mono (`--font-mono`) only for machine references under their own label. Scale: `h1` 28 · `h2` 22 · `h3` 18 · `h4` 16 · `text-md` 16 · `text-base` 14 · `text-sm` 13 · `text-xs` 12, and `display-figure` 36/800 for the one hero number of a dashboard. Headings `text-wrap: balance`. Numbers `font-variant-numeric: tabular-nums`.

**Spacing.** Five steps only: `space-1` 4 · `space-2` 8 · `space-3` 12 · `space-4` 16 · `space-5` 22. Lay out with grid/flex `gap`, never per-element margins. Content sits on a 12-column grid up to `content-max`.

**Radius and elevation.** Controls `radius-md`; cards and tables `radius-lg`; KPI tiles `radius-xl`; badges and nodes `radius-full`. Cards rest on `shadow-sm`; hovered interactive cards and menus `shadow-md`; dialogs and toasts `shadow-lg`. Borders `border-default`; row dividers `border-subtle`.

**Motion.** Durations: 120ms for colour and border changes, 180ms for hover lifts, 320ms (`cubic-bezier(0.2, 0.8, 0.2, 1)`) for things that open, unfold or collapse — the rail, a rail group, a conditional panel, a toast — and 640ms for charts drawing in on first view (bars grow from the start edge with an 80ms stagger; a Ring's arc draws; a KPI figure counts up in 700ms; a sparkline draws in 900ms). The logo draws itself only on the sign-in screen. Under `prefers-reduced-motion` all of it is instant.

**States.** Hover: surfaces go to `surface-hover`, borders to `border-strong`, interactive cards lift 2px. Focus: a 2px `brand-600` outline offset 2px on everything focusable. Disabled: `surface-sunken` fill, `ink-muted` text — readable, never faded with opacity. Loading: Skeleton at the real content's height; a busy Button keeps its label beside a spinner.

**Layout.** The navy rail on the start side (right in Arabic), `sidebar-width` open and `sidebar-width-collapsed` closed; a top bar with breadcrumb, bell, language and theme; then PageHeader and the page on the 12-column grid. Long record pages use sticky tabs or in-page navigation, never one endless scroll.

## Data display

- Tables: the Table component only — sticky header, tabular numbers aligned to the end, status as Badge, row actions behind "⋯", count and paging in the footer, EmptyState and Skeleton inside the frame.
- Dashboards: one hero KpiTile, two or three supporting tiles, then charts in cards of different widths. Each chart's title says what it shows; each figure has its provenance line.
- Homes: per role, built from WorkQueue, Stepper and KpiTile (see the RoleHome page).

## Iconography

24px line icons, 1.8 stroke, round caps and joins, drawn in `currentColor`; 16px inside buttons, 18px in the rail. The product's own set lives in `components/ui/Icon.tsx` (35 glyphs) and is **not copied into this system yet**; the previews here use simple stand-in line icons of the same weight. The logo is the owner's mark, geometry copied from `BrandMark.tsx`: strokes in `currentColor` (white on the rail, `brand-600` on light surfaces), the point and hub always `accent`.

## Adoption rules

The product already has most of these tokens and several of these parts; screens bypass them. **RE-MEASURED 2026-12-16, and every figure in the previous sentence was wrong** — it quoted `abf868fd` and was never re-read: **216** raw `<button>`s in screens (it said ~420), **609** inline `style={{…}}` blocks (it said ~1,190), `Button` on **78** screens (it said ~40), `FilterBar` on **24** (it said none), and `Ring` · `BarList` · `SegmentedBar` · `Pagination` on 2 · 2 · 1 · 1 (it said none). ⚠️ **And `PageHeader` FELL, 26 → 20 of 111, which is correct**: the four boards draw their own heading, so a page still calling `PageHeader` is one not yet on a board — a reader of the old paragraph would have read that drop as regression. ⛔ No gate reads prose, which is why this went unseen; the figures are dated now, and the full nine-section form lives in `DESIGN.md` beside this file. So:

- Every action is the Button component; every list is the Table component; every page opens with PageHeader.
- No inline colour, size, radius or shadow in a screen. A value that is not a token is not allowed.
- Every dashboard figure with a series uses KpiTile; shares use Ring; rankings BarList; buckets SegmentedBar.

## Intentional additions

Beyond the parts in `components/ui/` today: **KpiTile**, **Stepper**, **Sidebar** (collapsible rail with motion), **WorkQueue**, **Toast**, the `display-figure` type style, `sidebar-width-collapsed`, the motion durations above, and the two showcase pages **RoleHome** and **ExecutiveDashboard**. Each was asked for by the owner after comparing the product with a prototype. One intentional change: disabled buttons are no longer faded with opacity.
