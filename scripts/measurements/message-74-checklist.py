# -*- coding: utf-8 -*-
"""`docs/message-74-checklist.md` has no open row, every `done` row has a PICTURE, and no row of
Part A has been REWORDED.

## WHY THIS GATE IS NOT `check:message-73` WITH A NEW NUMBER

That gate holds three things, and holds them well: no row quietly left behind, no `done` row
without a picture, and no two rows proven by one capture. Message 73 closed twenty-three rows
against it and the pictures were read.

🔴 **AND THEN THE COORDINATOR AUDITED MODULES 1 AND 2 AGAINST MESSAGE 70 LINE BY LINE, AND FOUND
SEVEN REQUESTS THAT WERE NEVER BUILT AND APPEAR IN NO REPORT.** Not one gate was red about any of
them. `check:known-domain-fields` reported «6 declared, 0 blocked» — truthfully — against a walk
that named about forty-five fields. `check:section-5-worklist` reported **76 of 76** — truthfully
— against a product with **117 `page.tsx` files**.

⟶ So the failure this message exists for is not a false green. It is a gate that is green about a
  LIST that is shorter than the MESSAGE the list came from. Every check in `message-73-checklist.py`
  would pass over a table whose rows had been quietly summarised into something easier.

## THE NEW HALF: PART A's ROWS ARE CHECKED AGAINST THE OWNER'S OWN SENTENCES

Message 74 states the rule in words -- *«the rows below are message 70's own sentences, copied
verbatim. You may add rows. You may not shorten, merge or reword one.»* -- and a rule stated in
words is the thing that just failed. So the six sentences are PINNED here, and each row's item cell
must CONTAIN its sentence.

⚠️ **CONTAINMENT RATHER THAN EQUALITY, DELIBERATELY.** A row carries a prefix (`A1`) and may carry
a note after the sentence; what must not happen is a word of hers going missing. Equality would
refuse the prefix and force the pin to carry this gate's own formatting, which is how a pin starts
being edited to suit the table instead of the other way round.

⛔ **AND IT CANNOT BE SATISFIED BY A SUMMARY.** That is the whole point: «a wizard she can navigate
freely» is a fair summary of row 1 and would not contain «each step saved as she goes», which is
the half that was never built.

## WHAT IT STILL CANNOT DO

It cannot look at the picture, and it cannot tell whether rows 7 and 9c were really generated from
their populations rather than hand-listed again. Those two are held by their own gates
(`check:known-domain-fields` reading the census, `check:section-5-worklist` reading the
filesystem). This gate holds the table.

    python scripts/measurements/message-74-checklist.py              # report
    python scripts/measurements/message-74-checklist.py --check      # gate, for CI
    python scripts/measurements/message-74-checklist.py --self-test  # prove it can fail
"""

from __future__ import annotations

import hashlib
import io
import pathlib
import re
import struct
import sys

CHECKLIST = pathlib.Path("docs/message-74-checklist.md")
SHOTS = pathlib.Path("docs/message-74-shots")

# Twenty-five rows: Part A's six (1-6), Part B's census and its eleven lists (7, 7a-7k), Part C's
# two measurements (8, 9), Part C2's one half-built item (9b), Part C3's three lists (9c, 9d, 9e)
# and Part D's proof (10).
#
# ⚠️ DECISION 201 RULING 2 LETS THIS GROW. A blocking gap that had to be built gets a row of its
# own, and then this number moves WITH it, in the commit that adds the row. It is pinned so the
# move is deliberate; it is not pinned to stop the table growing.
# ⚠️ 25 → 26 IN MESSAGE 74 ROW 7l, which the brief's own «You may add rows» authorises — and
#    which is the only direction this pin may move. A row REMOVED is the defect `check:message-71`
#    was built to catch («sixteen rows of `done` FAILS, because a row quietly removed is the same
#    defect as a row quietly left open»), so the number rises with a reason beside it and never
#    falls. Row 7l closes the three fields row 7's census still owed that no lettered row covered.
EXPECTED_ITEMS = 26

STATES = ("open", "in progress", "done")

# ---------------------------------------------------------------------------------------------
# PART A, VERBATIM. THE PIN THIS GATE EXISTS FOR.
#
# 🔴 These are message 70's own sentences, quoted by message 74 in its Part A. They are pinned
# because the recorded failure is a row being summarised into something easier to close -- and a
# summary passes every other check in this file.
#
# ⛔ NOT TRANSLATED, NOT ROMANISED, NOT RE-PUNCTUATED. The Arabic fragments are hers and the
# guillemets are the ones the message uses. A pin that had been tidied is no longer a pin.
VERBATIM: dict[str, str] = {
    "1": "Customer onboarding (individual or company): a wizard with free navigation — "
         "«sss» / «ttt» and a step list she can click in any order, each step "
         "saved as she goes; the last button is the only one that creates the customer and "
         "starts KYC.",
    "2": "consents and DSRs live as tabs in the customer file, with the office-wide queue under "
         "«hhh».",
    "3": "national-ID reveal becomes an action inside the customer and employee files, not a "
         "sidebar item.",
    "4": "measure whether the office–insurer relationship can be created from the UI. If it "
         "is built and hidden, surface it as «iii» on the company directory. Measure "
         "whether per-line insurer forms (`FormTemplate`/`FormField`) exist; if they do, show "
         "them on the insurer's record; if not, say so in the report (module 5).",
    "5": "company (directory card opens a detail panel: e-mails and website as links, every "
         "value labelled)",
    "6": "build the office mailbox connection screen completely; it activates when there is a "
         "public address. Say in the report exactly what is waiting on hosting.",
}

# The Arabic spans inside those sentences, which are what the pin above stands in for. They are
# held separately so the pin itself stays pure ASCII and cannot be mangled by a console, an editor
# or a heredoc -- the recorded fault that put a literal backspace byte inside a regex -- while the
# words still have to be PRESENT in the row.
#
# ⚠️ Keyed by the placeholder that marks their slot, so a missing Arabic span fails by name rather
# than making the whole containment check silently weaker.
VERBATIM_ARABIC: dict[str, list[tuple[str, str]]] = {
    "1": [("sss", "السابق"), ("ttt", "التالي")],
    "2": [("hhh", "حماية البيانات")],
    "4": [("iii", "+ إضافة شركة تأمين")],
}

# ---------------------------------------------------------------------------------------------
# ROWS THAT ARE NOT SCREENS, DECLARED BY NUMBER WITH THE REASON.
#
# 🔴 DECISION 199 SAYS a row is done when the screen was OPENED and the picture matches the board,
# and three rows of this message produce no screen at all. A picture of a markdown file proves
# nothing a reader of the file does not already have, and taking one would be a screenshot filed
# as evidence for a claim it cannot support -- the failure this gate exists for, inverted.
#
# ⛔ DECLARED, NOT EXEMPT BY SHAPE. A rule like «rows whose proof mentions a document» would let
# any row opt out by wording. A number and a reason cannot.
#
# ⚠️ AND IT IS CHECKED IN BOTH DIRECTIONS: a declared row that NAMES a screenshot fails too,
# because that means it does have a screen and the declaration is stale.
NOT_A_SCREEN: dict[str, str] = {
    "7": "the CENSUS -- `docs/module-b-field-census.md`, a generated document whose evidence is "
         "`check:known-domain-fields` reading it instead of a hand list; the eleven conversions "
         "it governs are rows 7a-7k and each of those carries its own picture",
    "9": "the «no deadline number in code» measurement and its gate -- a statement about where a "
         "figure LIVES, proven by `check:deadline-numbers-in-code` at budget zero; the durations "
         "screen that shows the figures belongs to row 8",
    "9d": "her walk as a checklist -- `docs/walk-acceptance.md`, generated so the quoted column is "
          "sliced from her own file at run time; its evidence is `check:walk-acceptance` refusing "
          "a sentence with no decision and a `done` row with no proof, which a picture of a "
          "markdown table cannot show",
    "9e": "the recorded register copied into each module's paper and the deferred items measured "
          "against their own blockers -- `docs/modules/*.md` and "
          "`docs/deferred-with-no-reason-left.md`, both generated; their evidence is "
          "`check:module-papers` and `check:deferred-waiting`, in both directions",
    "10": "the closing proof -- `main` green by name, 0 flaky, and the owner's step sheet; every "
          "picture it rests on belongs to the row that earned it",
}

# The ordered viewport. Decision 199 names 1400x900 so the picture shows what a reader's screen
# shows -- a narrower capture hides exactly the defects these messages are about.
ORDERED_WIDTH = 1400
ORDERED_HEIGHT = 900

# `| 7a | the item | done | abc1234 | docs/...png | its proof |`
ROW = re.compile(r"^\|\s*([0-9]+[a-z]?)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)\|\s*$")

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"


def say(line=""):
    """`print`, on a console that cannot encode what this gate has to report.

    ⚠️ THE RECORDED cp1252 FAULT. This console is cp1252 and the item names quote the owner's
    Arabic, so a bare `print` dies inside the failure list -- and a gate that crashes while naming
    an open row has reported nothing and reads as broken rather than as a refusal.

    ⛔ NOT FIXED BY RE-ENCODING STDOUT, which moves the problem to whatever reads this next, and
    ⛔ the item names are NOT romanised to suit it.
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


def _plain(cell):
    """The item cell with markdown emphasis and backticks removed.

    ⚠️ A row is allowed to BOLD a phrase of hers; it is not allowed to change her words. Stripping
    the emphasis markers is what lets the pin be about the words rather than about the formatting,
    and it is the only normalisation done -- spaces, punctuation and the guillemets are compared
    as they stand.
    """
    return cell.replace("**", "").replace("*", "").replace("`", "")


def verbatim_problems(rows):
    """Rows of Part A whose item cell no longer carries the owner's sentence.

    🔴 THE CHECK THIS GATE EXISTS FOR. Seven of message 70's requests were never built and appear
    in no report, and the mechanism was a list shorter than the message. A row summarised into
    something easier to close passes every other check in this file.
    """
    out = []
    by_number = {r["number"]: r for r in rows}
    for number, pinned in sorted(VERBATIM.items(), key=lambda kv: int(kv[0])):
        row = by_number.get(number)
        if row is None:
            out.append(
                "#%s is in Part A's pinned list and is not in the table at all -- a row of hers "
                "cannot be dropped" % number
            )
            continue

        cell = _plain(row["item"])

        # The Arabic spans first, each by name, so a missing one fails as itself.
        missing_arabic = []
        for placeholder, arabic in VERBATIM_ARABIC.get(number, []):
            if arabic not in cell:
                missing_arabic.append((placeholder, arabic))
        for placeholder, arabic in missing_arabic:
            out.append(
                "#%s %s -- the Arabic span %r is missing from the row; it is the owner's own "
                "word and may not be translated, romanised or dropped"
                % (number, row["item"][:48], arabic)
            )

        # Then the English spine, with the Arabic slots filled back in from what the row carries,
        # so one missing span does not report the whole sentence as rewritten.
        spine = pinned
        for placeholder, arabic in VERBATIM_ARABIC.get(number, []):
            spine = spine.replace(placeholder, arabic)
        # ⚠️ NORMALISED ON BOTH SIDES, which the first version got wrong and the first real run
        # caught: `_plain` strips backticks from the ROW, so a pin carrying `FormTemplate` in
        # backticks could never be found inside it. An asymmetric normalisation is a matcher that
        # reports a correct row as rewritten -- the one answer this check must never give, because
        # it is the answer that gets a pin edited to suit the gate.
        spine = _plain(spine)
        if missing_arabic:
            continue
        if spine not in cell:
            out.append(
                "#%s -- the row no longer carries message 70's sentence verbatim. A row may be "
                "ADDED; it may not be shortened, merged or reworded. Expected to find:\n"
                "        %s" % (number, spine)
            )
    return out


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

    Kept from `check:message-73`, where it earned its keep: two rows naming one file is how a
    screen that was never opened gets a picture. ⚠️ Compared by CONTENT, not by path -- a copied
    file under a second name passes a path check and is the same photograph.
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
                "cannot be proven by one capture" % (row["number"], row["item"][:48], seen[digest])
            )
        else:
            seen[digest] = row["number"]
    return out


def failures(rows, check_shots=True, check_verbatim=True):
    """Every reason this table is not finished, each as one printable line."""
    out = []

    if len(rows) != EXPECTED_ITEMS:
        out.append(
            "the table has %d item rows against the plan's %d -- a row was added or deleted, and "
            "the state column cannot report that. Decision 201 ruling 2 allows a row to be ADDED "
            "for a blocking gap that had to be built; move EXPECTED_ITEMS in the same commit."
            % (len(rows), EXPECTED_ITEMS)
        )

    if check_verbatim:
        out.extend(verbatim_problems(rows))

    seen = set()
    for row in rows:
        n, item, state = row["number"], row["item"], row["state"]
        if n in seen:
            out.append("#%s appears twice" % n)
        seen.add(n)

        if state not in STATES:
            out.append(
                "#%s %s -- state is %r, which is not one of %s"
                % (n, item[:48], state, ", ".join(repr(s) for s in STATES))
            )
            continue

        if state != "done":
            out.append("#%s %s -- %s" % (n, item[:72], state))
            continue

        # A `done` row has to be checkable by somebody who did not do the work.
        if not row["commit"]:
            out.append("#%s %s -- says done and names no commit" % (n, item[:48]))
        if not row["proof"]:
            out.append("#%s %s -- says done and names no proof" % (n, item[:48]))
        if check_shots:
            if n in NOT_A_SCREEN:
                # Declared as producing no screen. The check INVERTS: naming one means the
                # declaration is stale, which is the direction a declaration list rots in.
                if row["shot"]:
                    out.append(
                        "#%s %s -- is declared as not a screen (%s) and yet names a screenshot. "
                        "Either it has a screen, in which case remove the declaration, or the "
                        "picture belongs to another row." % (n, item[:48], NOT_A_SCREEN[n])
                    )
            else:
                problem = shot_problem(row["shot"])
                if problem:
                    out.append("#%s %s -- %s" % (n, item[:48], problem))

    if check_shots:
        out.extend(duplicate_shots(rows))

    return out


def run_self_test():
    def table(
        bad_row=None,
        state="done",
        commit="abc1234",
        shot="docs/message-74-shots/x.png",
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
                    "| %d | item %d | done | abc1234 | docs/message-74-shots/i%d.png | its test |"
                    % (i, i, i)
                )
        return "\n".join(lines)

    # The TABLE cases run with the shot and verbatim checks off -- a self-test that needed
    # twenty-five PNGs on disk to prove the state column works would be untestable in a clean
    # checkout, and the verbatim pin has its own cases below.
    cases = [
        ("every row done, with a commit, a shot and a proof", table(), False),
        ("one row still open", table(9, "open", "", "", ""), True),
        ("one row in progress", table(4, "in progress", "", "", ""), True),
        ("a done row naming no commit", table(2, commit=""), True),
        ("a done row naming no proof", table(7, proof=""), True),
        ("a fourth state word, which must not read as closed", table(5, "n/a"), True),
        ("a row deleted -- twenty-four rows of done", table(rows=EXPECTED_ITEMS - 1), True),
        ("a row added without moving the pin", table(rows=EXPECTED_ITEMS + 1), True),
    ]

    failed = 0
    for name, body, must_fail in cases:
        did_fail = bool(failures(parse(body), check_shots=False, check_verbatim=False))
        ok = did_fail == must_fail
        if not ok:
            failed += 1
        say("  %s %s" % ("ok  " if ok else "FAIL", name))

    # ------------------------------------------------------------------ the verbatim pin
    #
    # 🔴 THE HALF THIS GATE EXISTS FOR, driven against the REAL pins rather than against a mock of
    # them -- a self-test that re-stated the rule would go green about an implementation that no
    # longer shipped, which is this repository's own recorded self-test failure.
    def row_for(number, text):
        return "| %s | %s | done | abc1234 | docs/message-74-shots/v.png | its test |" % (
            number,
            text,
        )

    def full_sentence(number):
        spine = VERBATIM[number]
        for placeholder, arabic in VERBATIM_ARABIC.get(number, []):
            spine = spine.replace(placeholder, arabic)
        return spine

    verbatim_cases = [
        ("row 1 carrying her sentence exactly", row_for("1", full_sentence("1")), False),
        (
            "row 1 with a prefix and a note around it",
            row_for("1", "A1 «%s» -- built in two commits" % full_sentence("1")),
            False,
        ),
        (
            "row 1 with the sentence emphasised",
            row_for("1", "A1 %s" % full_sentence("1").replace("free navigation", "**free navigation**")),
            False,
        ),
        (
            "row 1 SUMMARISED -- the failure this gate exists for",
            row_for("1", "A1 a customer onboarding wizard she can navigate freely"),
            True,
        ),
        (
            "row 1 with the saved-as-she-goes clause dropped",
            row_for("1", "A1 %s" % full_sentence("1").replace(", each step saved as she goes", "")),
            True,
        ),
        (
            "row 2 with the Arabic queue name translated out",
            row_for(
                "2",
                "A2 %s"
                % full_sentence("2").replace(
                    "حماية البيانات",
                    "Data Protection",
                ),
            ),
            True,
        ),
        (
            "row 4 with the button label romanised",
            row_for(
                "4",
                "A4 %s"
                % full_sentence("4").replace(
                    "+ إضافة شركة تأمين",
                    "+ Add insurer",
                ),
            ),
            True,
        ),
        ("row 3 missing from the table altogether", row_for("1", full_sentence("1")), True),
    ]

    for name, body, must_fail in verbatim_cases:
        # Only the pinned rows present in `body` are judged; a case about row 1 must not fail
        # merely because rows 2-6 are absent, except for the case that is ABOUT absence.
        parsed = parse(body)
        present = {r["number"] for r in parsed}
        problems = verbatim_problems(parsed)
        if name.endswith("missing from the table altogether"):
            relevant = [p for p in problems if p.startswith("#3")]
        else:
            relevant = [p for p in problems if any(p.startswith("#%s " % n) or p.startswith("#%s -" % n) for n in present)]
        did_fail = bool(relevant)
        ok = did_fail == must_fail
        if not ok:
            failed += 1
        say("  %s %s" % ("ok  " if ok else "FAIL", name))

    # ------------------------------------------------------------------ the pictures
    import tempfile

    def png(width, height, tail=b""):
        """A minimal valid PNG header carrying these dimensions, plus optional distinguishing
        bytes -- two pictures of two screens are not the same bytes."""
        return (
            PNG_MAGIC + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", width, height) + tail
        )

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

            dup_cases = [
                (
                    "two rows naming two different pictures",
                    [("1", str(good)), ("2", str(other))],
                    False,
                ),
                ("two rows naming one file", [("1", str(good)), ("2", str(good))], True),
                (
                    "two rows naming two files with identical bytes",
                    [("1", str(good)), ("2", str(twin))],
                    True,
                ),
            ]
            for name, pairs, must_fail in dup_cases:
                built = [
                    {
                        "number": n,
                        "item": "item %s" % n,
                        "state": "done",
                        "commit": "abc1234",
                        "shot": s,
                        "proof": "its test",
                    }
                    for n, s in pairs
                ]
                did_fail = bool(duplicate_shots(built))
                ok = did_fail == must_fail
                if not ok:
                    failed += 1
                say("  %s %s" % ("ok  " if ok else "FAIL", name))
        finally:
            SHOTS = kept

    total = len(cases) + len(verbatim_cases) + len(shot_cases) + len(dup_cases)
    say()
    say("  %d/%d" % (total - failed, total))
    return 1 if failed else 0


def main():
    argv = sys.argv[1:]

    if "--self-test" in argv:
        say("check:message-74 self-test")
        say()
        raise SystemExit(run_self_test())

    if not CHECKLIST.is_file():
        say("%s does not exist" % CHECKLIST.as_posix())
        raise SystemExit(1)

    rows = parse(io.open(CHECKLIST, encoding="utf-8").read())
    problems = failures(rows)

    by_state = {s: 0 for s in STATES}
    for row in rows:
        if row["state"] in by_state:
            by_state[row["state"]] += 1

    say("message 74 checklist")
    say()
    say("  rows                      %d" % len(rows))
    for state in STATES:
        say("  %-24s  %d" % (state, by_state[state]))
    say("  distinct screenshots      %d" % len(
        {
            hashlib.sha256(shot_path(r["shot"]).read_bytes()).hexdigest()
            for r in rows
            if r["state"] == "done" and r["shot"] and not shot_problem(r["shot"])
        }
    ))
    say()

    if "--check" in argv:
        if problems:
            say("REFUSED -- %d finding(s):" % len(problems))
            for problem in problems:
                say("  - %s" % problem)
            raise SystemExit(1)
        say("OK -- every row is done, with a commit, a distinct picture and a proof.")
        raise SystemExit(0)

    if problems:
        for problem in problems:
            say("  - %s" % problem)


if __name__ == "__main__":
    main()
