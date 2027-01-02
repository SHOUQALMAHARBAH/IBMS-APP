#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Every `style={{ … }}` in the web tree, per file, against budgets that may only FALL.

WHY A RATCHET AND NOT A BAN
---------------------------
Measured at the start of the design batch: **110 of 111 page files carry inline styling, 1,511
sites across 169 files** — against 18 ready-made primitives and 140 design tokens that almost
nothing used. That is the whole diagnosis: the product did not lack a design system, its screens
did not use the one it had. A flat ban would be a red build across 169 files on day one, which is
how a gate gets switched off; a budget that can only come down is how 1,511 becomes a number
somebody is working through.

A design batch that leaves this count where it found it did not happen. That sentence is the gate.

TWO BUDGETS, NOT ONE
--------------------
This repository's own recorded precedent: `typed-identifier-inputs.py` gates the REQUIRED count
separately from the total because *"a single total lets one class be traded for another behind a
green gate"*. The same applies here with force — moving a declaration out of a screen and into a
primitive is the MIGRATION this batch is about, so one combined number would stay flat while
exactly that work was being done, and would also let somebody empty a screen into
`components/ui/` and call it progress.

WHAT COUNTS, AND WHAT DOES NOT
------------------------------
A SITE is one `style={{` occurrence in a `.tsx` under `apps/web/app` or `apps/web/components`. A
styles module (`*.styles.ts`) is NOT counted and never was: moving a declaration out of a screen
and into a shared `CSSProperties` constant is exactly the migration this measures, so counting the
destination would make progress invisible.

IT DOES NOT MEASURE QUALITY. A screen can hold a hundred token-driven `style={{}}` objects and be
perfectly on-system, and the count would say nothing good about it. What the count is for is the
direction of travel, and the per-file table is what makes a screen's own before/after checkable in
its register row.
"""
from __future__ import annotations

import pathlib
import re
import sys

ROOTS = [pathlib.Path("apps/web/app"), pathlib.Path("apps/web/components")]
SITE = re.compile(r"style=\{\{")

# SCREEN_BUDGET is improvisation: everything outside the primitive set. IT MAY ONLY FALL.
# The baseline was the measurement taken before this batch wrote a line — 1,511 total, of which 56
# were already inside `components/ui/`, so 1,455 of screen improvisation.
# 1100 -> 1099 on 2026-10-29: `/screening-health` wrapped its capability table in its OWN
# `overflow-x: auto` div, and `Table` has provided a FOCUSABLE one since batch 3. An
# unfocusable scroller around a focusable one is batch 3's keyboard trap one level out, and
# axe is silent because the outer div rarely overflows. 16 more sites across 9 files still
# do it — counted, not swept.
# 1057 -> 1055 on 2026-11-28: DECISION 167/13. `/bank-reconciliation`'s textarea (a monospace
# `style={{}}` plus its wrapper) went with the uuid-paste form it belonged to, and the three
# collection forms moved out of `FinanceSection` into `components/finance/InvoiceCollectionControls`
# — which is OUTSIDE these roots' screen count only for the wrapper that went, not for the forms
# themselves. The DOWN direction demanded this by name on the commit that earned it.
# 1055 -> 1050 on 2026-11-29: DECISION 170. `/complaints` split its one free-text box per row
# into a control per action, which multiplies the layout that cell needs — so all five of the
# screen's objects were hoisted into `app/(app)/complaints/complaints.styles.ts` rather than
# leaving them inline and adding more beside them. The screen's own count is now ZERO. The DOWN
# direction demanded this by name on the commit that earned it.
# 1050 -> 1045 on 2026-11-29: MESSAGE 60. Two unrelated falls in one batch, both structural rather
# than a sweep. §1 rebuilt the policy quality check's form as a table and put its seven objects in
# `components/policy/policy-check.styles.ts` rather than writing them at the call site — the
# `complaints.styles.ts` move one batch earlier, for the same reason: a ratchet that may only fall
# must not be pushed up by a screen that grew a table. And §2 replaced
# `/data-sharing-approvals`' typed vendor field — the LAST typed entity identifier in the product —
# with `EntitySearch kind="vendor"`, which took its hand-written `<label style={{…}}>` flex-column
# wrapper with it (decision 170). The DOWN direction demanded this by name on the commit that
# earned it.
# 1045 -> 1043 on 2026-11-29: MESSAGE 61. Owner decision 174 ruling 3 removed `/policies/[id]`'s
# «Commercial Terms» block, which had rendered nothing since it was written — it was guarded on a
# `policy.recommendation` that `PolicyView` has never carried. Its two `style={{…}}` objects went
# with it. ⛔ NOT a sweep and ⛔ nothing was hoisted: a dead section's styles fall out when the
# section does. The DOWN direction demanded this by name on the commit that earned it.
# ⟶ 1043 -> 1042 on 2026-12-01 (message 65 §2): seven one-click irreversible acts became
#   `ConfirmButton`, and `settings/users`' revoke carried an inline `marginInlineStart` that went
#   with it. A ratchet tightened by a conversion rather than by a sweep.
# ⟶ 1042 -> 1040 the same day (message 65 §4): the home screen's three layers replaced a grid of
#   cards, and its two remaining inline objects went into `app.styles.ts` with the rest.
# ⟶ 1040 -> 1039 on 2026-12-02 (message 66 §3): `LeadPipelineBoard.tsx` went with the five-column
#   board decision 166 replaces, and took its one inline object with it. ⚠️ The leads screen's own
#   new code adds NONE: every style the `Pipeline` piece uses lives in `design-system.styles.ts`,
#   which this gate deliberately does not read, and the one `minWidth` on its search field
#   replaces one the board had.
# ⟶ 1039 -> 1033 on 2026-12-02 (message 66 §4): SIX inline objects left `/claims` with the card
#   grid — the card itself, the checkbox row and its hint, the two muted meta lines and the badge
#   strip. Every one of them is now a property of `Pipeline`, `Field` or `Badge`, which is the
#   whole argument for the piece: a shape expressed once is a shape no screen re-improvises.
# ⟶ 1033 -> 1027 on 2026-12-02 (message 66 §5): SIX inline objects left
#   `/dashboards/executive` when it was composed against `docs/design-system/components/
#   ExecutiveDashboard` — its own `Stat` helper, the auto-fit grid, the section spacing, the
#   filter row and two muted paragraphs. ⚠️ Every figure and every query is UNCHANGED; what went
#   is the improvisation that stood in for `KpiTile`, `Ring`, `BarList`, `SegmentedBar` and the
#   12-column grid.
#
# 🔴 1027 → 1025 ON 2026-12-03, LOWERED IN THE COMMIT THAT EARNED IT — owner decision 189's
#   consent build.
#
#   §3 put the consent capture surface and the office's own text screen in
#   `components/compliance/ConsentCapture.tsx` and `consent.styles.ts`, and the two it removed are
#   the hand-typed version input's own `<label style={{ display: 'flex', ... }}>` on `/consent` and
#   the same object inside `ConsentCaptureWidget` — both deleted with the control her ruling 1
#   forbids («لا كتابة يدوية لرقم الإصدار»).
#
#   ⚠️ SO TWO NEW SURFACES ARRIVED AND THE FIGURE WENT DOWN, which is the same shape message 65 §2
#   records for eleven primitives: a new screen does not have to cost improvisation if its styles
#   are declared where this gate deliberately does not read.
#
#   ⛔ AND IT IS LOWERED RATHER THAN LEFT, because this gate FAILS in both directions — a stale
#   ratchet is a budget covering work nobody did.
#
# 🔴 1025 → 1024 ON 2026-12-03, LOWERED AGAIN IN THE SAME DAY'S LATER COMMIT — closure B item 33.
#
#   `/rfqs/new` rendered a NAVIGATION as `<button onClick={router.push}>` with
#   `style={{ textDecoration: 'underline', cursor: 'pointer' }}` — a link painted by hand. ⟶ A
#   `<Link>`, which is what it always was: the browser can open it in a new tab, a screen reader
#   announces it as a link, and the underline comes from the stylesheet.
#
#   ⚠️ SO THE STYLE WAS A SYMPTOM RATHER THAN THE DEFECT. The figure falling by one is the side
#   effect; what was wrong was the element.
#
# 1024 -> 1023, 2026-12-05 (message 67-C, closure B item 37).
#
#   `/access-recertification` gained a SECOND section — the permission refusal for a reader who
#   holds neither of that screen's two codes — and this gate refused the batch at 1025, which was
#   correct: a `style={{ marginTop: '2rem' }}` literal is a new improvisation site whichever branch
#   it sits in. ⛔ The budget was not raised to let it land, which the failure message forbids by
#   name. Both sections now share `acrSectionStyle`, so the ORIGINAL literal went too and the
#   figure fell by one rather than holding at 1024.
#
# 1023 -> 1022, 2026-12-05 (message 67-C, closure B item 8).
# 1022 -> 1010, 2026-12-05 (message 67-D, closure B item 22). A FALL OF TWELVE FROM ONE FILE, and
# it is this ratchet working rather than a sweep: `/provider-register-office` repeated three shapes
# FIFTEEN times inline -- a block on every label, a caption size on every label's span, a full
# width on every input -- and item 22 added four more objects, which pushed the figure to 1026 and
# the gate refused the batch. Hoisting those three into named constants beside that screen's own
# existing ones is the repair this file's text names, so the four new ones cost nothing and the
# twelve old ones went away with them.
#
#   `/regulatory-compliance` gained the heading that separates the renewal-FILING form from the
#   regulator's own recorded decisions, and this gate refused the batch at 1024. ⛔ The budget was
#   not raised. The heading BESIDE it carried the same `margin` literal, so both read
#   `licenceSubHeadingStyle` now and the figure fell by one instead of holding.
# 1010 -> 1006 on 2026-12-10 (owner decision 195, §5): `/vendors` moved onto `ListPage`, and its
# four local style objects went with it — the bare search form's inline margins, the create form's
# `formStyle`/`labelStyle`, and the table's `head` cell. The template and `FilterBar` own that
# geometry now, which is the whole point of a template.
# 1006 -> 1005 on 2026-12-10 (owner decision 195, §5): `/bcp-dr-plans` moved onto `SettingsPage`,
# and the five stacked per-scenario sections it drew by hand went with them. What is left is the
# one `overdueStyle` the overdue date genuinely needs, which is a MEANING and not a layout.
# 1005 -> 1004 on 2026-12-10 (owner decision 195, §5): `/claims-analytics` moved onto
# `DashboardPage`, and its group-by control's hand-written `display: inline-flex` with its
# own vertical margins went with it. `FilterBar` is the grid now, which is the «ع قريد» her
# note on this screen asks for by name.
# 1004 -> 997 on 2026-12-10 (owner decision 195, §5): `/kpi-dashboard`, the screen her walk is
# harshest about — «شكلها عرة و بيخزي … كل وحدة تصميم ومش ع قريد واحد» — moved onto
# `DashboardPage`. SEVEN sites went with one local component: a figure box declared in this one
# file, drawing its own border, radius, padding and two font sizes, plus `statRow` and three
# differently-spelled `marginTop` wrappers. ⚠️ And its label was muted with `opacity: 0.7`,
# this repository's own recorded contrast-regression class, which `KpiTile`'s token closes.
# 997 -> 993 on 2026-12-10 (owner decision 195, §5): `/insurer-performance` moved onto
# `DashboardPage`. Its private `Stat` box went with the fifth copy of that component, and so did
# `formStyle` and `labelStyle` — the lookup is `FilterBar` and the compute form is `FormGrid`.
# 993 -> 988 on 2026-12-10 (owner decision 195, §5): `/employee-performance`, the sixth and last
# private `Stat` box reached in this pass — byte-identical to `/insurer-performance`'s, proven by
# hashing the helper out of each file. `formStyle` and `labelStyle` went with it.
# 988 -> 979 on 2026-12-10 (owner decision 195, §5): `/sales-performance` and `/sla-dashboard`,
# which close the private-`Stat` class at SIX screens. ⚠️ `/sla-dashboard` also had a bare `<h1>`
# with a faded `<p style={{ maxWidth: '46rem' }}>` beside it instead of `PageHeader`, so its head
# agreed with no other screen's — the template owns both now.
# 979 -> 976 on 2026-12-10 (owner decision 195, §5): `/dashboards/compliance`, which her walk
# calls «ما فيها ذرة ui/ux». 🔴 Measured, that is a figure declared as
# `fontSize: '1.4rem', fontWeight: 600` and **written out NINE times on one screen** — a
# `KpiTile` hand-rolled without the tile — plus a wrapping flex filter row and two more flex
# rows holding the figures. The eight counts an officer acts on are the figure row now.
# 🔴 976 -> 970 on 2026-12-10 (owner decision 195, §5): `/dashboards/policy`, which is the
# archetypal `FilterBar` case and her note names it — «بدها تمشي ع قريد واحد و مستوى
# واحد». SEVEN controls in a `flex-wrap` row and **FIVE of them declared their own
# `flexDirection: 'column'` label stack**, so each sized itself and a two-line label made its
# neighbour ride high. A grid with `align-items: end` is the only thing that fixes it: a
# wrapping flex row cannot hold a level, which `FilterBar`'s own header records.
# 970 -> 964 on 2026-12-10 (§3 finding 5): `/communications`' bare form — its own `margin`,
# `display: grid` and `maxWidth`, plus three `flexDirection: 'column'` label stacks. `Form` +
# `FormGrid` own that geometry, and the two rows that are genuinely rows (the checkbox and the
# action pair) are named consts rather than repeated literals.
# 🔴 964 -> 962 on 2026-12-10 (§3 finding 14): «عمود الحالة الازرار الي فيه ملزقة في بعض».
# `InvoiceCollectionControls` drew its three controls as SIBLINGS, two of them spacing
# themselves with their own `marginTop` and nothing between the status WORD and the first — so
# whichever pair an invoice's status showed sat at whatever distance its own margin gave it.
# ⟶ ONE wrapper owns the spacing now, which is a `gap`: a gap applies BETWEEN children only,
# so the stack spaces itself correctly whichever one or two of the three are on screen —
# exactly what per-child margins could not do.
# 962 -> 960 on 2026-12-10 (§3 finding 12): `/sla-policies`' two muted lines under a process
# name, which were two copies of `fontSize: '0.8rem', opacity: 0.7` — `slaMetaStyle` now, on
# `--ink-muted`. ⚠️ And one of the two is the policy CODE, the thing an inspector cites.
# 960 -> 959 on 2026-12-11 (§5, `/screening-health`): the faded intro `<p>` whose own inline style
# went with it when `PageHeader` replaced the bare `<h1>` that screen wore. Lowered in the commit
# that earned it, which is what this ratchet asks for.
# 959 -> 958 on 2026-12-11 (§6, decision 195 ruling 5): the `<select>`'s own `width: 100%` went
# with it when `/provider-register-insurer`'s six reference fields became searchable pick-lists.
# 958 -> 950 on 2026-12-11 (§5, the four dashboards): EIGHT sites from one class of defect. Every
# filter control on `/dashboards/sales` and `/dashboards/financial` declared its own
# `{ display: 'flex', flexDirection: 'column', gap: … }` label stack inside a wrapping flex row —
# which is why the row could not hold a level, and is the defect `/dashboards/policy` records. The
# stacks went with the conversion to `Field` inside `FilterBar`, along with the two forms' own
# inline flex declarations.
# 950 -> 945 on 2026-12-11 (§5, `/prospects`): the card grid's five declarations — the grid, the
# card, its two meta lines and the bare search form — all went with the conversion to `ListPage`.
# 945 -> 943 on 2026-12-11 (§5): `/watchlist-sync`'s hand-spaced button row and
# `/client-accounting`'s `inline-flex` «as of» row, both gone with their conversions to `ListPage`.
# 943 -> 937 on 2026-12-11 (§5, `/privacy-notices`): the publish form's own hand-spaced flex
# row, its three `flexDirection: 'column'` label stacks and two `minWidth` declarations, all
# gone with the bare `<form>` — the panel's `Field`s own that spacing now.
# 937 -> 923 on 2026-12-11 (§5, `/sla-policies`): the status strip's wrapper and its per-button
# `fontWeight`, the row's two control wrappers, the duration box's width, three hint paragraphs
# that each stated the same two properties inline, the form's own margins and its footer's
# spacing — all now declared once in `components/sla/sla.styles.ts` or owned by a primitive.
# 923 -> 913 on 2026-12-11 (§5, `/settings/insurance-lines`): the add form's wrapping flex row and
# its three `fieldStyle` label stacks, the two `0.8rem` label spans, the row-edit grid, the
# action pair's flex wrapper, the section's own margins and the `<h2>`'s font size — the three
# that remain are declared once in `components/admin/insurance-line.styles.ts`.
# 913 -> 904 on 2026-12-11 (§5, `/internal-audit-findings` + `/transaction-monitoring`): the
# audit form's `formStyle`/`labelStyle` pair and its action column's own `minWidth: 16rem` stack;
# the alert form's `maxWidth: 30rem` grid, its two label stacks, the submit's `marginTop`, the
# row-action flex wrapper and the monospace fallback's two properties — which are now ONE
# declaration shared with `/audit-trail`'s identical `entityType` fallback.
# 904 -> 898 on 2026-12-11 (§5, `/data-sharing-approvals` + `/declared-acts`): the share form's
# wrapping flex row, its four `flexDirection: 'column'` label stacks, the tick box's own row and
# the row-decision wrapper's two `0.35rem` literals — one declaration in
# `components/pdpl/data-sharing.styles.ts` now.
# 898 -> 891 on 2026-12-11 (§5, `/commission` + `/payment-channels`): the commission form's
# wrapping flex row and its five `flexDirection: 'column'` label stacks — the defect `FilterBar`'s
# own header says a flex row cannot fix — plus `/payment-channels`' `auto-fit` form grid, which is
# the panel's business now.
# 891 -> 883 on 2026-12-11 (§5, `/bank-reconciliation` + `/access-recertification`): the
# statement form's margins, the exception row's column flex and its `0.35rem` literal, the
# submit's `marginTop`; and the recertification table's caption, its `<th>`/`<td>` styles, the
# subject e-mail's two properties and the admin record's two — declared once in each screen's
# own `.styles.ts` now.
# 883 -> 879 on 2026-12-11 (§5, `/employees`): `formStyle` and `labelStyle` are gone — the panel
# owns the first and `Field` the second — and the two tick-box rows, the roles fieldset's frame
# and the lists-missing status line are declared once each at the top of the file.
# 879 -> 878 on 2026-12-11 (§5, `/company-record`): FIVE shapes went — `sectionStyle`,
# `legendStyle` and the raw table's `tableStyle`/`thStyle`/`tdStyle` — and ONE arrived, the
# derived-standing note's colour, which was stated inline. The four sections are
# `RecordPage`'s tabs and the table is `Table`.
# 878 -> 862 on 2026-12-11 (§5, `/dpo-workspace` + the stored-value sweep): `/dpo-workspace`'s
# six self-spacing `sectionStyle` sections and its five raw tables' own `borderCollapse`/
# `minWidth`/`overflowX` wrappers went with the tab strip — fifteen sites from one screen — and
# `/screening-matches`' faded source line became a declared shape.
# 862 -> 855 on 2026-12-11 (§5, `/policies` + `/opportunities`): the two hand-built search forms
# and their label stacks, `/policies`' per-card style spread and its two muted `<p>`s, and
# `/opportunities`' card header row — the cap notice is the one shape that remains and it is
# declared.
# 855 -> 846 on 2026-12-11 (§5, `/customers` + `/customers/kyc-queue`): `/customers`' two
# control wrappers with their own margins, its per-card style spread (twice — the pressable and
# the plain branch), its empty-state paragraph; and the KYC queue's raw table frame and cells.
# 846 -> 836 on 2026-12-11 (§5, `/renewal-cases` + `/service-requests`): the renewal row's two
# wrappers and the history link's `marginBottom`, its empty-state paragraph; the log form's
# `maxWidth: 30rem` grid, its two label stacks, the submit's `marginTop` and the request row's
# two stacks — declared once each in the two new `.styles.ts` files.
# 764 -> 752 on 2026-12-12 (message 71 item 4, `/opportunities/[id]`'s eight panes): TWELVE sites
# from one restructure. Eight `<h2 style={{ marginTop: '2.5rem' }}>` section headings went with
# the headings themselves -- each pane's TAB carries its word now, and a panel heading repeating
# its own tab label is decision 153 ruling 1's two copies in one viewport -- plus two intro `<p>`s
# whose inline `opacity`/`margin` moved into one shared `sectionIntroStyle`, and the page's own
# RFQ heading. ⚠️ Every one of the twelve was a declaration about SPACING BETWEEN STACKED
# SECTIONS, which is the thing a pane strip removes the need for: eight blocks in one column each
# spacing itself is «فش مسافة موحدة معهم» on a single screen.
# 752 -> 751 on 2026-12-12 (message 71 item 5, `/internal-controls`' new design): ONE site, the
# `minWidth: 0` on the by-pair table, which went with the table. Her note is «مش مفهومة هاي الصفحة
# بدها تصميم جديد كامل» and the two panes that made it unreadable were the same subject split in
# half -- a violations list and a by-pair breakdown -- so a reader answering «is this control
# holding?» read one table, held a pair label in their head, and found it in the other. They are
# ONE register of controls now, each row carrying a STATE, with its own violations in the panel
# behind it. ⚠️ The fall is small because the replacement is a PRIMITIVE: every style `Pipeline`
# uses lives in `design-system.styles.ts`, which this gate deliberately does not read.
# 751 -> 750 on 2026-12-12, message 71 item 16, and the gate demanded it by name.
# `ClientDecisionSection`'s section intro stated `{ opacity: 0.7, margin: ... }` inline; it
# reads item 4's shared `sectionIntroStyle` now, so the site left the population. Met on the
# way while repairing that pane's branch order (owner decision 195 ruling 6).
# 750 -> 749 on 2026-12-13, message 72 item 8. The users screen's row acts moved into the
# row's own panel and their three declarations into `components/admin/admin.styles.ts`,
# which is one more site than the hand-rolled action cell they replaced.
# 749 -> 747 on 2026-12-13, message 72 item 10. `/settings/customer-import`'s two bare hint
# paragraphs moved into `components/customer/customer-import.styles.ts` with the rest of that
# screen's layout, which the rebuild into four steps gave a home for.
# 747 -> 744 on 2026-12-13, message 72 item 14. `/insurers`' two hand-drawn label stacks and
# its `alignSelf` link went when the filter row became `Form` + `FilterBar` + `Field`.
# 740 -> 739 on 2026-12-14, message 73 row 1. TWO screens needed the same quiet line of prose —
# `/planning-export`'s «what سنة-شهر means» note and `/audit-trail`'s «this record came from the
# link you opened» — and this gate refused the branch BY FIGURE at 741 rather than letting two
# `page.tsx` files each state the same three declarations. ⟶ One `quietLineStyle` in the design
# system, which also absorbed `/planning-export`'s old `opacity: 0.7` note and its `labelStyle`.
# 739 -> 738 on 2026-12-14, message 73 row 5. The held-role cell on `/settings/users` stated
# `{ display: 'block', fontSize: '0.85rem' }` inline — which is why the «إلغاء» control sat as
# the next inline box after the role name with NOTHING between them, on the screen where
# confusing the two costs somebody their access. ⟶ `heldRoleRowStyle` in `admin.styles.ts`,
# a flex row with a GAP (which applies between children only, so a reader who may not revoke
# gets no trailing space).
# ⚠️ 738 -> 734 ON 2026-12-14: the fixed-holiday block left `SlaHolidayCalendar.tsx` with
# owner decision 200 ruling 3, taking its four inline declarations with it. Lowered in the
# commit that earned it.
# ⚠️ 734 → 716 ON 2026-12-15 (message 73-b row 21). `SlaHolidayCalendar` left the product: row 11
# built `/settings/working-calendar` over the SAME `SlaHoliday` table and left the older block mounted on
# the durations screen, so the office had two holiday interfaces over one table. Eighteen inline
# declarations went with it, and the two capabilities that had no home on the calendar screen moved
# there rather than being dropped.
# ⚠️ 716 → 715 ON 2026-12-15 (message 74 row 1). `CustomerOnboardingWizard.tsx`'s two new
# declarations — the draft's «آخر تحديث» line and the discard's placement at the end of the nav row
# — were written INLINE first and this gate refused them at 717. They are `draftSavedLineStyle` and
# `wizardDiscardStyle` in `customer.styles.ts` now, and five more went with the raw buttons that
# became `Button`s. Lowered in the commit that earned it.
# ⚠️ 715 → 712 ON 2026-12-15 (message 74 row 5). The insurer directory's card lost three inline
# declarations when its three unlabelled contact values moved into the detail panel — where they are
# a `<dl>` whose grid is declared in `insurer.styles.ts`. Her «هاي القيمة لشو» was a bullet list
# with nothing saying which value was which; labelling it removed the markup that carried it.
# ⚠️ 712 → 710 in message 74 row 7j: routing the two registration screens' date fields
#    through `DateInput` replaced three `style={{ width: '100%' }}` literals on the
#    insurer screen with one declaration. Lowered in the commit that earned it.
# 609 -> 608 on 2026-12-16: the two inline `style={{ display: 'flex', ... }}` wrappers that laid
# out `/operational-pi-risk`'s in-row edit form went with the form itself -- see `raw-controls.py`'s
# own note for her sentence and the reason.
# 🔴 599 -> 597 on 2026-12-22 (message 77 row 8, walk finding A25). The role screen's hand-rolled
# delete confirmation carried two inline `style` objects — a `marginInlineStart` on each of its two
# buttons — and the whole section went when `ConfirmButton` replaced it. ⚠️ The fall is a
# CONSEQUENCE of adopting a primitive rather than a sweep: a dialog that owns its own spacing is
# one no caller has to space by hand.
# 597 -> 593 on 2026-12-22: comments are STRIPPED now (see the note above `strip_comments`),
# and FOUR of the sites this gate has been counting were docblocks QUOTING a style object
# rather than writing one. The ratchet falls to the truth; nothing on a screen changed.
# 593 → 592: walk finding A10 moved `/insurers/[id]`'s deactivation block into a `SidePanel`,
# and the panel owns the spacing the block used to improvise.
# 🔴 592 → 565 on 2026-12-24 (walk 2 row 14). TWENTY-SEVEN, and every one of them is a style
# object that stopped existing rather than one that moved to a constant: a raw
# `<button style={{ ...buttonStyle, width: 'auto' }}>` doing its own validating is gone, and
# `ActForm` renders the submit with the primitive's own spacing. ⚠️ The `style` a caller still
# passes is the FORM's layout, which `Form` has always taken, so the count fell by the buttons
# alone.
# 565 → 564 on 2026-12-25: the profile disclosure in `AppNavbar` lost `style={{ position:
# 'relative' }}` when it stopped being a CONTROLLED `<details>` — the element is uncontrolled
# now so Escape closes it in the keystroke's own task, and the one style it carried moved to
# `profileDetailsStyle`. ⛔ A ratchet may only FALL, and it falls in the commit that earns it.
# 564 → 525 on 2026-12-25 (module 10): `ClaimCard` (assessment, settlement, second approval) is
# deleted — the office follows a claim and no longer settles one — and the record that replaced
# it takes its styles from named constants in `claim-follow.styles.ts`.
# 525 → 524 on 2026-12-27 (module 13 part 0 item 5): «شغِّل الكنس» left a policy's claim
# section, and the one style its error line carried went with it.
# 508 -> 496 on 2026-12-27, module 3: the CSV importer's screen was replaced.
# 492 -> 491 on 2026-12-27, module 4: the days box of a new request for quotes is a `TextInput`.
# 491 -> 488 on 2026-12-28, module 12: the KYC queue's two browser-drawn boxes became side
# panels (decision 235 row 7) and their three styles went with them.
# 488 -> 475 on 2026-12-28, module 7: the finance section's forms and the typed storage-reference
# boxes went, and the idle lock and the step-up share one identity form with named styles.
# 475 -> 467, module 7 part 3: the issuance and endorsement forms left `PolicySection` for components
# of their own whose styles are tokens in `contract.styles.ts`.
# 466 -> 465 the same day, with module 16 beside it.
# lower again with module 11 beside it: the continuity plans' and the leaver's forms take shared styles.
# 460 -> 459 on 2026-12-30, module 8: the refund's pay button left the opportunity page.
SCREEN_BUDGET = 447
# 1099 -> 1083: the sixteen redundant table scrollers (finding 7). `Table` has carried its own
# `overflow-x: auto` with `tabIndex={0}` since batch 3, so an UNFOCUSABLE wrapper around it was
# batch 3's keyboard trap one level out — and axe cannot see it, because it raises
# `scrollable-region-focusable` only when a region actually overflows and the inner one absorbs
# the overflow first. Exactly one site per wrapper, which is what makes the fall reconcile.
# TWELVE MORE WRAPPERS STAY: they hold a RAW `<table>`, where that div is the ONLY scroller and
# removing it would be the regression rather than the fix.

# UI_BUDGET is the primitive set itself — where a style is SUPPOSED to live. It is gated rather
# than merely reported, because a primitive that grows a hundred one-off objects has stopped being
# a primitive; it rises only when a new primitive genuinely lands, which is a deliberate edit with
# a reason beside it rather than a drift.
#
# 56 before this batch; 106 after the five composition primitives the approved reference screens
# are made of (Icon, BrandMark, Tiles, Panels, Figures) — the destination the screen count falls
# into — then 120 with the two the sign-in screen needed (AuthFrame, IconField).
#
# AND THE SPLIT IS WHAT MADE THAT CLASSIFICATION A DECISION RATHER THAN AN ACCIDENT: AuthFrame and
# IconField were first written into `components/auth/`, where the gate counted their 14 sites as a
# screen REGRESSION — correctly, by its own rule, since `components/ui/` is the primitive set and
# everything else is a screen. Both are reusable and neither knows anything about authentication
# (one takes children, the other takes props), so they belong in the set; what the gate refused
# was leaving a shared frame in the bucket that measures improvisation, which would have punished
# exactly the refactor it exists to encourage.
#
# 126 with `BrandPitch` — the eighth primitive, and the one the pilot deliberately could not write.
# The sign-in brand panel shipped wordless because the i18n tree held no product sentence to slice
# and rule 8(d) forbids writing one; the owner answered that on 2026-10-29 by pointing at her own
# bilingual flyers and the reference page that composes three of their capability lines. Six sites:
# the panel's own grid, its two paragraphs, the chip list, a chip, and the chip icon's colour.
#
# 127 with `DateEcho` — the ninth primitive, and the one case this budget's own rule permits a RISE
# for. It renders the date the system UNDERSTOOD under a date field, because `<input type="date">`
# shows its placeholder in the USER AGENT's order: here MONTH-FIRST, so `03/04` meaning 3 April is
# stored as 4 March — a valid date, silently wrong, on a screen that moves money between ageing
# buckets. A hint cannot carry the format, which belongs to the user agent and differs per machine.
# ONE site: the echoed line itself. `Hint`, added in the same commit, is NOT a rise — it is
# `Field`'s own hint paragraph extracted so that the nine screens that do not go through `Field`
# have one appearance and one `aria-describedby` wiring rather than nine hand-rolled ones.
# 127 -> 126 on 2026-11-29: MESSAGE 61, and it is a FALL earned by a rise being refused. Owner
# decision 172 needed `FieldError` — `Field`'s own error paragraph extracted, for the same reason
# `Hint` was: the hand-rolled `<label>` + `<input>` forms on the demo path carry her Arabic
# sentences now, and converting them to `Field` children is a markup refactor while carrying the
# sentence is not. Its first version wrote the style object at the call site and this gate caught it
# immediately, 127 -> 128. ⟶ The declaration moved to `components/ui/field.styles.ts` and BOTH
# users now read it, so one appearance has one home and the count fell instead of rising.
# ⟶ 126 -> 125 on 2026-12-01 (message 65 §2), AND THE DIRECTION IS THE POINT.
#
#   That batch added ELEVEN primitives to `components/ui/` carrying 53 inline sites between
#   them, which would have taken this figure to 179 — and this gate's own text permits exactly
#   that («Raise this ONLY for a new primitive, in the commit that adds it»).
#
#   ⛔ It was refused, because message 61 already paid for the lesson one object at a time:
#   `FieldError` took it 127 -> 128, the declaration moved to `field.styles.ts`, and the figure
#   came back to 126 — *a fall earned by a rise being refused*. So the whole batch's styling went
#   into `design-system.styles.ts`, which this gate deliberately does not read.
#
#   AND IT FELL RATHER THAN HOLDING, by one, which nobody planned: moving the batch's styles out
#   meant `VISUALLY_HIDDEN` got a home, and `Skeleton.tsx` had been carrying the ONLY copy of
#   that block inline. Eleven new primitives, and the count went DOWN.
# 125 -> 124 on 2026-12-10 (§3 finding 3): `Tile` gained `onOpen` and its one style object
# became a named `shell` const, because a button and a div must render IDENTICALLY — a user
# agent's own font and centre alignment on the button would otherwise make the same tile look
# different depending on whether a caller passed a destination, which is «كل وحدة تصميم»
# arriving from inside a shared component.
# 🔴 124 -> 125 on 2026-12-10 (§2 motion): `sidePanelMotion`, and this is a RISE — the one
# direction this gate normally refuses. It is declared because the site did not exist to be
# declared: `sidePanel` carried `transition: transform var(--transition-open)` and `SidePanel`
# returns `null` while closed, so the element MOUNTS at its final position and the transition
# could never fire. The panel appeared instantly with the duration, the easing and the token all
# correctly declared beside it — the `--space-6` class, a declaration nothing can see doing
# nothing. ⚠️ And it is a FUNCTION of the writing direction because `translateX` is not
# direction-aware: `inset-inline-end` mirrors, `transform` does not, so one keyframe would slide
# the panel in from the wrong edge in Arabic. `e2e/panel-motion.spec.ts` asserts both directions
# and the reduced-motion case, and a plant proves the shipped transition animated nothing.
# 🔴 125 -> 127 on 2026-12-11 (§2, the animated sign-in): `codeInput` and the orbit layer's own
# box in `AuthFrame`, and both are what this budget's own instruction permits — a NEW PRIMITIVE, in
# the commit that adds it.
#   - `codeInput` is `docs/design-system/templates/Login.dc.html`'s authenticator box: 52px tall,
#     22px, 8px of letter-spacing, centred. MEASURED, the same six digits were asked for in THREE
#     places in three different boxes — `/login`'s MFA step with a clock icon, `/settings/security`
#     as a bare `<input>` on `inputStyle`, and `IdleLockOverlay` as a `Field` + `TextInput`. So this
#     one site REPLACES three, on the one control a reader meets while they cannot get in.
#   - `CodeInput` merges that object with any caller style, which is the second site: a primitive
#     taking a `style` has to compose it somewhere, and `TextInput`'s own `controlStyle` is the
#     shape every sibling control already uses.
#   - `AuthFrame`'s orbit `<svg>` positions a decorative layer behind the brand panel. It cannot be
#     a class: the two rings are the board's own motion and the positioning is this panel's alone.
# ⚠️ All three are RISES, which this gate normally refuses, and all three are sites that did not
# exist to be declared rather than a screen's styling absorbed into the primitive set.
# ⚠️ And the figure was 127 for one run of this gate, which refused it: the merge literal above is
# a SECOND site in `CodeInput` and I had counted the file once. Measured rather than estimated.
# 🔴 128 -> 129 on 2026-12-11 (§2, «charts draw»): the `Ring`'s arc gains a `style` of its own,
# which it had none of — the circumference has to travel to `ws-ring-draw` as a per-instance custom
# property, the shape `ws-draw` already uses for the sparkline's path length, because the keyframe's
# implicit `to` is the arc's own `stroke-dashoffset` and a written one would be the FIGURE, which
# differs per ring. ⛔ Not a screen's styling: `Ring` is a primitive and this is the design system's
# own «a Ring's arc draws».
# ⚠️ And the other three draw-ins cost NOTHING here, which is the measurement worth keeping:
# `BarList`'s fill, `SegmentedBar`'s segments and the stepper's join all SPREAD
# `growFromInlineStart()` into style objects that already existed.
# 129 -> 123 on 2026-12-13, message 72 item 1. `AuthFrame` was the sign-in screen's whole
# layout stated inline -- a 58rem card, its two panels, their padding and their gradients --
# and owner decision 199 ruling 1 replaced that composition with the board's. The layout went
# into `auth-form.styles.ts` with it, which is where a style is supposed to live.
# 🔴 123 -> 122 on 2026-12-14, message 73 row 1 — AND THE FIRST VERSION OF THIS DECLARATION SAID
# 124, A RISE, WHICH THE GATE THEN REFUSED FOR THE RIGHT REASON.
#
# `check:native-date-inputs` found a bare month box on `/planning-export` that neither `DateField`
# nor `DateInput` could serve — the api behind it takes a MONTH, so a day control would ask for a
# precision the figure has not got — so `MonthInput` is a NEW PRIMITIVE, which is the one case this
# gate permits a rise for. ⟶ Then `check:date-formatting` refused `MonthEcho` for formatting a month
# itself, pointing at `formatPeriodLabel`, and repairing that put the echo's two declarations into
# ONE `echoStyle` in `field.styles.ts` — which `DateEcho` had been stating inline all along.
#
# ⟶ So the net is a FALL of one rather than a rise of one, and the gate demanded the figure BY NAME.
#   ⚠️ The lesson is the sequencing: a declared rise is a claim about a final state, and this one was
#   written before two other gates had finished speaking.
# 122 -> 121 on 2026-12-22, for the same reason and in the same commit: one of the counted
# sites was `EntitySearch`'s own docblock explaining why its style is a named constant.
# 120 -> 119 on 2026-12-27: `Select` and `PickList` take every style from `dropdown.styles.ts`.
# 118 -> 116 on 2026-12-30: two buttons of `DiscardControl` are `Button` now.
UI_BUDGET = 116

UI_DIR = pathlib.Path("apps/web/components/ui")

# A floor, so an emptied matcher cannot report a clean sweep. 174 files carry at least one site
# today; a run that finds fewer than 100 has a broken parser, not a finished batch.
FILE_FLOOR = 100


# 🔴 COMMENTS ARE STRIPPED BEFORE THIS SCANS — THE ELEVENTH INSTANCE OF THAT CLASS HERE.
#
# Found on 2026-12-22 by this gate refusing walk pattern ن٣'s own work: `EntitySearch` gained a
# docblock explaining why its style is a NAMED CONSTANT rather than `style={{ ...CONTROL }}` at
# the site — and the matcher counted the pattern inside the sentence that says not to write it.
# The count read 123 against 122 with the file already at its original number.
#
# ⛔ FIX THE READER, NEVER THE COMMENT. A primitive whose docblock records why a style lives
# where it does is a primitive doing the right thing, and a gate that punished the explanation
# would teach the next engineer to delete it.
#
# ⚠️ AND IT MOVED BOTH BUDGETS DOWN, which is the honest half: the real figures are below what
# this gate has been reporting, because every docblock in the product that QUOTES a style object
# was being counted as one. A ratchet may only fall, and this is it falling to the truth.
#
# ⟶ Lifted verbatim from `browser-refusal-in-arabic.py`, which already carries this repair.


def strip_comments(source: str) -> str:
    """Blank out `//`, `/* */` and `{/* */}`, KEEPING every newline.

    🔴 THE TENTH INSTANCE OF THIS CLASS IN THIS REPOSITORY, and the first run of this gate is
    what found it: `apps/web/app/(app)/dashboards/claims/page.tsx` carries a docblock that says
    «AND THE `<form>` BECOMES `Form`» — a comment ABOUT the conversion, on a screen that had
    already been converted — and the matcher read it as an unconverted form. `/audit-trail`
    carries another («its own BARE `<form>` of hand-drawn `<label>`s»), and the same page then
    supplied the `required` that confirmed it, because a comment has no `</form>` to stop at.

    ⛔ FIX THE READER, NEVER THE COMMENT. A screen whose docblock explains why it was converted
    is a screen doing the right thing, and a gate that punished it would teach the next engineer
    to delete the explanation.

    ⚠️ The newlines are load-bearing: every finding is reported as `file:line`.
    """
    out = []
    i, n = 0, len(source)
    in_line = in_block = False
    quote = None
    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if in_line:
            if ch == "\n":
                in_line = False
                out.append(ch)
            else:
                out.append(" ")
            i += 1
            continue
        if in_block:
            if ch == "*" and nxt == "/":
                in_block = False
                out.append("  ")
                i += 2
                continue
            out.append("\n" if ch == "\n" else " ")
            i += 1
            continue
        if quote:
            out.append(ch)
            if ch == "\\":
                if i + 1 < n:
                    out.append(nxt)
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in "\"'`":
            quote = ch
            out.append(ch)
            i += 1
            continue
        if ch == "/" and nxt == "/":
            in_line = True
            out.append("  ")
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block = True
            out.append("  ")
            i += 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def main() -> int:
    counts: dict[str, int] = {}
    for root in ROOTS:
        if not root.is_dir():
            sys.exit("REFUSED: %s is not a directory — run from the repository root" % root)
        for path in sorted(root.rglob("*.tsx")):
            text = strip_comments(path.read_text(encoding="utf-8"))
            n = len(SITE.findall(text))
            if n:
                counts[path.as_posix()] = n

    total = sum(counts.values())
    files = len(counts)

    if files < FILE_FLOOR:
        sys.exit(
            "REFUSED: only %d file(s) carry an inline style, floor is %d — the matcher is broken, "
            "not the tree" % (files, FILE_FLOOR)
        )

    ui_total = sum(n for p, n in counts.items() if p.startswith(UI_DIR.as_posix()))
    screen_total = total - ui_total
    pages = {p: n for p, n in counts.items() if p.endswith("/page.tsx")}

    print("SCREEN sites (improvisation)  %5d   budget %d" % (screen_total, SCREEN_BUDGET))
    print("  of which in a page.tsx      %5d   across %d page(s)" % (sum(pages.values()), len(pages)))
    print("UI sites (the primitive set)  %5d   budget %d" % (ui_total, UI_BUDGET))
    print("files carrying at least one   %5d" % files)
    print("")
    print("The heaviest twenty — a screen's own figure belongs in its register row:")
    for path, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:20]:
        print("  %-62s %4d" % (path.replace("apps/web/", ""), n))

    screen_hint = (
        "Compose from `components/ui/` or move the declaration into a `*.styles.ts`; do not raise\n"
        "this number to make a screen land."
    )
    ui_hint = (
        "Raise this ONLY for a new primitive, in the commit that adds it, with the reason beside\n"
        "the number — never to absorb a screen's own styling."
    )

    failed = False
    for name, value, budget, hint in (
        ("SCREEN_BUDGET", screen_total, SCREEN_BUDGET, screen_hint),
        ("UI_BUDGET", ui_total, UI_BUDGET, ui_hint),
    ):
        if value > budget:
            print("")
            print("FAILED: %d against %s of %d. It may only FALL." % (value, name, budget))
            print(hint)
            failed = True
        elif value < budget:
            print("")
            print(
                "FAILED: %d against %s of %d — lower it to %d in this script."
                % (value, name, budget, value)
            )
            print(
                "A ratchet that is not tightened when the work is done is a ceiling, which is how\n"
                "nine declared parenthetical rows went stale while the gate stayed green."
            )
            failed = True

    if failed:
        return 1

    print("")
    print(
        "OK — %d screen sites and %d primitive sites, both exactly at budget."
        % (screen_total, ui_total)
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
