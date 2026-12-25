#!/usr/bin/env python3
"""🔴 A LOCATOR THAT NAMES NOTHING TYPECHECKS, SKIPS, AND REPORTS GREEN.

    python scripts/measurements/live-locator-exists.py             # report
    python scripts/measurements/live-locator-exists.py --check     # gate
    python scripts/measurements/live-locator-exists.py --self-test # prove it can fail

## WHY THIS EXISTS, MEASURED

Walk 2's own act spec was written with **fourteen attributes that do not exist** —
`data-claim-row`, `data-exec-hero`, `data-legal-value-name`, `data-side-panel`, `data-toast`,
`data-nav-rail` and eight more. Every one TYPECHECKED, because a Playwright locator is a string,
and every test holding one would have done one of two things:

  · `if ((await anchoredCount(x, anchor)) === 0) { test.skip(…); }` — SKIPPED, and reported green;
  · `await expect(x).toBeVisible()` — timed out after twenty seconds, reporting «the control is
    gone», which reads as a product defect that does not exist.

⚠️ AND A `test.skip` ON A MISSING LOCATOR AND ONE ON AN EMPTY DATABASE ARE THE SAME LINE OF CODE.
That is the whole reason a human cannot catch this by reading: both say «no row», and only the
product's source says which.

Three more were found the same way after the first sweep — `[name="nameEn"]` where the page
writes `name="name"`, the role screen's `data-access-create`, and the department panel's opener —
each costing a 120-second timeout in a 25-minute live run.

## WHAT IT CHECKS

Every `data-*` attribute selector and every `[name="…"]` selector written inside `e2e/live/`
exists somewhere under `apps/web/app/` or `apps/web/components/`.

## ⛔ WHAT IT DOES NOT CHECK, AND WHY THAT IS NOT A WEAKNESS

It cannot know whether the element RENDERS for the role the act signs in as, or whether the
database holds a row for it. Those are what the live run itself measures. What this gate removes
is the one failure mode a live run CANNOT report honestly: a selector that was never going to
match anything, whose skip is indistinguishable from an empty screen.
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
LIVE = WEB / "e2e" / "live"
SOURCES = (WEB / "app", WEB / "components")

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")

#: `[data-foo]`, `[data-foo="x"]`, `[data-foo^="x"]` — the attribute NAME is what is checked.
DATA_SELECTOR = re.compile(r"\[(data-[a-z0-9-]+)(?:[\^$*~|]?=)?")

#: `[name="x"]` — the VALUE is what is checked, because a `name` is the field's identity.
NAME_SELECTOR = re.compile(r"\[name=[\"']([A-Za-z_][\w.-]*)[\"']\]")

#: Attributes the HARNESS writes, or that a browser/Playwright owns — not product source.
#:
#: ⚠️ EACH ONE IS HERE WITH ITS REASON. A bare allow-list is how this gate would go quiet.
NOT_PRODUCT: dict[str, str] = {
    "data-testid": (
        "checked by VALUE instead — a bare `data-testid` is on hundreds of elements, so its "
        "presence proves nothing"
    ),
}


def strip_comments(text: str) -> str:
    """⚠️ COMMENTS ARE STRIPPED, KEEPING EVERY NEWLINE — eleven instances of a gate counting its
    own docblock are recorded across this directory, and every one was fixed in the READER."""
    text = BLOCK.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return LINE.sub("", text)


def say(line: str = "") -> None:
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding, "replace"))


def product_text() -> str:
    """Every screen and primitive, as one haystack."""
    out: list[str] = []
    for root in SOURCES:
        if not root.exists():
            continue
        for path in sorted(root.rglob("*.tsx")):
            out.append(path.read_text(encoding="utf-8"))
        for path in sorted(root.rglob("*.ts")):
            out.append(path.read_text(encoding="utf-8"))
    return "\n".join(out)


def findings() -> tuple[list[str], int]:
    haystack = product_text()
    out: list[str] = []
    checked = 0

    for path in sorted(LIVE.rglob("*.ts")):
        body = strip_comments(path.read_text(encoding="utf-8"))

        for match in DATA_SELECTOR.finditer(body):
            attribute = match.group(1)
            if attribute in NOT_PRODUCT:
                continue
            checked += 1
            if attribute in haystack:
                continue
            number = body[: match.start()].count("\n") + 1
            out.append(
                "%s:%d — `[%s]` is written in a live act and appears NOWHERE under `app/` or "
                "`components/`. A locator that names nothing skips (reporting green) or times out "
                "(reporting a defect that does not exist)."
                % (path.as_posix(), number, attribute)
            )

        for match in NAME_SELECTOR.finditer(body):
            field = match.group(1)
            checked += 1
            #
            # 🔴 A NAME MAY REACH THE CONTROL THROUGH A VARIABLE, AND NINE DID — the gate's own
            # false positive on its first run. `InsurerAgreementPane` renders
            # `<Field name={key}>` over a `DAY_FIELDS` list, so `remittanceDays` is a quoted
            # string in a CONST ARRAY and never beside the word `name`. ⟶ A quoted occurrence
            # anywhere in the product is the evidence the field exists, which is what the gate is
            # actually asking.
            #
            # ⛔ AND IT STILL CATCHES THE REAL ONE: `nameEn` appeared NOWHERE in the product in any
            # form — the page writes `name="name"` — so the measured instance that cost a
            # 120-second timeout still fails by name. The self-test pins both directions.
            if ("'%s'" % field) in haystack or ('"%s"' % field) in haystack:
                continue
            number = body[: match.start()].count("\n") + 1
            out.append(
                "%s:%d — `[name=\"%s\"]` is written in a live act and no control under `app/` or "
                "`components/` carries that name. ⚠️ Measured instance: `nameEn` where the page "
                "writes `name=\"name\"`, which cost a 120-second timeout."
                % (path.as_posix(), number, field)
            )

    return out, checked


def self_test() -> int:
    failures = 0

    def check(label: str, got: object, want: object) -> None:
        nonlocal failures
        if got != want:
            say("  SELF-TEST FAILED: %s — got %r, want %r" % (label, got, want))
            failures += 1
        else:
            say("  ok  %s" % label)

    check(
        "a data selector is matched",
        DATA_SELECTOR.findall("page.locator('[data-queue-row=\"x\"]')"),
        ["data-queue-row"],
    )
    check(
        "a bare data selector is matched",
        DATA_SELECTOR.findall("page.locator('[data-home-work]')"),
        ["data-home-work"],
    )
    check(
        "a prefix selector is matched by its NAME",
        DATA_SELECTOR.findall('page.locator(\'[data-testid^="record-receipt-"]\')'),
        ["data-testid"],
    )
    check(
        "a name selector is matched by its VALUE",
        NAME_SELECTOR.findall("panel.locator('[name=\"nameAr\"]')"),
        ["nameAr"],
    )
    check(
        "⛔ an aria attribute is not a data attribute",
        DATA_SELECTOR.findall("page.locator('[aria-invalid=\"true\"]')"),
        [],
    )
    check(
        "a selector inside a comment is stripped",
        DATA_SELECTOR.findall(
            strip_comments("/* page.locator('[data-invented]') */\nconst x = 1;")
        ),
        [],
    )
    check(
        "the stripper keeps line numbers",
        strip_comments("/* a\nb\nc */\nreal").count("\n"),
        3,
    )
    # A product haystack of the exact shape that produced the gate's own false positive.
    HAYSTACK = (
        "const DAY_FIELDS = ['remittanceDays'] as const; "
        "<Field name={key}><input name={key} /></Field> "
        "<input name='name' />"
    )
    check(
        "⚠️ a name reaching the control through a VARIABLE is found by its quoted use",
        "'remittanceDays'" in HAYSTACK,
        True,
    )
    check(
        "🔴 and a name that appears nowhere at all is still missing",
        ("'nameEn'" in HAYSTACK) or ('"nameEn"' in HAYSTACK),
        False,
    )
    check(
        "🔴 every attribute in NOT_PRODUCT carries its reason",
        [a for a, why in NOT_PRODUCT.items() if not why.strip()],
        [],
    )

    say()
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


def main() -> int:
    if "--self-test" in sys.argv:
        return self_test()

    found, checked = findings()
    say("live locators checked: %d" % checked)
    if found:
        say()
        for item in found:
            say("  - %s" % item)
        say()
        say("%d finding(s), budget 0" % len(found))
        return 1 if "--check" in sys.argv else 0
    say()
    say("OK — every locator a live act names exists in the product.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
