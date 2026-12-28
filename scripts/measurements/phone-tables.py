# -*- coding: utf-8 -*-
r"""A PHONE TABLE'S LABEL THAT IS NOT ISOLATED DRAWS ITS VALUE BACKWARDS. Budget: ZERO.

## WHY THIS GATE EXISTS — OWNER DECISION 236, LEFT FROM MODULE 12

Below 720px a list's row is drawn as a card (`globals.css`, `[data-pipeline-table]`): the column's
word is written by CSS in the SAME line as the value. An Arabic word before a figure re-orders it —
«2026-12-27» was drawn «27-12-2026» and «12%» as «%12» — on every list in the product, on a phone
and nowhere else. No assertion on text can see it: the string is unchanged.

`unicode-bidi: isolate` on the label is the whole repair and it is one declaration, so what can go
wrong is that it is removed, or that a SECOND label is written without it, or that a cell carries a
label its table never draws (then a phone shows a bare figure with no word).

## WHAT IT READS

  1. Every `::before` / `::after` rule in `globals.css` whose `content` is `attr(…)`: the rule must
     say `unicode-bidi: isolate`. At least one must exist, or there is nothing being guarded.
  2. Every `.tsx` that writes `data-cell-label` must also write `data-pipeline-table`, or be
     declared by name with where its table is.

⛔ WHAT IT DOES NOT READ: a value that is wrong on EVERY width (a phone number whose sign moves).
That is `check:ltr-identifiers`. The drawn order itself is `e2e/module-16-phone-tables.spec.ts`.

    python scripts/measurements/phone-tables.py --check
    python scripts/measurements/phone-tables.py --self-test
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
SHEET = WEB / "app/globals.css"
COMMENT = re.compile(r"/\*.*?\*/", re.S)
RULE = re.compile(r"([^{}]+)\{([^{}]*)\}")


def say(line: str = "") -> None:
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def label_rules(css: str) -> list[tuple[str, bool]]:
    """(selector, is it isolated) for every generated label."""
    out = []
    for match in RULE.finditer(COMMENT.sub("", css)):
        selector, body = match.group(1).strip(), match.group(2)
        if not re.search(r"::?(?:before|after)\b", selector):
            continue
        if not re.search(r"\bcontent\s*:[^;]*\battr\(", body):
            continue
        isolated = bool(re.search(r"\bunicode-bidi\s*:\s*isolate\b", body))
        out.append((" ".join(selector.split()), isolated))
    return out


def css_findings(css: str) -> list[str]:
    rules = label_rules(css)
    if not rules:
        return ["globals.css draws no label from `attr(…)` — this gate has nothing to read."]
    return [
        "globals.css `%s` writes a label beside a value without `unicode-bidi: isolate`; "
        "an Arabic word before a date or a percentage re-orders it." % selector
        for selector, isolated in rules
        if not isolated
    ]


def orphan(source: str) -> bool:
    body = COMMENT.sub("", source)
    return "data-cell-label=" in body and "data-pipeline-table=" not in body


def findings() -> list[str]:
    out = css_findings(SHEET.read_text(encoding="utf-8"))
    for root in ("app", "components"):
        for path in sorted((WEB / root).rglob("*.tsx")):
            if orphan(path.read_text(encoding="utf-8")):
                out.append(
                    "%s labels its cells for a phone and its table is not `data-pipeline-table`, "
                    "so the label is never drawn." % path.as_posix()
                )
    return out


def self_test() -> int:
    good = "td::before { content: attr(data-cell-label) ': '; unicode-bidi: isolate; }"
    bad = good.replace(" unicode-bidi: isolate;", " /* unicode-bidi: isolate; */")
    shipped = SHEET.read_text(encoding="utf-8")
    planted = re.sub(r"unicode-bidi:\s*isolate;", "", shipped)
    cases = [
        ("an isolated label passes", css_findings(good) == []),
        ("a label isolated only in a comment is found", len(css_findings(bad)) == 1),
        ("a sheet with no label is a finding, not a pass", len(css_findings("a{color:red}")) == 1),
        ("a fixed word in `content` is not a label", len(label_rules("a::before{content:'x'}")) == 0),
        ("the shipped sheet passes", css_findings(shipped) == []),
        ("the plant: the declaration taken off is found by name",
         any("data-cell-label" in f for f in css_findings(planted))),
        ("a labelled cell with no phone table is found", orphan('<Td data-cell-label="x">')),
        ("a labelled cell in a phone table passes",
         not orphan('<Table data-pipeline-table="a"><Td data-cell-label="x">')),
    ]
    failures = 0
    for name, ok in cases:
        say("  %s  %s" % ("ok" if ok else "SELF-TEST FAILED:", name))
        failures += 0 if ok else 1
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    found = findings()
    for f in found:
        say("  - %s" % f)
    say("%d finding(s), budget 0" % len(found))
    raise SystemExit(1 if found and "--check" in sys.argv else 0)
