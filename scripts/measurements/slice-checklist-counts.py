# -*- coding: utf-8 -*-
"""Write the checklist's own count into the two papers that hand the work over.

🔴 WHY THIS IS A SCRIPT AND NOT A TYPED NUMBER.

`docs/message-77-report.md` opened with «٤٦ صفّاً · ٨ جاهزةٌ للمشية · ٣٨ مفتوحة» while the
checklist held 35 of 45 — written when the branch was eight rows old, and read by nobody since.
That is this repository's own recorded lesson («a figure in prose goes stale and no gate sees
it»), and `check:message-77` now refuses both papers when their figures disagree with the table.

⟶ So the figures are SLICED from the table at write time. ⛔ A hand copy is a second home for one
  fact, and the first reworded one lets the two disagree again.

⚠️ THE DIGITS ARE ARABIC-INDIC, because both papers are Arabic and asking them to write their own
numbers in a second script to satisfy a gate would be the gate deciding the prose.

    python scripts/measurements/slice-checklist-counts.py          # report what it would write
    python scripts/measurements/slice-checklist-counts.py --write  # write it
"""
from __future__ import annotations

import os
import pathlib
import re
import sys

CHECKLIST = pathlib.Path("docs/message-77-checklist.md")
REPORT = pathlib.Path("docs/message-77-report.md")
STEPS = pathlib.Path("docs/owner-steps-after-77.md")

READY = "ready for the walk"
OPEN = "open"

ARABIC_DIGITS = "٠١٢٣٤٥٦٧٨٩"


def arabic(n: int) -> str:
    return "".join(ARABIC_DIGITS[int(d)] for d in str(n))


def counted() -> tuple[int, int, int]:
    """(total, ready, open) over the NUMBERED requests.

    ⚠️ Rows `0a`–`0d` are the four routes of ONE finding and are not four requests — the papers
    say «45 صفّاً» because that is how many the owner asked for.
    """
    rows = []
    for line in CHECKLIST.read_text(encoding="utf-8").split("\n"):
        m = re.match(r"^\|\s*([0-9]+)\s*\|([^|]*)\|([^|]*)\|", line)
        if m:
            rows.append(m.group(3).strip())
    ready = sum(1 for s in rows if s == READY)
    opened = sum(1 for s in rows if s == OPEN)
    return len(rows), ready, opened


def rewrite(path: pathlib.Path, total: int, ready: int, opened: int, write: bool) -> str:
    text = path.read_text(encoding="utf-8")
    if path == REPORT:
        pattern = re.compile(r"(\*\*الحالة بالأرقام:\*\*)[^\n]*")
        line = "%s %s صفّاً · **%s جاهزةٌ للمشية** · %s مفتوحة." % (
            r"**الحالة بالأرقام:**",
            arabic(total),
            arabic(ready),
            arabic(opened),
        )
    else:
        # The steps paper writes its count inside §8's own sentence, in ASCII digits.
        # ⚠️ THE SENTENCE WRAPS at a hundred characters, so the pattern spans the newline the
        # paper really carries — the first draft matched within one line and found nothing.
        pattern = re.compile(r"\*\*\d+ صفّاً ·\n\d+ جاهزٌ للمشية · \d+ مفتوح\*\*")
        line = "**%d صفّاً ·\n%d جاهزٌ للمشية · %d مفتوح**" % (total, ready, opened)
    if not pattern.search(text):
        return "%s: no count line matched — fix the pattern rather than the paper" % path.as_posix()
    updated = pattern.sub(lambda _m: line, text, count=1)
    if updated == text:
        return "%s: already correct" % path.as_posix()
    if not write:
        # ⚠️ A DRY RUN SAYS SO. The first draft printed «written» either way, which is the one
        # thing a reporting mode must never do.
        return "%s: WOULD change (run with --write)" % path.as_posix()
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(updated.encode("utf-8"))
    os.replace(tmp, path)
    return "%s: written" % path.as_posix()


def main() -> int:
    write = "--write" in sys.argv
    total, ready, opened = counted()
    print("checklist: %d rows · %d ready · %d open" % (total, ready, opened))
    for path in (REPORT, STEPS):
        print("  " + rewrite(path, total, ready, opened, write))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
