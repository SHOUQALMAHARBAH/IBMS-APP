# -*- coding: utf-8 -*-
"""`docs/message-77-checklist.md` has two states, and «done» is not one of them.

## 🔴 WHY THIS GATE IS NOT `check:message-75` WITH A NEW NUMBER

Message 75's gate refused `in progress` and demanded a capture per row. It held all of that, and
message 75 still reported **«65 of 65 · walk 111 done»** over a claims officer who cannot notify a
claim, an insurer form whose save drops the page, and a home button linking to the page it is on.

Every one of those rows had a capture. **The captures were drawn on `page.route` fixtures**, so
each proved that a board renders and none of them opened a browser onto a running api.

⟶ **Decision 206.** A row is no longer closed by this repository at all. Its two ends are:

  * `open` — not finished; and
  * `ready for the walk` — built, with an **act e2e against the real api** and the clicks to
    reproduce it.

⛔ `done` is refused BY NAME, together with every neighbour that reads as closed. The word belongs
to the coordinator, after the act has been done in the owner's browser — which is an event outside
this repository and therefore outside this table.

## WHAT IT HOLDS

1. Every row's state is one of the two ends. `done`, `complete`, `finished`, `built`, `fixed`,
   `✅` and friends fail by name, each with its own sentence.
2. **The row population is PINNED.** A row cannot be deleted to make the table green — the defect
   `check:message-74` was built for, which a live-read population re-introduces.
3. Every `ready for the walk` row names **a commit**, **an act e2e that exists on disk under
   `apps/web/e2e/live/`**, and **clicks** naming the role. A commit with no act e2e is refused:
   that is «I changed the code» filed as «a person can do this».
4. ⚠️ **Checked in BOTH directions** — an `open` row that names an act e2e is refused too, because
   the spec exists and the row is lying about itself in the cheaper direction.
5. **Every finding id the table cites is RESOLVED in the walk paper**, not merely named. `K2`,
   `A8`, `M16` … are read out of `docs/walk-all-roles-2026-12-22.md` and an id that is not in it
   fails. (Message 76's own lesson: six of the engineer's paths were written from memory.)
6. The two walk papers exist and are the ones she sent.

    python scripts/measurements/message-77-checklist.py              # report
    python scripts/measurements/message-77-checklist.py --check      # gate, for CI
    python scripts/measurements/message-77-checklist.py --self-test  # prove it can fail
"""

from __future__ import annotations

import json
import pathlib
import re
import tempfile
import sys

CHECKLIST = pathlib.Path("docs/message-77-checklist.md")
WALK = pathlib.Path("docs/walk-all-roles-2026-12-22.md")
REPORT = pathlib.Path("docs/report-before-module-3-2026-12-22.md")
QUESTIONS = pathlib.Path("docs/questions-for-owner-after-77.md")
LIVE_DIR = pathlib.Path("apps/web/e2e/live")
# ⚠️ THE TWO PAPERS THIS MESSAGE HANDS OVER, both of which STATE THE COUNT in prose.
MY_REPORT = pathlib.Path("docs/message-77-report.md")
OWNER_STEPS = pathlib.Path("docs/owner-steps-after-77.md")

OPEN = "open"
PACKAGE = pathlib.Path("package.json")
READY = "ready for the walk"
STATES = (OPEN, READY)

# ⛔ THE WORDS THAT READ AS CLOSED, EACH REFUSED WITH ITS OWN SENTENCE.
#
# ⚠️ Named rather than left to fall through the closed-set check as «unknown state». A reader who
# meets «unknown state: done» learns that they mistyped. A reader who meets the sentence below
# learns what decision 206 actually changed, which is the only thing that stops the word coming
# back next message.
NOT_AN_END: dict[str, str] = {
    "done": "«done» is not this repository's word any more. Decision 206: a row becomes done when "
            "the coordinator has done the act in the owner's browser. Here it is «ready for the "
            "walk», with an act e2e and the clicks.",
    "complete": "«complete» is «done» in a longer word.",
    "completed": "«completed» is «done» in a longer word.",
    "finished": "«finished» is «done» in a longer word.",
    "built": "«built» describes the code, and message 75 closed sixty-five rows that were built "
             "and did not work. The state is about whether a PERSON can do the act.",
    "fixed": "«fixed» is «built» wearing a repair.",
    "✅": "a tick is a claim with no evidence attached to it.",
    "shipped": "«shipped» is «done» in a longer word.",
    "ready": "«ready» is not «ready for the walk» — say which, because the second one carries an "
             "act e2e and the first carries nothing.",
    "in progress": "«in progress» is `open`. There is no third state.",
    "owner": "«owner» was message 75's second end and decision 206 does not carry it: a question "
             "goes to docs/questions-for-owner-after-77.md and the row stays `open`.",
    "blocked": "«blocked» names a difficulty, not a state.",
    "n/a": "«n/a» is a row being excused by a word.",
}

# 🔴 THE ROW POPULATION, PINNED. Measured from message 77's own four parts when it opened.
#
# ⛔ PINNED RATHER THAN READ FROM THE FILE. Read live, a row deleted is a row that never existed
# and the table is green by subtraction — which is the exact defect `check:message-74` was built
# for, and the one a numbering scheme invites because the numbers stay contiguous after a delete.
PINNED_ROWS: tuple[str, ...] = (
    "0a", "0b", "0c", "0d",
    "1", "2", "3", "4", "5", "6", "7",
    "8", "9", "10", "11", "12", "13", "14", "15", "16", "17",
    "18", "19",
    "20", "21", "22", "23", "24", "25", "26", "27", "28", "29",
    "30", "31", "32", "33", "34", "35", "36", "37", "38", "39", "40", "41",
    "42", "43",
    "44", "45",
)

# The walk's finding ids, by the letter that opens them. Read out of the item column and resolved
# against the walk paper.
#
# ⚠️ THE LETTERS ARE DECLARED rather than «any capital letter + digits», because the item column
# also carries «PR #116», «art. 15/ي/٢», «ن١» and «decision 206» — a loose matcher would resolve
# those against the walk paper and fail on words that are not finding ids at all.
FINDING = re.compile(r"\b((?:A|C|F|K|L|M|O|P|Q|S)[0-9]{1,2})\b")

# Rows 0a-0d are this message's own machinery and cite no walk finding; row 42-45 are Part 3 and
# Part 4. ⛔ Declared by number with the reason rather than exempted by shape, so a row cannot opt
# out of the resolve check by how its item is worded.
NO_FINDING_ID: dict[str, str] = {
    "0a": "copies the two papers — it is what the finding ids are read FROM",
    "0b": "this gate",
    "0c": "the live harness — decision 206 clause 3, which names no walk row",
    "0d": "her question file",
    "42": "Part 3's reference dashboard — the brief's own section, not a walk id",
    "43": "Part 3's seeding — as 42",
    "44": "Part 4's proof",
    "45": "Part 4's step sheet",
    # ⚠️ THE OWNER'S OWN TWO, which are not in the walk paper's finding list at all: she made them
    # in her message, and the coordinator recorded them in the REPORT's row 3 and row 4 rather
    # than as a lettered finding. Row 18 does cite O17 and S6, which are the walk's sightings of
    # the same thing; row 19 has no sighting because the rail is measured, not seen.
    "19": "the owner's own measurement — 248 -> 216 px, recorded in the report's row 3, not as a "
          "lettered walk finding",
}

ROW = re.compile(r"^\|\s*([0-9]+[a-z]?)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|(.*)\|\s*$")


def say(line: str = "") -> None:
    """`print`, on a console that cannot encode what this gate has to report.

    ⚠️ THE RECORDED cp1252 FAULT. The item names quote her Arabic, so a bare `print` dies part-way
    through the failure list — and a gate that crashes while naming an open row has reported
    nothing and reads as broken rather than as a refusal. ⛔ Not fixed by re-encoding stdout, which
    hides it from whatever reads this next, and ⛔ her words are not romanised.
    """
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def parse(text: str) -> list[dict]:
    rows: list[dict] = []
    for line in text.splitlines():
        m = ROW.match(line)
        if not m:
            continue
        number = m.group(1).strip()
        if number == "#":
            continue
        rows.append(
            {
                "number": number,
                "item": m.group(2).strip(),
                "state": m.group(3).strip(),
                "commit": m.group(4).strip(),
                "e2e": m.group(5).strip(),
                "clicks": m.group(6).strip(),
            }
        )
    return rows


def spec_path(cell: str):
    """The path an act-e2e cell names — markdown link, backticked, or bare."""
    if not cell:
        return None
    link = re.search(r"\(([^)]+)\)", cell)
    raw = (link.group(1) if link else cell).strip().strip("`").strip()
    return pathlib.Path(raw) if raw else None


# ───────────────────────────────── the checks ─────────────────────────────────


def findings_in(text: str) -> set[str]:
    """Every finding id the walk paper actually defines, read from its own bullet openings."""
    out: set[str] = set()
    for line in text.splitlines():
        # `- 🔴 O4 — …` / `- ⛔ **A8 — …` / `- ✅/🔴 M8 — …`
        m = re.match(r"^\s*-\s*[^A-Za-z]*\*{0,2}((?:A|C|F|K|L|M|O|P|Q|S)[0-9]{1,2})\b", line)
        if m:
            out.add(m.group(1))
    return out


def table_findings(rows: list[dict]) -> list[str]:
    """Every finding id this table cites must EXIST in the walk paper.

    ⛔ RESOLVED, NEVER NAMED — message 76's own lesson, where six paths written from memory were
    refused by the generator. A row citing «A33» would otherwise read as evidence for a finding
    nobody made.
    """
    out: list[str] = []
    if not WALK.exists():
        return ["%s does not exist — no finding id in this table can be resolved" % WALK.as_posix()]
    defined = findings_in(WALK.read_text(encoding="utf-8"))
    if len(defined) < 50:
        out.append(
            "%s defines only %d finding ids. The walk paper carries about ninety; this one looks "
            "truncated, and a resolve against it would pass rows it should refuse."
            % (WALK.as_posix(), len(defined))
        )
    for row in rows:
        cited = set(FINDING.findall(row["item"]))
        reason = NO_FINDING_ID.get(row["number"])
        if not cited and reason is None:
            out.append(
                "row %s cites no walk finding id and is not declared in NO_FINDING_ID. Every row "
                "of parts 1 and 2 answers something she saw; a row that names nothing cannot be "
                "checked against her paper." % row["number"]
            )
        if cited and reason is not None:
            out.append(
                "row %s is declared as citing no finding («%s») and cites %s. The declaration is "
                "stale." % (row["number"], reason, ", ".join(sorted(cited)))
            )
        for fid in sorted(cited - defined):
            out.append(
                "row %s cites %s, which %s does not define. A finding id written from memory is "
                "evidence for something nobody found." % (row["number"], fid, WALK.as_posix())
            )
    return out


def state_findings(rows: list[dict]) -> list[str]:
    out: list[str] = []
    for row in rows:
        state = row["state"].strip()
        low = state.lower().strip("*` ")
        if low in NOT_AN_END:
            out.append("row %s is «%s». %s" % (row["number"], state, NOT_AN_END[low]))
            continue
        if state not in STATES:
            out.append(
                "row %s has state %r, which is neither «%s» nor «%s»."
                % (row["number"], state, OPEN, READY)
            )
    return out


def scaffolding_findings(rows: list[dict]) -> list[str]:
    """🔴 A ROW `0a`–`0d` IS PROVED BY A GATE, AND AN ACT e2e THERE IS A FALSE PROOF.

    ⚠️ Found by reading this table's own cells rather than by a gate: all four scaffolding rows
    named `apps/web/e2e/live/claim-notify.live.spec.ts` in their proof column — and a claim
    notification proves nothing about «the two walk papers are copied verbatim», «this checklist
    and its gate exist», or «the questions paper is open». The act requirement below is right for a
    PRODUCT row and produced a filler for these four, which is the shape decision 206 exists to
    refuse, one column later.

    ⛔ SO THE RULE BELONGS TO ITS LAYER. `counted()` already separates these rows from the owner's
    45 requests; the proof does too. A scaffolding row names a GATE — a key of `package.json`,
    resolved rather than spelled — and ⛔ may NOT name a live act, in both directions, so the
    filler cannot come back and a product row cannot be filed as scaffolding.
    """
    gates = set(json.loads(PACKAGE.read_text(encoding="utf-8")).get("scripts", {}))
    out: list[str] = []
    for row in rows:
        if row["number"].strip("*").isdigit():
            continue
        if row["state"].strip() != READY:
            continue
        cell = row["e2e"].strip().strip("`").strip()
        if not cell:
            out.append(
                "row %s is «%s» and names no proof. A scaffolding row names the gate that holds "
                "it." % (row["number"], READY)
            )
        elif LIVE_DIR.as_posix() in cell.replace("\\", "/"):
            out.append(
                "row %s names the act e2e %r. ⛔ A live act cannot prove a paper was copied or a "
                "gate exists — it proves a person can do something on a screen. Name the gate."
                % (row["number"], cell)
            )
        elif cell not in gates:
            out.append(
                "row %s names %r, which is not a key of package.json. A gate named and not "
                "resolved is this repository's own recorded defect."
                % (row["number"], cell)
            )
    return out


def evidence_findings(rows: list[dict]) -> list[str]:
    """A `ready for the walk` row carries a commit, a real act e2e and clicks — and an `open` row
    carries none of them.

    ⚠️ BOTH DIRECTIONS. The forward half stops a row claiming more than it has. The reverse half
    stops the cheaper lie: a row left `open` while its spec sits on disk, so the table under-reports
    and nobody reads the spec that was written.
    """
    out: list[str] = []
    for row in rows:
        # ⚠️ `0a`–`0d` are scaffolding and are held by `scaffolding_findings` instead: their proof
        #   is a gate, and demanding an act of them is what produced four filler cells.
        if not row["number"].strip("*").isdigit():
            continue
        ready = row["state"].strip() == READY
        if ready:
            if not row["commit"]:
                out.append("row %s is «%s» and names no commit." % (row["number"], READY))
            if not row["clicks"]:
                out.append(
                    "row %s is «%s» and names no clicks. Decision 206 clause 2: the report is a "
                    "list of rows each with the exact clicks to reproduce it."
                    % (row["number"], READY)
                )
            path = spec_path(row["e2e"])
            if path is None:
                out.append(
                    "row %s is «%s» and names no act e2e. A commit with no act e2e is «I changed "
                    "the code» filed as «a person can do this»." % (row["number"], READY)
                )
            elif not path.exists():
                out.append(
                    "row %s names act e2e %r and there is no such file."
                    % (row["number"], path.as_posix())
                )
            elif LIVE_DIR.as_posix() not in path.as_posix():
                out.append(
                    "row %s names act e2e %r, which is not under %s. A spec outside that "
                    "directory is a fixture spec, and decision 206 clause 3 forbids one standing "
                    "in for a live act." % (row["number"], path.as_posix(), LIVE_DIR.as_posix())
                )
        else:
            if row["e2e"]:
                out.append(
                    "row %s is «%s» and names act e2e %r. If the spec exists the row is not open; "
                    "if it does not, the cell is a claim." % (row["number"], OPEN, row["e2e"])
                )
    return out


def population_findings(rows: list[dict]) -> list[str]:
    out: list[str] = []
    seen = [r["number"] for r in rows]
    for number in PINNED_ROWS:
        if number not in seen:
            out.append(
                "row %s is missing from the table. The population is pinned: a row deleted is a "
                "row that never existed, and the table goes green by subtraction." % number
            )
    for number in seen:
        if number not in PINNED_ROWS:
            out.append(
                "row %s is in the table and not in PINNED_ROWS. A row may be ADDED — say so here "
                "in the same commit, so the pin keeps meaning something." % number
            )
    duplicates = sorted({n for n in seen if seen.count(n) > 1})
    for number in duplicates:
        out.append("row %s appears more than once." % number)
    return out


def paper_findings() -> list[str]:
    out: list[str] = []
    for path, what in ((WALK, "the walk"), (REPORT, "the report before module 3")):
        if not path.exists():
            out.append(
                "%s does not exist. Decision 206 opens by copying %s into docs/ verbatim; a "
                "checklist that cites it without it being here cites nothing."
                % (path.as_posix(), what)
            )
        elif path.stat().st_size < 4096:
            out.append(
                "%s is %d bytes, which is too short to be the paper she sent."
                % (path.as_posix(), path.stat().st_size)
            )
    if not QUESTIONS.exists():
        out.append(
            "%s does not exist. Decision 206 clause 5: nothing stops to ask, and the questions go "
            "there." % QUESTIONS.as_posix()
        )
    return out


ARABIC_INDIC = str.maketrans("٠١٢٣٤٥٦٧٨٩", "0123456789")


def counted(rows: list[dict]) -> tuple[int, int, int]:
    """(total, ready, open) over the NUMBERED requests.

    ⚠️ Rows `0a`–`0d` are the four routes of ONE finding and are deliberately not counted as
    four requests — the papers say «45 صفّاً» because that is how many the owner asked for.
    """
    numbered = [r for r in rows if r["number"].strip("*").isdigit()]
    ready = sum(1 for r in numbered if r["state"].strip() == READY)
    opened = sum(1 for r in numbered if r["state"].strip() == OPEN)
    return len(numbered), ready, opened


def paper_count_findings(
    rows: list[dict], papers: tuple[pathlib.Path, ...] | None = None
) -> list[str]:
    """🔴 THE TWO HAND-OVER PAPERS MUST STATE THE CHECKLIST'S OWN COUNT.

    Both of them open with a figure — «الحالة بالأرقام» in the report, the §8 sentence in the
    steps — and nothing read either. Measured while writing this check: the report still said
    **8 ready of 46** while the checklist held 35 of 45, because it was written when the branch
    was eight rows old and no gate reads prose.

    ⚠️ «A figure in prose goes stale and no gate sees it» is this repository's own lesson,
    recorded on the design system's adoption numbers, which sat wrong by ~2× for weeks.

    ⛔ THE DIGITS MAY BE ARABIC-INDIC, which is why they are normalised rather than matched as
    ASCII: the report writes «٤٥ صفّاً» and refusing that would push an Arabic paper into
    writing its own numbers in a second script.
    """
    total, ready, opened = counted(rows)
    out: list[str] = []
    for path in papers if papers is not None else (MY_REPORT, OWNER_STEPS):
        if not path.exists():
            out.append("%s does not exist, so its count cannot be checked." % path.as_posix())
            continue
        text = path.read_text(encoding="utf-8").translate(ARABIC_INDIC)
        # ⚠️ PER PARAGRAPH, NEVER PER LINE. These papers wrap at a hundred characters, so the
        #   sentence stating the count is routinely split across two lines — and the first draft
        #   of this check reported the steps paper as stale when it was exactly right.
        hit = [
            para
            for para in re.split(r"\n\s*\n", text)
            if all(
                re.search(r"(?<![0-9])%d(?![0-9])" % n, para) for n in (total, ready, opened)
            )
        ]
        if not hit:
            out.append(
                "%s states no paragraph carrying all three of the checklist's own figures "
                "(%d rows · %d ready · %d open). A paper that hands the work over with a stale "
                "count is the defect decision 206 was written about, one document later."
                % (path.as_posix(), total, ready, opened)
            )
    return out


def findings() -> list[str]:
    if not CHECKLIST.exists():
        return ["%s does not exist." % CHECKLIST.as_posix()]
    rows = parse(CHECKLIST.read_text(encoding="utf-8"))
    if not rows:
        return ["%s holds no table rows this gate can read." % CHECKLIST.as_posix()]
    return (
        paper_count_findings(rows)
        + paper_findings()
        + population_findings(rows)
        + state_findings(rows)
        + evidence_findings(rows)
        + scaffolding_findings(rows)
        + table_findings(rows)
    )


def report() -> None:
    rows = parse(CHECKLIST.read_text(encoding="utf-8")) if CHECKLIST.exists() else []
    ready = [r for r in rows if r["state"].strip() == READY]
    opened = [r for r in rows if r["state"].strip() == OPEN]
    # ⚠️ BOTH POPULATIONS, NAMED. This printed «49 rows · 45 ready» while the two hand-over papers
    #   print «45 · 41» — both correct, and a reader comparing them has no way to know why. The
    #   requests are what the owner asked for; the four `0a`–`0d` rows are this branch's own
    #   scaffolding, which `counted()` has always kept out of her figure.
    r_total, r_ready, r_open = counted(rows)
    say("message 77 — %d requests · %d ready for the walk · %d open"
        % (r_total, r_ready, r_open))
    say("           (+ %d scaffolding rows 0a–0d, each proved by a gate — %d table rows in all)"
        % (len(rows) - r_total, len(rows)))
    if len(ready) + len(opened) != len(rows):
        say("           ⚠️ %d row(s) are in neither state, which the findings below name."
            % (len(rows) - len(ready) - len(opened)))
    say("⛔ «done» is not a state here. The coordinator's walk is what closes a row.")
    found = findings()
    if found:
        say()
        for f in found:
            say("  - %s" % f)
    say()
    say("%d finding(s)" % len(found))


# ───────────────────────────────── self-test ─────────────────────────────────

SELF_TEST_TABLE = """
| # | item | state | commit | act e2e | clicks |
|---|---|---|---|---|---|
| 1 | **K2** — the claims officer | %(state)s | %(commit)s | %(e2e)s | %(clicks)s |
"""


def self_test() -> int:
    """Prove each check can fail, on a table built here rather than on the real one."""
    cases: list[tuple[str, dict, bool]] = [
        (
            "an `open` row with nothing else passes",
            {"state": "open", "commit": "", "e2e": "", "clicks": ""},
            False,
        ),
        (
            "«done» fails by name",
            {"state": "done", "commit": "abc1234", "e2e": "", "clicks": "x"},
            True,
        ),
        (
            "«✅» fails by name",
            {"state": "✅", "commit": "abc1234", "e2e": "", "clicks": "x"},
            True,
        ),
        (
            "«owner» — message 75's second end — fails by name",
            {"state": "owner", "commit": "", "e2e": "", "clicks": ""},
            True,
        ),
        (
            "an unknown state fails",
            {"state": "mostly", "commit": "", "e2e": "", "clicks": ""},
            True,
        ),
        (
            "«ready for the walk» with no commit fails",
            {"state": READY, "commit": "", "e2e": "apps/web/e2e/live/x.spec.ts", "clicks": "x"},
            True,
        ),
        (
            "«ready for the walk» with no act e2e fails",
            {"state": READY, "commit": "abc1234", "e2e": "", "clicks": "x"},
            True,
        ),
        (
            "«ready for the walk» naming a spec that does not exist fails",
            {"state": READY, "commit": "abc1234",
             "e2e": "apps/web/e2e/live/nope.spec.ts", "clicks": "x"},
            True,
        ),
        (
            "«ready for the walk» naming a spec OUTSIDE e2e/live fails",
            {"state": READY, "commit": "abc1234",
             "e2e": "apps/web/e2e/home.spec.ts", "clicks": "x"},
            True,
        ),
        (
            "an `open` row that names an act e2e fails — the reverse direction",
            {"state": "open", "commit": "", "e2e": "apps/web/e2e/live/x.spec.ts", "clicks": ""},
            True,
        ),
    ]
    failures = 0
    for label, fields, should_fail in cases:
        rows = parse(SELF_TEST_TABLE % fields)
        found = state_findings(rows) + evidence_findings(rows)
        if bool(found) != should_fail:
            say("  SELF-TEST FAILED: %s" % label)
            failures += 1
        else:
            say("  ok  %s" % label)

    # 🔴 THE SCAFFOLDING HALF, in both directions, on a `0x` row written here. ⚠️ Three cases,
    #   because the filler this check was written for passed every other rule in the file.
    scaffold_table = """
| # | item | state | commit | act e2e | clicks |
|---|---|---|---|---|---|
| 0a | the papers copied | %(state)s | %(commit)s | %(e2e)s | %(clicks)s |
"""
    for label, fields, should_fail in (
        (
            "a scaffolding row naming a real gate passes",
            {"state": READY, "commit": "abc1234", "e2e": "`check:message-77`", "clicks": "x"},
            False,
        ),
        (
            "a scaffolding row naming a LIVE ACT fails — the filler this check was written for",
            {"state": READY, "commit": "abc1234",
             "e2e": "apps/web/e2e/live/claim-notify.live.spec.ts", "clicks": "x"},
            True,
        ),
        (
            "a scaffolding row naming a gate that is not in package.json fails",
            {"state": READY, "commit": "abc1234", "e2e": "`check:nothing-of-the-kind`",
             "clicks": "x"},
            True,
        ),
        (
            "a scaffolding row with an empty proof fails",
            {"state": READY, "commit": "abc1234", "e2e": "", "clicks": "x"},
            True,
        ),
    ):
        rows = parse(scaffold_table % fields)
        found = scaffolding_findings(rows) + evidence_findings(rows)
        if bool(found) != should_fail:
            say("  SELF-TEST FAILED: %s" % label)
            failures += 1
        else:
            say("  ok  %s" % label)

    # The resolve half, on a walk paper written here.
    paper = "\n".join("- 🔴 %s — something" % f for f in ("K2", "A8", "M16")) + "\n"
    defined = findings_in(paper)
    for label, cited, expected in (
        ("a defined id resolves", "K2", True),
        ("an id nobody found does not", "A33", False),
    ):
        if (cited in defined) != expected:
            say("  SELF-TEST FAILED: %s" % label)
            failures += 1
        else:
            say("  ok  %s" % label)

    # 🔴 THE PAPER-COUNT HALF, in both directions, on papers written here.
    paper_rows = [
        {"number": str(i), "item": "", "state": READY if i <= 3 else OPEN,
         "commit": "", "e2e": "", "clicks": ""}
        for i in range(1, 6)
    ]
    tmp = pathlib.Path(tempfile.mkdtemp(prefix="m77-counts-"))
    agrees = tmp / "agrees.md"
    # ⚠️ ARABIC-INDIC ON PURPOSE: 5 rows · 3 ready · 2 open, written as the papers write them.
    agrees.write_text("الحالة: ٥ صفّاً · ٣ جاهز · ٢ مفتوح\n", encoding="utf-8")
    stale = tmp / "stale.md"
    stale.write_text("الحالة: 46 صفّاً · 8 جاهز · 38 مفتوح\n", encoding="utf-8")
    for label, paper, should_fail in (
        ("a paper stating the checklist's own count passes, in Arabic-Indic digits", agrees, False),
        ("a paper stating a STALE count fails", stale, True),
    ):
        if bool(paper_count_findings(paper_rows, (paper,))) != should_fail:
            say("  SELF-TEST FAILED: %s" % label)
            failures += 1
        else:
            say("  ok  %s" % label)

    # The population half.
    rows = [{"number": n, "item": "", "state": "open", "commit": "", "e2e": "", "clicks": ""}
            for n in PINNED_ROWS[:-1]]
    if not population_findings(rows):
        say("  SELF-TEST FAILED: a deleted row is not reported")
        failures += 1
    else:
        say("  ok  a deleted row is reported")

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
