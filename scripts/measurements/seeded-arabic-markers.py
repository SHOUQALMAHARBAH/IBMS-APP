"""`check:seeded-arabic-markers` — THE REPO'S COMMENT VOCABULARY NEVER REACHES A READER.

🔴 FOUND BY READING A SCREENSHOT — message 74 row 7l. The prospect qualification screen's size-band
picker showed its detail line as:

    «أصغر فئات المنشآت. ⛔ وحدُّها ليس هنا: المادة 2/ب …»

⛔ is this repository's own comment marker. It means «do not do this» to an engineer reading source
and it means NOTHING to a broker reading a form — it reads as a prohibition sign beside a
description of a size band. Five seeded descriptions carried one (four from message 74 row 7b, one
from row 7h), and every one of them is rendered on a screen by the picker that offers the row.

## ⚠️ WHY A GATE RATHER THAN FIVE EDITS

Because the habit is the defect, not the five strings. These markers are everywhere in this
repository's comments — they are how its reasoning is written — and the distance between a comment
explaining a seeded value and the seeded value itself is one quotation mark. Nothing else here can
see the difference: the strings are valid Arabic, the tests pass, `check:demo-arabic` registers
them, and the markers survive every bilingual and parity check because they are in BOTH or in
neither.

## ⛔ BUDGET ZERO, AND IT IS NOT A RATCHET

All five sites were repaired in the commit that added this, so there is no inherited population to
work down: a sixth is a new one.

## ⚠️ WHAT IT DOES NOT DO

It reads the SEED's reference data, not every Arabic string in the product. A marker inside a
comment is untouched — that is what they are for — and the matcher reads only quoted string
LITERALS, with comments stripped first.

Run: `python scripts/measurements/seeded-arabic-markers.py [--check|--self-test]`
"""

import pathlib
import re
import sys

REPO = pathlib.Path(__file__).resolve().parents[2]
SEED_DATA = REPO / "packages" / "db" / "prisma" / "seed-data"

BUDGET = 0

# The markers this repository writes in its own comments. ⚠️ Listed by code point rather than
# pasted, so a console that cannot print them can still run this file.
MARKERS = {
    "⛔": "no-entry (⛔)",
    "⚠️": "warning (⚠️)",
    "⚠": "warning, unqualified",
    "\U0001f534": "red circle (🔴)",
    "⟶": "leads-to (⟶)",
    "✅": "check mark (✅)",
}


def say(message: str) -> None:
    """Print on a console that cannot encode what this gate is ABOUT.

    🔴 THE RECORDED FAULT, IN THIS GATE'S OWN FAILURE LIST — and it happened on the very first
    plant: the findings quote Arabic and the markers themselves, this console is cp1252, and
    `print` raised `UnicodeEncodeError` AFTER the counts and BEFORE a single site was named. The
    gate read as BROKEN rather than as a refusal, which is worse than a wrong figure — a crashing
    gate gets re-run and then ignored.

    ⛔ FIXED AT THE PRINT SITE, never by re-encoding stdout, which hides it from the next console.
    ⛔ And the markers are NOT romanised to suit it: a gate that cannot print the character it is
    about is the worse gate.
    """
    try:
        print(message)
    except UnicodeEncodeError:
        encoding = sys.stdout.encoding or "utf-8"
        print(message.encode(encoding, "replace").decode(encoding, "replace"))


def strip_comments(text: str) -> str:
    """Blank comments, KEEPING every newline so a line number still means something."""
    out = re.sub(
        r"/\*[\s\S]*?\*/",
        lambda m: "\n" * m.group(0).count("\n"),
        text,
    )
    return re.sub(r"//[^\n]*", "", out)


# A quoted string literal. ⚠️ Double quotes only: this directory is a double-quote tree, and
# widening to single quotes would start matching apostrophes inside English prose.
LITERAL = re.compile(r'"(?:[^"\\]|\\.)*"')


def findings(root: pathlib.Path = SEED_DATA):
    out = []
    files = sorted(root.rglob("*.ts"))
    for path in files:
        if path.name.endswith(".spec.ts"):
            continue
        source = strip_comments(path.read_text(encoding="utf-8"))
        for number, line in enumerate(source.split(chr(10)), start=1):
            for literal in LITERAL.findall(line):
                for mark, name in MARKERS.items():
                    if mark in literal:
                        out.append((path, number, name, literal[:60]))
    return out, len(files)


def run_self_test() -> int:
    import tempfile

    cases = [
        ('  descriptionAr:\n    "⛔ do not",', True),
        ('  descriptionAr:\n    "⚠️ careful",', True),
        ('  descriptionAr:\n    "\U0001f534 red",', True),
        ('  descriptionAr:\n    "an ordinary sentence",', False),
        # A marker in a COMMENT is what they are for.
        ('  // ⛔ never do this\n  descriptionAr: "fine",', False),
        ('  /* ⚠️ a block\n   * ⛔ and more */\n  nameAr: "fine",', False),
        # ⚠️ A marker in an ENGLISH literal is still a marker reaching a reader.
        ('  nameEn: "⛔ Other",', True),
        # The arrow and the tick, which are this repo's prose too.
        ('  descriptionAr: "⟶ then",', True),
        ('  descriptionAr: "✅ done",', True),
    ]
    failed = 0
    for i, (body, expected) in enumerate(cases):
        with tempfile.TemporaryDirectory() as d:
            root = pathlib.Path(d)
            (root / "x.ts").write_text(body, encoding="utf-8")
            got = len(findings(root)[0]) > 0
        ok = got == expected
        if not ok:
            failed += 1
        print("  %s  case %d" % ("ok  " if ok else "FAIL", i + 1))
    print("  self-test: %d passed, %d failed" % (len(cases) - failed, failed))
    return failed


def main() -> int:
    if "--self-test" in sys.argv:
        return 1 if run_self_test() else 0

    sites, scanned = findings()
    say("the repo's comment markers inside SEEDED strings")
    say("  files scanned        : %d   (comments stripped first)" % scanned)
    say("  sites found          : %d   (budget %d)" % (len(sites), BUDGET))

    if len(sites) > BUDGET:
        say("")
        for path, number, name, snippet in sites:
            say(
                "  %s:%d -- a %s marker inside a seeded string: %s"
                % (path.relative_to(REPO).as_posix(), number, name, snippet)
            )
        say("")
        say(
            "FAIL: %d seeded string(s) carry a marker this repository writes in its COMMENTS."
            % len(sites)
        )
        say(
            "A reader meets these words on a screen, where ⛔ reads as a prohibition sign"
        )
        say(
            "beside a description. Keep the words and drop the marker; the reasoning belongs in"
        )
        say("the comment above the row, which is where it already is.")
        return 1

    say("")
    say("OK: no seeded string carries a comment marker.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
