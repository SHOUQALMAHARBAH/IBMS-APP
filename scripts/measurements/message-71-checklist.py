"""`docs/message-71-checklist.md` has no open row.

WHY THIS GATE EXISTS, which is the only interesting thing about it. Decision 197 orders message 71
as a plan rather than as a list of requests, for a stated reason: a message that leaves half its
work empty is the failure the owner named. The thing being guarded is not a wrong build -- it is a
message that REPORTS success over work nobody finished, which is exactly what a hand-written
closing claim cannot rule out.

So the closing claim is MEASURED. Item 17's closing sentence is true when this gate is rc=0 and is
unwritable otherwise, because the report may not be written while this fails. That inverts the
usual direction: most gates here refuse a defect, and this one refuses a CLAIM.

THE THREE STATES ARE A CLOSED SET. `open`, `in progress`, `done` -- and a fourth word is refused
rather than read as something. A free-text state column is how "mostly done", "done (pending
review)" and "n/a" get in, and each of those is an open row wearing a word that reads as closed.

A `done` ROW CARRIES A COMMIT AND A PROOF, both checked non-empty. Those two cells are what make
the state checkable by somebody who did not do the work: the state column is WRITTEN, and a
written column with nothing beside it is an assertion. This is the same construction
`check:section-3-defects` already uses -- it refuses a `fixed` row that names no test.

WHAT IT DOES NOT CHECK, said plainly. It cannot tell whether a commit hash is real, whether the
proof describes what the item asked for, or whether the item was built well. It reads the table.
The proof cell is for the human reading the report, and the per-item tests named in it are what
actually hold each item -- this gate holds only that no row was quietly left behind.

    python scripts/measurements/message-71-checklist.py              # report
    python scripts/measurements/message-71-checklist.py --check      # gate, for CI
    python scripts/measurements/message-71-checklist.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

CHECKLIST = pathlib.Path("docs/message-71-checklist.md")

# The plan is seventeen items. Pinned, because a row quietly deleted is the same defect as a row
# quietly left open and the state column cannot report it: a sixteen-row table of `done` would
# pass every check below while one item had gone missing.
EXPECTED_ITEMS = 17

STATES = ("open", "in progress", "done")

# `| 3 | counted tab strip ... | done | abc1234 | its proof |`
ROW = re.compile(r"^\|\s*(\d+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)\|\s*$")


def parse(text):
    rows = []
    for line in text.splitlines():
        m = ROW.match(line)
        if not m:
            continue
        rows.append(
            {
                "number": m.group(1).strip(),
                "item": m.group(2).strip(),
                "state": m.group(3).strip(),
                "commit": m.group(4).strip(),
                "proof": m.group(5).strip(),
            }
        )
    return rows


def failures(rows):
    """Every reason this table is not finished, each as one printable line."""
    out = []

    if len(rows) != EXPECTED_ITEMS:
        out.append(
            "the table has %d item rows against the plan's %d -- a row was added or deleted, "
            "and the state column cannot report that" % (len(rows), EXPECTED_ITEMS)
        )

    seen = set()
    for row in rows:
        n, item, state = row["number"], row["item"], row["state"]
        if n in seen:
            out.append("#%s appears twice" % n)
        seen.add(n)

        if state not in STATES:
            out.append(
                "#%s %s -- state is %r, which is not one of %s"
                % (n, item, state, ", ".join(repr(s) for s in STATES))
            )
            continue

        if state != "done":
            out.append("#%s %s -- %s" % (n, item, state))
            continue

        # A `done` row has to be checkable by somebody who did not do the work.
        if not row["commit"]:
            out.append("#%s %s -- says done and names no commit" % (n, item))
        if not row["proof"]:
            out.append("#%s %s -- says done and names no proof" % (n, item))

    return out


def run_self_test():
    all_done = "\n".join(
        "| %d | item %d | done | abc123%d | its test |" % (i, i, i) for i in range(1, 18)
    )

    def table(bad_row, state, commit="abc1234", proof="its test"):
        lines = []
        for i in range(1, 18):
            if i == bad_row:
                lines.append("| %d | item %d | %s | %s | %s |" % (i, i, state, commit, proof))
            else:
                lines.append("| %d | item %d | done | abc1234 | its test |" % (i, i))
        return "\n".join(lines)

    cases = [
        ("every row done, with a commit and a proof", all_done, False),
        ("one row still open", table(9, "open", "", ""), True),
        ("one row in progress", table(4, "in progress", "", ""), True),
        ("a done row naming no commit", table(2, "done", commit=""), True),
        ("a done row naming no proof", table(7, "done", proof=""), True),
        ("a fourth state word, which must not read as closed", table(5, "n/a"), True),
        (
            "a row deleted -- sixteen rows of done",
            "\n".join(
                "| %d | item %d | done | abc1234 | its test |" % (i, i) for i in range(1, 17)
            ),
            True,
        ),
    ]

    failed = 0
    for name, body, must_fail in cases:
        did_fail = bool(failures(parse(body)))
        ok = did_fail == must_fail
        if not ok:
            failed += 1
        print("  %s %s" % ("ok  " if ok else "FAIL", name))

    print("  self-test: %d passed, %d failed" % (len(cases) - failed, failed))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv:
        print("  self-test")
        return run_self_test()

    check = "--check" in sys.argv

    if not CHECKLIST.is_file():
        print("REFUSED: %s not found -- run this from the repository root." % CHECKLIST)
        return 1

    rows = parse(CHECKLIST.read_text(encoding="utf-8"))

    # NON-VACUITY. A matcher that silently stops matching reports ZERO open rows, which passes a
    # gate whose whole subject is open rows and reads exactly like a finished plan. This
    # repository has paid for that shape repeatedly, so an empty result is a refusal.
    if not rows:
        print("REFUSED: the row matcher found NO item rows in %s." % CHECKLIST)
        print("That is not a finished plan -- it means the matcher broke. Fix it before")
        print("trusting it, and before writing any report that rests on it.")
        return 1

    done = sum(1 for r in rows if r["state"] == "done")
    print("%s" % CHECKLIST)
    print("  item rows : %d   (the plan is %d)" % (len(rows), EXPECTED_ITEMS))
    print("  done      : %d" % done)
    print("  not done  : %d" % (len(rows) - done))

    problems = failures(rows)

    if not check:
        if problems:
            print()
            for line in problems:
                print("  %s" % line)
        return 0

    print()
    if problems:
        print("FAIL: message 71 is not finished -- %d row(s) still open:" % len(problems))
        print()
        for line in problems:
            print("  %s" % line)
        print()
        print("Work the FIRST open row. Do not write the report: item 17's closing claim")
        print("is true by this gate and by nothing else.")
        return 1

    print("OK: all %d items are done, each naming a commit and a proof." % len(rows))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
