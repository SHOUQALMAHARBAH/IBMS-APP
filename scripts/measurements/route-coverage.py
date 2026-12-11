#!/usr/bin/env python
"""EVERY ROUTE IS REACHED BY SOME SPEC — §8's own figure, as a gate.

    python scripts/measurements/route-coverage.py             # report
    python scripts/measurements/route-coverage.py --check     # gate, budget zero
    python scripts/measurements/route-coverage.py --self-test # prove it can fail

## WHY IT EXISTS: THE FIGURE FOUND TWO SCREENS NOBODY HAD EVER OPENED

§8 asks for proof over every route. Measuring that first gave 109 of 111 — and the two it named,
`/cross-sell/[id]` (242 lines) and `/up-sell/[id]` (262 lines), had no spec at all. Both have a
LIST spec that stops at the list, which is exactly how a detail screen stays untested while its
sibling looks covered.

⟶ So the figure is a gate, and the budget is zero: a new screen arrives covered or it arrives red.

## ⚠️ IT READS EVERY PATH LITERAL, NOT JUST `goto(...)`, AND THAT MATTERS

The first version matched `goto\\(['\"]/...\\)` and reported the two new specs as covering nothing,
because they drive their routes from a LOOP VARIABLE — `page.goto(path)`. A matcher anchored on the
call site measures how a test is written rather than what it visits.

⟶ This collects every string literal beginning with `/` anywhere under `apps/web/e2e/`, which a
loop's own data still contains.

## ⚠️ AND A `[param]` SEGMENT MATCHES ANY ONE SEGMENT

`/customers/[id]` is covered by a spec containing `'/customers/cust-1'`. ⛔ But not by
`'/customers'` — a list is not its detail screen, and conflating the two is the hole this gate was
built to close.
"""
import io
import pathlib
import re
import sys

APP = pathlib.Path("apps/web/app/(app)")
E2E = pathlib.Path("apps/web/e2e")

# A route whose absence from the suite is DECLARED, with the reason. ⛔ A row here is a claim that
# the screen cannot be driven, not that nobody got round to it.
DECLARED: dict[str, str] = {}


def routes() -> list[str]:
    out = []
    for p in APP.rglob("page.tsx"):
        rel = str(p.relative_to(APP)).replace("\\", "/")
        if rel == "page.tsx":
            out.append("/")
            continue
        out.append("/" + rel[: -len("/page.tsx")])
    return sorted(out)


def literals(root: pathlib.Path) -> set[str]:
    found: set[str] = set()
    for p in sorted(root.rglob("*.ts")):
        src = io.open(p, encoding="utf-8").read()
        for m in re.finditer(r"""['"`](/[A-Za-z0-9/_\-\[\]]*)['"`?]""", src):
            found.add(m.group(1))
    return found


def covers(route: str, seen: set[str]) -> bool:
    want = [s for s in route.strip("/").split("/") if s]
    for lit in seen:
        got = [s for s in lit.strip("/").split("/") if s]
        if len(got) != len(want):
            continue
        if all(w.startswith("[") or w == g for w, g in zip(want, got)):
            return True
    return False


def measure() -> tuple[list[str], list[str]]:
    seen = literals(E2E)
    all_routes = routes()
    missing = [r for r in all_routes if not covers(r, seen)]
    return all_routes, missing


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        cases = []
        seen = {"/customers/cust-1", "/leads"}
        cases.append(("a concrete id covers its [param] route", covers("/customers/[id]", seen)))
        cases.append(("a plain route is covered by its own literal", covers("/leads", seen)))
        cases.append(
            ("a LIST literal does not cover its detail route", not covers("/leads/[id]", seen))
        )
        cases.append(("an unvisited route is not covered", not covers("/invoices", seen)))
        cases.append(
            (
                "a deeper literal does not cover a shallower route",
                not covers("/customers", seen),
            )
        )
        passed = 0
        for title, ok in cases:
            passed += 1 if ok else 0
            print("  %-4s %s" % ("ok" if ok else "FAIL", title))
        print("\n  self-test: %d/%d" % (passed, len(cases)))
        return 0 if passed == len(cases) else 1

    all_routes, missing = measure()
    undeclared = [r for r in missing if r not in DECLARED]
    stale = [r for r in DECLARED if r not in missing]

    print()
    print("  routes under app/(app)        %d" % len(all_routes))
    print("  reached by some spec          %d" % (len(all_routes) - len(missing)))
    print("  declared unreachable          %d" % len(DECLARED))
    print("  UNDECLARED and unreached      %d" % len(undeclared))
    for r in undeclared:
        print("    %s" % r)
    print()

    if "--check" not in argv:
        return 0

    errors = []
    for r in undeclared:
        errors.append(
            "%s is reached by no spec. A screen nobody opens is a screen whose first state nobody "
            "has seen — and `/cross-sell/[id]` and `/up-sell/[id]` sat like that behind list specs "
            "that stopped at the list. Drive it from a spec, or declare it here with the reason it "
            "cannot be driven." % r
        )
    for r in stale:
        errors.append(
            "%s is declared unreachable and is now reached — remove the row in the commit that "
            "covered it. Its stated reason was: %s" % (r, DECLARED[r])
        )

    if errors:
        print("REFUSED:")
        for e in errors:
            print("  - %s" % e)
        return 1

    print("  OK: every route under app/(app) is reached by some spec.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
