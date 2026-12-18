# -*- coding: utf-8 -*-
"""`docs/message-75-checklist.md` has no open row, no row «in progress», and every claim it makes
is readable somewhere other than this table.

## 🔴 WHY THIS GATE IS NOT `check:message-74` WITH A NEW NUMBER

Message 74's gate holds the table: no row quietly left behind, no `done` row without a picture,
no two rows proven by one capture, and Part A's sentences unreworded. It held all of that, and
message 74 still closed **row 9d with fifty-seven of its sentences unbuilt** — because row 9d's
deliverable was *a document listing them*, and the document existed. The row was true and the work
was not done.

⟶ **So this gate reads the STATE COUNTS of the things the rows produce, not the existence of the
  files.** `check:message-74` asks «does row 9d name a proof?». This one asks
  «does `walk-acceptance.py` report zero rows in progress?» — and the second question cannot be
  answered by writing a better document.

## ⛔ AND «in progress» IS NOT A STATE HERE

Messages 71–74 allowed `open` / `in progress` / `done`. Module 3 opens on Sunday 20 December and
this is the last message before it, so a row has **two** possible ends:

- **`done`** — with a commit, a capture and a proof, exactly as decision 199 requires; or
- **`owner`** — a product choice only she can make, recorded as one answerable sentence in
  `docs/questions-for-owner-after-75.md`.

⛔ `in progress` is refused **by name**, with its own sentence, rather than falling through the
closed-set check as an unknown word — because it is the word that will be reached for, and a
reader who meets «unknown state» learns less than one who meets «that is not an end».

⚠️ **AND `owner` IS NOT A SECOND WAY TO SAY «NOT DONE».** A row may only take it for a *product
choice*: never a difficulty, never a size, never a lack of time. The gate cannot read intent, so
it holds the part it can — the question must EXIST, in her file, naming this row — and the part it
cannot is said here in words so nobody can claim it was never asked for.

## WHAT IT HOLDS

1. Every row's state is one of the two ends, and `in progress` fails by name.
2. Row 5's population is **pinned**: the forty-two walk rows that `walk-acceptance.py` reported
   «in progress» when this message opened each have a sub-row. ⛔ A list that may shrink is the
   defect message 74 was built for, and this one cannot.
3. `walk-acceptance.py` reports **zero** rows in progress — read by importing it, never by
   reading a count out of the generated document, which is the copy that went stale on PR #114.
4. Every module-closure document reports every line **built**.
5. Every `done` row names a commit, a proof, and a capture that is a real PNG at the ordered size.
6. Every `owner` row's question is in her file.

    python scripts/measurements/message-75-checklist.py              # report
    python scripts/measurements/message-75-checklist.py --check      # gate, for CI
    python scripts/measurements/message-75-checklist.py --self-test  # prove it can fail
"""

from __future__ import annotations

import importlib.util
import io
import pathlib
import re
import struct
import sys

HERE = pathlib.Path(__file__).parent
CHECKLIST = pathlib.Path("docs/message-75-checklist.md")
SHOTS = pathlib.Path("docs/message-75-shots")
QUESTIONS = pathlib.Path("docs/questions-for-owner-after-75.md")

# The closure documents row 7 produces. ⛔ Named here rather than globbed: a glob reports zero
# documents as «all built», which is the exact shape of the failure this gate exists for.
CLOSURES: dict[str, str] = {
    "docs/closure-module-1.md": "module 1",
    "docs/closure-module-2.md": "module 2",
    "docs/closure-module-b.md": "module B",
}

DONE = "done"
OWNER = "owner"
STATES = (DONE, OWNER)

# ⚠️ `in progress` AND ITS NEIGHBOURS, REFUSED BY NAME. Each of these reads as progress and means
# an unfinished row, which is what this message forbids.
NOT_AN_END = {
    "in progress": "«in progress» is not an end. A row is `done` with a proof, or `owner` with a "
                   "question she can answer.",
    "partly": "«partly» is an open row wearing a word that reads as closed.",
    "open": "«open» is where a row starts, not where it ends — this is the last message before "
            "module 3.",
    "reported": "«reported rather than built» is the thing decision 201 forbids.",
    "measured": "«measured, not fixed» is a measurement filed as a deliverable.",
    "documented": "«documented» is message 74 row 9d's own failure: the document existed and "
                  "fifty-seven of its sentences did not.",
    "n/a": "«n/a» is a row being excused by a word.",
    "blocked": "«blocked» names a difficulty. Decision 201: what blocks a row gets built.",
}

# 🔴 ROW 5's POPULATION, PINNED. These are the forty-two walk sentences `walk-acceptance.py`
# reported «in progress» when message 75 opened, measured on 2026-12-17 against `main`. Each one
# needs a sub-row `5-NNN` in the table.
#
# ⛔ PINNED RATHER THAN READ FROM `walk-acceptance.py` AT RUN TIME, and the difference matters:
# read live, the list EMPTIES as the work lands, and a gate whose population shrinks as you close
# rows is a gate that passes when you close none of them by deleting the rows instead. Pinned, the
# forty-two are still forty-two on the last day.
ROW_5_WALK_ROWS: tuple[int, ...] = (
    3, 16, 17, 18, 20, 22, 34, 35, 36, 37, 39, 40, 41, 42, 43, 44, 47, 48, 52, 53,
    58, 62, 63, 84, 85, 86, 87, 88, 95, 99, 103, 105, 124, 127, 130, 134, 138, 153,
    156, 160, 161, 167,
)

# The three walk rows that were `open` — decision 204 rows 1, 2 and 3 answer them.
ROW_5_ALSO_OPEN: tuple[int, ...] = (27, 28, 140)

# ---------------------------------------------------------------------------------------------
# ROWS THAT ARE NOT SCREENS, DECLARED BY NUMBER WITH THE REASON.
#
# 🔴 DECISION 199 SAYS a row is done when the screen was OPENED and the picture matches the board,
# and some rows of this message produce no screen at all. A picture of a markdown file proves
# nothing a reader of the file does not already have, and taking one would be a screenshot filed
# as evidence for a claim it cannot support — the failure this gate exists for, inverted.
#
# ⛔ DECLARED, NOT EXEMPT BY SHAPE. A rule like «rows whose proof mentions a document» would let
# any row opt out by wording. A number and a reason cannot.
#
# ⚠️ AND IT IS CHECKED IN BOTH DIRECTIONS: a declared row that NAMES a capture fails too, because
# that means it does have a screen and the declaration is stale.
NOT_A_SCREEN: dict[str, str] = {
    # ── ROW 5: THE SENTENCES WHOSE PROOF IS NOT A PICTURE ────────────────────────────────────
    #
    # 🔴 SEVEN OF HER SENTENCES ASK FOR ROWS TO LOOK AT («بدها بيانات», «حطلي فيها بيانات»), and
    # the answer to those is a COUNT PER OFFICE on her own database — not a capture. Every
    # picture in `docs/message-75-shots/` is drawn on ROUTED FIXTURES, so a capture of a seeded
    # list would be a photograph of a payload this repository wrote, filed as evidence that her
    # database holds rows. ⛔ That is the shape this gate exists to refuse, one level in.
    #
    # ⟶ Their proof is the measured count, stated per office in the walk's own row, and the data
    #   walk itself is the coordinator's on the owner's database (`docs/owner-steps-after-75.md`).
    "5-043": "a DATA sentence — «حطلي فيها بيانات» — answered by a per-office count on her own "
             "database, which a fixture capture cannot show",
    "5-053": "a DATA sentence — as 5-043",
    "5-084": "a DATA sentence — as 5-043; the remitted column is office A only for one measured "
             "cause (a remittance hangs off an invoice, and office B had no policy to invoice)",
    "5-085": "a DATA sentence plus a REACHABILITY measurement — `GET /client-accounting/ageing` "
             "exists and the screen reads it; what was missing was rows, not a route",
    "5-088": "a DATA sentence — as 5-043",
    "5-124": "a DATA sentence — as 5-043; the BCP/DR chain landed the evening of her walk and the "
             "seeder is wired, which is a call site and a count rather than a screen",
    "5-153": "a DATA sentence whose DESIGN half is row 152's own capture — ⛔ and one capture may "
             "not do duty for two rows, so this one rests on the counts",
    #
    # ⚠️ AND FOUR MORE WHOSE DELIVERABLE IS A MEASUREMENT OF THE REPOSITORY, not a screen.
    "5-130": "a MEASUREMENT — the six panes measure 1.15 · 1.01 · 0.61 · 0.73 · 0.73 · 1.21 "
             "screens against decision 195 ruling 2's bound; a picture shows one pane at a time "
             "and cannot carry the figure the row is about",
    "5-160": "a WIRING measurement — which seeders `seed:demo:topup` calls, and the one remaining "
             "action being hers and written down",
    "5-161": "a GATE — `check:section-5-worklist` reading the FILESYSTEM: 111 routes · 100 on a "
             "board · 11 declared, which is a claim about every screen rather than about one",
    "5-167": "a MEASUREMENT of `globals.css` — a global «تقليل الحركة» block collapsing every "
             "transition to 0.01ms. ⛔ A still picture cannot show motion, and cannot show its "
             "absence either, which is the half that matters here",
    "0a": "a MERGE — PR #114 at 6/6 by name, CLEAN, 0 flaky, and `main`'s own run read by name; "
          "the evidence is the run ids, which a picture of a browser cannot carry",
    "0b": "a GATE — `check:walk-acceptance --check` refusing a stale `docs/walk-acceptance.md`, "
          "proven by rc 1 before `--write` and rc 0 after, plus a three-way plant",
    "0c": "the owner's STEP SHEET — `docs/owner-steps-after-75.md`, whose claims are measurements "
          "(seven migrations, no `INSERT` in any of them, every reference write an `upsert`); a "
          "picture of a markdown file proves none of them",
    "0d": "a GATE — the five `page.tsx` outside the shell named in `check:section-5-worklist`'s "
          "own output, refusing in both directions",
    "6a": "a DEFERRED item — built with proof or its blocker named and re-dated in the register",
    "6b": "a DEFERRED item — as 6a",
    "6c": "a DEFERRED item — as 6a",
    "6d": "a DEFERRED item — as 6a",
    "6e": "a DEFERRED item — a toolchain version, which has no screen",
    "6f": "a DEFERRED item — as 6a",
    "6g": "a DEFERRED item — as 6a",
    "6h": "a DEFERRED item — as 6a",
    "7a": "a generated WORKLIST — `docs/closure-module-1.md`, whose evidence is this gate reading "
          "its state column and refusing any line that is not «built»",
    "7b": "a generated WORKLIST — `docs/closure-module-2.md`, as 7a",
    "7c": "a generated WORKLIST — `docs/closure-module-b.md`, as 7a",
    "7d": "the WALK's own counts — `walk-acceptance.py` reporting in progress = 0, read by "
          "importing it rather than by parsing the document it writes",
    "7e": "a RE-READ of messages 70-74 against `main`, whose evidence is the count read and the "
          "count found unproven; every unproven sentence becomes a row that does carry a capture",
    "7f": "the owner's one PAGE — `docs/before-module-3.md`",
    "8": "the closing PROOF — `main` green by name, 0 flaky, `from-empty.sh` and the api e2e; "
         "every picture it rests on belongs to the row that earned it",
}


# The ordered viewport. Decision 199 names 1400x900 so the picture shows what a reader's screen
# shows — a narrower capture hides exactly the defects these messages are about.
ORDERED_WIDTH = 1400
ORDERED_HEIGHT = 900

PNG_MAGIC = b"\x89PNG\r\n\x1a\n"

# `| 5-003 | the item | done | abc1234 | docs/...png | its proof |`
ROW = re.compile(r"^\|\s*([0-9]+[a-z]?(?:-[0-9]+)?)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)\|\s*$")


def say(line: str = "") -> None:
    """`print`, on a console that cannot encode what this gate has to report.

    ⚠️ THE RECORDED cp1252 FAULT. The item names quote the owner's Arabic, so a bare `print` dies
    part-way through the failure list — and a gate that crashes while naming an open row has
    reported nothing and reads as broken rather than as a refusal. ⛔ Not fixed by re-encoding
    stdout, which hides it from whatever reads this next, and ⛔ her words are not romanised.
    """
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def _load(name: str):
    """Import a sibling measurement by path. ⛔ Never a copy of its logic."""
    path = HERE / name
    spec = importlib.util.spec_from_file_location("_m75_" + name.replace("-", "_")[:-3], path)
    if spec is None or spec.loader is None:
        return None
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def parse(text: str) -> list[dict]:
    rows: list[dict] = []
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


def png_size(path: pathlib.Path):
    """(width, height) read out of the file's own IHDR, or None if it is not a PNG.

    ⚠️ READ FROM THE FILE rather than trusted from the filename or the run that made it. A
    screenshot is evidence, and evidence whose size is asserted by the person submitting it is not
    checked at all. 24 bytes is the whole header.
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


def shot_path(cell: str):
    """The path a screenshot cell names, markdown link or bare, or None."""
    if not cell:
        return None
    link = re.search(r"\(([^)]+)\)", cell)
    raw = (link.group(1) if link else cell).strip().strip("`")
    return pathlib.Path(raw)


def shot_problem(cell: str):
    """Why this screenshot cell is not evidence yet, or None when it is."""
    if not cell:
        return "names no capture — decision 199: no screenshot, not done"
    path = shot_path(cell)
    raw = path.as_posix()
    if SHOTS.as_posix() not in raw:
        return "names %r, which is not under %s" % (raw, SHOTS.as_posix())
    if not path.exists():
        return "names %r and there is no such file" % raw
    size = png_size(path)
    if size is None:
        return "names %r, which is not a PNG by its own magic bytes" % raw
    width, height = size
    if width < ORDERED_WIDTH or height < ORDERED_HEIGHT:
        return "names %r at %dx%d; decision 199 ordered %dx%d or larger" % (
            raw, width, height, ORDERED_WIDTH, ORDERED_HEIGHT,
        )
    return None


# ───────────────────────────────── the checks ─────────────────────────────────


def walk_findings() -> list[str]:
    """🔴 ZERO ROWS «in progress», READ FROM THE SCRIPT AND NEVER FROM THE DOCUMENT.

    Message 75 row 5. ⚠️ And it imports `walk-acceptance.py` rather than parsing
    `docs/walk-acceptance.md`, because that document was STALE by eight rows on PR #114 — it said
    18 open / 58 done while the script said 3 / 66. A gate that read the file would have been
    green about the copy.
    """
    out: list[str] = []
    mod = _load("walk-acceptance.py")
    if mod is None:
        return ["cannot import walk-acceptance.py — row 5 cannot be checked at all"]
    progress = sorted(i for i, (s, _) in mod.ACCEPTANCE.items() if s == mod.PROGRESS)
    still_open = sorted(i for i, (s, _) in mod.ACCEPTANCE.items() if s == mod.OPEN)
    if progress:
        out.append(
            "walk-acceptance reports %d row(s) still «in progress»: %s. «In progress» is not an "
            "end state — each ends as `done` with a proof or as a question in %s."
            % (len(progress), ", ".join(str(i) for i in progress), QUESTIONS.as_posix())
        )
    if still_open:
        out.append(
            "walk-acceptance reports %d row(s) still «open»: %s. Decision 204 answers 27, 28 and "
            "140; an open row at the end of this message is a sentence of hers nobody decided."
            % (len(still_open), ", ".join(str(i) for i in still_open))
        )
    return out


def closure_findings() -> list[str]:
    """Every line of every closure document reads «built».

    ⛔ THE DOCUMENT MUST EXIST. A missing closure document is not «nothing to check»: row 7 is what
    the word «closed» means in this message, and a gate that skipped an absent file would report
    the three closures green on a branch that built none of them.
    """
    out: list[str] = []
    for rel, label in sorted(CLOSURES.items()):
        path = pathlib.Path(rel)
        if not path.exists():
            out.append(
                "%s does not exist. Row 7 says what «closed» means for %s, and a closure with no "
                "document is a claim with no worklist." % (rel, label)
            )
            continue
        text = io.open(path, encoding="utf-8").read()
        unbuilt = _unbuilt_lines(text)
        if unbuilt:
            out.append(
                "%s has %d line(s) not «built»: %s. These documents are WORKLISTS, not reports — "
                "anything not built is built in this message."
                % (rel, len(unbuilt), "; ".join(unbuilt[:6]))
            )
    return out


def _unbuilt_lines(text: str) -> list[str]:
    """The rows of a closure table whose state column is not «built».

    ⚠️ READS THE STATE COLUMN, not a word anywhere in the row — «not built» contains «built», and
    a substring test would report the worst row as the best one.
    """
    out: list[str] = []
    for line in text.splitlines():
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.strip().strip("|").split("|")]
        if len(cells) < 3:
            continue
        number, _item, state = cells[0], cells[1], cells[2]
        if not number or number.startswith("-") or set(number) <= set("-: "):
            continue
        if number.lower() in ("#", "line", "رقم"):
            continue
        if state.replace("*", "").strip().lower() != "built":
            out.append("%s=%r" % (number, state[:28]))
    return out


def table_findings(rows: list[dict]) -> list[str]:
    out: list[str] = []
    seen: dict[str, str] = {}

    for row in rows:
        number, state = row["number"], row["state"].replace("*", "").strip().lower()

        if state in NOT_AN_END:
            out.append("#%s — %s" % (number, NOT_AN_END[state]))
            continue
        if state not in STATES:
            out.append(
                "#%s has state %r, which is not `done` or `owner`. A third word is refused rather "
                "than read as something." % (number, row["state"])
            )
            continue

        if state == DONE:
            if not row["commit"]:
                out.append("#%s says done and names no commit" % number)
            if not row["proof"]:
                out.append("#%s says done and names no proof" % number)

            if number in NOT_A_SCREEN:
                # ⚠️ BOTH DIRECTIONS. A declared row that names a capture means it DOES have a
                #    screen, and the declaration is stale — which is how a list stops describing
                #    the thing it is a list of.
                if row["shot"]:
                    out.append(
                        "#%s is declared as producing no screen and names the capture %r. Either "
                        "the capture belongs to another row or the declaration is stale."
                        % (number, row["shot"])
                    )
                continue

            problem = shot_problem(row["shot"])
            if problem:
                out.append("#%s %s" % (number, problem))
            else:
                key = shot_path(row["shot"]).as_posix()
                if key in seen:
                    out.append(
                        "#%s and #%s rest on the SAME capture %r. One picture cannot be evidence "
                        "for two rows — whichever it really shows, the other is unproven."
                        % (seen[key], number, key)
                    )
                else:
                    seen[key] = number

        if state == OWNER:
            if not row["proof"]:
                out.append(
                    "#%s is a question for the owner and says nothing about what the question is"
                    % number
                )
            if not _question_recorded(number):
                out.append(
                    "#%s is `owner` and no question in %s names it. A row cannot be handed to her "
                    "without a sentence she can answer." % (number, QUESTIONS.as_posix())
                )
    return out


def _question_recorded(number: str) -> bool:
    """Is there a question in her file that names this row?"""
    if not QUESTIONS.exists():
        return False
    text = io.open(QUESTIONS, encoding="utf-8").read()
    return bool(re.search(r"(?<![0-9a-z-])%s(?![0-9a-z-])" % re.escape(number), text))


def population_findings(rows: list[dict]) -> list[str]:
    """🔴 ROW 5's FORTY-TWO SUB-ROWS, AND THE THREE DECISION 204 ANSWERS."""
    out: list[str] = []
    numbers = {r["number"] for r in rows}
    for walk in ROW_5_WALK_ROWS:
        want = "5-%03d" % walk
        if want not in numbers:
            out.append(
                "row %s is missing — walk sentence %d was «in progress» when this message opened "
                "and row 5 gives every one of the forty-two its own sub-row. A list that may "
                "shrink is the defect message 74 was built for." % (want, walk)
            )
    return out


def findings(rows: list[dict], expected_items: int | None = None) -> list[str]:
    out: list[str] = []
    out += table_findings(rows)
    out += population_findings(rows)
    if expected_items is not None and len(rows) != expected_items:
        out.append(
            "the table holds %d rows against a pinned %d. A row REMOVED is the same defect as a "
            "row quietly left open." % (len(rows), expected_items)
        )
    return out


# ───────────────────────────────── self-test ─────────────────────────────────


def _self_test() -> int:
    global QUESTIONS, SHOTS, CLOSURES
    saved_q, saved_s, saved_c = QUESTIONS, SHOTS, CLOSURES

    tmp = pathlib.Path("docs/.m75-self-test")
    tmp.mkdir(parents=True, exist_ok=True)
    QUESTIONS = tmp / "questions.md"
    SHOTS = tmp / "shots"
    SHOTS.mkdir(exist_ok=True)
    io.open(QUESTIONS, "w", encoding="utf-8").write("# q\n\n- row 5-003 — does she want X?\n")

    good = SHOTS / "ok.png"
    good.write_bytes(
        PNG_MAGIC
        + struct.pack(">I", 13)
        + b"IHDR"
        + struct.pack(">II", ORDERED_WIDTH, ORDERED_HEIGHT)
        + b"\x08\x06\x00\x00\x00" + b"\x00" * 4
    )
    small = SHOTS / "small.png"
    small.write_bytes(
        PNG_MAGIC + struct.pack(">I", 13) + b"IHDR" + struct.pack(">II", 800, 600)
        + b"\x08\x06\x00\x00\x00" + b"\x00" * 4
    )

    def row(number, state, commit="abc1234", shot=None, proof="a proof"):
        return {
            "number": number, "item": "an item", "state": state, "commit": commit,
            "shot": (good.as_posix() if shot is None else shot), "proof": proof,
        }

    failures = 0
    cases = [
        ("a done row with commit, capture and proof passes", [row("1", "done")], ""),
        ("«in progress» is refused BY NAME", [row("1", "in progress")], "is not an end"),
        ("«partly» is refused by name", [row("1", "partly")], "wearing a word"),
        ("«documented» is refused by name", [row("1", "documented")], "row 9d's own failure"),
        ("an unknown state is refused", [row("1", "nearly")], "not `done` or `owner`"),
        ("a done row with no commit refuses", [row("1", "done", commit="")], "names no commit"),
        ("a done row with no capture refuses", [row("1", "done", shot="")], "names no capture"),
        ("a capture below the ordered size refuses", [row("1", "done", shot=small.as_posix())], "ordered 1400x900"),
        ("one capture for two rows refuses", [row("1", "done"), row("2", "done")], "SAME capture"),
        ("an `owner` row with a recorded question passes", [row("5-003", "owner")], ""),
        ("an `owner` row with no question refuses", [row("9", "owner")], "no question in"),
        ("a declared not-a-screen row needs no capture", [row("0a", "done", shot="")], ""),
        ("a declared row that NAMES a capture refuses", [row("0a", "done")], "declaration is stale"),
    ]
    for name, rows_, needle in cases:
        got = [g for g in table_findings(rows_)]
        ok = (any(needle in g for g in got) if needle else not got)
        failures += 0 if ok else 1
        say("  %s %s -- %d finding(s)" % ("ok  " if ok else "FAIL", name, len(got)))

    # The pinned population, both directions.
    got = population_findings([{"number": "5-%03d" % w} for w in ROW_5_WALK_ROWS])
    ok = not got
    failures += 0 if ok else 1
    say("  %s all forty-two sub-rows present passes -- %d finding(s)" % ("ok  " if ok else "FAIL", len(got)))

    got = population_findings([{"number": "5-%03d" % w} for w in ROW_5_WALK_ROWS[1:]])
    ok = any("5-003" in g for g in got)
    failures += 0 if ok else 1
    say("  %s one missing sub-row fails BY NAME -- %d finding(s)" % ("ok  " if ok else "FAIL", len(got)))

    # The closure half.
    CLOSURES = {(tmp / "closure.md").as_posix(): "a fake module"}
    got = closure_findings()
    ok = any("does not exist" in g for g in got)
    failures += 0 if ok else 1
    say("  %s a missing closure document refuses -- %d finding(s)" % ("ok  " if ok else "FAIL", len(got)))

    io.open(tmp / "closure.md", "w", encoding="utf-8").write(
        "| # | line | state | proof |\n|---|---|---|---|\n| 1 | a | built | p |\n"
    )
    got = closure_findings()
    ok = not got
    failures += 0 if ok else 1
    say("  %s a closure with every line built passes -- %d finding(s)" % ("ok  " if ok else "FAIL", len(got)))

    io.open(tmp / "closure.md", "w", encoding="utf-8").write(
        "| # | line | state | proof |\n|---|---|---|---|\n| 1 | a | built | p |\n| 2 | b | not built | p |\n"
    )
    got = closure_findings()
    ok = any("not «built»" in g for g in got)
    failures += 0 if ok else 1
    say("  %s «not built» is NOT read as «built» -- %d finding(s)" % ("ok  " if ok else "FAIL", len(got)))

    import shutil
    shutil.rmtree(tmp, ignore_errors=True)
    QUESTIONS, SHOTS, CLOSURES = saved_q, saved_s, saved_c

    total = len(cases) + 5
    say("self-test: %d/%d" % (total - failures, total))
    return 1 if failures else 0


def main() -> int:
    if "--self-test" in sys.argv:
        return _self_test()
    if not CHECKLIST.exists():
        say("%s does not exist." % CHECKLIST)
        return 1
    rows = parse(io.open(CHECKLIST, encoding="utf-8").read())
    done = sum(1 for r in rows if r["state"].replace("*", "").strip().lower() == DONE)
    owner = sum(1 for r in rows if r["state"].replace("*", "").strip().lower() == OWNER)
    say("  rows %d -- done %d -- for the owner %d" % (len(rows), done, owner))

    bad = findings(rows) + walk_findings() + closure_findings()
    if "--check" not in sys.argv:
        for b in bad:
            say("  - " + b)
        return 0
    if bad:
        say("REFUSED -- %d finding(s):" % len(bad))
        for b in bad[:60]:
            say("  - " + b)
        return 1
    say("OK -- every row ends, the walk reports zero in progress, and every closure line is built.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
