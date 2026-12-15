"""`docs/message-73-checklist.md` has no open row, and every `done` row has a PICTURE.

WHY THIS GATE IS NOT `check:message-72` WITH A NEW NUMBER. That gate asks whether a screenshot
EXISTS, is a real PNG, and carries the ordered viewport in its own IHDR. It worked: nineteen rows
closed against it. Then the coordinator opened the nineteen pictures on 14 December and found
FOUR screens that the table called done and that are not — and, worse, that **two of the proof
shots show «تعذّر الاتصال بالنظام» behind the very thing they prove.**

⟶ So a picture at the right size is necessary and is not sufficient: a screenshot of a screen
  whose data never arrived is a photograph of a load error, and it passed every check in the
  previous gate. THE CAPTURE is what has to refuse that, which is why
  `e2e/support/shot.ts` now asserts no load-error sentence before it writes a file -- and this
  gate holds the half it can hold on its own:

    * the screenshot cell names a path under `docs/message-73-shots/`,
    * the file EXISTS,
    * it is a real PNG (magic bytes, not a renamed something-else),
    * its own IHDR says it is at least the ORDERED viewport,
    * and it is NOT a byte-for-byte copy of another row's picture.

THAT LAST CHECK IS NEW HERE, and it is the cheap half of «four items were marked done and are
not»: two rows naming one file is how a screen that was never opened gets a picture. ⛔ What this
gate still CANNOT do is look at the picture. The coordinator reads the pictures; this gate makes
sure there are distinct pictures to read, at the size that makes them readable.

THE THREE STATES ARE A CLOSED SET, for the reason message 71 recorded: `open`, `in progress`,
`done`, and a fourth word is refused rather than read as something. A free-text state column is
how "mostly done" and "n/a" get in, each an open row wearing a word that reads as closed.

OWNER DECISION 201 RULING 1 is why there is no fourth state and no «reported rather than built»:
every row of this message ends `done`, and there is no other end state. Ruling 2 is why the table
is allowed to GROW -- a blocking gap that had to be built gets its own row -- which is why
`EXPECTED_ITEMS` below is a FLOOR and an exact count both, declared in one place.

    python scripts/measurements/message-73-checklist.py              # report
    python scripts/measurements/message-73-checklist.py --check      # gate, for CI
    python scripts/measurements/message-73-checklist.py --self-test  # prove it can fail
"""

from __future__ import annotations

import hashlib
import pathlib
import re
import struct
import sys

CHECKLIST = pathlib.Path("docs/message-73-checklist.md")
SHOTS = pathlib.Path("docs/message-73-shots")

# The plan is nineteen items: six that finish message 72 (rows 1-6), the two decision papers
# (row 7), and the twelve of the module 2 plan (rows 8-19). Pinned, because a row quietly deleted
# is the same defect as a row quietly left open and the state column cannot report it.
#
# ⚠️ DECISION 201 RULING 2 LETS THIS GROW. A blocking gap that had to be built gets a row of its
# own, and then this number moves WITH it, in the commit that adds the row. It is pinned so the
# move is deliberate; it is not pinned to stop the table growing.
# ⟶ 19 -> 23 on 2026-12-15 (message 73-b). The coordinator opened the nineteen proof shots and
#   found four more things: the owner's step sheet naming `db:migrate:dev`, the durations screen,
#   the date placeholder under the calendar icon, and the greeting printing a Latin name. Each is
#   a row of its own rather than a sentence appended to a closed one, which is ruling 2's shape.
EXPECTED_ITEMS = 23

STATES = ("open", "in progress", "done")

# ---------------------------------------------------------------------------------------------
# ROWS THAT ARE NOT SCREENS, DECLARED BY NUMBER WITH THE REASON.
#
# 🔴 DECISION 199 SAYS «a row is done when the screen was OPENED and the picture matches the
# board», and three rows of this message produce no screen at all: a measurement report, the
# proof-and-report row, and the decision papers. A picture of a markdown file proves nothing that
# a reader of the file does not already have, and taking one would be a screenshot filed as
# evidence for a claim it cannot support — which is the failure this gate exists for, wearing the
# opposite costume.
#
# ⛔ SO THEY ARE DECLARED, NOT EXEMPT BY SHAPE. A rule like «rows whose proof mentions a document»
# would let any row opt out by wording. A number and a reason cannot.
#
# ⚠️ AND IT IS CHECKED IN BOTH DIRECTIONS: a declared row that NAMES a screenshot fails too,
# because that means it does have a screen and the declaration is stale.
NOT_A_SCREEN: dict[str, str] = {
    "20": "the owner's step sheet — a command line in a document, checked by reading the "
          "document and by the sweep over `docs/` that found no other owner-facing "
          "`migrate:dev`; a picture of a markdown file proves nothing a reader of it lacks",
    "7": "the two decision papers and their index rows — a transcription, checked by sha256 and "
         "by `check:decision-index`, not by a picture",
    "8": "the old-assumption REPORT, which module 2 §7/3 requires BEFORE any screen exists; its "
         "evidence is `check:business-day-call-sites` refusing an unnamed call site",
    "12": "the one calendar function and the refusal that a deadline naming nobody does not save "
          "-- a DTO rule and a database constraint, proven by class-validator itself and by a "
          "plant; the SCREENS that choose an owner are rows 9, 10, 11 and 17",
    "13": "the twelve call sites, whose proof is two arithmetics a picture cannot show: one "
          "receipt giving two offices two correct dates, and one quote request giving two "
          "companies two different reply windows",
    "16": "a ROW on a list `/office-legal-values` already draws -- owner decision 138 adds an "
          "entry, not a screen, and row 15's picture is the durations screen that entry points at",
    "6": "the owner's own page of commands -- a document, proven by the commands in it being "
         "the ones the repository really ships and by row 18 making its PART E row true",
    "18": "a SEEDER -- its proof is its guards (`seed-demo-part-c.spec.ts`, `check:demo-arabic`) "
          "and its own run output; the run itself is the owner's, because it needs a credential",
    "19": "the closing proof — `main` green by name, 0 flaky, and the two lists; every picture it "
          "rests on belongs to the row that earned it",
}

# The ordered viewport. Decision 199 names 1400x900 so the picture shows what a reader's screen
# shows -- a narrower capture hides exactly the defects these messages are about (a filter row
# that wraps, a rail that overflows, a form wider than its column).
ORDERED_WIDTH = 1400
ORDERED_HEIGHT = 900

# `| 7 | a tab shows its own section | done | abc1234 | docs/...png | its proof |`
ROW = re.compile(r"^\|\s*([0-9]+[a-z′]?)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)\|\s*$")

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def say(line=""):
    """`print`, on a console that cannot encode what this gate has to report.

    ⚠️ THE RECORDED cp1252 FAULT. This console is cp1252 and several item names quote the owner's
    Arabic, so a bare `print` dies inside the failure list -- and a gate that crashes while naming
    an open row has reported nothing and reads as broken rather than as a refusal.

    ⛔ NOT FIXED BY RE-ENCODING STDOUT, which moves the problem to whatever reads this next. The
    fix is at the PRINT SITE, and ⛔ the item names are NOT romanised to suit it.
    """
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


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
                "shot": m.group(5).strip(),
                "proof": m.group(6).strip(),
            }
        )
    return rows


def png_size(path):
    """(width, height) read out of the file's own IHDR, or None if it is not a PNG.

    ⚠️ READ FROM THE FILE rather than trusted from the filename or the run that made it. A
    screenshot is evidence, and evidence whose size is asserted by the person submitting it is
    not checked at all. 24 bytes is the whole header.
    """
    try:
        head = path.read_bytes()[:24]
    except OSError:
        return None
    if len(head) < 24 or not head.startswith(PNG_MAGIC):
        return None
    if head[12:16] != b"IHDR":
        return None
    width, height = struct.unpack(">II", head[16:24])
    return width, height


def shot_path(cell):
    """The path a screenshot cell names, markdown link or bare, or None."""
    if not cell:
        return None
    link = re.search(r"\(([^)]+)\)", cell)
    raw = (link.group(1) if link else cell).strip().strip("`")
    return pathlib.Path(raw)


def shot_problem(cell):
    """Why this screenshot cell is not evidence yet, or None when it is."""
    if not cell:
        return "says done and names no screenshot -- decision 199: no screenshot, not done"

    path = shot_path(cell)
    raw = path.as_posix()

    try:
        inside = path.resolve().is_relative_to(SHOTS.resolve())
    except (OSError, ValueError):
        inside = False
    if not inside:
        return "names %r, which is not under %s" % (raw, SHOTS.as_posix())

    if not path.is_file():
        return "names %r and that file does not exist" % raw

    size = png_size(path)
    if size is None:
        return "names %r, which is not a readable PNG" % raw

    width, height = size
    if width < ORDERED_WIDTH or height < ORDERED_HEIGHT:
        return (
            "names %r, which is %dx%d -- decision 199 orders %dx%d, and a smaller capture hides "
            "the wrapping these messages are about"
            % (raw, width, height, ORDERED_WIDTH, ORDERED_HEIGHT)
        )

    return None


def duplicate_shots(rows):
    """Rows whose `done` screenshots are the same bytes as another row's.

    🔴 THE NEW CHECK, AND THE REASON FOR IT. Four of message 72's nineteen rows were marked done
    and were not. The cheapest way that happens is a picture that is not of the screen the row
    claims -- and the cheapest form of THAT is two rows naming one file, or two files written
    from one capture. Identical bytes cannot be two screens.

    ⚠️ Compared by CONTENT, not by path: a copied file under a second name passes a path check
    and is the same photograph.
    """
    seen = {}
    out = []
    for row in rows:
        if row["state"] != "done" or shot_problem(row["shot"]):
            continue
        path = shot_path(row["shot"])
        digest = hashlib.sha256(path.read_bytes()).hexdigest()
        if digest in seen:
            out.append(
                "#%s %s -- its screenshot is byte-for-byte the same picture as #%s's; two rows "
                "cannot be proven by one capture" % (row["number"], row["item"], seen[digest])
            )
        else:
            seen[digest] = row["number"]
    return out


def failures(rows, check_shots=True):
    """Every reason this table is not finished, each as one printable line."""
    out = []

    if len(rows) != EXPECTED_ITEMS:
        out.append(
            "the table has %d item rows against the plan's %d -- a row was added or deleted, and "
            "the state column cannot report that. Decision 201 ruling 2 allows a row to be ADDED "
            "for a blocking gap that had to be built; move EXPECTED_ITEMS in the same commit."
            % (len(rows), EXPECTED_ITEMS)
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
        if check_shots:
            if n in NOT_A_SCREEN:
                # Declared as producing no screen. The check INVERTS: naming one means the
                # declaration is stale, which is the direction a declaration list rots in.
                if row["shot"]:
                    out.append(
                        "#%s %s -- is declared as not a screen (%s) and yet names a screenshot. "
                        "Either it has a screen, in which case remove the declaration, or the "
                        "picture belongs to another row." % (n, item, NOT_A_SCREEN[n])
                    )
            else:
                problem = shot_problem(row["shot"])
                if problem:
                    out.append("#%s %s -- %s" % (n, item, problem))

    if check_shots:
        out.extend(duplicate_shots(rows))

    return out


def run_self_test():
    def table(
        bad_row=None,
        state="done",
        commit="abc1234",
        shot="docs/message-73-shots/x.png",
        proof="its test",
        rows=EXPECTED_ITEMS,
    ):
        lines = []
        for i in range(1, rows + 1):
            if i == bad_row:
                lines.append(
                    "| %d | item %d | %s | %s | %s | %s |" % (i, i, state, commit, shot, proof)
                )
            else:
                lines.append(
                    "| %d | item %d | done | abc1234 | docs/message-73-shots/i%d.png | its test |"
                    % (i, i, i)
                )
        return "\n".join(lines)

    # The shot checks run separately, against real files, below -- these cases are about the
    # TABLE, so they run with `check_shots=False`. A self-test that needed nineteen PNGs on disk
    # to prove the state column works would be untestable in a clean checkout.
    cases = [
        ("every row done, with a commit, a shot and a proof", table(), False),
        ("one row still open", table(9, "open", "", "", ""), True),
        ("one row in progress", table(4, "in progress", "", "", ""), True),
        ("a done row naming no commit", table(2, commit=""), True),
        ("a done row naming no proof", table(7, proof=""), True),
        ("a fourth state word, which must not read as closed", table(5, "n/a"), True),
        ("a row deleted -- eighteen rows of done", table(rows=EXPECTED_ITEMS - 1), True),
        ("a row added without moving the pin", table(rows=EXPECTED_ITEMS + 1), True),
    ]

    # The declared non-screen rows, both directions, with the shot checks ON.
    declared = "\n".join(
        [
            "| 8 | the report | done | abc1234 |  | its gate |",
            "| 19 | the proof | done | abc1234 |  | its run |",
        ]
    )
    declared_named = "\n".join(
        [
            "| 8 | the report | done | abc1234 | docs/message-73-shots/x.png | its gate |",
        ]
    )

    failed = 0
    for name, body, must_fail in cases:
        did_fail = bool(failures(parse(body), check_shots=False))
        ok = did_fail == must_fail
        if not ok:
            failed += 1
        say("  %s %s" % ("ok  " if ok else "FAIL", name))

    # And now the half that is this gate's whole reason for existing, against REAL bytes on disk.
    import tempfile

    def png(width, height, tail=b""):
        """A minimal valid PNG header carrying these dimensions, plus optional distinguishing
        bytes -- two pictures of two screens are not the same bytes."""
        return (
            PNG_MAGIC + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", width, height) + tail
        )

    shot_cases = []
    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = pathlib.Path(tmp)
        global SHOTS
        kept = SHOTS
        SHOTS = tmpdir
        try:
            good = tmpdir / "good.png"
            good.write_bytes(png(ORDERED_WIDTH, ORDERED_HEIGHT, b"one"))
            small = tmpdir / "small.png"
            small.write_bytes(png(800, 600))
            notpng = tmpdir / "notpng.png"
            notpng.write_bytes(b"this is not a png at all, it is a text file renamed")
            twin = tmpdir / "twin.png"
            twin.write_bytes(good.read_bytes())
            other = tmpdir / "other.png"
            other.write_bytes(png(ORDERED_WIDTH, ORDERED_HEIGHT, b"two"))

            shot_cases = [
                ("a screenshot at the ordered size", str(good), False),
                ("an empty screenshot cell", "", True),
                ("a screenshot that does not exist", str(tmpdir / "missing.png"), True),
                ("a screenshot that is not a PNG", str(notpng), True),
                ("a screenshot smaller than the ordered viewport", str(small), True),
                ("a path outside the shots directory", "docs/elsewhere/x.png", True),
                ("a markdown link to a real screenshot", "[look](%s)" % good, False),
            ]
            for name, cell, must_fail in shot_cases:
                did_fail = shot_problem(cell) is not None
                ok = did_fail == must_fail
                if not ok:
                    failed += 1
                say("  %s %s" % ("ok  " if ok else "FAIL", name))

            # The duplicate check, both directions, against real bytes.
            dup_cases = [
                (
                    "two rows naming the same picture",
                    [
                        {"number": "1", "item": "a", "state": "done", "shot": str(good)},
                        {"number": "2", "item": "b", "state": "done", "shot": str(twin)},
                    ],
                    True,
                ),
                (
                    "two rows naming two different pictures",
                    [
                        {"number": "1", "item": "a", "state": "done", "shot": str(good)},
                        {"number": "2", "item": "b", "state": "done", "shot": str(other)},
                    ],
                    False,
                ),
            ]
            for name, dup_rows, must_fail in dup_cases:
                did_fail = bool(duplicate_shots(dup_rows))
                ok = did_fail == must_fail
                if not ok:
                    failed += 1
                say("  %s %s" % ("ok  " if ok else "FAIL", name))
        finally:
            SHOTS = kept

    total = len(cases) + len(shot_cases) + 2
    total_extra = 0
    for name, body, must_fail in [
        ("a declared non-screen row with no picture", declared, False),
        ("a declared non-screen row that names one anyway", declared_named, True),
    ]:
        rows = parse(body)
        problems = [
            line
            for line in failures(rows, check_shots=True)
            if "item rows" not in line  # the row-count line is about the TABLE, not these rows
        ]
        did_fail = bool(problems)
        ok = did_fail == must_fail
        if not ok:
            failed += 1
        say("  %s %s" % ("ok  " if ok else "FAIL", name))
        total_extra = 2

    say("  self-test: %d passed, %d failed" % (total + total_extra - failed, failed))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv:
        say("  self-test")
        return run_self_test()

    check = "--check" in sys.argv

    if not CHECKLIST.is_file():
        say("REFUSED: %s not found -- run this from the repository root." % CHECKLIST)
        return 1

    rows = parse(CHECKLIST.read_text(encoding="utf-8"))

    # NON-VACUITY. A matcher that silently stops matching reports ZERO open rows, which passes a
    # gate whose whole subject is open rows and reads exactly like a finished plan. This
    # repository has paid for that shape repeatedly, so an empty result is a refusal.
    if not rows:
        say("REFUSED: the row matcher found NO item rows in %s." % CHECKLIST)
        say("That is not a finished plan -- it means the matcher broke. Fix it before")
        say("trusting it, and before writing any report that rests on it.")
        return 1

    done = sum(1 for r in rows if r["state"] == "done")
    shots = sum(1 for r in rows if r["state"] == "done" and shot_problem(r["shot"]) is None)
    say("%s" % CHECKLIST)
    say("  item rows   : %d   (the plan is %d)" % (len(rows), EXPECTED_ITEMS))
    say("  done        : %d" % done)
    say("  not done    : %d" % (len(rows) - done))
    say("  with a shot : %d   (at %dx%d or larger, each a distinct picture)"
        % (shots, ORDERED_WIDTH, ORDERED_HEIGHT))

    problems = failures(rows)

    if not check:
        if problems:
            say()
            for line in problems:
                say("  %s" % line)
        return 0

    say()
    if problems:
        say("FAIL: message 73 is not finished -- %d row(s) still open:" % len(problems))
        say()
        for line in problems:
            say("  %s" % line)
        say()
        say("Work the FIRST open row. Do not write the report and do not ask a question:")
        say("decision 201 ruling 1 says every row ends `done` and there is no other end")
        say("state, and decision 199 means a row without a picture is not done however")
        say("green its tests are.")
        return 1

    say("OK: all %d items are done, each naming a commit, a distinct screenshot and a proof."
        % len(rows))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
