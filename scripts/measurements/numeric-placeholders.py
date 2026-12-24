# -*- coding: utf-8 -*-
"""A NUMBER IN A PLACEHOLDER READS AS A FILLED VALUE. Budget: ZERO.

## 🔴 WHY THIS GATE EXISTS — WALK PATTERN ن٥, 22 DECEMBER 2026

The coordinator worked the policy-checking screen and the invoice list and reported the same thing
on both:

  > «في الخانات أرقام رمادية (193712.000 · 96856.000) تبدو قيماً معبّأة وهي أمثلة لا تطابق
  >  الصادر (147914 · 73957)» — grey numbers in the boxes that look like filled values, and are
  >  examples which do not match what was issued.

⟶ A placeholder is grey TEXT in the box. Prose in that position reads as a hint; a NUMBER in that
  position reads as the value, and a reader who takes it for one submits a figure nobody typed —
  or, as on the checking screen, compares the issued policy against an example.

## ⚠️ AND THE POPULATION WAS ELEVEN, NOT THE TWO SHE NAMED

Measured before removing any: `placeholder="<digit…>"` occurs **11 times** across `apps/web`, on
eight screens, plus one computed from a live balance (`placeholder={invoice.outstandingAmount}` on
the receipt form — the worst of the set, because it is the REAL figure and therefore the most
convincing). The two she opened were a sample.

## ⛔ WHAT IT DOES NOT REFUSE

A placeholder whose value is PROSE — «ابحث باسم العميل», «مثال: ١٢ شارع…». Those read as hints
because they cannot be mistaken for the field's own value. The rule is about DIGITS specifically,
which is why the matcher looks for a leading one rather than for the attribute.

⛔ And comments are stripped first: this file's own header quotes the attribute while explaining
it, and so does the docblock on every site that was repaired.

    python scripts/measurements/numeric-placeholders.py              # report
    python scripts/measurements/numeric-placeholders.py --check      # gate, for CI
    python scripts/measurements/numeric-placeholders.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
ROOTS = ("app", "components")
BUDGET = 0

# `placeholder="2500.000"` / `placeholder='15'` / `placeholder={'90'}`
LITERAL = re.compile(r"placeholder\s*=\s*\{?\s*['\"]\s*[0-9]")

# `placeholder={invoice.outstandingAmount}` — a LIVE figure, which is the same defect and more
# convincing. ⚠️ Matched by the NAME of what is interpolated rather than by its type, which a gate
# cannot see: a property whose name ends in Amount, Total, Premium, Count, Days or Months is a
# number by this codebase's own naming.
COMPUTED = re.compile(
    r"placeholder\s*=\s*\{[^}]*\b\w*(?:Amount|Total|Premium|Count|Days|Months|Balance)\b[^}]*\}"
)

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")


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
        if base.exists():
            out.extend(p for p in base.rglob("*.tsx") if ".next" not in p.parts)
    return sorted(out)


def findings() -> list[str]:
    out: list[str] = []
    population = files()
    if not population:
        return ["apps/web holds no screen this gate can read."]
    for path in population:
        body = strip_comments(path.read_text(encoding="utf-8"))
        for number, line in enumerate(body.splitlines(), start=1):
            if LITERAL.search(line):
                out.append(
                    "%s:%d — a placeholder that opens with a DIGIT. Grey text in the box reads as "
                    "the value; a reader takes it for one. Say the format in a `Hint`, or in the "
                    "refusal that already states it." % (path.as_posix(), number)
                )
            elif COMPUTED.search(line):
                out.append(
                    "%s:%d — a placeholder interpolating a FIGURE. This is the same defect and "
                    "more convincing, because the number is real: a reader submits a value they "
                    "never typed. State it beside the field, not inside it."
                    % (path.as_posix(), number)
                )
    return out


def report() -> None:
    found = findings()
    say("numeric placeholders — %d screen file(s), budget %d" % (len(files()), BUDGET))
    if found:
        say()
        for f in found:
            say("  - %s" % f)
    say()
    say("%d finding(s), budget %d" % (len(found), BUDGET))


def self_test() -> int:
    cases = [
        ('placeholder="2500.000"', True, "a money example"),
        ("placeholder='15'", True, "a bare count"),
        ('placeholder={"90"}', True, "braced"),
        ('placeholder={invoice.outstandingAmount}', True, "a live figure"),
        ('placeholder={t("commonSearchPlaceholder")}', False, "a translated hint"),
        ('placeholder="ابحث باسم العميل"', False, "Arabic prose"),
        ('placeholder="e.g. Kingdom Insurance"', False, "English prose"),
        ('placeholder={row.customerName}', False, "a live NAME, not a figure"),
    ]
    failures = 0
    for source, should_fail, label in cases:
        hit = bool(LITERAL.search(source) or COMPUTED.search(source))
        if hit != should_fail:
            say("  SELF-TEST FAILED: %s (%s)" % (label, source))
            failures += 1
        else:
            say("  ok  %s" % label)

    commented = '/*\n * it used to read placeholder="2500.000" here.\n */\n'
    if LITERAL.search(strip_comments(commented)):
        say("  SELF-TEST FAILED: a placeholder inside a comment is counted")
        failures += 1
    else:
        say("  ok  a placeholder inside a comment is not counted")

    # ⚠️ THREE, and my first expectation said four. The block spans two SOURCE lines and holds ONE
    # newline, so it collapses to one line — the stripper is right and the arithmetic in the
    # assertion was not. A self-test that fails for its own expectation is still the self-test
    # earning its place: it was the only thing that made me count.
    if len(strip_comments("/* a\n b */\nplaceholder=\"1\"\n").splitlines()) != 3:
        say("  SELF-TEST FAILED: the stripper did not keep the line count")
        failures += 1
    else:
        say("  ok  the stripper keeps line numbers")

    say()
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    if "--check" in sys.argv:
        found = findings()
        for f in found:
            say("  - %s" % f)
        say("%d finding(s), budget %d" % (len(found), BUDGET))
        raise SystemExit(1 if len(found) > BUDGET else 0)
    report()
