# -*- coding: utf-8 -*-
"""Which of the four states a screen actually has — rules 1 and 3 of `docs/b7-consistency-record.md`.

Rule 3: "No screen leaves a person facing nothing. Every screen ends in one of four states: data · 'no
data' with the create action · 'you do not have permission' with the reason · 'something went wrong' with
the way to retry."

## THIS SCRIPT PROPOSES; THE READING DISPOSES

Batch 4 ran it over 20 screens, it flagged three, and **all three were false positives**. Each one taught it
something, and the first two are why the header is this long:

  1. **A rendering HELPER defined above `export default`.** `/audit-trail` defines `AuditLogTable` at the
     top of the file, so its `<table>` sits at line 93 and the browse FORM at line 300 — which reads as
     "form below table" and is not. The formal pass hit this same class on `/audit-trail` and three
     dashboards. Rule 1 offsets are therefore printed, never judged.

  2. **An error state that is not called `loadError`.** `/audit-trail` has `browseError`, `wfError` and
     `docError` — three, because it loads three independent things. A fixed name list reported the screen
     as having no error branch at all.

  3. **THE FOUR STATES CAN LIVE IN A CHILD COMPONENT.** `/access-recertification` renders its empty state
     inside `RecertificationItemsTable`, so the page file has no empty-state signal and the screen is
     correct. This script now follows local component imports one level deep, which fixes the count but
     does NOT make it reliable: a state two components down is still invisible.

  4. **A FILTER FORM ABOVE THE TABLE MASKS A CREATE FORM BELOW IT** — batch 6, and the only one of these
     that hid REAL violations rather than producing noise. The formal pass reported rule 1 as *0 violations*
     while `/vendors` had `onSearchSubmit` above the list and `onCreate` below it, and `/employees/[id]` had
     its training table above the form that records a training. A first-form-vs-first-table comparison is
     satisfied by the filter form, so the create form's position is never examined.

     The pass had documented "a filter form was mistaken for a create form" as a FALSE-POSITIVE class and
     corrected for it. That correction is what created this blind spot: telling the two apart stopped the
     noise and also stopped the check looking at the one that matters. Both are found now by comparing
     CREATE-form offsets against table offsets separately, keyed on the submit handler's name.

**So a flag here is a worklist row, not a finding.** A detail page has no "empty"; a create-only screen has
no table; a read-only screen has no form. None of those is a violation.

Run:  python scripts/measurements/four-states.py [<screen> ...]
"""
import io
import os
import re
import sys

WEB = os.path.join('apps', 'web')
APP = os.path.join(WEB, 'app', '(app)')

LOADING = re.compile(r'\bisLoading\b|\bloading\b|commonLoading|Loading\b')
# 🔴 `\bEmpty\b` COULD NOT SEE `<EmptyState>`, THE PRODUCT'S OWN COMPONENT FOR THIS EXACT STATE.
# The trailing `\b` needs a non-word character after «Empty», and `EmptyState` has an `S`. So every
# screen that answers this requirement the designed way read as NOT answering it — `/vendors/[id]`
# renders `<EmptyState title={t('vendNoDpas')} />` and was counted as missing.
#
# ⚠️ IT WAS INVISIBLE BECAUSE A PHANTOM MASKED IT, which is the part worth reading. `/vendors/[id]`
# passed anyway — on `.length === 0` found inside `lib/auth/api-client.ts`, which the child walk
# followed because the page imported `ApiError` from it. That expression is the HTTP client asking
# whether a RESPONSE BODY is empty; it is not a screen's empty state and never was. Message 62's
# decision-172 sweep removed that import, the phantom went with it, and the real defect surfaced.
# ⟶ TWO fixes, because either alone leaves the measurement wrong.
# ⚠️ AND THE THIRD GAP IS THE HOUSE NAMING FOR THIS COPY: `bcpNoPlanOnFile`, `vendNoDpas`,
# `smNoRecords`, `claimsQueueNoNumberYet` — a key whose name is `…No<Thing>`. `/bcp-dr-plans` renders
# «لا خطة على الملف» per row and read as having no empty state at all. ⟶ A `t('…No<Capital>…')` call
# counts, which is narrow enough not to match `noticeShown` or `nothing` and idiomatic enough to
# follow the dictionary's own convention.
# 🔴 `empty:` AS AN OBJECT KEY COUNTS, AND THAT IS THE TEMPLATE'S OWN CONTRACT ARRIVING.
# A screen on `ListPage` hands its empty sentence to `Pipeline` as `labels.empty` and renders no
# `<EmptyState>` tag of its own -- so this gate read `/declared-acts`, which had just been
# converted and whose sentence is `t('declaredActsEmptyInPeriod')`, as having NO empty state at
# all. The `Empty` alternative needs a word boundary and `...sEmptyInPeriod` has none, so the
# key-name alternative did not save it either.
#
# ⚠️ AND THE OTHER CONVERTED SCREENS WERE PASSING BY LUCK OF A KEY NAME: `/invoices`' sentence is
# `smNoRecords` and `/vendors`' is `venNone`, both of which the `No[A-Z]` and `None` alternatives
# happen to match. A screen whose empty sentence is named for its SUBJECT rather than for the
# absence would have failed exactly the same way, so the template's own slot is read directly.
EMPTY = re.compile(
    r"None(?:Yet|Match)?\b|\bEmpty(?:State)?\b|\.length\s*===\s*0"
    r"|t\(['\"]\w*No[A-Z]\w*['\"]\)|\bempty:\s"
)
# Any state whose name ends in Error/Failed — `/audit-trail` has three and none is called `loadError`.
# ⚠️ AND `loadError` HANDED TO `ListPage` COUNTS, WHILE AN IMPORT DOES NOT (2026-12-28). Thirteen
# list screens passed here on `import { ApiError } from …` — `{ …Error }` is what the second half
# matches — and failed the day the refusal test stopped needing that import. All thirteen do hand
# the template its `loadError` slot, so the slot is read, and imports are removed before reading.
ERROR = re.compile(
    r'\b\w*(?:[Ee]rror|[Ff]ailed)\b\s*\?|\{\s*\w*(?:[Ee]rror|[Ff]ailed)\s*\}'
    r'|^\s*loadError(?:,|:\s*\w+)', re.M
)
IMPORT_STATEMENT = re.compile(r"^import\b[^;]*;", re.M)
REFUSAL = re.compile(r'permissionRefusal(?:AnyOf|AllOf)?\(')
FORM = re.compile(r'<form\b')
# `<Table>` COUNTS TOO — see the note in `typed-identifier-inputs.py`. Rule 1 compares where
# the first form sits against where the first table sits, so a screen moved onto the primitive
# would read as having NO table and the rule would quietly stop being checkable on exactly the
# screens the design pass has reached.
TABLE = re.compile(r'<[Tt]able\b')
# A CREATE form, told apart from a FILTER form by its submit handler. This is the fifth false-positive class
# the formal pass documented — "a filter form was mistaken for a create form" — and correcting for it is what
# hid two REAL violations: a filter form above the table satisfied a first-form-vs-first-table comparison
# while the create form sat below the list. `/vendors` (onSearchSubmit above, onCreate below) and
# `/employees/[id]` (the training table above, onRecordTraining below) were both inside a pass that reported
# rule 1 as 0 violations.
CREATE_FORM = re.compile(
    r'<form[^>]*onSubmit=\{[^}]*\b(?:onCreate|onAdd|onRecord|onRegister|onLog|onRaise|onSave'
    r'|handleCreate|createPr)\w*'
)
FILTER_FORM = re.compile(
    r'<form[^>]*onSubmit=\{[^}]*\b(?:onSearch|onFilter|onBrowse|onQuery|onLookup|applyFilters'
    r'|runBrowse|runWorkflowHistory|runDocumentHistory|runSearch)\w*'
)
# Every form with a handler at all, so the two above can be measured against the TOTAL.
ANY_FORM = re.compile(r'<form[^>]*onSubmit=\{')
# WHAT THIS CANNOT CLASSIFY IS PART OF THE OUTPUT.
#
# Measured after the two rule-1 violations were found: 77 forms in the app carry an onSubmit handler and the
# first version of these patterns recognised 22. The two violations happened to use `onCreate` and
# `onRecordTraining` — which is LUCK, not coverage, and a check whose blind spot is two thirds of the
# population must not report "none found" as if it had looked at all of them.
#
# The residue is mostly a bare `submit` (14 screens) or an inline arrow calling it, which carries no
# information about the form's KIND at all. So the report prints an UNCLASSIFIED count and the rule-1 line
# says when a screen's forms are among them. A zero with 55 unclassified forms behind it is not a clean
# result; it is an unmeasured one.
# Local component imports, so a state rendered by a child is seen.
#
# 🔴 TWO LEVELS SINCE 2026-12-11, AND THIS FILE'S OWN COMMENT PREDICTED THE DAY. It read «One level
# only, deliberately: following the whole tree turns this into a bundler and the extra depth has not
# been needed», and the header one screen up already named the limitation — «a state two components
# down is still invisible».
#
# ⟶ Message 70 §5 merged `/settings/users`, `/settings/roles` and `/settings/duty-segregation` onto
# one page (her own instruction). The three routes are now one-line mounts of
# `AccessAdministration`, which is ONE level, and the three panels it mounts — where every load
# error, empty state and refusal lives — are TWO. So all three routes read as having no load-error
# branch while nothing about their behaviour had changed.
#
# ⚠️ AND DEEPENING IS SAFE IN THE RATCHET'S DIRECTION, which is why it is a method change rather
# than a budget change: the walk only ever ADDS source, so a finding can disappear and none can
# appear. Any budget that moves under it moves DOWN, and this gate demands that itself.
#
# ⛔ It is still not a bundler: two levels, no transitive closure, and `lib/` is still not followed.
IMPORT = re.compile(r"import\s*\{[^}]*\}\s*from\s*'((?:\.\.?/)[^']+)'")


# 🔴 AND THE WALK DOES NOT FOLLOW `lib/`. A child is a COMPONENT — something that renders part of
# this screen. `lib/` holds the api client, the dictionary and the formatters, and reading them let
# `api-client.ts`'s «is the response body empty» satisfy an EMPTY-STATE requirement for every page
# that imported `ApiError`. Measured: that one expression was crediting at least two screens with a
# state neither of them renders.
#
# ⛔ Scoped by DIRECTORY rather than by what the matcher finds there: the alternative is a list of
# expressions to ignore, which goes stale the first time somebody writes a different one.
NOT_A_COMPONENT = (os.sep + 'lib' + os.sep,)


def resolve(base_dir, spec):
    path = os.path.normpath(os.path.join(base_dir, spec))
    for candidate in (path + '.tsx', path + '.ts', os.path.join(path, 'index.tsx')):
        if not os.path.isfile(candidate):
            continue
        if any(part in candidate for part in NOT_A_COMPONENT):
            return None
        return candidate
    return None


def read_with_children(page_path, depth=2):
    """The page source, plus the source of locally-imported components, `depth` levels down.

    ⚠️ `seen` is keyed on the resolved PATH and shared across the whole walk, so a component two
    routes import is read once and a cycle terminates. Without it a pair of components importing
    each other would recurse until the stack went.
    """
    src = io.open(page_path, encoding='utf-8').read()
    extra = []
    seen = {page_path}

    def walk(source, base, left):
        if left <= 0:
            return
        for m in IMPORT.finditer(source):
            child = resolve(base, m.group(1))
            if not child or child in seen:
                continue
            seen.add(child)
            try:
                child_src = io.open(child, encoding='utf-8').read()
            except OSError:
                continue
            extra.append(child_src)
            walk(child_src, os.path.dirname(child), left - 1)

    walk(src, os.path.dirname(page_path), depth)
    return src, '\n'.join(extra)


def probe(page_src, child_src):
    both = page_src + '\n' + child_src
    return {
        'loading': bool(LOADING.search(both)),
        'empty': bool(EMPTY.search(both)),
        'error': bool(ERROR.search(IMPORT_STATEMENT.sub('', both))),
        'refusal': bool(REFUSAL.search(both)),
        # Rule 1 is about the PAGE's own layout, so offsets come from the page file alone.
        'forms': [page_src[:m.start()].count('\n') + 1 for m in FORM.finditer(page_src)],
        'tables': [page_src[:m.start()].count('\n') + 1 for m in TABLE.finditer(page_src)],
        'creates': [page_src[:m.start()].count('\n') + 1 for m in CREATE_FORM.finditer(page_src)],
        'filters': [page_src[:m.start()].count('\n') + 1 for m in FILTER_FORM.finditer(page_src)],
        'handlers': len(ANY_FORM.findall(page_src)),
    }


# ---------------------------------------------------------------------------- the ratchet
#
# THREE budgets, one per worklist, because the three states fail differently and a single total
# would let one be traded for another silently.
#
# Each is a WORKLIST and not a violation count — this script's own closing line says so, and batch 4
# flagged three screens that were all correct. So the budgets are at today's measured numbers and
# what they enforce is the owner's third part of decision 34: THE COUNT NEVER RISES. A NEW screen
# shipped without an empty state, a load-error branch or a permission refusal fails the build; the
# existing rows are read and closed deliberately, one at a time, lowering the budget as they go.
#
# The known-correct exceptions are why these do not start at 0 and why lowering them is a judgement
# rather than a sweep: a detail page addressed by an id answers 404 and not 403 ON PURPOSE (a 403
# there discloses that another office's record exists), `/settings/security` must stay ungated or ten
# of eleven roles can never enrol in MFA, and a screen that loads nothing has no empty state to be
# missing.
#
# Measured 2026-10-22 across 106 screens; all three matched the screen-pass measurement document.
# ⟶ 1 -> 0 on 2026-12-01 (message 65 §4), AND THE ONE THAT REMAINED WAS THE HOME SCREEN.
#
#   It had no load-error branch because it fetched NOTHING: it was a grid of links built from the
#   destination catalogue, which is already in memory. Owner decision 182 gave it a real read
#   (`GET /home`), and a real read needs all four states — so the last member of this class went
#   away by the screen gaining work rather than by anybody sweeping it.
#
#   ZERO IS THE RIGHT FLOOR AND IT HOLDS: every screen that loads something now says so when the
#   load fails, with a way forward.
NO_LOAD_ERROR_BUDGET = 0
# 9 → 8: module 10. The claim record names the permission it was refused for; it was on this
# list until the page was rewritten around the claim's file.
# 8 → 7 ON 2026-12-29, module 18: a refused renewal list names the permission it was refused for.
NO_PERMISSION_REFUSAL_BUDGET = 7

# 🔴 2 → 4 ON 2026-11-29, AND IT IS A CORRECTED MEASUREMENT RATHER THAN A LOOSENING. READ THIS BEFORE
# TOUCHING IT, because «the count never rises» is the rule this line appears to break.
#
# The 2 was never true. THREE separate blindnesses in `EMPTY` and in the child walk were crediting
# EIGHT screens with an empty state none of them renders, and all three are fixed above:
#
#   · `\bEmpty\b` could not match `<EmptyState>` — the trailing boundary needs a non-word character
#     and `EmptyState` has an `S`. The product's own component for this exact state was invisible.
#   · The child walk followed `lib/`, so `api-client.ts`'s «is the response body empty»
#     (`text.trim().length === 0`) satisfied an EMPTY-STATE requirement for every page importing
#     `ApiError`. That is the HTTP client, not a screen.
#   · The vocabulary missed the dictionary's own `…No<Thing>` naming.
#
# ⟶ HOW IT SURFACED: message 62's decision-172 sweep removed the `ApiError` import from the pages it
# converted, the phantom went with it, and the gate reported 4 where it had reported 2. Which is the
# gate working — a measurement defect found by an unrelated change, which is the only way a phantom
# ever gets found.
#
# AND THE FIXES RESOLVED EIGHT SCREENS: `bcp-dr-plans`, `cross-sell/[id]`, `prospects/new`,
# `settings/email`, `settings/insurance-lines`, `up-sell/[id]`, `vendors/[id]` and `/insurers`' list
# all render an empty state the gate could not see. So the direction of travel is strictly better:
# the honest figure is 4 and it can only fall from here.
#
# ⚠️ AND ALL FOUR SURVIVORS ARE THIS FILE'S OWN DECLARED EXCEPTION CLASS — «a screen that loads
# nothing has no empty state to be missing». `insurers/new` is a create form; `leads/[id]` and
# `prospects/[id]` are detail pages holding ONE record, whose «empty» is a 404; and
# `settings/duty-segregation` carries a form and no list at all. ⛔ So this is not a worklist of
# defects, and lowering it means deciding that one of those four should render something — which is
# a decision about words, and the words are the owner's.
#
# 🔴 AND 4 -> 2 ON 2026-12-02, WHICH IS THE SENTENCE ABOVE COMING TRUE SIDEWAYS.
#
# `leads/[id]` and `prospects/[id]` both left the class, and NOT because anybody decided they
# should render something. Owner decisions 185/187's «نقل العميل» put a `PickList` of the office's
# employees on each of them — so both screens now DO load something listable, and that list has a
# true empty sentence (`commonTransferNoEmployees`, «لا يوجد موظف آخر في هذا المكتب.») because an
# office of one person really can have nobody to transfer to.
#
# ⚠️ THE PARAGRAPH ABOVE WAS RIGHT ABOUT THE RECORD AND SILENT ABOUT THE SCREEN. A detail page's
# «empty» is still a 404 for the record it is about; what changed is that the page acquired a
# SECOND thing to be empty. ⟶ So the honest reading is that the exception class was never about
# detail pages — it is about pages that load nothing LISTABLE, and these two stopped being those.
#
# The remaining two are unchanged and still declared: `insurers/new` is a create form and
# `settings/duty-segregation` carries a form and no list.
# ⟶ 2 -> 1 on 2026-12-11 (message 70 §5), DEMANDED BY THE GATE'S OWN SECOND HALF. The child walk
# went from one level to two — see `read_with_children` — and a walk that reads MORE source can only
# remove findings, never add one. `/settings/users` and `/settings/duty-segregation` left this class
# with it; what remains is `insurers/new`, a create FORM, which is the one shape that genuinely has
# no list to be empty.
NO_EMPTY_STATE_BUDGET = 0

# Blank is not zero. A screen root that moves takes all three counts to zero, and a report of three
# zeroes is indistinguishable from a finished job.
MINIMUM_SCREENS_SCANNED = 90


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    rows = []
    for root, _, files in os.walk(APP):
        if 'page.tsx' not in files:
            continue
        rel = os.path.relpath(root, APP).replace(os.sep, '/')
        if rel == '.':
            rel = '(home)'
        if args and not any(a == rel or rel.startswith(a) for a in args):
            continue
        page_src, child_src = read_with_children(os.path.join(root, 'page.tsx'))
        rows.append((rel, probe(page_src, child_src)))
    rows.sort()

    header = '%-42s %-4s %-5s %-5s %-7s %s'
    print(header % ('screen', 'load', 'empty', 'error', 'refusal',
                    'form@ / table@ (rule 1 — read the PAIRS, and mind helpers)'))
    for rel, p in rows:
        pairs = ''
        if p['forms'] or p['tables']:
            pairs = 'forms %s | tables %s' % (p['forms'] or '-', p['tables'] or '-')
            if p['forms'] and p['tables'] and min(p['forms']) > min(p['tables']):
                pairs += '   <-- first form below first table: READ IT'
            # THE MASKED CASE, and the one that matters most: a CREATE form below a table, where a FILTER
            # form above it made the comparison on the line above pass. Two screens were wrong this way
            # inside a pass that reported rule 1 as 0 violations.
            elif p['creates'] and p['tables'] and min(p['creates']) > min(p['tables']):
                pairs += '   <-- CREATE form below a table, filter form above it: READ IT'
            elif (p['tables'] and p['handlers']
                  and p['handlers'] > len(p['creates']) + len(p['filters'])
                  and max(p['forms']) > min(p['tables'])):
                # UNDECIDED, and narrowed by batch 8: a form's KIND only matters when a form sits BELOW a
                # table. If EVERY form on the screen is above EVERY table, rule 1 holds whether that form
                # creates or filters — so an unclassified handler there is not an open question.
                #
                # That distinction took the undecided count from 26 to a much smaller set, and the five
                # screens batch 8 read (communications, complaints, feedback, retention-cases,
                # service-requests) are all in the dropped group: one form each, above its table.
                pairs += '   (unclassified form BELOW a table — rule 1 UNDECIDED here)'
        print(header % (rel,
                        'y' if p['loading'] else '.',
                        'y' if p['empty'] else '.',
                        'y' if p['error'] else '.',
                        'y' if p['refusal'] else '.',
                        pairs))
    print('\nscreens %d' % len(rows))
    for label, key in (('no load-error branch', 'error'),
                       ('no permission refusal', 'refusal'),
                       ('no empty-state signal', 'empty')):
        missing = [rel for rel, p in rows if not p[key]]
        print('%-24s %3d   %s' % (label, len(missing), ' '.join(missing[:8])))
    handlers = sum(p['handlers'] for _, p in rows)
    classified = sum(len(p['creates']) + len(p['filters']) for _, p in rows)
    print('%-24s %3d   of %d forms carrying a handler — rule 1 is UNDECIDED for the rest'
          % ('forms classified', classified, handlers))
    print('\nEach count is a WORKLIST. Batch 4 flagged three screens and all three were correct — read before\n'
          'calling anything a violation.')

    if '--check' not in sys.argv:
        return 0

    if args:
        print('\nfour-states: REFUSED — --check measures the whole app and was given a screen '
              'filter (%s). A budget compared against a subset is not a budget.' % ', '.join(args))
        return 1

    if len(rows) < MINIMUM_SCREENS_SCANNED:
        print('\nfour-states: REFUSED — only %d screen(s) scanned against a floor of %d. The screen '
              'root has moved and all three counts above are meaningless. Blank is not zero.'
              % (len(rows), MINIMUM_SCREENS_SCANNED))
        return 1

    failed = False
    for label, key, budget, const, consequence in (
        ('no load-error branch', 'error', NO_LOAD_ERROR_BUDGET, 'NO_LOAD_ERROR_BUDGET',
         'A screen whose read fails and says nothing leaves a reader looking at an empty page with '
         'no way to tell a broken server from an office with no records.'),
        ('no permission refusal', 'refusal', NO_PERMISSION_REFUSAL_BUDGET,
         'NO_PERMISSION_REFUSAL_BUDGET',
         'A screen that refuses without saying so sends somebody to ask for the wrong grant. Use '
         '`permissionRefusal(t, actKey, code)` — never write the sentence.'),
        ('no empty-state signal', 'empty', NO_EMPTY_STATE_BUDGET, 'NO_EMPTY_STATE_BUDGET',
         'An empty table reads as "nothing to see" where the honest answer is "nothing here yet, '
         'and here is how the first one gets created".'),
    ):
        actual = len([1 for _rel, p in rows if not p[key]])
        if actual > budget:
            print('\nfour-states: FAILED — %s is %d against a budget of %d.' % (label, actual, budget))
            print(consequence)
            print('Do NOT raise %s: the owner struck attrition, so this number only falls.' % const)
            failed = True
        elif actual < budget:
            print('\nfour-states: FAILED — %s is only %d, so lower %s to %d.'
                  % (label, actual, const, actual))
            print('This half is what stops the ratchet becoming a ceiling.')
            failed = True

    if failed:
        return 1

    print('\nfour-states: all three classes are at their declared budgets — %d load-error, '
          '%d refusal, %d empty-state.'
          % (NO_LOAD_ERROR_BUDGET, NO_PERMISSION_REFUSAL_BUDGET, NO_EMPTY_STATE_BUDGET))
    return 0


sys.exit(main())
