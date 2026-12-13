"""`docs/message-72-checklist.md` has no open row, and every `done` row has a PICTURE.

WHY THIS GATE IS NOT `check:message-71` WITH A NEW NUMBER. That gate refuses a closing claim
written over unfinished work, and it worked -- message 71 closed 17/17 honestly against it. Then
the owner opened the product and found it unacceptable, and the coordinator walked twenty screens
and compared them with the boards. Messages 70 and 71 had reported 76/76 and 17/17.

Both figures were true of what they measured. `template-adoption.py` reads a page's SOURCE for the
four template names; `check:form-first-viewport` reads the position of a create form by LINE. A
source-reading gate cannot see a form sitting above its table at render time, a rail whose icons
are hidden inside a scroll box, or a sign-in screen that is not the board. So the gates were right
and the screens were wrong, which is the one failure a state column written by the person doing
the work cannot report.

⟶ DECISION 199: a row is `done` when the screen was OPENED at 1400x900, light theme, Arabic, and
the picture matches the board. This gate holds the half of that which is machine-checkable:

  * the screenshot cell names a path,
  * the file EXISTS,
  * it is a real PNG (magic bytes, not a renamed something-else),
  * and its own IHDR header says it is at least the ORDERED viewport.

That last check is the one worth having. A PNG's dimensions live in the file, so a crop, a
thumbnail, a mobile-width run or a half-rendered capture is refused by the picture itself rather
than by somebody remembering how it was taken. ⛔ What it CANNOT do is look at the picture: a
screenshot of a broken screen passes every check here. The coordinator reads the pictures; this
gate only makes sure there are pictures to read, at the size that makes them readable.

THE THREE STATES ARE A CLOSED SET, for the reason message 71 recorded: `open`, `in progress`,
`done`, and a fourth word is refused rather than read as something. A free-text state column is
how "mostly done" and "n/a" get in, each an open row wearing a word that reads as closed.

    python scripts/measurements/message-72-checklist.py              # report
    python scripts/measurements/message-72-checklist.py --check      # gate, for CI
    python scripts/measurements/message-72-checklist.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import struct
import sys

CHECKLIST = pathlib.Path("docs/message-72-checklist.md")
SHOTS = pathlib.Path("docs/message-72-shots")

# The plan is nineteen items. Pinned, because a row quietly deleted is the same defect as a row
# quietly left open and the state column cannot report it: an eighteen-row table of `done` would
# pass every check below while one item had gone missing.
EXPECTED_ITEMS = 19

STATES = ("open", "in progress", "done")

# The ordered viewport. Decision 199 names 1400x900 so the picture shows what a reader's screen
# shows -- a narrower capture hides exactly the defects this message is about (a filter row that
# wraps, a rail that overflows, a form that is wider than its column).
ORDERED_WIDTH = 1400
ORDERED_HEIGHT = 900

# `| 7 | a tab shows its own section | done | abc1234 | docs/...png | its proof |`
ROW = re.compile(r"^\|\s*(\d+)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)\|\s*$")

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def say(line=""):
    """`print`, on a console that cannot encode what this gate has to report.

    ⚠️ THE RECORDED FAULT, ARRIVING IN A GATE'S OWN OUTPUT FOR THE THIRD TIME. This console is
    cp1252 and two of the nineteen item names quote the owner's Arabic, so the first real run
    printed three findings and then died with `UnicodeEncodeError` inside `print` -- a gate that
    crashes while naming an open row has reported nothing and read as broken rather than as a
    refusal.

    ⛔ NOT FIXED BY RE-ENCODING STDOUT. `sys.stdout.reconfigure(encoding='utf-8')` moves the
    problem to whatever reads this output next and hides it from the next console. The fix is at
    the PRINT SITE, through one helper, which is the repair this repository already chose once
    (message 70 item 17).

    ⛔ AND THE ITEM NAMES ARE NOT ROMANISED TO SUIT IT. Items 4 and 5 are about the owner's own
    sentence «مرحبا، كيفك يا هندسة»; an item that cannot print the words it is about is a worse
    gate than one that prints them as question marks on a console that has no glyphs for them.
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
    screenshot is evidence, and evidence whose size is asserted by the person submitting it is not
    checked at all. 24 bytes is the whole header: magic (8) + length/type (8) + width/height (8).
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


def shot_problem(cell):
    """Why this screenshot cell is not evidence yet, or None when it is.

    Returns one printable clause, so the caller can prefix it with the row it belongs to.
    """
    if not cell:
        return "says done and names no screenshot -- decision 199: no screenshot, not done"

    # Markdown link or bare path, both allowed: the cell is read by a person too.
    link = re.search(r"\(([^)]+)\)", cell)
    raw = (link.group(1) if link else cell).strip().strip("`")
    path = pathlib.Path(raw)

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
        return "names %r, which is %dx%d -- decision 199 orders %dx%d, and a smaller capture " "hides the wrapping this message is about" % (
            raw,
            width,
            height,
            ORDERED_WIDTH,
            ORDERED_HEIGHT,
        )

    return None


def failures(rows, check_shots=True):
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
        if check_shots:
            problem = shot_problem(row["shot"])
            if problem:
                out.append("#%s %s -- %s" % (n, item, problem))

    return out


def run_self_test():
    def table(bad_row=None, state="done", commit="abc1234", shot="docs/message-72-shots/x.png", proof="its test", rows=EXPECTED_ITEMS):
        lines = []
        for i in range(1, rows + 1):
            if i == bad_row:
                lines.append("| %d | item %d | %s | %s | %s | %s |" % (i, i, state, commit, shot, proof))
            else:
                lines.append(
                    "| %d | item %d | done | abc1234 | docs/message-72-shots/i%d.png | its test |"
                    % (i, i, i)
                )
        return "\n".join(lines)

    # The shot checks are exercised separately, against real files, below -- these cases are about
    # the TABLE, so they run with `check_shots=False`. Keeping the two apart is deliberate: a
    # self-test that needed nineteen PNGs on disk to prove the state column works would be
    # untestable in a clean checkout.
    cases = [
        ("every row done, with a commit, a shot and a proof", table(), False),
        ("one row still open", table(9, "open", "", "", ""), True),
        ("one row in progress", table(4, "in progress", "", "", ""), True),
        ("a done row naming no commit", table(2, commit=""), True),
        ("a done row naming no proof", table(7, proof=""), True),
        ("a fourth state word, which must not read as closed", table(5, "n/a"), True),
        ("a row deleted -- eighteen rows of done", table(rows=EXPECTED_ITEMS - 1), True),
    ]

    failed = 0
    for name, body, must_fail in cases:
        did_fail = bool(failures(parse(body), check_shots=False))
        ok = did_fail == must_fail
        if not ok:
            failed += 1
        say("  %s %s" % ("ok  " if ok else "FAIL", name))

    # And now the half that is this gate's whole reason for existing, against REAL bytes on disk.
    import tempfile

    def png(width, height):
        """A minimal valid PNG header carrying these dimensions. Enough for `png_size`."""
        return PNG_MAGIC + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", width, height)

    with tempfile.TemporaryDirectory() as tmp:
        tmpdir = pathlib.Path(tmp)
        global SHOTS
        kept = SHOTS
        SHOTS = tmpdir
        try:
            good = tmpdir / "good.png"
            good.write_bytes(png(ORDERED_WIDTH, ORDERED_HEIGHT))
            small = tmpdir / "small.png"
            small.write_bytes(png(800, 600))
            notpng = tmpdir / "notpng.png"
            notpng.write_bytes(b"this is not a png at all, it is a text file renamed")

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
        finally:
            SHOTS = kept

    total = len(cases) + len(shot_cases)
    say("  self-test: %d passed, %d failed" % (total - failed, failed))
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
    say("  with a shot : %d   (at %dx%d or larger)" % (shots, ORDERED_WIDTH, ORDERED_HEIGHT))

    problems = failures(rows)

    if not check:
        if problems:
            say()
            for line in problems:
                say("  %s" % line)
        return 0

    say()
    if problems:
        say("FAIL: message 72 is not finished -- %d row(s) still open:" % len(problems))
        say()
        for line in problems:
            say("  %s" % line)
        say()
        say("Work the FIRST open row. Do not write the report: item 19's closing claim")
        say("is true by this gate and by nothing else, and decision 199 means a row")
        say("without a picture is not done however green the tests are.")
        return 1

    say("OK: all %d items are done, each naming a commit, a screenshot and a proof." % len(rows))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
