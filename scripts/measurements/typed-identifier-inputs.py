"""WHICH SCREENS ASK A PERSON TO TYPE A RAW IDENTIFIER.

A different defect from `rendered-identifiers.py`, and a worse one. That script finds an id a reader
SEES in a cell: ugly, uninformative, but the screen still works. This one finds an id a person must
TYPE IN, which is the defect `EntitySearch` was built to remove — "nobody knows a uuid, so the only way
to fill one in was to open another screen and copy it out of the address bar". Where the input is
`required`, the screen cannot be used at all without one.

The owner named thirteen screens as showing "an id" and asked what an employee is supposed to do with
one. Nine of the thirteen render no identifier at all by the other script's reckoning — because what
they actually have is this: a text box wanting a uuid. Two different fixes, so two different lists.

## What counts

A `<input>` whose bound state variable is identifier-shaped (`somethingId`), inside a form. Reported
with whether it is `required`, because that is the line between "awkward" and "unusable".

## What is deliberately NOT counted

A `<select>` bound to an id. A select OFFERS its options, so the id is the value and the label is a
name — which is the correct shape and is what this script's findings should become. Counting those
would bury the real finding under every working picker in the app.

## Two VERIFIED-BY-HAND false positives, excluded by name rather than by pattern

Both are an identifier a person genuinely knows and should type, which is the opposite of the defect:

  * `employees` — `nationalId` on the person-registration form. A number read off a document.
  * `settings/email` — `tenantId`, a Microsoft 365 tenant an administrator pastes from Azure.

Excluded by name, not by a cleverer regex, because the thing that separates them from a finding is
what the value MEANS to the person typing it, which no pattern can see. A third of this kind gets
added here with its reason, so the exclusion list stays readable as a list of judgements.

Blind spots, stated so the next reader starts ahead rather than trusting a zero:
  1. An input whose state variable is not named `*Id` (`const [who, setWho]`) is invisible here.
  2. An input bound to a field of an object (`value={form.employeeId}`) is matched only if the
     trailing segment is id-shaped.
  3. A screen taking an id from the URL rather than a form is out of scope — and is usually correct,
     because a link carries the id and the reader never types it.
"""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
SCREENS = ROOT / 'apps' / 'web' / 'app' / '(app)'

# `value={employeeId}` / `value={form.insurerId}` — the trailing segment must end in Id.
VALUE_BINDING = re.compile(r'value=\{([A-Za-z0-9_.]*?[A-Za-z0-9_]*[Ii]d)\}')
# THE PRIMITIVE COUNTS AS WELL AS THE RAW ELEMENT, and that is not a convenience.
#
# A screen converted onto `Field` + `TextInput` no longer contains `<input`, so a field that still
# asks a person to type a record id by hand became INVISIBLE to this gate — and the budget fell,
# reporting the blindness as progress. That is the worst failure a ratchet has, because it looks
# exactly like the work being done.
#
# Both forms are matched rather than one replacing the other: most screens still use the raw
# element, and a gate that stopped seeing those would have the same defect pointing the other way.
INPUT_OPEN = re.compile(r'<(?:input|TextInput)\b')
SELECT_OPEN = re.compile(r'<(?:select|Select)\b')

# See the header: an identifier the person typing it genuinely knows. Judgements, not patterns.
HAND_VERIFIED_CORRECT = {
    ('employees', 'nationalId'),
    ('settings/email', 'tenantId'),
}


# ---------------------------------------------------------------------------- the ratchet
#
# TWO budgets, not one, because the two numbers mean different things and the smaller one is the
# serious one. An OPTIONAL typed identifier is awkward: the screen works, the filter is unusable.
# A REQUIRED one means a person CANNOT COMPLETE THE FORM without pasting a machine code by hand —
# the screen is unusable, which is the owner's rule 90 in its sharpest form.
#
# So `REQUIRED_TYPED_IDENTIFIER_BUDGET` is gated separately and must reach 0. Folding it into the
# total would let a required field be traded for an optional one and keep the gate green, which is
# the one move that must not be silent.
#
# Both fail in BOTH directions. Measured 2026-10-22 across 106 screens; both figures matched the
# screen-pass measurement document's own.
# 26 -> 12 (module 0-c, group 6): the owner's walk, and the whole fall was WIRING.
# `EntitySearch`, `GET /admin/branches/search` and a gate naming six dashboard codes all
# shipped, and `branch` was a source with ZERO CONSUMERS — fourteen sites across eight
# screens typed a uuid into a field whose chooser was already built and already reachable
# by every role (`picker-route-reachability.mjs`: 0 stuck). No route, no gate and no
# permission moved. What remains is measured in `typed-identifier-sources.py`: seven need
# a search route, two are PARTLY closed, one is CORRECT by decision 41, one is blocked on
# a grant decision of the owner's, and one can never be closed by a picker at all.
# 12 -> 11 on 2026-11-29: OWNER DECISION 170. `/complaints`' «معرّف المطالبة محل النزاع» — the
# disputed claim — is `EntitySearch kind="claim"` now, served by a NEW `GET /claims/search` whose
# gate is the claim read codes plus `complaint.log` (ruling 1). That last code is why the route had
# to be new rather than borrowed: COMPLIANCE_OFFICER and FINANCE_COLLECTIONS_OFFICER log complaints
# about delayed claims and hold NEITHER claim read code, so any gate built from those alone would
# have handed them a picker and refused it. The result is bounded to the claim number and the
# customer's name by ruling 3 (`claim-search-narrowness.inventory.spec.ts`), which matters here more
# than on any other picker because a Claim row carries the loss narrative and, on a medical line,
# medical detail. The DOWN direction demanded this by name on the commit that earned it.
# 11 -> 10 on 2026-11-29: OWNER DECISION 170 again, applied in message 60 §2.
# `/data-sharing-approvals`' «معرّف المورّد» — the LAST typed entity identifier in the product — is
# `EntitySearch kind="vendor"` now, served by a NEW `GET /vendors/search` whose gate is `vendor.read`
# plus the screen's own `data-sharing.request` (ruling 1). That second code is why the route had to be
# new rather than borrowed: measured on the seeded grid, FOUR of the five roles that may request a
# data share — CLAIMS_OFFICER, FINANCE_COLLECTIONS_OFFICER, PLACEMENT_TECHNICAL_OFFICER and
# SALES_RELATIONSHIP_OFFICER — do not hold `vendor.read`, so a gate built from the register's own read
# code would have offered the picker and refused it. The result is bounded to the name and the type by
# ruling 3 (`vendor-search-narrowness.inventory.spec.ts`), which keeps the office's own `riskTier`
# assessment of a counterparty out of a chooser four of those roles reach without reading the
# register. The DOWN direction demanded this by name on the commit that earned it.
#
# 10 -> 9 on 2026-12-12, message 71 item 7, and the DOWN direction demanded this one by name
# too. `/operational-pi-risk`'s PI policy identifier box is a `PickList` over the list the page
# ALREADY loads -- `GET /pi-policy` exists on `pi-policy.manage`, that tab's own code, so it
# needed no route and no grant.
#
# ⚠️ MEASURED, BECAUSE THE SAME MESSAGE ALSO PUT PICKERS ON `/audit-trail` AND THE FIGURE DID
# NOT MOVE FOR THEM: at `ee05bbff` this gate listed audit-trail 3, consent 2,
# operational-pi-risk 1, retention-disposal 4; it now lists the same but one, and the one is
# that screen's. The audit trail's three boxes are KEPT ON PURPOSE and the reason is in its own
# source: the chooser FILLS the id field rather than replacing it, which is what keeps an
# arriving `?entityId=` link working (a prefilled uuid is already correct and has no name to
# display), and FIFTEEN of the eighteen entity types carry no human-readable column for a
# picker to search over at all. A box a chooser fills is not the defect decision 41 banned.
# 9 -> 7 on 2026-12-14, message 73 row 1. TWO boxes went from `/audit-trail` in one commit: the
# browse filter's «معرّف الكيان» and the workflow lookup's «معرّف كيان سير العمل». Both were the
# owner's «ولسا بده معرفات», and both could go because message 72 built the two-step chooser for
# all eighteen types — so the DATA fact that fifteen of them have no searchable name stopped
# being a reason to keep a uuid box.
# ⚠️ 7 → 6 ON 2026-12-15 (message 74 row 2). `/consent`'s customer FILTER became `EntitySearch` —
# the picker its own create panel on the same screen had used for the same field all along. Met on
# the way while row 2 was making the arriving `?customerId=` work (decision 195 ruling 6), and the
# identical defect this gate had just refused on the `/dsr` filter row 2 added.
# 6 -> 0 on 2026-12-27, owner decision 232 ruling 2. `/retention-disposal`'s four: the two record
# categories are chosen from the schedule the page already loads, the hold from
# `GET /legal-holds/choices`, the insured person from `GET /insured-persons/search`. `/consent`'s
# insured person and lead each have a name search. And `/audit-trail`'s document box is gone: the
# external auditor still has no search over the office's documents (decision 41) and opens a
# document's history from its entry in the log.
TYPED_IDENTIFIER_BUDGET = 0
#
# 2 -> 0 on 2026-10-23, owner decision 41, and it is now a FLAT BAN with no switch to throw.
#
# Both required typed identifiers sat on `/audit-trail`: `wfEntityId` on the workflow-history section and
# `documentId` on the document-history one. Each is still an input and still appears in the TOTAL below,
# because manual typing stays possible — what changed is that the screen no longer DEMANDS it. The normal
# way they get filled is navigation: every screen whose rows carry a workflow state links to
# `/audit-trail?entityType=&entityId=`, so that field arrives filled by where the reader came from. A
# chooser fills either field, on the two entities whose search route the readers of that screen can
# actually reach. **`documentId` HAS NO INBOUND LINK — corrected, because this comment first claimed
# `/documents` provides one.** No screen links to `?documentId=`: A3 scoped the links to the eighteen
# WORKFLOW entity types and `Document` is not one. For a `document.read` holder the chooser fills it; for
# the EXTERNAL_AUDITOR it is typed, with the ids visible in the audit-log table on the same screen.
#
# THE TOTAL DID NOT MOVE AND THAT IS THE HONEST RESULT: 26 before, 26 after. A screen a person cannot
# complete and a screen that offers an optional id filter are different faults, which is the whole reason
# this count is gated apart from that one. Do not raise this number.
REQUIRED_TYPED_IDENTIFIER_BUDGET = 0

# A count floor rather than `if not screens`. Zero screens is the obvious drift; 40 screens is the
# one that reads like progress. Blank is not zero.
MINIMUM_SCREENS_SCANNED = 90


def _first_real_gt(chunk: str) -> int:
    """The first `>` that closes a tag rather than ending an arrow (`=>`)."""
    at = chunk.find('>')
    while at > 0 and chunk[at - 1] == '=':
        at = chunk.find('>', at + 1)
    return at


def _partly_closed() -> set:
    """`typed-identifier-sources.py`'s own `PARTLY_CLOSED`, IMPORTED and never copied.

    ⚠️ A site declared there has a chooser for PART of its range — `/consent`'s data subject
    renders the `customer` picker when the kind selector says `customer`, and the typed field is
    what an insured person or a lead falls back to. So the screen is NOT unusable, which is what
    the REQUIRED budget is about, and the reason is already measured in that file: an insured
    person's identifiers are encrypted per value with a random IV, so no route can match a number.

    ⛔ The declaration is READ rather than restated. A second copy of this judgement would go stale
    the first time somebody closed one of these fields, and this gate would then be excusing a site
    that no longer needs excusing — which is the stale-declaration failure every ratchet here
    checks for in both directions.
    """
    import importlib.util

    path = pathlib.Path(__file__).parent / 'typed-identifier-sources.py'
    spec = importlib.util.spec_from_file_location('_tis', path)
    if spec is None or spec.loader is None:
        raise SystemExit('cannot load typed-identifier-sources.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return set(mod.PARTLY_CLOSED)


def _strip_comments(text: str) -> str:
    """Blank comments, KEEPING NEWLINES so line numbers survive.

    🔴 ADDED 2026-12-16 (message 74 row 9c), BECAUSE THIS GATE FIRED ON A COMMENT OF MINE.
    `/dashboards/insurer-employee-performance` gained a note reading «a raw `<input>` beside two
    `EntitySearch`es» while that screen was put on its board — and `INPUT_OPEN` matched the
    COMMENT, after which the sixteen-line window reached a real `value={insurerId}` on the
    `EntitySearch` below it. The figure rose 6 → 7 over a screen whose only typed box had just been
    REMOVED, which is the worst direction for a ratchet to move in: it reports work undone.

    ⚠️ THIS IS THE NINTH RECORDED INSTANCE OF «a comment quotes the pattern its gate matches» in
    this repository, and the eighth was fixed per-site by rewording the comment. ⛔ Not again:
    `check:raw-controls` paid for the per-site repair five times before taking the structural one,
    and the lesson `check:extension-is-not-a-breach` recorded in message 73 is to fix the READER.

    ⚠️ AND IT KEEPS EVERY NEWLINE, because this gate reports a LINE NUMBER. Blanking the newlines
    collapses the numbering and reports findings at lines holding something else — measured on
    `bilingual-names.py`, which did exactly that on its first run. The body is the same helper
    `date-formatting.py` and four other gates already carry.
    """

    def blank(m: 're.Match[str]') -> str:
        return ''.join('\n' if c == '\n' else ' ' for c in m.group(0))

    out = re.sub(r'/\*.*?\*/', blank, text, flags=re.S)
    return re.sub(r'//[^\n]*', blank, out)


def main() -> int:
    rows: list[tuple[str, int, str, bool]] = []
    screens = sorted(SCREENS.rglob('page.tsx'))
    for path in screens:
        text = path.read_text(encoding='utf-8')
        # ⛔ COMMENTS FIRST. See `_strip_comments` — a note quoting `<input>` is not an input.
        lines = _strip_comments(text).split('\n')
        for i, line in enumerate(lines):
            if not INPUT_OPEN.search(line):
                continue
            # The element's attributes may wrap over several lines; read to the closing bracket.
            #
            # 🔴 THE WINDOW WAS 8 LINES AND THE FALLBACK TOOK THE FIRST `>`, WHICH AN ARROW
            # FUNCTION SUPPLIES. Measured 2026-12-11 on `/consent`: that screen's data-subject id
            # field spread its `aria-label` ternary over five lines, so the self-closing bracket
            # fell OUTSIDE the window, the fallback matched the `>` inside `onChange={(e) =>`, and
            # the element was cut off BEFORE its own `required` — so a required typed identifier
            # read as optional and the REQUIRED budget sat at 0 while a real one was on screen.
            # Converting that screen to `Field` + `TextInput` shortened the element, which is the
            # only reason it ever surfaced.
            #
            # ⟶ A wider window, and a `>` that is not the tail of an arrow. ⛔ Not a JSX parser:
            # this stays a matcher, and a matcher that cannot see the attribute it tests for is the
            # one failure it must not have.
            chunk = '\n'.join(lines[i : i + 16])
            end = chunk.find('/>')
            if end == -1:
                end = _first_real_gt(chunk)
            element = chunk[: end + 1] if end != -1 else chunk
            if SELECT_OPEN.search(element):
                continue
            match = VALUE_BINDING.search(element)
            if not match:
                continue
            name = match.group(1)
            # `*.id` on a record being rendered is not a typed-in identifier.
            if name.endswith('.id'):
                continue
            screen_name = str(path.relative_to(SCREENS).parent).replace('\\', '/')
            if (screen_name, name) in HAND_VERIFIED_CORRECT:
                continue
            rows.append(
                (
                    str(path.relative_to(SCREENS).parent).replace('\\', '/'),
                    i + 1,
                    name,
                    'required' in element,
                )
            )

    if len(screens) < MINIMUM_SCREENS_SCANNED:
        print(
            'NOTHING SCANNED — only %d screen(s) against a floor of %d. The screen root moved. '
            'This is not a clean result.' % (len(screens), MINIMUM_SCREENS_SCANNED),
            file=sys.stderr,
        )
        return 1

    partly = _partly_closed()
    # ⚠️ COUNTED IN THE TOTAL, NOT IN `REQUIRED`. See `_partly_closed`: a declared site
    # has a chooser for part of its range, so the screen works — which is exactly the line
    # this file's header draws between «awkward» and «unusable».
    #
    # ⚠️ AND IT IS COMPUTED HERE, ABOVE EVERY LOOP THAT READS A ROW — two loops below
    # bound a per-row flag to this same name and the summary then printed `False` where a
    # count belongs.
    required = sum(1 for r in rows if r[3] and (r[0], r[2]) not in partly)

    by_screen: dict[str, list[tuple[int, str, bool, bool]]] = {}
    for screen, line, name, is_required in rows:
        by_screen.setdefault(screen, []).append(
            (line, name, is_required, (screen, name) in partly)
        )

    # ⚠️ THREE FLAGS, NOT TWO. A site that is `required` AND declared partly closed is
    # neither «unusable» nor an «optional filter», and printing either of those about it is
    # the dead-end output this repository holds its own gates to — the summary below used to
    # say «REQUIRED 1» over «0 of them REQUIRED», which is a gate contradicting itself.
    for screen in sorted(by_screen):
        print(f'{screen:<42} {len(by_screen[screen])}')
        # ⚠️ `is_required`, NOT `required` — the loop variable SHADOWED the total computed
        # above it, so the summary printed `False` where a count belongs. A report whose own
        # number is a boolean is the kind of output this repository holds its gates to.
        for line, name, is_required, is_partly in by_screen[screen]:
            if is_required and is_partly:
                flag = 'required on ONE branch — declared PARTLY_CLOSED'
            elif is_required:
                flag = 'REQUIRED — screen unusable without it'
            else:
                flag = 'optional filter'
            print(f'      L{line:<5} value={{{name}}}   {flag}')

    print()
    print(f'{"screens scanned":<38} {len(screens)}')
    print(f'{"screens asking for a typed identifier":<38} {len(by_screen)}')
    print(f'{"typed identifier inputs":<38} {len(rows)}')
    print(f'{"of those, REQUIRED":<38} {required}')
    print(
        f'{"  (declared PARTLY_CLOSED, excluded)":<38} '
        f'{sum(1 for r in rows if r[3] and (r[0], r[2]) in partly)}'
    )

    if '--check' not in sys.argv:
        return 0

    total = len(rows)
    failed = False

    # THE REQUIRED CLASS FIRST — it is the one that stops the work, so it is reported first and on
    # its own terms. A reader who sees only the total would read "26 against 26" as steady state and
    # miss that two screens cannot be used at all.
    if required > REQUIRED_TYPED_IDENTIFIER_BUDGET:
        print(
            f'\ntyped-identifier-inputs: FAILED — {required} REQUIRED typed identifier(s) against a '
            f'budget of {REQUIRED_TYPED_IDENTIFIER_BUDGET}.'
        )
        print(
            'A required identifier input means the form cannot be submitted without pasting a uuid, '
            'so the screen is not usable by anybody who does not already have another screen open.'
        )
        print(
            'Give it a chooser: add a SOURCE to `ENTITY_SOURCES` and gate its search route on ANY OF '
            'the permissions of the screens that use it (`common/picker-search.config.ts`). Run '
            '`picker-route-permissions.py` and `picker-route-reachability.mjs` after — a chooser '
            'calling a route the role cannot reach turns this fault into an unreachable route.'
        )
        failed = True
    elif required < REQUIRED_TYPED_IDENTIFIER_BUDGET:
        print(
            f'\ntyped-identifier-inputs: FAILED — only {required} REQUIRED remain, so lower '
            f'REQUIRED_TYPED_IDENTIFIER_BUDGET to {required}.'
        )
        print('At 0 it is a flat ban: no screen may ship unusable without a pasted identifier.')
        failed = True

    if total > TYPED_IDENTIFIER_BUDGET:
        print(
            f'\ntyped-identifier-inputs: FAILED — {total} typed identifier input(s) against a budget '
            f'of {TYPED_IDENTIFIER_BUDGET}.'
        )
        print(
            'Nobody knows a uuid. An optional one makes a filter unusable rather than the screen, '
            'which is why it is the larger budget and not the urgent one — but it only falls.'
        )
        print('Do NOT raise the budget: the owner struck attrition.')
        failed = True
    elif total < TYPED_IDENTIFIER_BUDGET:
        print(
            f'\ntyped-identifier-inputs: FAILED — only {total} remain, so lower '
            f'TYPED_IDENTIFIER_BUDGET to {total}.'
        )
        print('This half is what stops the ratchet becoming a ceiling.')
        failed = True

    if failed:
        return 1

    print(
        f'\ntyped-identifier-inputs: at its declared budgets — {TYPED_IDENTIFIER_BUDGET} typed, '
        f'{REQUIRED_TYPED_IDENTIFIER_BUDGET} of them REQUIRED.'
    )
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
