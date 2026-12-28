# -*- coding: utf-8 -*-
"""Identifiers rendered to a person — rule 2 of `docs/b7-consistency-record.md`.

"No field asks for an identifier — not in the question and not in the answer. A screen that accepts a name
and then prints a uuid in its results has half complied."

## Why this is a separate script, and why it exists at all

Rule 2 was swept BY HAND in item 5 batch 2 and had no guard. `hardcoded-ui-english.py` could not stand in
for one, and the reason is the finding that produced this file:

  **that script STRIPS `t(...)` calls before looking at a line**, because a key is not prose. So an
  identifier passed as a translation PARAMETER is invisible to it — which is exactly where an identifier
  most naturally ends up, because it is being put INTO a sentence.

Found on `/claims/[id]`, whose page heading read `t('claimsDetailHeading', { name: … ?? claim.id.slice(0, 8) })`.
Rule 6's guard reported that screen clean, correctly, and rule 2 had nothing looking at it.

So this script inspects the ARGUMENTS rather than discarding them, and it is the one place rule 2 is
checked. `--self-test` uses that real case.

## What counts

A uuid reaching a reader. In practice that is `.id` — whole or sliced — appearing anywhere a person can
see it: JSX text, a translation parameter, an `aria-label`, a template literal.

## What deliberately does not count

  * `key={x.id}` — React's reconciliation key, never rendered.
  * `href`/`router.push` — an id in a URL is how the web addresses a record, not a label.
  * a prop passed to a child component (`customerId={c.id}`) — the child decides whether to render it,
    and a prop that happens to be named for an id is not a display.
  * `data-testid` — machinery for tests.

Those four exclusions are why this is narrow rather than noisy: without them the first run produced
twenty-six hits of which two were real, and a guard that cries wolf is one people switch off.

## A CLASS, NOT THREE INCIDENTS: the fallback whose condition cannot happen

Three of the sites this found were `<readable name> ?? <uuid>` where the null branch is STRUCTURALLY
IMPOSSIBLE:

    RiskProfile.siteLabel      optional in the DTO, and 767 rows across two databases had one. The
                              column was nullable by OMISSION; it is now NOT NULL and the branch is gone.
    AuditLogEntry.actorName    `userId` is NOT NULL with ON DELETE RESTRICT, so the actor always resolves
                              — CLAUDE.md records it and a test asserts the refusal.
    CombinedDutyAct.actorName  the same shape on `/internal-controls`.

**A branch guarding a state the database forbids is not defensive.** It is a dormant identifier: it never
renders, so nobody reads it, so nobody notices it prints a uuid — and it wakes up silently if the
constraint ever moves. Dead code is exactly where nobody looks.

So when this script reports a `?? id` fallback, the first question is not "what should it show instead"
but **"can that branch be reached at all"** — and the answer comes from the schema and the writers, not
from the screen. If it cannot be reached, delete it; the value that made it unreachable is the answer.
If it can, the fallback needs something a person recognises, and a uuid is not that.

Run:  python scripts/measurements/rendered-identifiers.py [<screen> ...]
      python scripts/measurements/rendered-identifiers.py --self-test
"""
import io
import os
import re
import sys

APP = os.path.join('apps', 'web', 'app', '(app)')

# An id reaching a reader: `.id` or `.id.slice(...)`, or a field whose name ends in `Id`.
ID_EXPR = re.compile(r'\b\w+\.(?:id|\w+Id)\b(?:\.slice\([^)]*\))?')
# REAL-WORLD identifiers, which are not system ids and are shown ON PURPOSE. `nationalId` ends in "Id" and
# is the entire subject of `/employees/reveal` — a guard that flags that screen for displaying a national
# ID is the cry-wolf case in its purest form, so the exclusion is named rather than inferred.
DOMAIN_IDENTIFIER = re.compile(r'\.(?:nationalId|passportId|taxId|commercialRegistrationId)\b')
# Indexing a record BY an id (`revealed[r.id]`) reads the stored value out; the id is the key, not the
# thing shown.
INDEXED_BY_ID = re.compile(r'\w+\[\s*$')
# The four exclusions, checked against the SURROUNDING context rather than the expression.
NOT_A_DISPLAY = re.compile(
    r'(key=\{|data-testid|href=|router\.push|\bpush\(|encodeURIComponent|'
    r'params\.set|apiGet|apiPost|apiPatch|apiDelete|apiFetchBlob|'
    r'^\s*\w+Id=\{|\s\w+Id=\{|useState|useCallback|useEffect|const |let |return \{|'
    # FORM WIRING. `htmlFor` / `id` build a label-to-input association and are never shown. Without these
    # the first run reported 84 hits of which two were real — the cry-wolf direction, as useless as
    # under-counting and harder to recover from, because people switch the guard off rather than fix it.
    r'htmlFor=|\bid=\{|'
    # A COMPARISON or a NULL CHECK is not a display: the id decides something, it is not the something.
    r'===|!==|'
    # A ROUTE or a query string, including when the `push(` sits on an earlier line.
    r'`/|\?\w+=\$\{|'
    # EVENT HANDLERS and state setters. An id handed to `setVal(c.id, …)` or used as a record key in
    # `{ ...n, [r.id]: v }` is addressing something, not being shown to anybody.
    r'\bon[A-Z]\w+=|\bset[A-Z]\w+\(|\[\w+\.id\]:)'
)
CODE_PREFIX = ('//', '*', '/*', 'import ', 'type ', 'interface ')


def mask_comments(src):
    """Blank comments, keeping line numbers. Same reasoning as the rule-6 scan: a line toggle leaks."""
    def blank(m):
        return re.sub(r'[^\n]', ' ', m.group(0))

    src = re.sub(r'\{\s*/\*.*?\*/\s*\}', blank, src, flags=re.S)
    return re.sub(r'/\*.*?\*/', blank, src, flags=re.S)


def findings(src):
    """[(line_no, text)] where an identifier can reach a reader."""
    out = []
    for i, raw in enumerate(mask_comments(src).split('\n'), 1):
        s = raw.strip()
        if not s or s.startswith(CODE_PREFIX):
            continue
        if NOT_A_DISPLAY.search(raw):
            continue
        for m in ID_EXPR.finditer(raw):
            after = raw[m.end():]
            before = raw[: m.start()]
            if DOMAIN_IDENTIFIER.search(m.group(0)) or INDEXED_BY_ID.search(before):
                continue
            # TESTED, NOT SHOWN. The decisive question is what follows the expression: an id that gates a
            # branch is not a display, however close it sits to one. `{u.employeeId ? (`,
            # `{x.approvedByUserId ? t('yes') : t('no')}` and `ids.has(i.id)` all read as hits to a
            # position-only rule, and all three are the id DECIDING something rather than being shown.
            #
            # THE SEVENTH BLIND SPOT, AND THE OWNER FOUND IT BY READING A SCREEN.
            # `[^.]` above was written to let OPTIONAL CHAINING (`?.`) through and it also
            # let NULLISH COALESCING through, because the second `?` of `??` satisfies it.
            #
            # Those two operators mean OPPOSITE things and differ by one character:
            #
            #   `{x.approvedByUserId ? t('yes') : t('no')}`   the id is a CONDITION
            #   `{x.approvedByUserId ?? '—'}`                 the id IS THE VALUE
            #
            # So the one shape this budget exists to count was the one shape it could not
            # see. `CLAUDE.md` describes the class in exactly those terms — *the `?? id`
            # fallback that always produces something to render and is exactly what the
            # budget counts* — and the detector was blind to the operator in that sentence.
            #
            # Measured: excluding `??` adds FOUR findings across three screens, every one
            # real and zero false positives. `/needs-assessments/[id]` renders a reviewer
            # and an approver uuid under their Arabic labels, `/bank-reconciliation` an
            # invoice id in a table cell, and `/dsr` an insured person's uuid fragment.
            if re.match(r'\s*(?:\?[^.?]|&&|\|\||\)|\s*:\s*$)', after):
                continue
            if re.search(r'\.(?:has|includes|indexOf|get|find)\($', before):
                continue
            # A DISPLAY is: inside JSX text `{…}`, inside a template literal, inside an aria-label, or
            # passed as a value in a translation parameter object. The `t(` case is the whole point of
            # this file — the rule-6 scan throws that argument away.
            displayed = (
                'aria-label' in raw
                or '`' in before
                or re.search(r'\bt\(|\btr\(|\btPlural\(', before) is not None
                or re.search(r'^\s*\{', raw) is not None
                # ANY `>` earlier on the line, not one IMMEDIATELY before the brace. Once past a closing
                # angle bracket you are in children, and anything there is rendered.
                #
                # THE SIXTH BLIND SPOT, and the only one introduced by a REFORMAT rather than by code:
                # `<span style={{ opacity: 0.7 }}>· {r.entityId}</span>` stopped being reported when
                # prettier wrapped the line, because the `· ` between the `>` and the `{` defeated a
                # `>\s*\{` rule. The violation never changed — only its formatting did, and the count
                # silently fell by one. A detector whose answer depends on line wrapping is measuring the
                # formatter.
                # `[^=]>` and not a bare `>`: the `>` of an ARROW FUNCTION is not a JSX tag close, and
                # widening to any `>` pulled in every `onChange={(e) => setVal(c.id, …)}` handler — 27
                # findings became 54, almost all of them handlers passing an id to a setter. An id given to
                # a handler is not displayed.
                or re.search(r'[^=]>', before) is not None
            )
            if displayed:
                out.append((i, s[:88]))
                break
    return out


def self_test():
    cases = [
        (
            'THE REAL MISS — an id inside a translation parameter',
            "            {t('claimsDetailHeading', { name: claim.id.slice(0, 8) })}\n",
            True,
        ),
        (
            'an id inside a template literal',
            "                {p.siteLabel ?? `Risk profile ${p.id.slice(0, 8)}`}\n",
            True,
        ),
        (
            'an id in an aria-label',
            "              aria-label={t('rpOpenSurveyAria', { name: profile.id })}\n",
            True,
        ),
        ("a React key is not a display", '              key={profile.id}\n', False),
        (
            'an id in a route is not a display',
            "                onClick={() => router.push(`/policies/${policy.id}`)}\n",
            False,
        ),
        (
            'an id passed to a child is not a display',
            '            customerId={customer.id}\n',
            False,
        ),
        ('a data-testid is not a display', '  <li data-testid={`row-${r.id}`}>\n', False),
        (
            'a NATIONAL ID is a real-world identifier, shown on purpose',
            "        <p>{t('empdNationalIdLabel')} {employee.nationalId}</p>\n",
            False,
        ),
        (
            'indexing a record BY an id reads the value out, not the id',
            "              {t('empRevealNationalIdLabel')} {revealed[r.id]}\n",
            False,
        ),
        (
            'THE SIXTH — JSX text separated from its > by other characters',
            '          <span style={{ opacity: 0.7 }}>- {r.entityId}</span>\n',
            True,
        ),
        (
            'an arrow function is not a JSX tag close',
            '            onChange={(e) => setVal(c.id, e.target.value)}\n',
            False,
        ),
        (
            'THE SEVENTH MISS — a `??` fallback renders the ID ITSELF when the name is absent',
            "                {assessment.reviewedByUserId ?? '-'}\n",
            True,
        ),
        (
            'a TERNARY on that same field is the id DECIDING, not being shown',
            "                {assessment.reviewedByUserId ? t('yes') : t('no')}\n",
            False,
        ),
        (
            'OPTIONAL CHAINING is still not a finding — the case `[^.]` was written for',
            '                {assessment.reviewer?.fullName}\n',
            False,
        ),
    ]
    failures = 0
    for name, src, expected in cases:
        got = len(findings(src)) > 0
        ok = got == expected
        print('  %s%s' % ('ok   ' if ok else '*** FAIL *** ', name))
        if not ok:
            failures += 1
            print('      expected %s, got %s' % (expected, got))
    if failures:
        print('\nSELF-TEST FAILED — %d case(s).' % failures)
        return 1
    print('\nSELF-TEST PASSED — the translation-parameter case is caught.')
    return 0


# ---------------------------------------------------------------------------- the ratchet
#
# Decision 34's third part: THE COUNT NEVER RISES. A screen delivered carrying an identifier where
# the record has a human name is NOT DELIVERED, and does not become a deferred row — so this is a
# budget that comes DOWN as screens are fixed and may never go up.
#
# It fails in BOTH directions, which is the half that stops a ratchet becoming a ceiling: at 0 it is
# a flat ban on the class with no switch to throw, exactly as `MISSING_DESCRIPTION_BUDGET` reached 0
# and stayed there.
#
# Measured 2026-10-22 across 106 screens. The figure matched the screen-pass measurement document's
# own, which is why this was wired rather than stopped on — a document and a script that disagree
# mean one of them is wrong and we do not yet know which.
#
# 29 -> 24 on 2026-10-23, batch five item 1(a), lowered by exactly what was fixed and no more: five
# screens whose Customer column rendered the first eight characters of a uuid now render the
# customer's name, resolved by the api — `/complaints`, `/feedback`, `/service-requests`,
# `/retention-cases` and `/communications`.
#
# FOUR OF THE FIVE ARE AN `include`; THE FIFTH IS NOT, AND THAT IS A FINDING RATHER THAN A STYLE
# CHOICE. `CommunicationLog.customerId` is a bare `String?` with no `@relation` and no foreign key,
# so there is nothing to include and an id pointing at a deleted customer is representable — the
# `Customer.ownerUserId` shape one table over (register entry 63). Its name is resolved by a second
# read over the ids a page returned, one query for the page.
# 24 -> 19 on 2026-10-23, batch six item 2, lowered by exactly what was fixed and no more:
#
#   /transaction-monitoring   1  the AML queue's Customer column — `include`, name resolved by the api
#   /retention-disposal       2  the legal hold's Subject column (one expression, two lines)
#   /consent                  2  the consent register's Subject — one of THREE relations
#
# AND THE BUDGET CANNOT REACH 0 IN THIS MODULE, BY OWNER DECISION 46 RATHER THAN BY SHORTFALL.
# Six of the nineteen are records with NO HANDLE AT ALL — an opportunity, a needs assessment, an
# insurance programme, a retention schedule item. Giving any of them a readable reference means
# inventing THE FIRST NUMBERING SCHEME IN THIS PRODUCT (batch five measured that nothing here
# generates one), and receipts, remittances, settlements and commission entries all live in module
# 7, whose money is frozen. Designing a financial numbering scheme before its module is building
# blind, so those six are DEFERRED-BY-DECISION to module 7 and the four-state `recordHandle` field
# is the answer for them until then. Do not try to take the budget to zero here.
#
# A FURTHER FOUR of the nineteen need a DECISION rather than a name and are reported in register
# entry 126 with the question that decides each: three polymorphic `entityId`s over an OPEN
# `entityType` set, and `/dashboards/policy`'s reachable `policyNumber ?? policyId` fallback.
# 19 -> 18 on 2026-10-23, batch seven item 2: `/cross-border-transfers`' Approved-by column now
# names the approver, resolved through decision 48's one resolver (the HR record where the account
# is linked) rather than rendering eight characters of a uuid.
# 18 -> 16 on 2026-10-23, batch eight, lowered by exactly what was closed and no more:
#
#   /audit-trail        1  the document VERSION's uploader, by name (decision 48's resolver)
#   /dashboards/policy  1  owner decision 50 — a policy with no number yet is named by its
#                          CUSTOMER plus a state word, never by its internal id
#
# AND `/audit-trail`'s POLYMORPHIC `entityId` DELIBERATELY STILL COUNTS — owner decision 49. That
# column now renders the type's own Arabic word plus the number («وثيقة رقم …») where the stored
# type is one of decision 41's eighteen, and the stored type as machine text where it is not. The
# ID STAYS IN FULL because it is the only way a reader can look the record up, and the ruling
# accepts that: a NAME there would silently stop appearing each time a module is added.
# Measured — dev holds 32 distinct `entityType` values and db-test 139, against eighteen labels.
# 10 -> 12, AND THE FIGURE WENT UP BECAUSE THE INSTRUMENT WAS CORRECTED.
#
# The owner read two uuids under «راجعه» and «اعتمده» on `/needs-assessments/[id]` while
# this gate reported 10 and that screen was not in the measurement at all. The cause is
# the seventh blind spot above: `??` was being read as a ternary, so the ONE SHAPE this
# budget exists to count — the `?? id` fallback — was the one shape it could not see.
#
# Widening it found FOUR sites. Two are closed in the same commit (decision 48's
# resolver on `/needs-assessments/[id]`), leaving 12.
#
# RAISING A BUDGET IS NOT ALLOWED TO ABSORB A REGRESSION, and this is not one — the
# proof is that every newly-visible site PREDATES this batch: `/bank-reconciliation`
# L208 is from 2026-09-03 (`fa6b9d6`, nearly two months) and `/dsr` L225 from
# 2026-10-19 (`a5184ec`). Nothing was added; a wrong number was corrected. The mirror of
# the recorded rule that a FALLING count can mean the matcher stopped being wrong rather
# than that a capability was connected.
#
# The two that remain from the widening are both reported rather than fixed:
#   * `/bank-reconciliation` renders an `invoiceId`, and `Invoice` carries NO readable
#     handle at all — no number, no reference. Giving it one means inventing this
#     product's first invoice numbering scheme, which is decision 46's ground exactly
#     and belongs with the money.
#   * `/dsr` renders an insured person's uuid fragment where a customer would get a
#     link. Closing it is an api view change on a PDPL screen.
#
# 11 -> 10 on 2026-11-22 (message 51 §1). OWNER DECISION 157 table ج row ٨ renames the control on
# /insurance-programs/[id] that opens the needs assessment: it rendered the first eight characters
# of the assessment’s internal id and now reads «تقييم الاحتياجات ({الحالة})», with the
# status through the shipping vocabulary. Decision 153 §٦ criterion 4 is the rule
# («لا رقم داخلي في عنوان صفحة برنامج التأمين ولا في سطر تدقيق الوثيقة») and this is its
# first half; the second, the policy checking line, was never counted here because it renders a
# FIELD rather than a slice.
#
# ⚠️ THE RATCHET DEMANDED THIS, BY NAME, on the commit that earned it — a budget left
# above the real count stops being a ratchet and silently re-admits what it just paid for.
# 10 -> 7 on 2026-11-25: OWNER DECISION 163 RULING 1 removed three at once (the opportunity's
# title, its programme link and its list card). The DOWN direction below demanded it by name.
# 7 -> 6 on 2026-11-28: DECISION 167/13 took the raw `invoiceId` off `/bank-reconciliation`'s
# exception table, where it had been a bare uuid with nothing in the product able to resolve one
# for a reader. It names the POLICY now, looked up among the invoices already on the screen, and
# an exception whose invoice is not among them renders an ABSENCE rather than the id. The DOWN
# direction demanded this by name on the commit that earned it, for the eleventh batch running.
# 6 -> 5 on 2026-12-14, message 73 row 1: `/audit-trail` stopped rendering the entity identifier.
# The box the owner's walk names («ولسا بده معرفات») is gone, and an id arriving from a link is
# ANNOUNCED rather than printed. The DOWN direction demanded this figure by name, which is the
# half that stops the ratchet becoming a ceiling.
# 3 -> 0, module 7 item 17: records with a number are shown by it and the rest by their day.
RENDERED_IDENTIFIER_BUDGET = 0

# The floor is the smaller of the two guards and the one that has fired for real. Four separate
# measurements in this repository have reported a clean nothing because their matcher stopped
# matching: a screen root that moves takes the count to zero and the report then reads exactly like
# a fixed codebase. Blank is not zero.
MINIMUM_SCREENS_SCANNED = 90


def main():
    if '--self-test' in sys.argv:
        return self_test()
    args = [a for a in sys.argv[1:] if not a.startswith('--')]

    screens = []
    for root, _, files in os.walk(APP):
        if 'page.tsx' in files:
            rel = os.path.relpath(root, APP).replace(os.sep, '/')
            if not args or any(a in rel for a in args):
                screens.append(rel)
    screens.sort()

    total = 0
    for rel in screens:
        hits = findings(
            io.open(os.path.join(APP, rel, 'page.tsx'), encoding='utf-8').read()
        )
        if not hits:
            continue
        total += len(hits)
        print('%-40s %d' % (rel, len(hits)))
        for line, text in hits:
            print('      L%-5s %s' % (line, text))

    print('\nscreens scanned                     %4d' % len(screens))
    print('identifiers reaching a reader       %4d' % total)

    if '--check' not in sys.argv:
        return 0

    if args:
        print(
            '\nrendered-identifiers: REFUSED — --check measures the whole app and was given a '
            'screen filter (%s). A budget compared against a subset is not a budget.' % ', '.join(args)
        )
        return 1

    if len(screens) < MINIMUM_SCREENS_SCANNED:
        print(
            '\nrendered-identifiers: REFUSED — only %d screen(s) scanned, against a floor of %d. '
            'The screen root has moved and every number above is meaningless. Blank is not zero.'
            % (len(screens), MINIMUM_SCREENS_SCANNED)
        )
        return 1

    if total > RENDERED_IDENTIFIER_BUDGET:
        print(
            '\nrendered-identifiers: FAILED — %d identifier(s) reach a reader against a budget of '
            '%d.' % (total, RENDERED_IDENTIFIER_BUDGET)
        )
        print(
            'A uuid or a raw enum rendered where the record has a name or an Arabic label is this '
            'product failing at the one thing it exists for: the broker cannot read it, cannot act '
            'on it, and cannot tell you which record it names.'
        )
        print(
            'Render the name the record already carries. Where the view does not send one, include '
            'it — one include rather than N lookups, which is what `ConflictOfInterestRegisterEntry` '
            'does and why.'
        )
        print('Do NOT raise the budget: the owner struck attrition, so this number only falls.')
        return 1

    if total < RENDERED_IDENTIFIER_BUDGET:
        print(
            '\nrendered-identifiers: FAILED — only %d remain, so lower RENDERED_IDENTIFIER_BUDGET '
            'to %d.' % (total, total)
        )
        print(
            'This half is what stops the ratchet becoming a ceiling. An improvement recorded is an '
            'improvement that cannot be silently given back.'
        )
        return 1

    print(
        '\nrendered-identifiers: the class is at its declared budget of %d.'
        % RENDERED_IDENTIFIER_BUDGET
    )
    return 0


sys.exit(main())
