# -*- coding: utf-8 -*-
"""A SEEDED SENTENCE A READER SEES IS NOT ENGLISH PROSE. Budget: ZERO.

## 🔴 WHY THIS GATE EXISTS — WALK FINDING M16, 22 DECEMBER 2026

The coordinator opened `/retention-disposal` as the branch manager and read, in the first row of
the schedule, this:

    DRAFT, UNCONFIRMED — no specific figure is cited anywhere in ibms-brain/meta for
    AuditLogEntry… 120 months (10 years) is the longer-side candidate against typical
    CBJ/insurance-broker record-keeping practice, not a figure any article supports…

**An engineer's working note, in English, rendered to a manager as a retention rule.** It was the
value of `legalBasis` in `packages/db/prisma/seed-data/retention-template.ts`, and all nine rows
carried one like it.

⟶ The message's own instruction: *«Remove the note from every seeded/reference text shown to a
  user (gate: no row of any reference table renders a string containing ASCII letters in the
  Arabic UI unless it is a proper name)»*.

## ⚠️ HOW «SHOWN TO A USER» IS DECIDED — BY FIELD, DECLARED

The literal rule as written would refuse `recordCategory: "KYCRecord"`, which is a MACHINE KEY:
`floorForCategory` is keyed on that exact string and an Arabic value there would break the floor
lookup. ⛔ A gate cannot tell a key from a sentence by looking at it, and a rule like «strings
longer than N characters» would be a threshold somebody tunes until the gate is quiet.

⟶ So the PROSE FIELDS are declared, by name, in `PROSE_FIELDS` below. A seed file that gains a
  new user-facing text column adds it there in the same commit — which is a line of review, not a
  guess.

⚠️ AND IT IS CHECKED IN BOTH DIRECTIONS: a declared field that no longer exists in any seed file
fails too, because a stale declaration is a rule nobody is holding.

## ⛔ WHAT COUNTS AS ENGLISH PROSE, AND WHAT DOES NOT

**Three or more consecutive ASCII words.** That is prose; one or two is a proper name, a code, or
a citation fragment («art. 19», «PDPL», «ISO 27001») — and the owner's own carve-out is «unless it
is a proper name». ⚠️ A longer allowance would have passed «no specific figure is cited»; a
shorter one refuses «Commercial Law» inside an otherwise-Arabic sentence, which is a name.

⛔ COMMENTS ARE STRIPPED FIRST. The reasoning removed from those strings now lives in this
repository's comments — in English, with markers, as every other comment here — and a gate that
counted it would refuse the commit that performed the fix. Eleventh instance of this class.

    python scripts/measurements/seeded-english-prose.py              # report
    python scripts/measurements/seeded-english-prose.py --check      # gate, for CI
    python scripts/measurements/seeded-english-prose.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

REPO = pathlib.Path(__file__).resolve().parents[2]
SEED_DATA = REPO / "packages" / "db" / "prisma" / "seed-data"

BUDGET = 0

# 🔴 THE USER-FACING TEXT FIELDS OF THE SEED'S REFERENCE DATA, DECLARED BY NAME.
#
# ⛔ Each with the screen that renders it, so a reader can check the claim rather than take it.
# A field whose value is an identifier — `recordCategory`, `code`, `key` — is deliberately NOT
# here: those ARE English on purpose and a lookup is keyed on them.
PROSE_FIELDS: dict[str, str] = {
    "legalBasis": "/retention-disposal — the schedule table renders it in its own column",
    "descriptionAr": "every reference picker that explains its rows",
    "nameAr": "every reference picker's own rows — 377 of them across the seed",
    "bodyAr": "the sample consent texts and privacy notices (decisions 189 and 195/3)",
}

# ⚠️ MEASURED, 2026-12-22, rather than guessed: `grep` over `seed-data/*.ts` finds exactly four
# Arabic-or-prose text fields — `nameAr` 377, `descriptionAr` 329, `bodyAr` 11, `legalBasis` 10.
# ⛔ The first draft of this gate declared `noteAr` and `operativeTextAr`, which exist NOWHERE,
# and the reverse-direction check refused them by name. That is the check earning its place on
# its first run.

# ⚠️ FIELDS THAT ARE DELIBERATELY ENGLISH, DECLARED so the next reader does not «fix» one.
MACHINE_FIELDS: dict[str, str] = {
    "recordCategory": "a MACHINE KEY — `floorForCategory` is keyed on this exact string, and an "
                      "Arabic value here would stop every floor lookup matching",
    "code": "a stable code, which is what is stored and compared",
    "nameEn": "the English half of a bilingual pair, by construction",
    "labelEn": "as `nameEn`",
}

# Three or more consecutive ASCII words — see the header for why three.
PROSE = re.compile(r"[A-Za-z]{2,}(?:[ ,;:'’-]+[A-Za-z]{2,}){2,}")


def say(message: str) -> None:
    """Print on a console that cannot encode what this gate is about (the findings quote Arabic)."""
    try:
        print(message)
    except UnicodeEncodeError:
        encoding = sys.stdout.encoding or "utf-8"
        print(message.encode(encoding, "replace").decode(encoding, "replace"))


def strip_comments(text: str) -> str:
    """Blank comments, KEEPING every newline so a line number still means something."""
    out = re.sub(r"/\*[\s\S]*?\*/", lambda m: "\n" * m.group(0).count("\n"), text)
    return re.sub(r"//[^\n]*", "", out)


# `legalBasis:` then, possibly on the next line, a double-quoted string.
def assignments(source: str, field: str):
    """(line number, value) for every `field: "..."` in this source."""
    pattern = re.compile(
        re.escape(field) + r":\s*\n?\s*\"((?:[^\"\\]|\\.)*)\"",
    )
    for match in pattern.finditer(source):
        line = source.count("\n", 0, match.start()) + 1
        yield line, match.group(1)


def seed_files() -> list[pathlib.Path]:
    if not SEED_DATA.exists():
        return []
    return [p for p in sorted(SEED_DATA.rglob("*.ts")) if not p.name.endswith(".spec.ts")]


def findings(root: pathlib.Path | None = None) -> list[str]:
    files = seed_files() if root is None else [
        p for p in sorted(root.rglob("*.ts")) if not p.name.endswith(".spec.ts")
    ]
    out: list[str] = []
    if not files:
        return [
            "%s holds no seed file. ⛔ A gate reporting zero over zero files is true and means "
            "nothing." % SEED_DATA.as_posix()
        ]

    found_fields: set[str] = set()
    for path in files:
        source = strip_comments(path.read_text(encoding="utf-8"))
        for field, where in PROSE_FIELDS.items():
            for line, value in assignments(source, field):
                found_fields.add(field)
                run = PROSE.search(value)
                if run:
                    out.append(
                        "%s:%d — `%s` carries English prose: «%s». It is rendered at %s. The "
                        "reasoning belongs in a comment; the value a reader sees is Arabic."
                        % (
                            path.relative_to(REPO).as_posix(),
                            line,
                            field,
                            run.group(0)[:60],
                            where,
                        )
                    )

    # ⚠️ THE REVERSE DIRECTION — a declared field nobody writes any more.
    for field, where in PROSE_FIELDS.items():
        if field not in found_fields:
            out.append(
                "`%s` is declared as a prose field (%s) and no seed file assigns it. A stale "
                "declaration is a rule nobody is holding — remove it, or say why it is kept."
                % (field, where)
            )
    return out


def report() -> None:
    files = seed_files()
    say("seeded English prose — %d seed file(s), %d declared prose field(s), budget %d"
        % (len(files), len(PROSE_FIELDS), BUDGET))
    for field, where in sorted(PROSE_FIELDS.items()):
        say("  prose   %-18s %s" % (field, where))
    for field, why in sorted(MACHINE_FIELDS.items()):
        say("  machine %-18s %s" % (field, why))
    found = findings()
    if found:
        say("")
        for f in found:
            say("  - %s" % f)
    say("")
    say("%d finding(s), budget %d" % (len(found), BUDGET))


def self_test() -> int:
    cases = [
        ("an Arabic sentence passes", "يحكم هذه الفئة حدٌّ قانونيٌّ أدنى.", False),
        (
            "the sentence the manager actually read fails",
            "DRAFT, UNCONFIRMED - no specific figure is cited anywhere in ibms-brain",
            True,
        ),
        (
            "⚠️ a two-word proper name inside Arabic passes — the owner's own carve-out",
            "قانون التجارة (Commercial Law) رقم ١٢.",
            False,
        ),
        (
            "⛔ and three words do not",
            "قانون التجارة, the Commercial Law of Jordan, رقم ١٢.",
            True,
        ),
        ("a bare code passes", "PDPL", False),
        ("an article fragment passes", "art. 19", False),
    ]
    failures = 0
    for label, value, should_fail in cases:
        if bool(PROSE.search(value)) != should_fail:
            say("  SELF-TEST FAILED: %s" % label)
            failures += 1
        else:
            say("  ok  %s" % label)

    # The assignment reader, including the wrapped form prettier produces.
    source = 'legalBasis:\n      "no specific figure is cited anywhere",\n'
    pairs = list(assignments(source, "legalBasis"))
    if len(pairs) != 1 or "no specific figure" not in pairs[0][1]:
        say("  SELF-TEST FAILED: a wrapped assignment is not read")
        failures += 1
    else:
        say("  ok  a wrapped assignment is read")

    # ⛔ The comment stripper, which is what keeps this gate from refusing its own repair.
    commented = '/*\n * legalBasis used to say "no specific figure is cited anywhere".\n */\n'
    if PROSE.search(strip_comments(commented)):
        say("  SELF-TEST FAILED: prose inside a comment is counted")
        failures += 1
    else:
        say("  ok  prose inside a comment is not counted")

    say("")
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    if "--check" in sys.argv:
        found = findings()
        for f in found:
            say("  - %s" % f)
        say("%d finding(s), budget %d" % (len(found), BUDGET))
        raise SystemExit(1 if len(found) > BUDGET else 0)
    report()
