# -*- coding: utf-8 -*-
"""A DISABLED BUTTON SAYS WHY IT IS DISABLED. Budget: ZERO.

## 🔴 WHY THIS GATE EXISTS — WALK 2 ROW 14, 24 DECEMBER 2026

The coordinator worked the claims officer's screens and wrote:

  > «**زرّ معطَّل بشكل زرّ شغّال، وبلا سبب:** «الإبلاغ عن مطالبة» · «تسجيل وتعيين المُقيِّم» ·
  >  «إرسال المستند» · «إرسال للتقييم» كلها زرقاء كاملة، تُضغَط ولا يحدث شيء ولا جملة. **والنمط
  >  عام**»

Four buttons, and her last two words are the gate: *the pattern is general*. MEASURED across
`apps/web` at that commit: **54 sites** gate a control on a field being empty — 34 as a raw
`<button disabled={…}>`, 15 as a `<Button>` with no reason, and 5 carrying one.

## ⟶ ONE SHARED WAY, AND THE OWNER NAMED IT

Her instruction in message 78: *«Follow the staff registration form, which already does it right:
the button works, each missing field shows its own sentence, and focus goes to the first one.»*

That form is `Form` + `Field`: `noValidate`, `checkValidity()` on submit, her «{الخانة} مطلوبة.»
under each failing control, a summary line from the second, and focus on the first.

⟶ So an emptiness check does not belong in `disabled` AT ALL. `ActForm` is the one way, and this
  gate is what stops the 54th site coming back.

## WHAT IT REFUSES

A `disabled` expression that tests a FIELD'S EMPTINESS — `.trim()`, `.length === 0`, `.length <`,
`=== ''` — on a control that carries no reason. Two ways to satisfy it:

  · the emptiness leaves `disabled` entirely, and `required` on the field does the work (the
    owner's own answer, and what `ActForm` makes cheap);
  · the control is a `<Button>` carrying `disabledReason`, which renders the sentence and switches
    it to `aria-disabled` so the sentence can actually be reached.

⛔ AND A RAW `<button disabled>` CANNOT SATISFY IT EITHER WAY. It paints no inert shape — which is
her «زرّ معطَّل بشكل زرّ شغّال» exactly — and it has nowhere to put a reason. `Button` is the
primitive; a raw one is refused whatever its expression tests.

⚠️ A `busy`-ONLY GUARD IS NOT IN THE POPULATION. `disabled={busy}` is «this act is in flight», the
control is about to change state anyway, and `ActionStatus`'s pending line is what speaks for it.

⛔ Comments are stripped first — the twelfth-plus instance of that class here.

    python scripts/measurements/silent-disabled-buttons.py              # report
    python scripts/measurements/silent-disabled-buttons.py --check      # gate, for CI
    python scripts/measurements/silent-disabled-buttons.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
ROOTS = ("app", "components")
BUDGET = 0

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")

DISABLED = re.compile(r"disabled=\{")

#: What «this field is empty» looks like in a `disabled` expression.
EMPTINESS = re.compile(
    r"\.trim\(\)|\.length\s*===\s*0|\.length\s*<|===\s*''|===\s*\"\"|\.size\s*===\s*0"
    #
    # 🔴 AND THE SAME TEST WEARING A PREDICATE'S NAME — ADDED AFTER THE FIRST DRAFT READ ZERO
    # FINDINGS ON FOUR LIVE SITES.
    #
    # `disabled={busy || !caseNoteIsValid(note)}` is the identical silent button: a named function
    # one import away whose whole body is `value.trim().length >= N`. Measured across the tree when
    # this clause was added: FOUR of them — `ScreeningCasePanel` (a case note),
    # `WatchlistGenerations` (a rollback reason), `DsrClockControl` (a pause reason) and
    # `InsuranceLineControls` (both line names, inside a `Form` whose `Field`s already carry
    # `required`, so the button was refusing what the mechanism had already covered).
    #
    # ⚠️ THE SHAPE IS NARROW ON PURPOSE: a NEGATED call to a name ending in `IsValid`/`AreValid`.
    # ⛔ It is not «any negated predicate» — `!canApprove(user)` is a permission and `!isClosed(x)`
    # is a state, and both of those are reasons a `disabledReason` should SAY rather than defects
    # this gate should refuse.
    r"|![A-Za-z][A-Za-z0-9_]*(?:IsValid|AreValid)\("
)

#: ⚠️ WHAT THIS GATE DELIBERATELY DOES NOT SEE, MEASURED 24 DECEMBER — FIVE CONTROLS.
#:
#: `disabled={busy || !someValue}` is a BARE NEGATION, and the shape cannot be read: the same
#: three characters cover three different facts, and only one of them is this gate's.
#:
#:   · `!ready` on `/incidents` — a COMPOSITE: a tri-state tick box that must be DECIDED (`null`
#:     is not `false`), a description with a minimum length, and an integer estimate. Two of the
#:     three are expressible as `minLength`/`min`/`step`; the tri-state is not, because `required`
#:     on a checkbox demands TICKED and «no personal data» is a legitimate answer that leaves it
#:     unticked. Its honest form is a required radio PAIR, which is a control change and not a
#:     refusal change. ⟶ RECORDED, not converted.
#:   · `!questions` on `NeedsAssessmentForm` — the questionnaire has not LOADED. A loading state,
#:     which `Skeleton` and `Button`'s own `loading` own; nothing about a field.
#:   · `!assignee` / `!retentionRef` on `DsrRowActions`, three controls — SEVEN acts share two
#:     boxes, and they need DIFFERENT boxes: `verifyIdentity` and `start` need neither,
#:     `reject` needs one, `partiallyFulfil` needs both. `required` is a property of the CONTROL
#:     and cannot vary by which button was pressed, so one form cannot express it. ⛔ And
#:     `formnovalidate` is all-or-nothing, so it answers the first split and not the second. ⟶ Its
#:     answer is a `disabledReason` per act, which needs a sentence per act; RECORDED.
#:
#: ⛔ So the gate is NOT widened to `|| !ident`: it would refuse a loading state and a workflow
#: state in the same breath as an empty box, and a gate that fires on three different facts gets
#: its findings waived rather than fixed. The five above are a worklist, in the open.

#: The primitive. ⛔ A raw `<button>` is refused whatever it tests: it paints no inert shape and
#: has nowhere to put a reason.
PRIMITIVE = "Button"

#: What a reason looks like on the control.
REASON = re.compile(r"\bdisabledReason=")

#: Elements this gate is NOT about, each with the reason.
#:
#: ⚠️ A `<select disabled={options.length === 0}>` IS ALSO SILENT, and it is a DIFFERENT FACT:
#: «there is nothing to choose» rather than «you have not filled this in». Its answer is an
#: empty-state sentence beside the control — `PickList`'s own `commonNoMatches` — which
#: `check:four-states` owns and counts per screen. ⛔ Folding it in here would have this gate
#: prescribe a `disabledReason` on a picker, which is a reason about the READER for a fact about
#: the DATA.
NOT_A_BUTTON: dict[str, str] = {
    "select": (
        "An empty picker is a four-states question, not a silent act — `check:four-states` owns "
        "it and `PickList` already carries the sentence."
    ),
    "Select": "The same picker: every raw `<select>` became this component on 2026-12-27.",
    "input": (
        "A text box disabled while its list loads is a loading state; `Skeleton` and the screen's "
        "own pending line are what speak for it."
    ),
}


def say(line: str = "") -> None:
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def strip_comments(text: str) -> str:
    """Comments out, newlines kept — every finding reports a line number."""
    text = BLOCK.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return LINE.sub("", text)


def files() -> list[pathlib.Path]:
    out: list[pathlib.Path] = []
    for root in ROOTS:
        base = WEB / root
        if not base.exists():
            continue
        out.extend(p for p in base.rglob("*.tsx") if ".next" not in p.parts)
    return sorted(out)


def _braced(body: str, at: int) -> tuple[str, int]:
    """The `{…}` expression starting at `at`, and the index just past it."""
    depth = 0
    i = at
    while i < len(body):
        if body[i] == "{":
            depth += 1
        elif body[i] == "}":
            depth -= 1
            if depth == 0:
                return body[at + 1 : i], i + 1
        i += 1
    return body[at + 1 :], len(body)


def _element(body: str, at: int) -> tuple[str, str]:
    """The tag NAME and the whole opening tag of the element whose attribute starts at `at`."""
    start = body.rfind("<", 0, at)
    while start > 0 and body[start : start + 2] == "</":
        start = body.rfind("<", 0, start)
    name_match = re.match(r"<([A-Za-z][\w.]*)", body[start:])
    name = name_match.group(1) if name_match else "?"
    # The opening tag ends at the first `>` outside braces.
    depth = 0
    i = at
    while i < len(body):
        if body[i] == "{":
            depth += 1
        elif body[i] == "}":
            depth -= 1
        elif body[i] == ">" and depth == 0:
            break
        i += 1
    return name, body[start : i + 1]


def findings() -> tuple[list[str], int]:
    out: list[str] = []
    population = 0

    for path in files():
        body = strip_comments(path.read_text(encoding="utf-8"))
        for match in DISABLED.finditer(body):
            expression, _ = _braced(body, match.end() - 1)
            if not EMPTINESS.search(expression):
                continue
            name, tag = _element(body, match.start())
            if name in NOT_A_BUTTON:
                continue
            population += 1
            number = body[: match.start()].count("\n") + 1
            if name != PRIMITIVE:
                out.append(
                    "%s:%d — a raw `<%s disabled={…empty field…}>`. It paints no inert shape "
                    "(«زرّ معطَّل بشكل زرّ شغّال») and has nowhere to put a reason. Let the field's "
                    "own `required` refuse it inside an `ActForm`, or use `Button` with a "
                    "`disabledReason`." % (path.as_posix(), number, name)
                )
            elif not REASON.search(tag):
                out.append(
                    "%s:%d — a `<Button>` disabled on an empty field with no `disabledReason`. "
                    "The reader presses it and nothing happens and nothing is said. Let "
                    "`required` refuse it inside an `ActForm`, or say why."
                    % (path.as_posix(), number)
                )

    return out, population


def report() -> None:
    found, population = findings()
    say(
        "silent disabled buttons — %d control(s) gated on an empty field, budget %d"
        % (population, BUDGET)
    )
    if found:
        say()
        for item in found:
            say("  - %s" % item)
    say()
    say("%d finding(s), budget %d" % (len(found), BUDGET))


def self_test() -> int:
    failures = 0

    def check(label: str, got: object, want: object) -> None:
        nonlocal failures
        if got != want:
            say("  SELF-TEST FAILED: %s — got %r, want %r" % (label, got, want))
            failures += 1
        else:
            say("  ok  %s" % label)

    def flagged(source: str) -> int:
        count = 0
        for match in DISABLED.finditer(source):
            expression, _ = _braced(source, match.end() - 1)
            if not EMPTINESS.search(expression):
                continue
            name, tag = _element(source, match.start())
            if name in NOT_A_BUTTON:
                continue
            if name != PRIMITIVE or not REASON.search(tag):
                count += 1
        return count

    check(
        "a raw button disabled on an empty field is flagged",
        flagged("<button type=\"button\" disabled={busy || note.trim() === ''}>x</button>"),
        1,
    )
    check(
        "a `Button` with no reason is flagged",
        flagged("<Button disabled={busy || note.trim().length === 0}>x</Button>"),
        1,
    )
    check(
        "a `Button` WITH a reason is not",
        flagged(
            "<Button\n  disabled={busy || note.trim().length < 3}\n"
            "  disabledReason={t('x')}\n>y</Button>"
        ),
        0,
    )
    check(
        "⚠️ a busy-only guard is not in the population at all",
        flagged('<button type="button" disabled={busy}>x</button>'),
        0,
    )
    check(
        "a permission guard is not an emptiness check",
        flagged("<Button disabled={!canApprove}>x</Button>"),
        0,
    )
    check(
        "🔴 the same test wearing a predicate's name IS flagged",
        flagged(
            "<button type=\"button\" disabled={busy || !caseNoteIsValid(note)}>x</button>"
        ),
        1,
    )
    check(
        "⚠️ and so is the plural spelling",
        flagged("<Button disabled={!lineNamesAreValid(draft)}>x</Button>"),
        1,
    )
    check(
        "⛔ but a CALLED permission predicate is not — it is a reason to SAY",
        flagged("<Button disabled={busy || !canApprove(user)}>x</Button>"),
        0,
    )
    check(
        "⛔ nor is a state predicate",
        flagged("<Button disabled={busy || !isClosed(record)}>x</Button>"),
        0,
    )
    check(
        "🔴 an arrow inside an EARLIER attribute does not confuse the element scan",
        flagged(
            "<Button\n  onClick={() => void save()}\n"
            "  disabled={text.trim() === ''}\n  disabledReason={t('x')}\n>y</Button>"
        ),
        0,
    )
    check(
        "a nested expression in the disabled attribute is read whole",
        flagged(
            "<Button disabled={busy || (drafts[id] ?? '').trim().length === 0}>x</Button>"
        ),
        1,
    )
    check(
        "a Set emptiness counts",
        flagged("<Button disabled={codes.size === 0}>x</Button>"),
        1,
    )
    check(
        "⚠️ an empty PICKER is a four-states question and not this gate's",
        flagged("<select disabled={lines.length === 0}><option /></select>"),
        0,
    )
    check(
        "…and the same picker through the shared component",
        flagged("<Select disabled={lines.length === 0}><option /></Select>"),
        0,
    )
    check(
        "a comment holding the pattern is stripped",
        flagged(
            strip_comments(
                "/* it read <button disabled={x.trim() === ''}> here */\n<p>ok</p>"
            )
        ),
        0,
    )
    check(
        "the stripper keeps line numbers",
        len(strip_comments("/* a\n b */\nconst x = 1;\n").splitlines()),
        3,
    )

    say()
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    if "--check" in sys.argv:
        found, _population = findings()
        for item in found:
            say("  - %s" % item)
        say("%d finding(s), budget %d" % (len(found), BUDGET))
        raise SystemExit(1 if len(found) > BUDGET else 0)
    report()
