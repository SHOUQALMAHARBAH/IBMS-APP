#!/usr/bin/env python
"""
EVERY PATH A JOURNEY STAGE OR A WORK ROW SENDS A READER TO IS A SCREEN THAT EXISTS -- GATED.

    python scripts/measurements/api-hrefs-resolve.py              # report
    python scripts/measurements/api-hrefs-resolve.py --check      # gate
    python scripts/measurements/api-hrefs-resolve.py --self-test  # prove it can fail

## Why this exists, and it is a defect this repository shipped

Owner decisions 182 and 183 made the api decide WHERE a reader goes: the home screen's work rows
carry an `href`, and so does every stage of a record file's journey bar. Both are strings built on
the SERVER, in `home.config.ts` and `record-file.service.ts`.

Measured on 2026-12-02 (owner message 66 section 6), NINE of them pointed at screens that
DO NOT EXIST -- and they were found in three waves, which is the part worth reading:

  wave 1, the shape the first matcher was built for (3)
    * the journey bar's `quotations` stage         -> `/quotations?...`
    * the journey bar's `comparison` stage         -> `/comparisons?...`
    * the home screen's awaiting-comparison row    -> `/quotations`

  wave 2, the shape it could NOT see (3)
    * the customer file's `quotations` TAB         -> `/quotations?customerId=...`
    * the opportunity file's `quotations` TAB      -> `/quotations?opportunityId=...`
    * the opportunity file's `comparison` TAB      -> `/comparisons?opportunityId=...`
      -- these are written `href: (id) => `...``, with an arrow function between the key and the
      string, so a matcher anchored on `href:` + a literal walked straight past them.

  wave 3, the SAME namespace one layer out (4)
    * `/customers/[id]`'s next-step map, both stages
    * `/opportunities/[id]`'s next-step map, both stages
      -- `NextStepButton` hands a `JourneyStage` back to the screen, which turns it into a path.
      Found only because fixing the api sent a reader to look at what consumes it. A gate that
      stopped at the api would have left four of the nine standing.

`apps/web/app/(app)/` has no `quotations` and no `comparisons` directory, over 112 screens. A
quotation is read inside `/opportunities/[id]`'s own section; there has never been a screen at
either path.

## ✅ AND THE OWNER RULED THAT IT STAYS THAT WAY -- OWNER DECISION 188 RULING 2, 2 ك١ 2026

Message 66 reported the nine dead links AND the question behind them: whether the right repair was
to remove the links or to build the screen they pointed at. Her answer closes it:

    «لا ملف للعرض وحده. لا شاشة للعرض في النظام؛ العروض تُرى في ملف طلب العروض وملف الفرصة.
     لا تُبنى شاشة جديدة لهذا»

⟶ SO THE NINE WERE THE RIGHT HALF TO FIX, and this gate is not a placeholder waiting for
  `/quotations` to arrive. A later batch finding a quotation href and thinking «the screen is
  missing» should read this: the screen is a decision NOT to build, not a gap.

## Why nothing caught it

`check:unreachable-routes` asks the OPPOSITE question -- is every api route reached by some
screen -- and `check:screen-permissions` maps screens to the codes they ask for. Neither walks
the hrefs the api INVENTS. And the failure is silent in the product: a reader presses a stage on
the journey bar and gets Next's 404, which looks like a missing record rather than a missing
screen, so nobody reports it as a bug in the journey bar.

## The derivation, declared here rather than restated anywhere

  hrefs  -- EVERY string literal beginning `/` in the declared SOURCES below, with the query
            string and any `${...}` segment dropped. Not anchored on `href:` -- see wave 2.
  routes -- every directory under `apps/web/app/(app)/` holding a `page.tsx`, plus the two
            `(auth)` screens, with `[id]`-style segments treated as matching one segment.

Neither is a parser. A literal built by CONCATENATION would be missed, and a source not on the
declared list is not read at all -- both stated rather than hidden: the gate is a floor. Its
safety lives in SOURCES, which is why that list is hand-kept and each entry says why it is there.
"""

from __future__ import annotations

import os
import re
import sys

for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, OSError):
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WEB_APP = os.path.join(ROOT, "apps", "web", "app")

# The api files that BUILD a path for a screen to navigate to. Declared rather than discovered:
# a sweep over `apps/api/src` would pick up every api ROUTE string too, and those are a different
# namespace that happens to share the leading slash.
SOURCES = [
    os.path.join("apps", "api", "src", "modules", "home", "home.config.ts"),
    os.path.join("apps", "api", "src", "modules", "customer", "record-file.service.ts"),
    os.path.join("apps", "api", "src", "modules", "customer", "customer-file.config.ts"),
    os.path.join(
        "apps", "api", "src", "modules", "notification", "notification.config.ts"
    ),
    # 🔴 AND THE BELL'S **SERVICE**, ADDED 2026-12-02 — A GAP THIS LIST HAD FROM THE DAY IT WAS
    # WRITTEN, found by adding a source to it rather than by anything failing.
    #
    # `BOOK_WIDE_SOURCES` lives in the config above and every one of its hrefs was checked. But the
    # reader's OWN DESK items are built inline in the service, so `/service-requests`,
    # `/customers/kyc-queue` and (now) owner decisions 185/187's `/` were in exactly the same
    # namespace and checked by nothing — the three hrefs a reader is most likely to press, because
    # they are about their own work.
    #
    # ⚠️ THE LESSON IS THE ONE THIS FILE'S OWN HEADER ALREADY STATES, one level out: a derivation
    # anchored on the shape of the good cases walks past the bad ones. Here the shape was «hrefs
    # live in the config», which was true of nine of twelve.
    os.path.join(
        "apps", "api", "src", "modules", "notification", "notification.service.ts"
    ),
    # The WEB side of the same decision: `NextStepButton` hands back a `JourneyStage` and each of
    # these turns it into a path. They are in the SAME namespace as the api's journey hrefs and had
    # the SAME two dead entries -- found only because the api fix sent a reader looking at the
    # screen that consumes it. A gate that stopped at the api would have left four of six standing.
    os.path.join("apps", "web", "app", "(app)", "customers", "[id]", "page.tsx"),
    os.path.join("apps", "web", "app", "(app)", "opportunities", "[id]", "page.tsx"),
]

#
# 🔴 EVERY PATH LITERAL IN A DECLARED SOURCE, NOT JUST ONE ANCHORED ON `href:`.
#
# The first version matched `href:` followed by a literal, plus `return` followed by one. It found
# THREE dead links and MISSED THREE MORE in the same batch — because the file-tab builders are
# written `href: (id) => `/quotations?customerId=${id}``, with an arrow function between the key
# and the string. A matcher anchored on the shape of the GOOD cases could not see them.
#
# ⟶ So the derivation is widened and its safety is moved into SOURCES instead: in these four
#   files every `/`-leading literal IS a path handed to a screen. None of them declares an api
#   route (`@Get('…')` lives in controllers), so there is no second namespace to tell apart. ⚠️ A
#   sweep over all of `apps/api/src` could NOT make that claim, which is why the list is declared.
PATH_LITERAL = re.compile(r"""['"`](/[A-Za-z0-9\[\]${}?=&_.:/-]*)['"`]""")


def screen_paths() -> set[str]:
    """Every screen path that exists, as a tuple-joined pattern string."""
    found: set[str] = set()
    for group in ("(app)", "(auth)"):
        base = os.path.join(WEB_APP, group)
        if not os.path.isdir(base):
            continue
        for dirpath, _dirnames, filenames in os.walk(base):
            if "page.tsx" not in filenames:
                continue
            rel = os.path.relpath(dirpath, base).replace(os.sep, "/")
            found.add("/" if rel == "." else "/" + rel)
    return found


def normalise(href: str) -> str:
    """Drop the query string and collapse template segments to a placeholder."""
    path = href.split("?", 1)[0].split("#", 1)[0]
    path = re.sub(r"\$\{[^}]*\}", "[id]", path)
    if len(path) > 1 and path.endswith("/"):
        path = path[:-1]
    return path


def matches(href: str, screens: set[str]) -> bool:
    path = normalise(href)
    if path in screens:
        return True
    # A dynamic screen segment matches any single concrete segment, in either direction.
    want = path.strip("/").split("/") if path != "/" else []
    for screen in screens:
        have = screen.strip("/").split("/") if screen != "/" else []
        if len(have) != len(want):
            continue
        if all(
            h == w or h.startswith("[") or w == "[id]" for h, w in zip(have, want)
        ):
            return True
    return False


def collect(text: str) -> list[str]:
    return PATH_LITERAL.findall(text)


def scan() -> tuple[set[str], list[tuple[str, str]]]:
    screens = screen_paths()
    if len(screens) < 50:
        raise SystemExit(
            "IMPLAUSIBLE: %d screens found under apps/web/app -- refusing to report, because a "
            "diff is only a diff when both sides were read" % len(screens)
        )
    dead: list[tuple[str, str]] = []
    seen = 0
    for rel in SOURCES:
        path = os.path.join(ROOT, rel)
        if not os.path.exists(path):
            raise SystemExit("DECLARED SOURCE IS GONE: %s" % rel)
        with open(path, encoding="utf-8") as fh:
            text = fh.read()
        # Comments quote paths while explaining them -- strip them, or the gate reports a path
        # that only exists inside a sentence about it. The comment-quotes-the-pattern class.
        text = re.sub(r"/\*.*?\*/", "", text, flags=re.S)
        text = re.sub(r"//[^\n]*", "", text)
        for href in collect(text):
            seen += 1
            if not matches(href, screens):
                dead.append((rel.replace(os.sep, "/"), href))
    if seen == 0:
        raise SystemExit(
            "IMPLAUSIBLE: no href literal found in any declared source -- the matcher is stale"
        )
    return screens, dead


def report(check: bool) -> int:
    screens, dead = scan()
    print()
    print("  api hrefs resolve to a real screen")
    print()
    print("  screens under apps/web/app        %5d" % len(screens))
    print("  declared api sources              %5d" % len(SOURCES))
    print("  hrefs that resolve to nothing     %5d" % len(dead))
    print()
    if not dead:
        print("  ok — every href the api hands a screen lands on a screen that exists")
        return 0
    for rel, href in dead:
        print("  DEAD  %-62s %s" % (href, rel))
    print()
    print(
        "  A reader presses this and gets Next's 404, which reads as a MISSING RECORD\n"
        "  rather than a missing screen — so nobody reports it as a bug in the thing\n"
        "  that produced the link. Either build the screen or point the href at one\n"
        "  that exists."
    )
    return 1 if check else 0


def self_test() -> int:
    """Prove it can fail, and prove the two blindnesses it is written against are closed."""
    screens = screen_paths()
    cases = [
        ("a path with no screen is DEAD", "/quotations", False),
        ("a real screen resolves", "/leads", True),
        ("a real screen with a query resolves", "/rfqs?customerId=1", True),
        ("a dynamic segment resolves", "/leads/${id}", True),
        ("a real nested screen resolves", "/settings/roles", True),
        ("a trailing slash resolves", "/leads/", True),
        ("the root resolves", "/", True),
        ("a nested path with no screen is DEAD", "/leads/nope/deeper", False),
    ]
    failed = 0
    print()
    print("  self-test")
    for name, href, want in cases:
        got = matches(href, screens)
        ok = got == want
        if not ok:
            failed += 1
        print("  %-4s  %-46s %s" % ("ok" if ok else "FAIL", name, href))
    print()
    print("  self-test: %d passed, %d failed" % (len(cases) - failed, failed))
    return 1 if failed else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(report("--check" in sys.argv))
