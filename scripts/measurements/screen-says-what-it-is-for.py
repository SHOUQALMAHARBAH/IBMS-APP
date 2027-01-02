# -*- coding: utf-8 -*-
"""EVERY SCREEN SAYS WHAT IT IS FOR — her walk, sentences 3, 87 and 88.

«بدي حدا يفهمني هاي الشاشة شو بتعمل» — three times, on three different screens, which is what
makes it a RULE rather than three fixes. A reader who has to infer a screen's purpose from its
table headings is reading the product the way its author already knows it.

## ⛔ A RECORD FILE IS EXEMPT STRUCTURALLY, NOT BY DECLARATION

`/customers/[id]` needs no sentence saying what it is for: the record's own NAME is at the top of
it, and decision 182 ruling 4 gives that head «the two most important facts». A sentence there
would explain a customer file to somebody looking at a customer file.

⟶ So the exemption is read off the BOARD the screen wears — `RecordPage` — rather than from a
  list somebody maintains. A record file that stops being a record file loses the exemption the
  same day, which a declared list cannot do.

## ⚠️ AND EVERYTHING ELSE IS DECLARED BY NAME

A create form, the home screen, a settings PANE whose parent carries the sentence. Each with its
reason, checked in both directions, so a declaration left behind after a conversion fails too.

    python scripts/measurements/screen-says-what-it-is-for.py              # the report
    python scripts/measurements/screen-says-what-it-is-for.py --check      # the gate
    python scripts/measurements/screen-says-what-it-is-for.py --self-test
"""
import io
import pathlib
import re
import sys

APP = pathlib.Path('apps') / 'web' / 'app' / '(app)'

# ⛔ DECLARED, WITH THE REASON. ⚠️ Not «forms are exempt» — a rule by SHAPE lets any screen opt
# out by growing a form.
DECLARED: dict[str, str] = {
    '/': (
        'the home screen. Decision 199 ruling 2 gives it its sections, and a sentence saying '
        'what the home screen is for is a sentence nobody reads twice'
    ),
    '/insurance-programs/new': 'a create FORM the list sends the reader to — the form IS the purpose',
    '/needs-assessments/new': 'a create FORM the list sends the reader to',
    '/provider-register-insurer': 'a registration FORM, reached from the provider register',
    '/provider-register-office': 'a registration FORM, reached from the provider register',
    '/invoices': (
        '🔴 HER OWN RULING — decision 169 ruling 2: «The intro-paragraph cell is REMOVED, not '
        'filled. Report the empty-cell count after.» ⛔ Giving this screen a purpose sentence '
        'would overturn a decision she took about this exact screen, which is why this gate '
        'declares it rather than the screen growing one'
    ),
    '/provider-offices': (
        'decision 169 ruling 2 made the slot omittable for exactly this case, and the screen '
        'records it in its own comment: what it owes a reader first is the CROSS-OFFICE caveat '
        'below, which is a `role="note"` and not a page intro'
    ),
    '/customers/kyc-queue': (
        'a WORK QUEUE whose own heading names it; its rows are the subject, and the screen it '
        'is reached from already says what the queue is'
    ),
    '/trust-account/statements/[id]': 'a record file: `StatementRecord`, which the page mounts, wears RecordPage',
    '/insurance-applications/forms/[id]': 'a record file: `ApplicationRecord`, which the page mounts, wears RecordPage',
    '/office-standards/[key]': 'a record file: `OfficeStandardFile`, which the page mounts, wears RecordPage',
    '/partner-shares/[id]': 'a record file: `PartnerStatement`, which the page mounts, wears RecordPage',
    '/commission/insurers/[id]': 'a record file: `InsurerStatement`, which the page mounts, wears RecordPage',
    '/commission/settlements/[id]': 'a record file: `SettlementRecord`, which the page mounts, wears RecordPage',
    '/settings/forms/[id]': 'a record file: `FormRecordView`, which the page mounts, wears RecordPage',
    '/settings/forms/[id]/versions/[versionId]': 'a record file: `ReviewScreen`, which the page mounts, wears RecordPage',
    '/settings/duty-segregation': 'a pane of the merged settings screen',
    '/settings/roles': 'a pane of the merged settings screen',
    '/settings/users': 'a pane of the merged settings screen',
    '/settings/security': 'a pane of the merged settings screen',
}

BOARDS = ('ListPage', 'RecordPage', 'DashboardPage', 'SettingsPage')


def say(line: str = '') -> None:
    enc = getattr(sys.stdout, 'encoding', None) or 'utf-8'
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(enc, 'replace').decode(enc))


def routes() -> dict[str, str]:
    out: dict[str, str] = {}
    if not APP.exists():
        return out
    for page in sorted(APP.rglob('page.tsx')):
        route = '/' + page.parent.relative_to(APP).as_posix()
        if route == '/.':
            route = '/'
        out[route] = io.open(page, encoding='utf-8').read()
    return out


def says_what_it_is_for(src: str) -> bool:
    """A purpose sentence, through a board's `description` slot or a `PageHeader`.

    ⚠️ IT LOOKS FOR THE SLOT, NOT FOR PROSE. A screen can carry any number of paragraphs about
    one of its sections; what this is about is the sentence at the TOP that says what the screen
    is. The slot is the only place that is structurally true of.
    """
    return bool(re.search(r'description=\{', src))


def is_record_file(src: str) -> bool:
    return bool(re.search(r'<RecordPage[\s/>]', src))


def findings(found: dict[str, str]) -> list[str]:
    out: list[str] = []
    for route, src in sorted(found.items()):
        if is_record_file(src):
            # ⚠️ BOTH DIRECTIONS: a record file that is ALSO declared means the declaration is
            #    redundant, and a redundant exemption is one nobody rechecks.
            if route in DECLARED:
                out.append(
                    '`%s` is a record file, which is exempt structurally, AND is declared — the '
                    'declaration is redundant and should come off.' % route
                )
            continue
        if says_what_it_is_for(src):
            if route in DECLARED:
                out.append(
                    '`%s` is declared as needing no purpose sentence and HAS one. The '
                    'declaration is stale (%s).' % (route, DECLARED[route])
                )
            continue
        if route not in DECLARED:
            out.append(
                '`%s` says nothing about what it is for. Her walk asks for one on sentences 3, '
                '87 and 88 — three screens, which is what makes it a rule. Add a `description` '
                'to its board, or declare it with a reason.' % route
            )
    for route in sorted(DECLARED):
        if route not in found:
            out.append(
                '`%s` is declared and is not a route any more — a stale declaration (%s)'
                % (route, DECLARED[route])
            )
    return out


def _self_test() -> int:
    global DECLARED
    saved = DECLARED
    cases = [
        ('a screen with a description passes', {'/a': "description={t('x')}"}, {}, ''),
        ('a screen without one refuses', {'/a': '<ListPage />'}, {}, 'says nothing about what it is for'),
        ('a record file is exempt structurally', {'/a': '<RecordPage name={x} />'}, {}, ''),
        ('declaring it clears the refusal', {'/a': '<ListPage />'}, {'/a': 'a create form'}, ''),
        ('a declared screen that HAS one refuses', {'/a': "description={t('x')}"}, {'/a': 'a form'}, 'declaration is stale'),
        ('a record file that is ALSO declared refuses', {'/a': '<RecordPage />'}, {'/a': 'a form'}, 'redundant'),
        ('a declaration for no route refuses', {'/a': "description={t('x')}"}, {'/b': 'gone'}, 'not a route any more'),
        ('prose is not a purpose sentence', {'/a': '<p>هذه الشاشة…</p>'}, {}, 'says nothing about what it is for'),
    ]
    failures = 0
    for name, found, decl, needle in cases:
        DECLARED = decl
        got = findings(found)
        ok = (any(needle in g for g in got) if needle else not got)
        failures += 0 if ok else 1
        say('  %s %s -- %d finding(s)' % ('ok  ' if ok else 'FAIL', name, len(got)))
    DECLARED = saved
    say('self-test: %d/%d' % (len(cases) - failures, len(cases)))
    return 1 if failures else 0


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    found = routes()
    records = sum(1 for s in found.values() if is_record_file(s))
    withs = sum(
        1 for s in found.values() if says_what_it_is_for(s) and not is_record_file(s)
    )
    say('  routes %d -- say what they are for %d -- record files %d -- declared %d'
        % (len(found), withs, records, len(DECLARED)))
    bad = findings(found)
    if '--check' not in sys.argv:
        for b in bad:
            say('  - ' + b)
        return 0
    if bad:
        say('REFUSED -- %d finding(s):' % len(bad))
        for b in bad:
            say('  - ' + b)
        return 1
    say('OK -- every screen says what it is for, or is a record file, or says why not.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
