# -*- coding: utf-8 -*-
"""No screen opens on its create form — owner decision 195 ruling 2, §2 item 9.

## WHAT THE OWNER ASKED FOR, AND WHY IT IS A GATE RATHER THAN A SWEEP

Her full walk of 10 December closes with the defect she met on screen after screen, and with the
remedy in her own words:

    «الشاشات بتستنى انا اعمل اشي عشان تتعبى»
    — the screens sit there waiting for me to do something before they fill up.

    «ممكن اقترحلك شغلة انو الاضافة و كلشي عملية انشاء مش تكون مفتوحة بداية الصفحة يعني يكون زي زر
    بأول الصفحة ع الطرف لما نضغطه تظهرلي شاشة الانشاء بغض النظر شو ما كان الانشاء يكون هيك»
    — the create form should not be open at the top of the page; a button at the start of the
      page opens it, whatever is being created.

And her account of what it costs a reader, which is the half that makes it a correctness problem
rather than a taste one:

    «لما افتح اي شاشة بكون الانشاء و التسجيل و هذول هذا اول شي بشوفه بس مثلا المعلومات الاساسية
    لازم انزل لاخر الشاشة لحتى اعرف هاي الشاشة شو جواها من معلومات و بيانات»
    — the first thing I see is the create form, and I have to scroll to the end of the screen to
      find out what is actually in it.

⟶ **So "the create form is above the data" is a measurable property of a file, and this gate
  measures it.** A screen fixed by hand today is a screen the next batch re-breaks; the budget is
  what makes the direction one-way.

## HOW IT DECIDES, AND THE TWO FALSE-POSITIVE CLASSES IT INHERITS

Both matchers come from `four-states.py`, which earned them the hard way — ⛔ they are NOT
re-invented here, because that file's own header records two bugs paid for in finding them:

  · A FILTER form is not a create form. Telling them apart is what `CREATE_FORM` /`FILTER_FORM`
    exist for; a first-form-vs-first-table comparison is satisfied by the filter row and never
    looks at the create form below the list. That correction once hid two real violations.
  · A rendering HELPER defined above `export default` shifts every offset in the file, so
    `/audit-trail`'s table reads at line 93 and its form at line 300 — *«which reads as "form
    below table" and is not»*.

⟶ **This gate closes the second one rather than inheriting it: offsets are measured inside the
  DEFAULT EXPORT's body**, so a helper above it cannot move them. That is the one thing it does
  that its parent does not.

## ⛔ A FORM IN A SIDE PANEL IS NOT A VIOLATION — IT IS THE FIX

Decision 195 ruling 2 puts the create form in a `SidePanel` behind a named button. A panelled form
is markup that exists in the file and is NOT on screen at load, so a gate that counted it would
refuse exactly the screens that had been corrected — and would push the next engineer to delete
the form rather than move it. A create form at or after the first `<SidePanel` is therefore
counted as panelled.

⚠️ THAT TEST IS DELIBERATELY POSITIONAL AND IT OVER-FORGIVES RATHER THAN OVER-REPORTING. A file
whose panel opens at line 200 and whose create form sits at line 400 inside something else would
be read as panelled. The alternative — parsing JSX to find the real ancestor — is a parser, and a
regex that pretends to be one is the recorded defect class (`new-permission-mark.config.spec.ts`
twice, `api-hrefs-resolve.py` once). ⟶ The blind spot is stated, it can only UNDER-report, and
`e2e/first-viewport.spec.ts` is what actually walks the rendered pages.

Run:  python scripts/measurements/form-first-viewport.py            # the report
      python scripts/measurements/form-first-viewport.py --check    # the gate
      python scripts/measurements/form-first-viewport.py --self-test
"""
import io
import os
import re
import sys

WEB = os.path.join('apps', 'web')
APP = os.path.join(WEB, 'app', '(app)')

# ⛔ COPIED FROM `four-states.py` RATHER THAN RE-INVENTED. See the header.
TABLE = re.compile(r'<[Tt]able\b')
# 🔴 `<Form` AS WELL AS `<form`, AND `onValidSubmit` AS WELL AS `onSubmit` — WALK 37.
#
# ⚠️ FOUND BY THIS GATE PASSING WHEN IT SHOULD NOT HAVE. Converting every bare `<form>` to the
# `Form` primitive made this matcher blind: `/employees/[id]` stopped being reported and the gate
# asked for its declaration to be removed «because it no longer violates». It violates exactly as
# much as it did an hour earlier — the identity pane still opens on a form — and the only thing
# that changed is the tag's spelling.
#
# ⛔ A gate whose population silently empties when a primitive is adopted is worse than one that
# never existed: it reports zero and everybody believes the rule holds.
CREATE_FORM = re.compile(
    r'<[Ff]orm[^>]*on(?:Valid)?Submit=\{[^}]*\b(?:onCreate|onAdd|onRecord|onRegister|onLog'
    r'|onRaise|onSave|handleCreate|createPr)\w*'
)
# The panel the create form belongs in once a screen is on its template.
PANEL = re.compile(r'<SidePanel\b|\bpanel=\{|<ListPage\b')
# Where the screen's own component starts. Anything above it is a helper and cannot be
# «the first thing I see».
DEFAULT_EXPORT = re.compile(r'^export default function\s+\w+', re.M)

"""THE INHERITED POPULATION, AND IT MAY ONLY FALL.

🔴 IT STARTED AT SEVEN, AND THOSE SEVEN WERE NOT A SAMPLE — THE GATE FOUND THE SAME SCREENS THE
OWNER DID. Measured on the branch that introduced it, every one was a screen her walk names, in
most cases as the worst thing she saw. That agreement is the gate's own validation: it was written
from her closing summary and it independently reproduced her list, so what it measures is what she
was actually looking at.

⟶ **It is THREE now.** `/information-assets`, `/vendors`, `/knowledge-base` and `/bcp-dr-plans` left by being fixed — the list first, the
  create form in a `SidePanel` behind a named button, and its «حدث خطأ ما» replaced by decision
  172's own field sentences. The figure falls here in the same commit, which `--check` enforces
  from the other direction by refusing a stale entry.

⛔ A SCREEN LEAVES THIS LIST BY BEING FIXED — the form moved into a `SidePanel` behind a named
button — NEVER by being re-declared. And ⛔ nothing may be ADDED to it: a violation on a screen not
named here is a NEW one, and the gate fails it by name. That is the half that makes this a ratchet
rather than a tally, and `--check` refuses a stale entry too, so the figure falls in the commit
that earns it rather than drifting out of date.

⚠️ There is deliberately NO exceptions list. Every row is a debt with her sentence attached.
"""
KNOWN: dict[str, str] = {
    # ✅ `/employees` LEFT THIS LIST ON 2026-12-11 (message 70 §5), 2 -> 1. Her note was
    # «بتحس مش عملي اني انزل كثير عشان اشوف الجدول … و كمان كلو ماخذ الايمنت ع الجنب و باقي الصفحة فاضية», and the
    # screen is on `ListPage` now: a twenty-field form in four sections moved into the row panel
    # behind «تسجيل موظف جديد», so the register is what the screen opens on. The gate REFUSED the
    # branch until this line went, which is the mechanism working: a screen leaves this list by
    # being fixed and never by being re-declared.
    # ✅ `/employees/[id]` IS ON `RecordPage` SINCE 2026-12-11 (message 70 §5) — four stacked
    # `<section>`s became four tabs, and the declaration above forecast exactly that. It STAYS
    # declared, and the reason is now measured rather than forecast:
    #
    # ⚠️ THIS GATE IS POSITIONAL AND READS THE FILE, NOT THE VIEWPORT. A tabbed record keeps
    # every pane in one source file, so the training form still precedes the training table by
    # LINE while a reader sees neither until they open that tab. ⛔ Not fixed by teaching the
    # matcher about tabs: that is the JSX-parser road this file's header already refuses, and
    # the under-report would then hide a genuinely form-first screen.
    #
    # ⛔ AND THE IDENTITY PANE REALLY DOES OPEN ON A FORM, which is correct: the national-ID
    # REVEAL form is an audited read of the one sensitive field on the screen, and it sits
    # beside the field it governs. Moving it elsewhere to satisfy a positional measurement
    # would separate a control from its subject. It is not a CREATE form, which is what
    # decision 195 ruling 2 is about.
    '/employees/[id]': 'tabbed on RecordPage; the identity pane opens on the national-ID '
                       'REVEAL form, which belongs beside the field it governs — not a create form',
    # ✅ `/settings/roles` LEFT THIS LIST ON 2026-12-11 (message 70 §5), 3 -> 2. Her note was
    # «تصميمها بيخزي بتعمل اكسباند لتحت ولازم انزل بالشاشة عشان اشوف ايش في تحت», and the
    # declaration beside it said «merges with users on SettingsPage». That is what happened: the
    # three access-administration routes are one `SettingsPage` with three gated tabs, so the
    # create form no longer sits above the table a reader came for. ⛔ A screen leaves this list by
    # being FIXED, never by being re-declared.
}


def _bodies() -> dict[str, str]:
    out: dict[str, str] = {}
    for root, _dirs, files in os.walk(APP):
        for name in files:
            if name != 'page.tsx':
                continue
            path = os.path.join(root, name)
            rel = os.path.relpath(path, APP).replace(os.sep, '/')
            route = '/' + os.path.dirname(rel).replace('\\', '/')
            try:
                with open(path, 'rb') as fh:
                    out[route if route != '/.' else '/'] = fh.read().decode('utf-8')
            except (UnicodeDecodeError, OSError):
                continue
    return out


# A helper declared INSIDE the component — `  function renderCreateForm(kind) {`. The leading
# whitespace is what distinguishes it from the component's own `export default function`, which is
# at column zero.
NESTED_HELPER = re.compile(r'^[ \t]+function\s+(\w+)\s*\(', re.M)


def _block_end(body: str, start: int) -> int:
    """Offset just past the closing brace of the block opening at or after `start`."""
    i = body.find('{', start)
    if i < 0:
        return len(body)
    depth = 0
    while i < len(body):
        if body[i] == '{':
            depth += 1
        elif body[i] == '}':
            depth -= 1
            if depth == 0:
                return i + 1
        i += 1
    return len(body)


def _rendered_at(body: str, create: int) -> int:
    """
    WHERE A CREATE FORM IS RENDERED, which is not always where it is WRITTEN.

    🔴 THIS GATE'S OWN RECORDED BLINDNESS, ONE LEVEL IN. Its header says a rendering helper
    defined ABOVE `export default` «shifts every offset in the file», and closes that by measuring
    inside the default export's body. A helper defined INSIDE the component has exactly the same
    effect and nothing protected against it: `/settings/org-units` writes its create form in
    `renderCreateForm(kind)` at relative line 183 and CALLS it inside the `SidePanel` at 546, so
    the form a reader only ever sees in the panel read as «183 — above the table», and the gate
    refused a screen that already obeys decision 195 ruling 2.

    ⚠️ IT SURFACED ONLY WHEN THE ROWS BECAME A `<Table>` (message 72 item 14). Before that the
    screen had no table at all, so the comparison never ran and the false reading sat dormant
    behind «create-only screen» — which is why this is fixed in the gate rather than worked round
    in the screen.

    ⟶ A form inside a nested named helper is resolved to that helper's FIRST CALL SITE, which is
    where the reader meets it. ⛔ A helper that is never called keeps its declaration line: an
    uncalled helper renders nowhere, but moving it would be this function guessing, and the
    position it already has is the honest one.
    """
    best: tuple[int, str] | None = None
    for h in NESTED_HELPER.finditer(body):
        end = _block_end(body, h.end())
        if h.start() <= create < end:
            # Innermost wins: a helper nested in a helper is resolved by the inner one first.
            if best is None or h.start() > best[0]:
                best = (h.start(), h.group(1))
    if best is None:
        return create
    decl_start, name = best
    decl_end = _block_end(body, decl_start + len(name))
    calls = [
        c.start()
        for c in re.finditer(r'\b' + re.escape(name) + r'\s*\(', body)
        if not (decl_start <= c.start() < decl_end)
    ]
    return min(calls) if calls else create


def violations(bodies: dict[str, str]) -> tuple[list[tuple[str, int, int]], list[str]]:
    """Returns (violations, notes). A violation is (route, create-form line, first-table line)."""
    bad: list[tuple[str, int, int]] = []
    notes: list[str] = []
    for route, src in sorted(bodies.items()):
        m = DEFAULT_EXPORT.search(src)
        # A page with no default export of its own is a re-export or a server wrapper; it renders
        # no form and is not this gate's business.
        if not m:
            notes.append(f'  {route}: no default export in this file, skipped')
            continue
        body = src[m.start():]

        creates = [
            body[: _rendered_at(body, c.start())].count('\n')
            for c in CREATE_FORM.finditer(body)
        ]
        if not creates:
            continue
        tables = [body[:tm.start()].count('\n') for tm in TABLE.finditer(body)]
        panels = [body[:pm.start()].count('\n') for pm in PANEL.finditer(body)]

        first_create = min(creates)
        # Panelled: the form sits at or after a panel's opening tag. See the header for why this
        # is positional and why it can only under-report.
        if panels and first_create >= min(panels):
            continue
        # No table at all: a create-only screen (an import wizard, a single form). Not a
        # violation — there is no data it is sitting on top of.
        if not tables:
            notes.append(f'  {route}: a create form and no table — create-only screen, not a violation')
            continue
        if first_create < min(tables):
            bad.append((route, first_create + 1, min(tables) + 1))
    return bad, notes


def main(argv: list[str]) -> int:
    if '--self-test' in argv:
        return _self_test()
    check = '--check' in argv
    bodies = _bodies()
    bad, notes = violations(bodies)

    print(f'  pages read                                   {len(bodies)}')
    print(f'  pages whose first viewport is a create form  {len(bad)}')
    print(f'  declared in the budget                       {len(KNOWN)}')
    for route, cline, tline in bad:
        mark = '' if route in KNOWN else '   <-- NOT DECLARED'
        print(f'    {route}: create form at line {cline}, first table at {tline}{mark}')
    if notes:
        print('  notes (not violations):')
        for n in notes[:20]:
            print(n)
        if len(notes) > 20:
            print(f'    ... and {len(notes) - 20} more')

    if not check:
        return 0

    errors: list[str] = []
    for route, cline, _t in bad:
        if route not in KNOWN:
            errors.append(
                f'{route} opens on its create form (line {cline}) — owner decision 195 ruling 2: '
                f'the data comes first and the form opens in a SidePanel behind a named button. '
                f'⛔ Do not add it to KNOWN; move the form.'
            )
    stale = sorted(set(KNOWN) - {r for r, _c, _t in bad})
    for route in stale:
        errors.append(
            f'{route} is declared in KNOWN but no longer violates — remove the declaration in '
            f'the commit that fixed it, so the budget falls with the work'
        )
    if errors:
        print('\nREFUSED:')
        for e in errors:
            # THE RECORDED cp1252 FAULT, in a gate's own output, for the fourth time in this
            # repository. A declared row's reason carries the owner's Arabic and this project's
            # own marks, so printing a finding raised UnicodeEncodeError and the gate died
            # MID-LIST -- reporting nothing and reading as BROKEN rather than as a refusal, which
            # is worse than a wrong figure because a crashing gate gets re-run and then ignored.
            # Fixed at the PRINT SITE; never by re-encoding stdout, which hides it from the next
            # console.
            encoding = getattr(sys.stdout, 'encoding', None) or 'utf-8'
            try:
                print(f'  - {e}')
            except UnicodeEncodeError:
                print(f'  - {e}'.encode(encoding, 'replace').decode(encoding))
        return 1
    print('\n  OK: no screen opens on its create form that is not declared.')
    return 0


# ---------------------------------------------------------------------------------------
# SELF-TEST — planted inputs, not a count floor. A floor refuses a correct tree the moment
# the work it guards gets done; this repository has paid for that twice.
# ---------------------------------------------------------------------------------------
def _self_test() -> int:
    cases: list[tuple[str, dict[str, str], int]] = [
        (
            'a create form above the table is a violation',
            {'/x': 'export default function X() {\n<form onSubmit={onCreate}>\n</form>\n<Table>\n'},
            1,
        ),
        (
            'the same form BELOW the table is not',
            {'/x': 'export default function X() {\n<Table>\n</Table>\n<form onSubmit={onCreate}>\n'},
            0,
        ),
        # ── the nested-helper resolution, both directions ────────────────────────────────────
        (
            'a form written in a nested helper CALLED inside the panel is not a violation',
            {
                '/x': 'export default function X() {\n'
                      '  function renderCreateForm() {\n'
                      '    return <form onSubmit={onCreate}>x</form>;\n'
                      '  }\n'
                      '  return <><Table/><SidePanel>{renderCreateForm()}</SidePanel></>;\n'
            },
            0,
        ),
        (
            'a form written in a nested helper CALLED above the table still is',
            {
                '/x': 'export default function X() {\n'
                      '  function renderCreateForm() {\n'
                      '    return <form onSubmit={onCreate}>x</form>;\n'
                      '  }\n'
                      # ⚠️ THE CALL AND THE TABLE ARE ON SEPARATE LINES ON PURPOSE. The gate
                      # compares LINE numbers, so a first draft of this case that put both on one
                      # line read «4 < 4» and reported no violation — the test's own artefact and
                      # not a gate defect, but it is why the two are split here: a tie is not
                      # «above», and a case written to prove «above» must actually be above.
                      '  return (<>\n'
                      '    {renderCreateForm()}\n'
                      '    <Table/>\n'
                      '  </>);\n'
            },
            1,
        ),
        (
            'an UNCALLED nested helper keeps its declaration line',
            {
                '/x': 'export default function X() {\n'
                      '  function renderCreateForm() {\n'
                      '    return <form onSubmit={onCreate}>x</form>;\n'
                      '  }\n'
                      '  return <Table/>;\n'
            },
            1,
        ),
        (
            'a FILTER form above the table is not a create form',
            {'/x': 'export default function X() {\n<form onSubmit={onSearch}>\n</form>\n<Table>\n'},
            0,
        ),
        (
            'a form inside a SidePanel is the FIX, not a violation',
            {'/x': 'export default function X() {\n<Table>\n<SidePanel>\n<form onSubmit={onCreate}>\n'},
            0,
        ),
        (
            # The class this gate closes that its parent inherits.
            'a HELPER above the default export cannot shift the offsets',
            {
                '/x': (
                    'function Helper() {\n<form onSubmit={onCreate}>\n</form>\n}\n'
                    'export default function X() {\n<Table>\n</Table>\n'
                )
            },
            0,
        ),
        (
            'a create-only screen with no table is not a violation',
            {'/x': 'export default function X() {\n<form onSubmit={onCreate}>\n</form>\n'},
            0,
        ),
        (
            'a file with no default export is skipped',
            {'/x': 'export const dynamic = "force-dynamic";\n<form onSubmit={onCreate}>\n<Table>\n'},
            0,
        ),
        (
            '<Table> the primitive counts as a table, not only <table>',
            {'/x': 'export default function X() {\n<form onSubmit={onCreate}>\n</form>\n<table>\n'},
            1,
        ),
    ]
    failed = 0
    for name, bodies, expected in cases:
        got, _notes = violations(bodies)
        ok = len(got) == expected
        print(f'  {"ok  " if ok else "FAIL"}  {name} (expected {expected}, got {len(got)})')
        if not ok:
            failed += 1
    print(f'\n  self-test: {len(cases) - failed}/{len(cases)}')
    return 1 if failed else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
