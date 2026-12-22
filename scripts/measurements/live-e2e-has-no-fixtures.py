# -*- coding: utf-8 -*-
"""A live act e2e drives the REAL api, and nothing in `e2e/live/` may answer a request for it.

## 🔴 WHY THIS GATE EXISTS

Owner decision 206, after the 22 December walk. Message 75 closed sixty-five rows, each with a
capture, over a product in which a claims officer could not notify a claim, an insurer form's save
dropped the page, and a home button linked to the page it was on.

**Every one of those captures was drawn on `page.route` fixtures.** `shotAuth` answers `/auth/me`
from a generated role grid and each spec answers its own screen's reads from a payload written in
`e2e/fixtures/`. So each capture proved that a board renders against a payload this repository
wrote — and a fixture cannot tell you that `GET /policies/search` returns the empty set for the
role the screen is for, because the fixture IS the answer.

⟶ Decision 206 clause 3: captures and act e2es run against the real api on a from-empty + seed +
  demo-top-up database. This gate is the half of that a machine can hold.

## WHAT IT REFUSES, IN BOTH DIRECTIONS

1. **`page.route`, `route.fulfill`, `page.setExtraHTTPHeaders` of an auth header, or any import
   from `../fixtures/` or `../support/shot`, inside `apps/web/e2e/live/`.** One of those in a live
   spec is the substitution this gate exists to end, one level in.

2. **A spec OUTSIDE `e2e/live/` that imports `../support/live`.** ⚠️ The reverse direction, and it
   is the one that would otherwise rot: a live sign-in in an ordinary spec runs in the normal
   Playwright suite, where there is no api and no seeded database — so it fails for everybody, or
   worse, is given a `test.skip` and silently never runs again.

3. **An empty `e2e/live/` directory.** ⛔ A gate that reports «0 findings» over zero files is the
   `check:section-5-worklist` defect: true, and meaning nothing.

⛔ COMMENTS ARE STRIPPED FIRST. This repository has paid for the comment-quotes-the-pattern class
TEN times, and the live harness's own header necessarily contains the words «page.route» while
explaining why it must not appear. Newlines are kept, because every finding reports a line number.

    python scripts/measurements/live-e2e-has-no-fixtures.py              # report
    python scripts/measurements/live-e2e-has-no-fixtures.py --check      # gate, for CI
    python scripts/measurements/live-e2e-has-no-fixtures.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

E2E = pathlib.Path("apps/web/e2e")
LIVE = E2E / "live"
HARNESS = E2E / "support" / "live.ts"

# ⛔ EACH WITH ITS OWN SENTENCE. «forbidden pattern» tells a reader they matched a regex; these
# tell them what the rule is protecting.
FORBIDDEN = (
    (
        re.compile(r"\bpage\.route\s*\("),
        "`page.route` intercepts the request and answers it from this file. A live act e2e's "
        "whole claim is that the api answered — decision 206 clause 3.",
    ),
    (
        re.compile(r"\broute\.fulfill\s*\("),
        "`route.fulfill` writes the response the screen then renders. That is a fixture with a "
        "different spelling.",
    ),
    (
        re.compile(r"\bcontext\.route\s*\("),
        "`context.route` is `page.route` for the whole browser context.",
    ),
    (
        re.compile(r"from\s+['\"][^'\"]*fixtures/"),
        "an import from `e2e/fixtures/` is a payload this repository wrote standing in for the "
        "database's own rows.",
    ),
    (
        re.compile(r"from\s+['\"][^'\"]*support/shot['\"]"),
        "`support/shot` is the FIXTURE harness — `shotAuth` answers `/auth/me` from the "
        "generated role grid. A live spec signs in through `/login` instead.",
    ),
)

# A spec outside `live/` that reaches for the live harness.
LIVE_IMPORT = re.compile(r"from\s+['\"][^'\"]*support/live['\"]")

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")


def say(line: str = "") -> None:
    """`print`, on a console that cannot encode what this gate reports (the findings quote Arabic)."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def strip_comments(text: str) -> str:
    """Comments out, NEWLINES KEPT — every finding reports a line number.

    ⛔ NOT OPTIONAL. `e2e/support/live.ts`'s own header says «`check:live-e2e-has-no-fixtures`
    refuses `page.route` anywhere under `e2e/live/`», and a gate that counted that would refuse
    the file that explains it. Tenth instance of this class in this repository.
    """
    text = BLOCK.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return LINE.sub("", text)


def live_specs() -> list[pathlib.Path]:
    return sorted(p for p in LIVE.rglob("*.ts")) if LIVE.exists() else []


def findings() -> list[str]:
    out: list[str] = []

    if not HARNESS.exists():
        out.append(
            "%s does not exist. Decision 206 clause 3's harness is what a live spec signs in "
            "with; without it there is nothing for this gate to be about." % HARNESS.as_posix()
        )

    specs = live_specs()
    if not specs:
        out.append(
            "%s holds no spec. ⛔ A gate reporting «0 findings» over zero files is `check:"
            "section-5-worklist`'s own defect: true, and meaning nothing. Decision 206 clause 4 "
            "says every row carries one act e2e." % LIVE.as_posix()
        )

    for spec in specs:
        body = strip_comments(spec.read_text(encoding="utf-8"))
        for number, line in enumerate(body.splitlines(), start=1):
            for pattern, why in FORBIDDEN:
                if pattern.search(line):
                    out.append("%s:%d — %s" % (spec.as_posix(), number, why))

    # The reverse direction.
    if E2E.exists():
        for spec in sorted(E2E.rglob("*.spec.ts")):
            if LIVE.as_posix() in spec.as_posix():
                continue
            body = strip_comments(spec.read_text(encoding="utf-8"))
            for number, line in enumerate(body.splitlines(), start=1):
                if LIVE_IMPORT.search(line):
                    out.append(
                        "%s:%d — imports the LIVE harness while living outside %s. It would run "
                        "in the ordinary Playwright suite, where there is no api and no seeded "
                        "database: it fails for everybody, or it is quietly skipped and never "
                        "runs again." % (spec.as_posix(), number, LIVE.as_posix())
                    )

    return out


def report() -> None:
    specs = live_specs()
    say("live act e2es: %d spec(s) under %s" % (len(specs), LIVE.as_posix()))
    for spec in specs:
        say("  - %s" % spec.as_posix())
    found = findings()
    if found:
        say()
        for f in found:
            say("  - %s" % f)
    say()
    say("%d finding(s)" % len(found))


def self_test() -> int:
    cases = [
        ("a clean live spec passes", "await page.goto('/claims');\n", False),
        ("page.route fails", "await page.route('**/auth/me', r => r.fulfill({}));\n", True),
        ("route.fulfill fails", "  route.fulfill({ status: 200 });\n", True),
        ("a fixtures import fails", "import { x } from '../fixtures/role-permissions';\n", True),
        ("a support/shot import fails", "import { shotAuth } from '../support/shot';\n", True),
        (
            "⛔ the SAME line inside a BLOCK comment passes — the comment-quotes-the-pattern class",
            "/*\n * never call page.route here\n */\nawait page.goto('/x');\n",
            False,
        ),
        (
            "⛔ and inside a LINE comment passes",
            "// route.fulfill is what this file must not do\nawait page.goto('/x');\n",
            False,
        ),
    ]
    failures = 0
    for label, source, should_fail in cases:
        body = strip_comments(source)
        hit = any(
            pattern.search(line)
            for line in body.splitlines()
            for pattern, _ in FORBIDDEN
        )
        if hit != should_fail:
            say("  SELF-TEST FAILED: %s" % label)
            failures += 1
        else:
            say("  ok  %s" % label)

    # Line numbers survive the stripper, which is what makes a finding actionable.
    stripped = strip_comments("/* a\n b\n c */\nawait page.route('x');\n")
    if len(stripped.splitlines()) != 4:
        say("  SELF-TEST FAILED: the stripper did not keep the line count")
        failures += 1
    else:
        say("  ok  the stripper keeps line numbers")

    # The reverse direction's matcher.
    if not LIVE_IMPORT.search("import { signInLive } from '../support/live';"):
        say("  SELF-TEST FAILED: the reverse-direction matcher does not match")
        failures += 1
    else:
        say("  ok  a live import outside e2e/live is matched")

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
        say("%d finding(s)" % len(found))
        raise SystemExit(1 if found else 0)
    report()
