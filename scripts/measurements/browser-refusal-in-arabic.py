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

## ✅ THE BUDGET IS ZERO — EVERY FORM IS CONVERTED

Measured 2026-12-17 the count read **75**, and it was pinned as a ratchet with the remainder
named. ⛔ The owner refused that: *«Walk 37 is not done by pinning 75 of 98. Convert all 75 forms
so the refusal is worded in Arabic; the gate ends at 0.»* ⟶ It does.

🔴 **AND THE FIRST NUMBER WAS WRONG, WHICH ONLY CONVERTING THEM REVEALED.** Of the 75, **33 were
`<form>` written inside a COMMENT** — `/dashboards/claims` explains «AND THE `<form>` BECOMES
`Form`» in its own docblock, and `/audit-trail` describes the bare form it used to be. A comment
has no `</form>` to stop at, so the scan ran on to the next one and found a `required` there. The
real population was **42**, in 34 files, and all 42 are `Form` now. ⚠️ The stripper is the tenth
instance of that class in this repository; see `strip_comments`.

⛔ **AND THE BUDGET MAY NOT RISE AGAIN.** Zero is the only honest ceiling for this rule: every
form in the product refuses in her Arabic, so the next one that does not is a defect on the day
it lands rather than a number somebody has to argue down.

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

# 🔴 THE RATCHET, AT ITS FLOOR. ⛔ It may not rise: a form that refuses in English is a defect,
# not an allowance, and there is no longer a backlog for a new one to hide in.
BUDGET = 0


def say(line: str = '') -> None:
    enc = getattr(sys.stdout, 'encoding', None) or 'utf-8'
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(enc, 'replace').decode(enc))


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
    for rel, raw in items:
        src = strip_comments(raw)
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
        ('🔴 A `<form>` INSIDE A BLOCK COMMENT IS NOT A FORM — the tenth instance',
         {'a.tsx': '/* this was a bare <form> once */\n<div><input required /></div>'}, 0),
        ('⛔ and inside a JSX comment either, which is how a converted screen explains itself',
         {'a.tsx': '{/* the <form> became Form */}\n<Form noValidate><input required /></Form>'}, 0),
        ('⚠️ and a line comment', {'a.tsx': '// <form>\n<input required />'}, 0),
        ('✅ while a real form beside a comment about one still counts',
         {'a.tsx': '/* <form> */\n<form><input required /></form>'}, 1),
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
    say('OK -- 0 forms refuse in the browser\'s own language.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
