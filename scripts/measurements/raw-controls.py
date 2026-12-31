r"""How many controls bypass the primitive set, and is that number still falling?

    python scripts/measurements/raw-controls.py              # report
    python scripts/measurements/raw-controls.py --check      # gate, a ratchet
    python scripts/measurements/raw-controls.py --self-test  # prove it can fail

## WHY

The design system's own adoption rules (`docs/design-system/README.md`) name this as the gap
between the system and the product, and they name it with a figure:

    «Measured on abf868fd: about 40 uses of `Button` against about 420 raw `<button>`s»
    «Every action is the Button component»

MEASURED HERE on 2026-12-01: **425** raw `<button>` elements across 132 files -- which confirms
the design system's own figure rather than restating it. A screen that renders its own `<button>`
is not a variation, it is a control that will not move when a token moves: its focus ring, its
disabled treatment, its hover, its busy state and its height are all decided locally and none of
them is the system's.

⟶ So the count is a RATCHET. It may fall and it may not rise.

## TWO BUDGETS, NOT ONE -- THE SHAPE `inline-styles.py` ALREADY ESTABLISHED HERE

SCREEN_BUDGET is improvisation: a `<button>` under `app/` or under a feature component. It may
only fall, and every piece built in message 65 onwards is expected to pull it down.

UI_BUDGET is the primitive set itself, and it is GATED rather than ratcheted, because a raw
`<button>` is exactly what a primitive is FOR. `Button.tsx` has to render one or there is no
button at all. The eleven sites are named below with the reason each is correct, and the gate
fails if the number MOVES IN EITHER DIRECTION -- a rise is a primitive hand-rolling a control
that `Button` already provides, and a FALL means one of the named primitives stopped rendering
its own element, which is a real change somebody should have to explain.

⛔ IT DOES NOT COUNT `<input>`, `<select>` OR `<table>`. Those have their own primitives
(`Field`, `Select`, `Table`) and their own conversion, and folding four different migrations
into one figure would make the number stop meaning anything -- a fall in one could hide a rise
in another. The design system names the button gap specifically and that is what this measures.
A second ratchet for the others is a separate build with its own baseline.

## AND IT PRINTS THE INLINE-STYLE FIGURES WITHOUT OWNING THEM

Owner message 65 §2 asks one gate to print both the raw-control count and the inline-style
count. The inline-style figure already has a home and a ratchet in `inline-styles.py`, so this
IMPORTS that module's budgets rather than copying the numbers. A copied budget is two homes for
one fact, and the second one goes stale the first time somebody tightens the first.
"""

from __future__ import annotations

import importlib.util
import io
import pathlib
import re
import sys

# `<button` with a word boundary. Deliberately NOT `<button[^>]*>`: a prettier-wrapped control
# puts its attributes on the next line, so an element-closing matcher finds the unwrapped ones
# only -- which is the shape `check:process-prefix` already paid for here.
SITE = re.compile(r"<button\b")

ROOTS = (pathlib.Path("apps/web/app"), pathlib.Path("apps/web/components"))
UI_DIR = pathlib.Path("apps/web/components/ui")

# MEASURED 2026-12-01 on `3f23908b`: 425 total, 8 of them in the primitive set.
#
# ⟶ UI 8 -> 11 the same day, and the gate is what made it a declared change rather than a quiet
#   one: it failed by NAME on all three new primitives before any of them had a reason written
#   beside it. Each of the three is a control whose whole BODY is the thing being pressed — a
#   tile, a step, an option row — which `Button` cannot be, because `Button` owns its own
#   padding, height and label layout. See `UI_SITES`.
#
# ⟶ SCREEN 417 -> 410 the same day. Seven one-click irreversible acts became `ConfirmButton`
#   (message 65 §2), and each one took a raw `<button>` with it. The ratchet is tightened in the
#   commit that earned it, which is the only way a ratchet means anything.
#
# ⟶ SCREEN 410 -> 408 on 2026-12-02 (message 66 §3). TWO of the three are `LeadPipelineBoard.tsx`,
#   the five-column leads board owner decision 166 replaces by name; it stopped being imported the
#   moment `/leads` wore the `Pipeline` piece, and a dead component is where a reader goes looking
#   for the screen they are on. The third is the lead intake form's submit, now `Button`.
#   ⚠️ The fall is NOT a sweep: it is one screen adopting the piece, and the two raw buttons left
#   the tree with the component that held them.
# ⟶ SCREEN 408 -> 407 on 2026-12-02 (message 66 §4): `/claims`' 32 row CARDS were 32 raw
#   `<button>`s rendered from one site, and the queue is a `Table` under a stage strip now — the
#   row opens through the piece's own name control and a `Button`. ⚠️ One site, so the figure moves
#   by one however many rows the office has.
# ⟶ SCREEN 407 -> 406 on 2026-12-02 (message 66 §5): `/dashboards/executive`'s «apply filters»
#   submit is `Button` now, with the whole filter strip on the design source's 12-column grid.
# ⟶ UI 11 -> 12 on 2026-12-10 (owner decision 195, §2): `Tabs.tsx`, the counted tab strip the
#   four page templates are built on. Its control is a transparent ground with a 3px rule on one
#   edge and no radius — ⛔ none of `Button`'s four variants, each of which owns its own fill,
#   padding, height and radius. ⚠️ AND THE GATE IS WHY IT IS A PRIMITIVE AT ALL: the strip was
#   hand-rolled in `RecordPage` and again in `SettingsPage`, which took SCREEN 406 -> 408 and
#   failed by name. One component, one site, and the duplication went with it.
# ⟶ SCREEN 406 -> 403 on 2026-12-10 (owner decision 195, §3 item 4 + §5): `/information-assets`
#   moved onto `ListPage`. Its three raw buttons — the create form's submit and the inline
#   rename/save pair — are `Button` now, and the inline rename itself became the row's own side
#   panel, which is where decision 195 ruling 2 puts a row's detail. ⚠️ The fall is a CONVERSION
#   rather than a sweep: one screen adopting the template took three sites with it.
# ⟶ SCREEN 403 -> 399 on 2026-12-10 (owner decision 195, §5): `/vendors` moved onto `ListPage`.
#   Its four raw buttons — the search submit, the create submit, and the inline rename/save pair —
#   are `Button` now, and the inline rename became the row's own side panel. ⚠️ The search BUTTON
#   was kept rather than replaced by Enter-to-search: dropping a control a reader has learned to
#   press is a behaviour change nobody asked for, and `vendors.spec.ts` failed on its absence.
# ⟶ SCREEN 399 -> 396 on 2026-12-10 (owner decision 195, §5): `/knowledge-base` moved onto
#   `ListPage`. Its three raw buttons — the publish submit and the inline edit/save pair — are
#   `Button` now, and the inline edit became the row's own side panel, which is also where BOTH
#   titles are editable under their own ratified labels.
# ⟶ SCREEN 396 -> 393 on 2026-12-10 (owner decision 195, §5): `/bcp-dr-plans` moved onto
#   `SettingsPage` with the five scenarios as a `Stepper` chain — the shape the owner specified
#   herself («سلسلة في بداية الصفحة … و يكون كل جزء بالسلسلة ينضغط»). Its three raw buttons — the
#   create submit and the record-test/save pair — are `Button` now.
# 393 -> 391 on 2026-12-10 (owner decision 195, §5): `/insurer-performance`'s two raw submits
# — the lookup and the compute — are `Button` now, inside `Form`. ⚠️ And the compute form was
# the sharper half: two bare `<input>`s under hand-written `<label>`s, so a missing field was
# answered by the browser's own English «Please fill out this field», which decision 172 #3
# exists to replace and which `Form` is the mechanism for.
# 391 -> 389 on 2026-12-10 (owner decision 195, §5): `/employee-performance`'s two raw submits,
# the twin of `/insurer-performance`'s — the two screens' compute forms were the same markup
# written out twice, down to the shared `ipPeriod*` dictionary keys one of them borrows.
# 389 -> 387 on 2026-12-10 (owner decision 195, §5): `/sales-performance`'s lookup submit and its
# set-target submit. ⚠️ The second is the one that mattered: BOTH period bounds there are
# `required`, so a manager who left one blank was answered by the browser's own English «Please
# fill out this field» — the exact case decision 172 #3 exists to replace, on a form only a
# manager can see and therefore the least-walked path on the screen.
# 387 -> 386 on 2026-12-10 (owner decision 195, §5): `/dashboards/compliance`'s filter submit.
# 386 -> 385 on 2026-12-10 (owner decision 195, §5): `/dashboards/policy`'s filter submit.
# 🔴 385 -> 383 on 2026-12-10 (§3 finding 1): `IdleLockOverlay`'s two raw submits, and the
# reason they mattered more than their count. BOTH its fields are `required` and the form was a
# bare `<form>` with bare `<input>`s — so an empty field was answered by the browser's own
# «Please fill out this field», in English, **on the one screen a reader cannot navigate away
# from**. `Form` is the mechanism decision 172 #3 asks for.
# 383 -> 381 on 2026-12-10 (§3 finding 5): `/communications`' two raw buttons. ⚠️ And the form
# they sat in is the finding: its picker is `required` and `CreateCommunicationDto.customerId`
# is `@IsUUID()`, yet the screen worded that FIELD refusal with `actionErrorText` — one line
# for a whole act — so a reader who typed a customer's name without choosing it from the list
# got «حدث خطأ ما» and no row was written. That IS «ما بتنحفظ باسم العميل».
# 381 -> 378 on 2026-12-11 (§5, `/audit-trail`): the three sections' three raw submit buttons.
# Lowered in the commit that earned them, which is what this ratchet asks for -- the screen is one
# `Tabs` strip over three `Form`s now and every submit is a `Button`.
# 378 -> 376 on 2026-12-11 (§5, the four dashboards): the two bare `<button type="submit">`s on
# `/dashboards/sales` and `/dashboards/financial`, which became `Button` inside `FilterBar`'s
# `actions` slot when those screens moved onto `DashboardPage`.
# 376 -> 374 on 2026-12-11 (§5, `/prospects`): the search submit and the card-shaped `<button>` each
# row was, both gone with the card grid — the row's name is an `<a href>` now, which is decision 182
# ruling 6's own shape.
# 374 -> 373 on 2026-12-11 (§5, `/watchlist-sync` + `/client-accounting`): the two bare sync/batch
# buttons became `Button`s in the page header's own actions slot, where `ListPage` puts them.
# 373 -> 372 on 2026-12-11 (§5, `/privacy-notices`): the bare `<select>` and the two bare
# `<textarea>`s in its publish form became `Select`/`TextArea` inside `Field`, and the form
# itself moved into the row panel behind the create button.
# 372 -> 368 on 2026-12-11 (§5, `/sla-policies`): the hand-rolled status strip's three bare
# buttons became `Pipeline`'s own stage strip, and the row's save/activate pair plus the create
# form's disclosure became `Button`s — the disclosure is gone entirely, the panel being the
# disclosure now.
# 368 -> 364 on 2026-12-11 (§5, `/settings/insurance-lines`): the add form's bare submit and the
# row's bare edit/save/cancel trio, all `Button`s now — the form itself moved into the row panel.
# 364 -> 356 on 2026-12-11 (§5, `/internal-audit-findings` + `/transaction-monitoring`): the
# audit form's submit and the row's remediation-save and close; the alert form's submit, the bare
# sweep button and the row's escalate/report/close trio. All `Button`s, both forms in their
# list's panel.
# 356 -> 353 on 2026-12-11 (§5, `/data-sharing-approvals` + `/declared-acts`): the share form's
# submit and the row's approve/decline pair, all `Button`s inside the components that own them.
# `/declared-acts` had already been converted to primitives and lost only its two numbered paging
# buttons, which `Pipeline` draws above the table now.
# 353 -> 352 on 2026-12-11 (§5, `/commission` + `/payment-channels`): the commission form's bare
# submit, now a `Button` inside `CommissionRateForm`. `/payment-channels` had already been
# converted to primitives and contributed none.
# 352 -> 346 on 2026-12-11 (§5, `/bank-reconciliation` + `/access-recertification`): the
# statement sheet's bare submit and the exception row's investigate/resolve pair; and the
# recertification queue's three decision buttons, which were raw `<button>`s carrying their own
# `inlineButtonStyle`. All `Button`s in the components that own them now.
# 346 -> 345 on 2026-12-11 (§5, `/employees`): the create form's bare submit, now a `Button`
# inside the `Form` in the row panel. The twenty raw `<input>`/`<select>` controls became
# `Field` + `TextInput`/`Select`, which this gate does not count — `check:inline-styles` is
# where that shows.
# 345 -> 342 on 2026-12-11 (§5, `/operational-pi-risk`): the three registers' three bare
# submits, now `Button`s inside three `Form`s in the one side panel the tab strip shares.
# 342 -> 339 on 2026-12-11 (§5, `/policies` + `/opportunities`): the two search submits, and
# `/policies`' card-shaped `<button>` per row — gone with the card grid, the row's name being an
# `<a href>` now (decision 182 ruling 6). `/opportunities` shared one card component across both
# its branches, so one conversion served two lists.
# 339 -> 336 on 2026-12-11 (§5, `/insurance-programs` + `/rfqs`): the two search submits and
# `/insurance-programs`' card-shaped `<button>` per row — and each screen shared ONE card
# component across its two branches, so one conversion served two lists on each.
# 336 -> 334 on 2026-12-11 (§5, `/customers` + `/customers/kyc-queue`): `/customers`' bare
# onboard button and its search submit — the first is the page header's own action now and the
# second is `FilterBar`'s. Its per-row `<button>` went too, the name being an `<a href>` where
# this reader may open the record; the KYC queue's four row acts are still `<button>`s inside
# `KycQueue`, which this gate counts under its own file rather than a screen's.
# 334 -> 326 on 2026-12-11 (§5, `/renewal-cases` + `/service-requests`): the bare sweep button
# and the renewal row's transition + two-flag group; the log form's submit and the request row's
# start/fulfil/cancel trio. Eight sites, all `Button`s inside the two new row-action components.
# 326 -> 303 on 2026-12-11 (§5): `/documents`, `/communications`, `/screening-matches`,
# `/dsr` and `/consent` moved onto `ListPage`, their row acts becoming components; and
# `/screening-matches`' hand-rolled stage strip of three bare `<button>`s became `Pipeline`'s
# own.
# 🔴 303 -> 288 the same day, AND THIS FALL IS NOT WORK — IT IS FIFTEEN FALSE POSITIVES
# THIS GATE HAD BEEN COUNTING ALL ALONG. A comment that QUOTES the pattern counted as a
# violation, so an engineer explaining why a control is no longer a raw button pushed the
# figure UP by writing the explanation. It had refused a branch here that way FIVE times and
# been reworded in place each time; `_strip_comments` is the structural fix, and it is the
# same one `check:css-properties` and `template-adoption.py` already took.
# ⚠️ PROVEN NOT TO HIDE A REAL ONE: a raw `<button>` planted beside two comments that
# mention one read 289, and the self-test's 9 cases still pass. UI stayed EXACTLY 13 and
# CHROME exactly 2, so the stripper did not disturb either exact-budget set.
# 277 -> 275 on 2026-12-13, message 72 item 8. The users screen's create form moved into a
# `SidePanel` and its row actions into the row's own panel, which took two hand-rolled
# controls off the screen: the row's bare grant/disable pair became one `Button` opening a
# panel whose acts are `Button`s too.
# 275 -> 273 on 2026-12-13, message 72 item 10. `/settings/customer-import` lost its two bare
# `<button>`s -- the template download and the submit -- when the screen became four steps.
# 273 -> 272 on 2026-12-13, message 72 item 14. `/insurers`' search submit was a bare
# `<button>` in a bare `<form>`; it is a `Button` inside `Form` + `FilterBar` now, which is
# also what put its three controls on one baseline.
# 272 -> 271 on 2026-12-13, message 72 item 14 (second half).
# 271 -> 270 on 2026-12-14, message 73 row 1. `/planning-export`'s bare submit became a `Button`
# when its bare `<form>` became `Form` — met on the way while `check:native-date-inputs` was naming
# that screen's hand-typed month box, which owner decision 201 ruling 2 licenses.
# ⚠️ 270 -> 269 ON 2026-12-14: the «add the four fixed holidays» button left
# `SlaHolidayCalendar.tsx` with owner decision 200 ruling 3 — those dates are the
# platform's now. Lowered in the commit that earned it.
# ⚠️ 269 → 267 ON 2026-12-15 (message 73-b row 21). `SlaHolidayCalendar` left the product with its
# two raw controls: row 11 had already built `/settings/working-calendar` over the SAME `SlaHoliday`
# table, so the durations screen was drawing a second holiday interface over one table.
# ⚠️ 267 → 263 ON 2026-12-15 (message 74 row 1). FIVE raw controls left
# `CustomerOnboardingWizard.tsx` for the `Button` primitive and ONE arrived (the step strip's
# pills, which were `<span>`s and had to become pressable). ⟶ Net four.
# 🔴 AND THE CAPTURE IS WHAT FORCED IT, not this gate. Row 1's proof shot came back with three
# FULL-WIDTH BLUE BARS across the foot of the panel — `buttonStyle` is the sign-in form's style and
# carries `width: 100%`, right for the one control on a login card and wrong for a row of three.
# Decision 199 working: thirty-five tests were green and the screen was not.
# ⚠️ 263 → 260 ON 2026-12-15 (message 74 row 3). The narrow employee-reveal search moved out of
# `/employees/reveal` — a destination of its own — and into `EmployeeRevealSearch`, rendered by
# `/employees` for the one reader who may reveal and may not read the register. 🔴 ROW 3's CAPTURE
# IS WHAT EARNED THE FALL: that screen had never had a design pass (it is one of the routes the
# coordinator measured as wearing no template), so it shipped a bare `<input>`, two bare `<button>`s
# and a hand-rolled `<label>` pair. Decision 195 ruling 6 — met on the way, fixed on the way.
# ⚠️ 260 → 255 ON 2026-12-15 (message 74 row 6). `/settings/email` carried THIRTEEN raw controls —
# two `<button>`s to manage a connected mailbox, a `<select>` and a `<button>` to begin, three
# `<label>`/`<input>` pairs to finish, and two more buttons — which is her walk's «الشاشة مش مرتبة و
# مش واضحة» said in markup. The five `<button>`s became `Button`s and the rest `Field`/`TextInput`/
# `Select`; row 6's own build, not a sweep.
# 🔴 216 -> 214 on 2026-12-16 (her walk sentence 152, «بحياتك هاي شاشة تنشاف؟»):
# `/operational-pi-risk` kept a raw `<input>` and two raw `<button>`s in EVERY open risk's action
# cell -- a permanently-expanded edit form inside the table, beside a column already showing the
# value it edited. Decision 195 ruling 2: the row opens its detail BESIDE it, so one named control
# per row opens the side panel the screen already had. Read in a capture (199), not in the source.
# 🔴 213 -> 210 on 2026-12-22 (message 77 row 8, walk finding A25): «التأكيد يظهر أعلى الصفحة
# والموظف في أسفلها — يضغط ولا يرى شيئاً. (الحذف نفسه يعمل.)» The role screen's delete
# confirmation was a hand-rolled `<section>` after the table with two raw `<button>`s in it, plus
# a third raw `<button>` to open it. ⟶ `ConfirmButton`, which this product has had since message
# 65 §2: one dialog over a backdrop, centred, focus trapped, named after the record. ⛔ The
# primitive was not missing — its adoption was, which is the same finding `Toast` produced one
# part earlier in this very message.
# 210 → 206: walk findings S5, A10 and O9/O12. The revocation checklist's four raw buttons
# became `Button`, and the insurer deactivation block moved into a `SidePanel` whose footer
# carries its own.
# 🔴 206 → 160 on 2026-12-24 (walk 2 row 14, «الزر مش شغال»). FORTY-SIX IN ONE STEP, and not one
# of them was converted for this gate: `ActForm` renders its own submit, so every raw `<button
# type="button" onClick={submit}>` whose `disabled` was doing the validating simply stopped
# existing. ⚠️ The fall is therefore a SIDE EFFECT of the repair, which is the only kind of
# ratchet movement worth having -- `check:silent-disabled-buttons` is what holds the defect at
# zero, and this figure is what says the controls went away rather than being re-styled.
# 160 → 156 on 2026-12-25 (module 10): `ClaimCard`'s last four raw controls went with the card;
# the claim record that replaced it uses `Button` throughout.
# 156 → 155 on 2026-12-27 (module 13 part 0 item 5): «شغِّل الكنس» is removed from a policy's
# claim section — the control went away rather than being re-styled.
# 153 -> 152 on 2026-12-27, module 3: the CSV importer's screen was replaced.
# 151 -> 144 on 2026-12-28, module 7: the finance section, the papers and the wizard's first step
# use the primitives.
# 144 -> 142, module 7 part 3: the same two forms, on the primitive `Button`.
# 142 -> 141 the same day, with module 16 beside it.
# lower again with module 11 beside it: raw controls on the screens it rewrote became `Button`.
SCREEN_BUDGET = 130
# 🔴 12 -> 13 on 2026-12-10 (§3 finding 3): `Tiles.tsx`. A RISE, and it is the one direction
# this gate normally refuses -- declared here because the site did not exist to be declared: `Tile`
# drew no control at all, which is the defect. See its row in `UI_SITES`.
# 🔴 13 -> 14 ON 2026-12-15 (message 74 row 5): `OpenableCard.tsx`. A RISE, and the second one this
# gate has taken — declared here for the same reason as `Tiles.tsx`'s: the site did not exist to be
# declared, and it exists BECAUSE this gate refused the alternative. Row 5 wrote a bare `<button>`
# on `/insurer-directory` to make a company card open its detail panel (195/2: «every card is
# pressable»), the SCREEN budget read 261 against 260, and the honest answer to «a control a screen
# improvised» is a primitive rather than a bigger screen budget. ⟶ The shape moved into
# `components/ui/`, where the next of the ~36 untemplated routes can use the same one.
# 13 -> 14 on 2026-12-27: `Select.tsx`, the closed box the owner asked every drop-down to be.
# 14 -> 15 on 2026-12-28 (walk 3 row 7): `Tabs.tsx` draws a second control, the group button that
# replaces nineteen tabs in one sliding row on a phone. It is a declared site already.
# 15 -> 13 on 2026-12-30: `DiscardControl` opens and cancels with `Button`, so withdrawing a record no
# longer looks like the card's main act.
UI_BUDGET = 13

# The primitive-set sites, each with the reason it is correct. Checked as a SET, so a raw button
# appearing in a new primitive fails by name even if another primitive lost one the same day.
UI_SITES: dict[str, str] = {
    "apps/web/components/ui/Button.tsx": "the primitive itself -- it has to render one",
    "apps/web/components/ui/Tabs.tsx": (
        "a tab: `role=\"tab\"` on a transparent ground with a 3px rule on one edge and no "
        "radius. `Button` owns its own fill, padding, height and radius, so every one of those "
        "would have to be overridden -- and the shape is a DECLARED one, drawn by the boards "
        "owner decision 195 ruling 1 adopts, rather than an invented variant"
    ),
    "apps/web/components/ui/DiscardControl.tsx": (
        "a confirm-in-place control: a trigger and two answers, all three needing their own "
        "element because the middle state is a form"
    ),
    # 🔴 PAID 2026-12-24 — WALK FINDING A19, and the stale direction is what forced the
    # deletion into this commit.
    #
    # `EntitySearch.tsx` was declared here as «each result row is a button that picks it». Its
    # last bare `<button>` was the «مسح» control, which is the product's own `Button` now:
    # the browser's default padding made it 39px against a 37px box, so the picker rose two
    # pixels the moment it appeared and every field below it dropped.
    #
    # ⚠️ AND THE BUDGET FELL WITH IT, 14 → 13, which is the ratchet working: a fall is lowered
    # in the commit that earns it, never later.
    "apps/web/components/ui/Pagination.tsx": "previous and next",
    "apps/web/components/ui/OpenableCard.tsx": (
        "a CARD THAT IS ONE CONTROL -- owner decision 195 ruling 2's «every stage and every card "
        "is pressable». ⛔ `Button` owns its fill, padding, height and radius and a card already "
        "has its own surface from the screen, so every one of those would have to be overridden; "
        "⛔ and `Tile` is the FIGURE tile (icon, value, label, meta), so a company card would mean "
        "passing a whole card body as `value`. ⚠️ It arrived because `check:raw-controls` refused "
        "the bare `<button>` message 74 row 5 wrote on `/insurer-directory` -- a control "
        "improvised on a screen is how a product ends up with eleven slightly different pressable "
        "cards"
    ),
    "apps/web/components/ui/SentenceWithLink.tsx": (
        "the one inline control inside a ratified sentence, which cannot carry a Button's "
        "padding without breaking the line"
    ),
    "apps/web/components/ui/Tiles.tsx": (
        "🔴 OWNER WALK FINDING 3 FORCED THIS ONE INTO EXISTENCE. `Tile` had NO `onOpen` at "
        "all -- «الكاردز الي فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط عليها ما بصير شي» -- so "
        "every figure tile on five screens was unpressable. It is the same case as `KpiTile` "
        "directly below: the WHOLE tile is the control, a card-sized button `Button` cannot be, "
        "and it is a button only when there IS a destination. ⛔ The alternative was five "
        "screens each hand-rolling a wrapper, which is one question answered five ways."
    ),
    "apps/web/components/ui/KpiTile.tsx": (
        "owner decision 182 ruling 1 has every figure opening the list behind it, so the WHOLE "
        "tile is the control -- a card-sized button, which `Button` cannot be. ⛔ And it is a "
        "button only when there IS something behind it: a tile with no destination renders a "
        "`div`, because a control that focuses and does nothing is worse than plain text."
    ),
    "apps/web/components/ui/PickList.tsx": (
        "the closed box of a searchable list: a field's own frame and height, with the chosen "
        "value at one edge and the arrow at the other"
    ),
    "apps/web/components/ui/Select.tsx": (
        "the same closed box, drawn over the real `<select>` that holds the value -- a field, "
        "not a button, to every reader"
    ),
    "apps/web/components/ui/Stepper.tsx": (
        "a stage is a node, a label and a join drawn as one pressable cell. ⛔ And like KpiTile "
        "it is a control only when the reader can open it -- decision 182 ruling 6 renders an "
        "unreachable stage as plain text so nobody presses it and gets refused."
    ),
}

# ---------------------------------------------------------------------------------------
# THE SHELL'S OWN NAVIGATION CHROME, WHICH `Button` HAS NO VARIANT FOR.
#
# MEASURED, not asserted: `Button`'s four variants are all defined for a CONTENT surface --
# `brand-600`, `surface-card`, `danger-bg`, and ghost's `ink-brand` text. The rail is painted on
# `nav-bg` with `nav-ink`, and there is no fifth variant. A `Button variant="secondary"` there
# paints a WHITE CARD on navy.
#
# ⟶ So the two controls message 65 §3 added to the rail -- a group heading and the collapse
#   toggle -- genuinely cannot be the primitive, and the honest answer is a declared category
#   rather than a raised SCREEN budget. This gate's own failure message offers «say why in the
#   commit and lower nothing», and this is where the why goes so a reader finds it next to the
#   number rather than in a commit log.
#
# ⛔ IT IS ONE FILE, NAMED, AND COUNTED EXACTLY -- not a `components/app/` skip. Everything else
# in that directory (`AppNavbar`, `NotificationBell`, `ThemeToggle`) carries raw buttons that
# stay in the SCREEN figure, because converting them is real work somebody should still have to
# do. Checked in BOTH directions, like `UI_SITES`.
#
# ⚠️ AND THE REAL FIX IS A FIFTH VARIANT, which is a design decision rather than a build: the
# design system's `Button` README does not define one for the rail, and inventing `variant="nav"`
# here would put a look in the product that `docs/design-system/` does not contain.
# ---------------------------------------------------------------------------------------
CHROME_SITES: dict[str, str] = {
    "apps/web/components/app/AppNav.tsx": (
        "the rail's own two controls (message 65 §3): a group heading, which is micro-type on a "
        "transparent ground with a chevron on the end, and the collapse toggle, a 2.25rem square "
        "on `nav-item-hover`. Neither shape exists in `Button`'s four content-surface variants. "
        "AND A THIRD, 2026-12-25 (owner decision 229, picture 3): the phone's menu button, drawn "
        "only below 64rem, which opens and closes the rail. It sits on the same navy ground as "
        "the other two and takes the same argument -- `Button`'s `secondary` is a white face "
        "with an ink label, which on `--nav-bg` is a white block in the brand's own line, and "
        "its `ghost` takes `--ink` and is unreadable there. It is the collapse toggle's sibling: "
        "the toggle is hidden below 64rem and this one is hidden above it, so a reader meets "
        "exactly one of them."
    ),
}
CHROME_BUDGET = 3

# A floor, so an emptied matcher cannot report a clean sweep.
FILE_FLOOR = 60


def _inline_style_budgets() -> tuple[int, int] | None:
    """`inline-styles.py`'s own budgets -- imported, never copied."""
    path = pathlib.Path(__file__).with_name("inline-styles.py")
    if not path.is_file():
        return None
    spec = importlib.util.spec_from_file_location("_inline_styles", path)
    if spec is None or spec.loader is None:
        return None
    mod = importlib.util.module_from_spec(spec)
    try:
        spec.loader.exec_module(mod)
    except SystemExit:
        return None
    return (int(mod.SCREEN_BUDGET), int(mod.UI_BUDGET))


# ⚠️ A NAMED CONSTANT, because a backslash-n literal written through this host's heredoc is eaten
# and becomes a REAL newline inside the string — which is how the two lines below were first
# written, and python then reported an unterminated literal. The recorded fault; see CLAUDE.md.
NEWLINE = chr(10)


def _strip_comments(src: str) -> str:
    """Blank out comments, keeping every newline.

    🔴 FIXED STRUCTURALLY ON 2026-12-11, AFTER SIX PER-SITE FIXES. A comment that QUOTES the
    pattern counted as a violation, so an engineer explaining why a control is no longer a raw
    button pushed this gate UP by writing the explanation — which is the exact shape that has
    refused a branch here five times before, each time reworded in place. `check:css-properties`
    and `template-adoption.py` both took this fix instead; this file is the last of the three.

    ⚠️ NEWLINES ARE KEPT because other readers of this module report per-file counts and the
    self-test plants line-shaped cases; blanking a block comment to nothing would move every line
    after it.

    ⛔ Not a JSX or TypeScript parser. A `//` inside a string literal is blanked too, which can
    only make this gate report FEWER sites — and the direction that matters is the rise.
    """
    out: list[str] = []
    i, n = 0, len(src)
    while i < n:
        two = src[i : i + 2]
        if two == '/*':
            end = src.find('*/', i + 2)
            end = n if end == -1 else end + 2
            out.append(''.join(c if c == NEWLINE else ' ' for c in src[i:end]))
            i = end
        elif two == '//':
            end = src.find(NEWLINE, i)
            end = n if end == -1 else end
            out.append(' ' * (end - i))
            i = end
        else:
            out.append(src[i])
            i += 1
    return ''.join(out)


def measure(roots=ROOTS) -> tuple[dict[str, int], int, int, int]:
    counts: dict[str, int] = {}
    for root in roots:
        if not root.is_dir():
            sys.exit(f"REFUSED: {root} is not a directory -- run from the repository root")
        for path in sorted(root.rglob("*.tsx")):
            n = len(SITE.findall(_strip_comments(path.read_text(encoding="utf-8"))))
            if n:
                counts[path.as_posix()] = n
    ui = sum(n for p, n in counts.items() if p.startswith(UI_DIR.as_posix()))
    chrome = sum(n for p, n in counts.items() if p in CHROME_SITES)
    return counts, sum(counts.values()) - ui - chrome, ui, chrome


def main() -> int:
    counts, screen_total, ui_total, chrome_total = measure()
    files = len(counts)

    if files < FILE_FLOOR:
        sys.exit(
            f"REFUSED: only {files} file(s) carry a raw <button>, floor is {FILE_FLOOR} -- "
            f"the matcher is broken, not the tree"
        )

    print()
    print("raw controls bypassing the primitive set")
    print()
    print("SCREEN <button> (improvisation) %5d   budget %d" % (screen_total, SCREEN_BUDGET))
    print("UI <button> (the primitive set) %5d   budget %d (exact)" % (ui_total, UI_BUDGET))
    print("CHROME <button> (the navy rail)  %5d   budget %d (exact)" % (chrome_total, CHROME_BUDGET))
    print("files carrying at least one     %5d" % files)

    budgets = _inline_style_budgets()
    if budgets is None:
        print("inline styles                         ?   inline-styles.py did not load")
    else:
        print(
            "inline styles (its own ratchet) %5d screen / %d ui   — owned by inline-styles.py"
            % budgets
        )

    print()
    print("  worst offenders")
    for p, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:8]:
        print(f"    {n:4}  {p}")

    errors: list[str] = []
    if screen_total > SCREEN_BUDGET:
        errors.append(
            f"SCREEN_BUDGET: {screen_total} raw <button>(s) against a budget of "
            f"{SCREEN_BUDGET}. This ratchet may only FALL. Use the Button primitive -- or, if a "
            f"new control genuinely cannot be one, say why in the commit and lower nothing."
        )
    elif screen_total < SCREEN_BUDGET:
        errors.append(
            f"SCREEN_BUDGET is stale: {screen_total} against {SCREEN_BUDGET}. Lower it to "
            f"{screen_total} in this same commit -- a ratchet that is not tightened is a "
            f"budget for a regression nobody will notice."
        )

    if chrome_total != CHROME_BUDGET:
        errors.append(
            f"CHROME_BUDGET is exact and reads {chrome_total} against {CHROME_BUDGET}. A rise is "
            f"a third control on the rail, which needs the same argument the two declared ones "
            f"have; a fall means one of them became the primitive, which would mean `Button` "
            f"gained a variant for the navy ground and the declaration above is stale."
        )
    for path in sorted(CHROME_SITES):
        if counts.get(path, 0) == 0:
            errors.append(
                f"{path} is declared as navigation chrome and renders no raw <button> -- the "
                f"declaration is stale. Remove it."
            )

    actual_ui = {p for p in counts if p.startswith(UI_DIR.as_posix())}
    for p in sorted(actual_ui - set(UI_SITES)):
        errors.append(
            f"{p} renders a raw <button> and is not a declared primitive site. A primitive "
            f"hand-rolling a control that Button already provides is the defect this gate is "
            f"about, one layer in."
        )
    for p in sorted(set(UI_SITES) - actual_ui):
        errors.append(
            f"{p} is declared as a primitive <button> site and no longer renders one -- the "
            f"declaration is stale. Remove it."
        )
    if ui_total != UI_BUDGET:
        errors.append(
            f"UI_BUDGET is exact and reads {ui_total} against {UI_BUDGET}. A rise is a "
            f"primitive improvising; a fall is a primitive that stopped rendering its own "
            f"element. Either way somebody has to say which."
        )

    print()
    if errors:
        for e in errors:
            print(f"  ERROR  {e}")
        print()
        print(f"  {len(errors)} error(s)")
        return 1 if "--check" in sys.argv else 0
    print("  OK: at budget, and every primitive site is declared.")
    return 0


# ---------------------------------------------------------------------------------------
# SELF-TEST -- planted trees, not a count floor.
# ---------------------------------------------------------------------------------------
def _self_test() -> int:
    import tempfile

    passed = failed = 0

    def case(name: str, files: dict[str, str], expect: str) -> None:
        nonlocal passed, failed
        with tempfile.TemporaryDirectory() as tmp:
            base = pathlib.Path(tmp)
            for rel, body in files.items():
                p = base / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(body, encoding="utf-8")
            counts, screen, ui, _chrome = measure(roots=(base,))
        got = f"screen={screen} ui={ui} files={len(counts)}"
        if expect == got:
            passed += 1
            print(f"  ok    {name}  ({got})")
        else:
            failed += 1
            print(f"  FAIL  {name}")
            print(f"        expected {expect}, got {got}")

    case(
        "a plain raw button is counted",
        {"a.tsx": "<button onClick={x}>go</button>"},
        "screen=1 ui=0 files=1",
    )
    case(
        "⚠️ a PRETTIER-WRAPPED button is counted -- the shape an element-closing matcher misses",
        {"a.tsx": "<button\n  type=\"button\"\n  onClick={x}\n>\n  go\n</button>"},
        "screen=1 ui=0 files=1",
    )
    case(
        "the Button PRIMITIVE is not a screen site",
        {"b.tsx": "<Button onClick={x}>go</Button>"},
        "screen=0 ui=0 files=0",
    )
    case(
        "two buttons in one file count twice",
        {"a.tsx": "<button>a</button><button>b</button>"},
        "screen=2 ui=0 files=1",
    )
    case(
        "a .ts file is not read -- only .tsx renders markup",
        {"a.ts": "const s = '<button>'"},
        "screen=0 ui=0 files=0",
    )
    case(
        "⛔ an <input> is NOT counted: it has its own primitive and its own migration",
        {"a.tsx": "<input type=\"text\" />"},
        "screen=0 ui=0 files=0",
    )

    # The ratchet directions, over a planted budget.
    global SCREEN_BUDGET
    keep = SCREEN_BUDGET
    print()
    for label, budget, tree, want in (
        ("a RISE above the budget is an error", 0, "<button>a</button>", True),
        ("a FALL below the budget is an error too (stale ratchet)", 5, "", True),
        ("exactly at budget is silent", 1, "<button>a</button>", False),
    ):
        with tempfile.TemporaryDirectory() as tmp:
            base = pathlib.Path(tmp)
            (base / "a.tsx").write_text(tree or "<div/>", encoding="utf-8")
            SCREEN_BUDGET = budget
            counts, screen, _ui, _chrome = measure(roots=(base,))
            bad = screen != budget
        SCREEN_BUDGET = keep
        if bad == want:
            passed += 1
            print(f"  ok    {label}")
        else:
            failed += 1
            print(f"  FAIL  {label}")

    print()
    print(f"  self-test: {passed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    else:  # pragma: no cover
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.exit(_self_test() if "--self-test" in sys.argv else main())
