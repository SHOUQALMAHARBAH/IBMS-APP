# -*- coding: utf-8 -*-
"""`opacity` used to mute TEXT — the recorded contrast regression, measured tree-wide.

THE DEFECT, AND IT IS ARITHMETIC RATHER THAN TASTE. `opacity` composites an element into whatever
is behind it, so muted text written as `opacity: 0.8` on a token that passes AA comfortably stops
passing. Computed from this product's own tokens (WCAG 2.x relative luminance, normal text, AA 4.5):

    pairing              1.00    0.85    0.80    0.75    0.70
    light card           6.58    4.60    4.10    3.68    3.31
    light page           6.09    4.32    3.90    3.50    3.14
    light muted/card     5.22    3.82    3.47    3.13    2.87
    dark card            7.17    5.61    5.14    4.71    4.30
    dark page            8.07    6.18    5.66    5.11    4.65
    dark muted/card      4.98    3.99    3.72    3.47    3.18

`--ink-secondary` on `--surface-card` is 6.58 at full strength and **4.10 at 0.8** — below AA. On
`--surface-page` it fails from 0.85. `--ink-muted` fails at every value this tree uses. This is the
recorded regression class (`--ink-muted` plus opacity-as-muting) in a second form.

WHY THE a11y SUITE IS SILENT ABOUT IT, stated rather than guessed: axe composites the colours it
can resolve and reports what it cannot as INCOMPLETE, and the gate reads serious/critical
VIOLATIONS. So 85/85 green says nothing about this class, which is exactly why it needs a measure
of its own.

WHAT IT CANNOT DECIDE. A reduced opacity on an ICON, a divider, a disabled control or a decorative
rule is legitimate and is not a contrast question at all — this reads TEXT-SHAPED declarations by
their neighbours on the same line and cannot read intent. The rows are candidates to READ; the
BUDGET is a ratchet so the class cannot grow while nobody is looking.

THE BUDGET MAY ONLY FALL. Raising it means shipping text below AA on a product that goes in front
of a regulator.
"""
import io
import os
import re
import sys

ROOTS = ("apps/web/app", "apps/web/components")

# MEASURED 2026-10-29 AT 108, after `/customers/[id]`, its two correction components and
# `/screening-health` were converted. It was 120 at the gate's own first commit and 130 when
# the class was first measured; the ratchet is what keeps those three figures honest - it
# refuses a budget left ABOVE the real count, so a ceiling cannot absorb the next regression.
# THE ORIGINAL NOTE: measured at 120, after `/customers/[id]` and its two correction components were
# converted. 130 before, and the arithmetic predicted 122 - two of the eight sites I removed were
# inside COMMENTS, which this script strips and the `grep -c` I counted with does not. A ratchet,
# never a target: it may only FALL.
# 108 -> 107 on 2026-11-29: MESSAGE 60 §1. The policy quality check's form carried its guidance
# note in `style={{ opacity: 0.7, ... }}`, and the rebuilt table puts that sentence in
# `checkBlockedReasonStyle` with `color: var(--ink-secondary)` instead. Opacity is the wrong tool
# for muting a sentence a reader has to be able to read: axe measures the BLENDED colour, so an
# opacity-muted line can fail contrast while its declared token passes, which is the whole reason
# this class is counted. The DOWN direction demanded this by name on the commit that earned it.
# ⟶ 107 -> 106 on 2026-12-01 (message 65 §2). `Button.tsx`'s disabled state was `opacity: 0.55`
#   and is now `--surface-sunken` behind `--ink-muted` — which is the design system's ONE stated
#   change to an existing part («One intentional change: disabled buttons are no longer faded
#   with opacity»), and the reason this ratchet exists, stated from the other side: multiplying a
#   label that already passed contrast by 0.55 makes it fail.
# ⟶ 106 -> 105 the same day (message 65 §4): the home screen's greeting carried
#   `style={{ opacity: 0.8 }}` on the «signed in as» line — a muted SENTENCE, which is the exact
#   class this gate is about, and it went with the three-layer rewrite.
# ⟶ 105 -> 104 the same day (message 65 §5): `/opportunities/[id]`'s STATUS line carried
#   `style={{ opacity: 0.8 }}`. The status is one of the «two most important facts» owner decision
#   182 ruling 4 asks a record's head to carry, so muting it was wrong on its own terms as well as
#   on this gate's — `oppStatusLineStyle` takes `--ink-secondary`, a token that passes contrast.
# 105 -> 104 (message 65 §5): `/opportunities/[id]`'s status line, which decision 182 ruling 4
#   asks a head to carry, so muting it was wrong on its own terms as well as on this gate's.
# 104 -> 103 on 2026-12-02 (message 66 §5): `/dashboards/executive`'s own `Stat` helper carried
#   `opacity: 0.75` on every one of its labels, and the helper went when the page was composed
#   against the design source — `KpiTile` reads `--ink-secondary` for the same job.
# 🔴 103 -> 102 on 2026-12-10 (owner decision 195, §5): `/kpi-dashboard`'s OWN `Stat` helper
#   carried `opacity: 0.7` on every label — **the identical defect as the row above, in a second
#   hand-rolled copy of the same component**, and it stood for the eight days after the first was
#   fixed. Two screens had each declared a private figure box, so repairing one said nothing
#   about the other; both are `KpiTile` now, which reads `--ink-secondary`. ⚠️ And this gate is
#   the only thing that would have reported it: the a11y suite's run on this page is
#   computed-only, and `opacity` on an ancestor is invisible to a computed-colour check.
# 🔴 102 -> 99 on 2026-12-10 (owner decision 195, §5): `/insurer-performance` carried THREE —
#   its own `Stat` helper's label, and TWO muted `<p>` sentences. The second of those is the
#   finding: the line being faded was «the most recent period, computed at …», which is the one
#   sentence saying WHICH period the four scores on screen belong to. A figure whose period is
#   illegible is a figure with no period. It is a `Hint` on the token now.
# 🔴 99 -> 96 on 2026-12-10 (owner decision 195, §5): `/employee-performance`'s three, and one of
#   them is the sharpest instance of this whole class. The faded `<p>` carried TWO facts a reader
#   cannot do without — which period the five figures are for, AND what an em dash among them
#   means — so **the legend explaining the absent values was itself the least legible thing on
#   the screen**. `Hint` reads `--ink-muted`, which passes contrast.
# 96 -> 91 on 2026-12-10 (owner decision 195, §5): `/sales-performance`'s two and
#   `/sla-dashboard`'s three. ⚠️ `/sales-performance`'s second is the same shape as
#   `/employee-performance`'s: the faded sentence was «no target is set for this period», which
#   is the line EXPLAINING why all four figures above it read as an em dash. **Three screens in
#   one pass had faded the one sentence that made their own absent values legible.**
# 91 -> 90 on 2026-12-10 (owner decision 195, §5): `/dashboards/policy`'s faded intro `<p>`,
#   which sat beside a bare `<h1>` instead of `PageHeader`. Two dashboards had this exact head.
# 90 -> 89 on 2026-12-10 (§3 finding 1): `IdleLockOverlay`'s prompt `<p style={{ opacity: 0.8 }}>`
#   — the sentence explaining WHY the screen is locked, faded on a modal. `--ink-secondary`.
# 89 -> 87 on 2026-12-10 (§3 finding 12): `/sla-policies`' two faded lines under a process
#   name — and one of them is the policy CODE, the string an inspector cites. «عمود العملية
#   بطلع انجليزي» was her complaint about that column; the fade was the other half of why it
#   is hard to read. `--ink-muted` passes contrast where `opacity` on an ancestor does not.
# 87 -> 85 on 2026-12-11 (§5, `/sla-policies`): TWO sites, both in the page and measured site
# by site rather than assumed -- the gate read 2 for this file before the conversion and 0 after.
# (1) the screen's intro `<p>`, faded with `opacity: 0.75`, the fifth screen in this message
# wearing a bare `<h1>` + faded paragraph instead of `PageHeader`; and (2) the table's own
# source column, whose `slapNotALegalRequirement` line was faded with `opacity: 0.7` -- the
# sentence telling a reader an SLA is NOT a legal requirement, which is the least safe
# sentence on the screen to make the hardest to read. Both are the declared `--ink-secondary`
# now, which a contrast check can see.
# 85 -> 84 on 2026-12-11 (§5, `/transaction-monitoring`): the sweep's own result line was a `<p>`
# faded with `opacity: 0.75` — the sentence reporting how many alerts a detection sweep raised,
# made the least legible thing on the screen. It is `ActionStatus` now.
# 84 -> 82 on 2026-12-11 (§5, `/access-recertification`): TWO sites in the recertification
# queue, both `opacity: 0.75` — the table's own caption, and **every subject's e-mail address**,
# which is the one line telling a reviewer WHICH person's access they are about to confirm or
# revoke. It is the row's `meta` line now, at the declared `--ink-secondary`. Same class as the
# three dashboards in this message that had faded the legend explaining their own blanks.
# 82 -> 81 on 2026-12-11 (§5's stored-value sweep, `/screening-matches`): the list-source line
# under a matched name was faded with `opacity: 0.7` — on a sanctions queue, the line saying
# WHICH list an entry came from, made the least legible thing in the cell. `--ink-secondary`
# now, declared in `components/compliance/audit-finding.styles.ts` as `matchSourceStyle`.
# 81 -> 80 on 2026-12-11 (§5, `/customers/kyc-queue`): the customer's TYPE under their name was
# faded with `opacity: 0.7` — on a KYC queue, the line saying whether this is a natural person
# or a company, which is what decides half the checks. It is the row's `meta` line at the
# declared `--ink-secondary` now.
# 80 -> 79 on 2026-12-11 (§5, `/renewal-cases`): the sweep's result line was a `<p>` faded with
# `opacity: 0.75` — the sentence saying how many renewal cases a sweep opened. `ActionStatus`
# now, which is the same repair `/transaction-monitoring` needed in this message.
# 63 -> 61 on 2026-12-12 (message 71 item 4, `/opportunities/[id]`'s eight panes): TWO sites,
# `EndorsementSection` and `ClaimSection`, each an intro `<p>` faded with `opacity: 0.7` -- and
# each the one sentence saying what its block is FOR: what an endorsement amends, and the seven
# stages a claim passes through. Both became panes in the same commit, so the sentence a reader
# meets on ARRIVING at a pane was the least legible thing in it. ⟶ One `sectionIntroStyle` in
# `components/policy/policy-section.styles.ts` at the declared `--ink-secondary`, shared rather
# than stated twice: four sections each declaring the same three properties is the private-`Stat`
# class, which this product closed over six screens in one message.
# 61 -> 60 on 2026-12-12, message 71 item 16: `ClientDecisionSection`'s section intro was
# `opacity: 0.7` — the one sentence saying what that pane is FOR, so the first thing a reader
# meets on arriving was the least legible thing in it. It takes item 4's own shared
# `sectionIntroStyle` now. Met on the way while repairing that pane's branch order, which is
# what owner decision 195 ruling 6 licenses.
# 60 -> 59 on 2026-12-14, message 73 row 1: `/planning-export`'s period note was `opacity: 0.7` —
# the one sentence saying what «سنة-شهر» means on an export screen, made the least legible thing on
# it, directly under the box it explains. ⟶ `--ink-secondary`. Met on the way while
# `check:native-date-inputs` was naming that screen's bare month box, which is what owner decision
# 195 ruling 6 (and now 201 ruling 2) licenses: the thing blocking the row gets fixed too.
# ⚠️ 59 → 58 ON 2026-12-15 (message 73-b row 21). `SlaHolidayCalendar` left the product, taking its
# one opacity-muted line with it — row 11 had already built the same subject on
# `/settings/working-calendar` over the SAME `SlaHoliday` table.
# ⚠️ 58 → 57 ON 2026-12-15 (message 74 row 1). The onboarding wizard's review step opened with
# `<p style={{ opacity: 0.8 }}>` over the one sentence saying what the last button is about to do —
# a sentence a reader meets at the exact moment she decides to create a customer, rendered as the
# least legible thing on the step. Lowered in the commit that earned it.
BUDGET = 50

OPACITY = re.compile(r"opacity:\s*0\.\d+")
COMMENT = re.compile(r"/\*.*?\*/|//[^\n]*", re.S)


def strip_comments(src):
    """Blank out comments, PRESERVING newlines so reported line numbers stay re-derivable."""
    return COMMENT.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), src)


def main():
    rows = []
    scanned = 0
    for root in ROOTS:
        for dirpath, dirs, files in os.walk(root):
            dirs[:] = [d for d in dirs if d not in ("node_modules", ".next")]
            for name in files:
                if not name.endswith((".tsx", ".ts")):
                    continue
                path = os.path.join(dirpath, name).replace("\\", "/")
                scanned += 1
                src = strip_comments(io.open(path, encoding="utf-8").read())
                for lineno, line in enumerate(src.split("\n"), 1):
                    if OPACITY.search(line):
                        rows.append((path, lineno))

    if scanned == 0:
        sys.stderr.write("REFUSED: scanned 0 files - the roots are wrong\n")
        return 1
    # A matcher that stops matching reports a clean nothing, which is the shape this repository has
    # paid for four times. Zero here means the pattern broke, not that the class is closed.
    if not rows:
        sys.stderr.write(
            "REFUSED: 0 sites across %d files. Run this against an earlier commit before\n"
            "believing it - a broken matcher and a finished sweep look identical.\n" % scanned
        )
        return 1

    by_file = {}
    for path, lineno in rows:
        by_file.setdefault(path, []).append(lineno)

    for path in sorted(by_file):
        sys.stdout.write("%4d  %s\n" % (len(by_file[path]), path))
    sys.stdout.write("\nfiles scanned            %d\n" % scanned)
    sys.stdout.write("opacity-as-muting sites  %d   budget %d\n" % (len(rows), BUDGET))

    if len(rows) > BUDGET:
        sys.stderr.write(
            "\nFAIL: the class GREW. `opacity` composites text into its background, so muted text\n"
            "written this way drops below AA on a token that passes comfortably - see the table in\n"
            "this file's header. Say what the ink IS (`--ink-secondary`, `--ink-muted`) rather than\n"
            "throwing part of it away.\n"
        )
        return 1
    if len(rows) < BUDGET:
        sys.stderr.write(
            "\nFAIL: %d sites remain against a budget of %d. Lower BUDGET to %d - a ratchet left\n"
            "above the real figure is a ceiling that absorbs the next regression silently.\n"
            % (len(rows), BUDGET, len(rows))
        )
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
