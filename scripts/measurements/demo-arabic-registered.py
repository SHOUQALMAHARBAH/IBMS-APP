#!/usr/bin/env python3
"""Every Arabic sentence the demo seeders write has a row in the engineer's register.

Decision 191 hands the writing of Arabic to the engineer and decision 180 ruling 4 is what keeps
the words the owner's: a sentence written and not registered is one she cannot read or change.
`check:error-sentences` already asserts that the register EXISTS and that every refusal CODE has a
row; nothing checked the Arabic that is neither a refusal nor a dictionary key -- the demo content
the seeders post, which is what she actually reads on a screen.

## THE FAULT THIS WAS WRITTEN FOR, MEASURED

Message 71 item 11 registered its demo content by GROUP: «`DSR_REQUESTS` x4» with one member
quoted and «and four others» after it. A per-sentence sweep then found **16 of 24 sentences
unregistered** -- a group heading proves nothing about the fifth member. Both directions matter,
so a row naming a sentence no longer in the seeder fails too: a stale register row is a sentence
the owner believes she has approved.

## WHAT COUNTS AS REGISTERED

The whole sentence, or its first six words, appearing anywhere in the register. The register
quotes a long value and the quote is what she reads, so a prefix match is enough to prove the row
is about THIS sentence -- and six words is long enough that two different sentences do not share
one.

## THE POPULATION IS DECLARED, NOT GUESSED

Only the seeders below are scanned. `seed-demo-core.ts` carries Arabic that predates the register
by many messages (names, site labels, a claims-history summary) and bringing it in would be a
measurement of older work wearing this gate's name -- it is declared as out of scope with its
reason, which is the shape every other gate here uses.

Budget is ZERO and both directions fail by name.
"""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
REGISTER = ROOT / "docs" / "arabic-written-by-engineer.md"

# The seeders in scope. Each one's Arabic was written under decision 191.
IN_SCOPE = ("apps/api/scripts/seed-demo-part-c.ts",)

# ⛔ Out of scope, with the reason. Not an exemption from the rule -- a statement that these
# predate it, so a figure taken here would be about work this gate was not written to measure.
OUT_OF_SCOPE = {
    "apps/api/scripts/seed-demo-core.ts": (
        "Arabic shipped from message 66 onwards (person names, site labels, audit findings); "
        "registering it retrospectively is a decision about older work, not this gate's subject"
    ),
}

ARABIC = re.compile(r"[؀-ۿ]")
PREFIX_WORDS = 6


def say(text: str) -> None:
    """Print a line that may carry Arabic on a console that cannot encode it.

    ⚠️ This console is cp1252, and a gate that raises `UnicodeEncodeError` while printing its
    FIRST real finding exits with a traceback instead of the finding -- the recorded fault,
    which has already cost this repository a gate's output once. Fixed on the source line
    rather than by re-encoding stdout, which would leave the next reader to find it again on a
    different console.
    """
    out = sys.stdout
    encoding = out.encoding or "utf-8"
    out.write(text.encode(encoding, errors="backslashreplace").decode(encoding) + "\n")


def literals(text: str) -> list[str]:
    """Every single-quoted literal containing Arabic, in source order, de-duplicated."""
    seen: dict[str, None] = {}
    for value in re.findall(r"'([^'\n]*)'", text):
        value = value.strip()
        if value and ARABIC.search(value):
            seen.setdefault(value, None)
    return list(seen)


def registered(sentence: str, register: str) -> bool:
    if sentence in register:
        return True
    words = sentence.split()
    if len(words) < 3:
        return False
    return " ".join(words[:PREFIX_WORDS]) in register


def quoted_in_register(register: str) -> list[str]:
    """Sentences the register quotes, as whole table-cell quotations."""
    return [m.strip() for m in re.findall(r"\*\*«([^»]+)»\*\*", register)]


def main() -> int:
    register = REGISTER.read_text(encoding="utf-8")

    scanned = 0
    missing: list[tuple[str, str]] = []
    all_literals: set[str] = set()

    for rel in IN_SCOPE:
        path = ROOT / rel
        if not path.exists():
            print("  MISSING FILE  %s is declared in scope and does not exist" % rel)
            return 1
        found = literals(path.read_text(encoding="utf-8"))
        scanned += len(found)
        all_literals.update(found)
        for sentence in found:
            if not registered(sentence, register):
                missing.append((rel, sentence))

    # Non-vacuity: a matcher that finds nothing reports a clean result.
    if scanned == 0:
        print("  VACUOUS  no Arabic literal was found in any seeder in scope --")
        print("           the matcher is broken, which reads exactly like a clean pass")
        return 1

    # The other direction: a row IN THIS SECTION quoting a sentence no seeder carries any more.
    #
    # ⚠️ The quotes are parsed OUT OF the section rather than taken from the whole register and
    # tested for containment in it — which is how the first version reported «العميل» and
    # «النوع», two §١٨ rows, as stale here: a one-word quote is a substring of almost any
    # section's prose, so containment attributed another section's rows to this one.
    section_quotes = quoted_in_register(_demo_section(register))
    prefixes = {" ".join(s.split()[:PREFIX_WORDS]) for s in all_literals}
    stale = [
        q
        for q in section_quotes
        if ARABIC.search(q)
        and q not in all_literals
        and not any(q.startswith(p) for p in prefixes)
    ]

    print("demo-arabic-registered")
    print("  seeders in scope                  %d" % len(IN_SCOPE))
    print("  Arabic sentences in them          %d" % scanned)
    print("  of those, registered              %d" % (scanned - len(missing)))
    print("  NOT registered (budget 0)         %d" % len(missing))
    print("  stale rows in the demo section    %d" % len(stale))
    for rel in OUT_OF_SCOPE:
        print("  out of scope: %s" % rel)

    if missing:
        print()
        print("  Every sentence below is written by the engineer and has no row in")
        print("  docs/arabic-written-by-engineer.md. Decision 180 ruling 4: the register is")
        print("  what keeps the words the owner's, so add a row naming the site, what the")
        print("  sentence is, and the sentence whole.")
        for rel, sentence in missing[:20]:
            print("    " + rel)
            say("      " + sentence[:90])
        if len(missing) > 20:
            print("    ... and %d more" % (len(missing) - 20))
        return 1

    if stale:
        print()
        print("  Every row below quotes a sentence no seeder in scope carries any more. A")
        print("  stale row is a sentence the owner believes she has approved. Remove it in")
        print("  the commit that removed the sentence.")
        for q in stale[:20]:
            say("      " + q[:90])
        return 1

    print()
    print("  ok     every Arabic sentence in the demo seeders has a register row, and")
    print("         no row in that section quotes a sentence that has gone")
    return 0


def _demo_section(register: str) -> str:
    """The register section this gate owns, so a stale row elsewhere is not its business."""
    marker = "## §٢٦"
    if marker not in register:
        return ""
    start = register.index(marker)
    rest = register[start + len(marker) :]
    end = rest.find("\n## ")
    return rest if end == -1 else rest[:end]


if __name__ == "__main__":
    sys.exit(main())
