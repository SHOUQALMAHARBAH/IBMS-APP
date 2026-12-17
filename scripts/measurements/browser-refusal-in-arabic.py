# -*- coding: utf-8 -*-
"""THE BROWSER'S OWN REFUSAL MUST NOT REACH AN ARABIC READER IN ENGLISH — her walk, sentence 37.

«عبي هاد الحقل» / «اعبي اي خانة» — she met the BROWSER's constraint-validation bubble, which is
written in the browser's language and not in the product's.

## 🔴 THE MECHANISM, WHICH IS WHAT THIS GATE TESTS

A `<form>` with a `required` control and **no `noValidate`** never reaches its `onSubmit` handler
at all: the browser raises its own bubble first. `components/ui/Form.tsx` is the one answer —
`noValidate` so the browser raises nothing, then `checkValidity()` (which still WORKS under
`noValidate`; the attribute suppresses the UI and the blocking, not the API), then
`nativeFieldErrors` to render the ratified Arabic under the field.

⛔ **SO `noValidate` ALONE IS NOT THE FIX, AND A GATE THAT ASKED ONLY FOR IT WOULD MAKE THINGS
WORSE.** Added to a raw form it removes the browser's message AND its blocking, so an empty
required field submits and the screen either 422s or says nothing. The fix is the COMPONENT.

## ⚠️ THE COUNT IS A RATCHET, AND THE REMAINDER IS NAMED RATHER THAN HIDDEN

Measured 2026-12-17: **98 form elements, 75 of them with a `required` control and no
`noValidate`**. ⛔ Converting seventy-five screens is not a line in this row, and claiming it was
done would be the exact failure message 75 exists to prevent. ⟶ The number is pinned, it may only
FALL, and a seventy-sixth is refused — so the debt is bounded and visible instead of growing
while everybody believes the rule holds.

    python scripts/measurements/browser-refusal-in-arabic.py              # the report
    python scripts/measurements/browser-refusal-in-arabic.py --check      # the gate
    python scripts/measurements/browser-refusal-in-arabic.py --self-test
"""
import io
import pathlib
import re
import sys

ROOTS = (
    pathlib.Path('apps') / 'web' / 'app',
    pathlib.Path('apps') / 'web' / 'components',
)

# 🔴 THE RATCHET. It may only FALL — lower it in the commit that converts a screen.
BUDGET = 75


def say(line: str = '') -> None:
    enc = getattr(sys.stdout, 'encoding', None) or 'utf-8'
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(enc, 'replace').decode(enc))


def sites(sources: dict[str, str] | None = None) -> list[tuple[str, int]]:
    """Every `<form>` carrying a `required` control and no `noValidate`.

    ⚠️ PER FORM ELEMENT, not per FILE. A screen can hold a filter bar with no required field and
    a create form with three; counting files would call that screen clean or dirty and be wrong
    either way.
    """
    out: list[tuple[str, int]] = []
    items = (
        sources.items()
        if sources is not None
        else _read()
    )
    for rel, src in items:
        for m in re.finditer(r'<form\b', src):
            end = src.find('>', m.start())
            if end < 0:
                continue
            tag = src[m.start():end + 1]
            close = src.find('</form>', end)
            body = src[end:close if close > 0 else len(src)]
            if re.search(r'\brequired\b', body) and 'noValidate' not in tag:
                out.append((rel, src[:m.start()].count('\n') + 1))
    return out


def _read():
    for root in ROOTS:
        if not root.exists():
            continue
        for f in sorted(root.rglob('*.tsx')):
            if '.next' in str(f):
                continue
            yield str(f).replace('\\', '/'), io.open(f, encoding='utf-8').read()


def findings(found: list[tuple[str, int]], budget: int = BUDGET) -> list[str]:
    out: list[str] = []
    if len(found) > budget:
        out.append(
            'FAILED: %d form element(s) carry a `required` control and no `noValidate`, against '
            'a budget of %d. The browser raises its own bubble — in ITS language — before the '
            'handler runs, which is her walk sentence 37. ⛔ Do NOT add `noValidate` on its own: '
            'that removes the message AND the blocking. Use `components/ui/Form.tsx`.'
            % (len(found), budget)
        )
    if len(found) < budget:
        out.append(
            'LOWER THE BUDGET: only %d remain, so set BUDGET to %d in the commit that earned it. '
            'This half is what stops the ratchet becoming a ceiling.' % (len(found), len(found))
        )
    return out


def _self_test() -> int:
    cases = [
        ('a form with required and no noValidate is a site',
         {'a.tsx': '<form onSubmit={x}><input required /></form>'}, 1),
        ('noValidate clears it',
         {'a.tsx': '<form noValidate onSubmit={x}><input required /></form>'}, 0),
        ('no required control is not a site',
         {'a.tsx': '<form onSubmit={x}><input /></form>'}, 0),
        ('⚠️ TWO FORMS IN ONE FILE COUNT SEPARATELY, which counting files cannot do',
         {'a.tsx': '<form><input required /></form><form><input required /></form>'}, 2),
        ('⛔ and a required control OUTSIDE the form does not count it',
         {'a.tsx': '<form><input /></form><input required />'}, 0),
        ('a file with no form at all', {'a.tsx': '<div />'}, 0),
    ]
    failures = 0
    for name, src, want in cases:
        got = len(sites(src))
        ok = got == want
        failures += 0 if ok else 1
        say('  %s %s -- %d site(s), wanted %d' % ('ok  ' if ok else 'FAIL', name, got, want))

    # the budget, both directions
    over = findings([('a', 1)] * 3, budget=2)
    ok = any('FAILED' in f for f in over)
    failures += 0 if ok else 1
    say('  %s over budget refuses' % ('ok  ' if ok else 'FAIL'))
    under = findings([('a', 1)], budget=2)
    ok = any('LOWER THE BUDGET' in f for f in under)
    failures += 0 if ok else 1
    say('  %s under budget asks for the ratchet to fall' % ('ok  ' if ok else 'FAIL'))

    total = len(cases) + 2
    say('self-test: %d/%d' % (total - failures, total))
    return 1 if failures else 0


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    found = sites()
    say('  form elements with `required` and no `noValidate`  %d   budget %d'
        % (len(found), BUDGET))
    bad = findings(found)
    if '--check' not in sys.argv:
        for rel, line in found[:40]:
            say('  %s:%d' % (rel, line))
        for b in bad:
            say('  - ' + b)
        return 0
    if bad:
        say('REFUSED:')
        for b in bad:
            say('  - ' + b)
        return 1
    say('OK -- at budget; a seventy-sixth form cannot be added.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
