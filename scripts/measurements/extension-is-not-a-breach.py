"""AN OFFICE HOLIDAY EXTENDING A DEADLINE IS A RECORD, NEVER A FINDING.

## 🔴 WHY THIS GATE EXISTS, AND WHY A RULING RATHER THAN A PREFERENCE IS BEHIND IT

Owner decision 200 ruling 5 STRIKES the module paper's own limit — «تقويمُ المكتبِ لا يطوّل ولا
يقصّر مهلةً قانونية» — and replaces it with **«ينبّه ويسجّل ولا يمنع»**: the system records the
extension, says so beside the date, and refuses nothing.

⟶ The failure that follows naturally from building it is calling the extension a BREACH. It looks
like one in every direction a developer approaches from: a statutory deadline moved, and the
vocabulary this product already has for a deadline that moved is `breachedAt`, `violation`,
«مخالفة». One label, one column name, one Arabic string, and the struck limit is back — not as a
refusal but as a judgement printed next to a date, which is worse, because nothing refuses and the
office is told it did something wrong anyway.

⛔ AND THE PROHIBITION IS NOT ABOUT THE WORDS IN GENERAL. `breachedAt` is a real column about a
real thing — a deadline that passed unresolved — and `/internal-controls` has a whole register of
violations. What is forbidden is those words in the EXTENSION feature's own files and strings.

## WHAT IT READS

The calendar module's sources, the office-holiday screen and component, and the dictionary entries
whose keys belong to this feature. A match is a finding with its file and line.

    python scripts/measurements/extension-is-not-a-breach.py              # the report
    python scripts/measurements/extension-is-not-a-breach.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

API_CALENDAR = pathlib.Path("apps/api/src/modules/calendar")
WEB_CALENDAR = pathlib.Path("apps/web/components/calendar")
WEB_SCREEN = pathlib.Path("apps/web/app/(app)/settings/working-calendar")
WEB_API = pathlib.Path("apps/web/lib/calendar")
DICTIONARY = pathlib.Path("apps/web/lib/i18n/translations/compliance-screening.ts")

# The keys that belong to this feature. A line in the dictionary is only read when it carries one.
FEATURE_KEY = re.compile(r"\b(calWeek|calOffic|calHoliday|calDay|calScreen)[A-Za-z]*\s*:")

# ⛔ BOTH LANGUAGES. The English half is what an engineer types without thinking; the Arabic half is
# what a reader meets.
FORBIDDEN = (
    (r"\bviolation", "violation"),
    (r"\bviolates\b", "violates"),
    (r"\bbreach", "breach"),
    (r"\bnon[- ]?compliant\b", "non-compliant"),
    (r"مخالف", "مخالف"),
    (r"انتهاك", "انتهاك"),
    (r"تجاوز\s+المهلة", "تجاوز المهلة"),
)


# What marks a comment as being ABOUT the rule rather than breaking it.
RULE_MARKER = re.compile(
    r"never|forbid|refus|⛔|NOT a |not a finding|prohibit|must not|ruling 5",
    re.IGNORECASE,
)


def exempt_lines(lines):
    """Line numbers inside a comment that STATES the prohibition.

    🔴 THE BLOCK, NOT THE LINE — the comment-quotes-the-pattern class, eighth recorded instance in
    this repository and the first to fire on a gate's own subject file. The paragraph explaining
    why an extension must never be called a breach contains the word «breach», and its rule marker
    sat four lines above the match. A per-line test reads one sentence of a paragraph somebody
    wrote as a whole.

    ⛔ Not fixed by rewording the comment: that is the per-site repair `check:raw-controls` paid
    for five times before taking the structural one.

    ⚠️ A `//` RUN COUNTS AS ONE BLOCK, because consecutive line comments are one paragraph to
    whoever wrote them — and the marker is as likely to be on the first line as on the offending
    one.
    """
    exempt = set()
    block: list[int] = []
    marked = False
    in_block_comment = False

    def close():
        nonlocal block, marked
        if marked:
            exempt.update(block)
        block = []
        marked = False

    for number, line in enumerate(lines, start=1):
        stripped = line.strip()
        starts = stripped.startswith("/*")
        ends = "*/" in stripped
        is_line_comment = stripped.startswith("//")

        if in_block_comment or starts:
            block.append(number)
            if RULE_MARKER.search(line):
                marked = True
            in_block_comment = not ends if (starts or in_block_comment) else False
            if starts and ends:
                in_block_comment = False
                close()
            elif not in_block_comment:
                close()
            continue

        if is_line_comment:
            block.append(number)
            if RULE_MARKER.search(line):
                marked = True
            continue

        close()

    close()
    return exempt


def say(line=""):
    """`print`, on a cp1252 console. The recorded fault; fixed at the print site."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def sources():
    """Every file this feature owns."""
    out = []
    for root in (API_CALENDAR, WEB_CALENDAR, WEB_SCREEN, WEB_API):
        if not root.exists():
            continue
        for path in sorted(root.rglob("*.ts")):
            out.append(path)
        for path in sorted(root.rglob("*.tsx")):
            out.append(path)
    return out


def findings():
    """(path, line number, the word, the line) for every forbidden word in the feature."""
    out = []

    for path in sources():
        lines = path.read_text(encoding="utf-8").splitlines()
        exempt = exempt_lines(lines)
        for number, line in enumerate(lines, start=1):
            if number in exempt:
                continue
            for pattern, word in FORBIDDEN:
                if re.search(pattern, line, re.IGNORECASE):
                    out.append((str(path), number, word, line.strip()[:110]))

    if DICTIONARY.exists():
        for number, line in enumerate(
            DICTIONARY.read_text(encoding="utf-8").splitlines(), start=1
        ):
            if not FEATURE_KEY.search(line):
                continue
            for pattern, word in FORBIDDEN:
                if re.search(pattern, line, re.IGNORECASE):
                    out.append((str(DICTIONARY), number, word, line.strip()[:110]))

    return out


def flagged(lines):
    """The lines this gate WOULD report in a file holding `lines` — the shipped path, not a copy."""
    exempt = exempt_lines(lines)
    out = []
    for number, line in enumerate(lines, start=1):
        if number in exempt:
            continue
        for pattern, _word in FORBIDDEN:
            if re.search(pattern, line, re.IGNORECASE):
                out.append(number)
                break
    return out


def self_test() -> int:
    """⚠️ NON-VACUITY FIRST: a gate over a clean tree reports nothing whether or not it works.

    ⛔ AND EVERY CASE DRIVES `exempt_lines`/`FORBIDDEN` THEMSELVES. An earlier version re-stated
    the matching rule inline, and when the gate became block-aware the cases went on testing the
    per-line rule that no longer shipped — green about code that did not exist.
    """
    cases = [
        ("a plain sentence", ["const x = 'the deadline moved';"], []),
        ("the English word", ["const x = 'this is a violation';"], [1]),
        ("the Arabic word", ["const x = 'مخالفة للمهلة';"], [1]),
        ("breached, any case", ["const x = 'Breach of the deadline';"], [1]),
        (
            "a one-line comment stating the prohibition",
            ["// ⛔ never call an extension a violation."],
            [],
        ),
        (
            "a comment that is NOT about the rule",
            ["// this records the violation for the register."],
            [1],
        ),
        (
            "🔴 a BLOCK whose marker is four lines above the word",
            [
                "/**",
                " * ⛔ AND THE WORD «VIOLATION» APPEARS NOWHERE IN IT.",
                " *",
                " * Ruling 5 makes this a record rather than a finding.",
                " * A label calling it a breach would put the struck limit back.",
                " */",
            ],
            [],
        ),
        (
            "⚠️ and a block with NO marker is still reported",
            [
                "/**",
                " * This deadline is in breach.",
                " */",
            ],
            [2],
        ),
        (
            "⛔ and code AFTER an exempt block is not exempt",
            [
                "/** ⛔ never call it a violation. */",
                "const label = 'violation';",
            ],
            [2],
        ),
    ]
    passed = failed = 0
    say("  self-test")
    for name, lines, expected in cases:
        got = flagged(lines)
        if got == expected:
            say("  ok   %s" % name)
            passed += 1
        else:
            say("  FAIL %s (reported %s, expected %s)" % (name, got, expected))
            failed += 1

    # And the population is real: this gate must be reading files.
    if len(sources()) < 5:
        say(
            "  FAIL the population is %d file(s) — the matcher reads nothing"
            % len(sources())
        )
        failed += 1
    else:
        say("  ok   the population is %d file(s)" % len(sources()))
        passed += 1

    say("  self-test: %d passed, %d failed" % (passed, failed))
    return 1 if failed else 0

def main() -> int:
    if "--self-test" in sys.argv:
        return self_test()

    found = findings()
    say("an office holiday extending a deadline is a record, not a finding")
    say("  files read            : %d" % len(sources()))
    say("  forbidden words found : %d   (budget 0)" % len(found))

    if not found:
        say("")
        say("  ok     owner decision 200 ruling 5: the system warns and records and does")
        say("         not refuse. Nothing in this feature calls an extension a breach.")
        return 0

    say("")
    for path, number, word, line in found:
        say("  %s:%d  «%s»" % (path, number, word))
        say("      %s" % line)
    say("")
    say("REFUSED: owner decision 200 ruling 5 struck «تقويم المكتب لا يطوّل ولا يقصّر")
    say("مهلة قانونية» and replaced it with «ينبّه ويسجّل ولا يمنع». An office holiday")
    say("that moved a deadline is a RECORD. Calling it a breach puts the struck limit")
    say("back as a judgement printed beside a date — which is worse than the refusal,")
    say("because nothing is refused and the office is told it did wrong anyway.")
    return 1


if __name__ == "__main__":
    raise SystemExit(main())
