"""Move the OLDEST `## What's New` row out of `CLAUDE.md` and into `docs/whats-new-history.md`.

## WHY THIS IS A SCRIPT AND NOT A HAND EDIT

`check:whats-new-cap` holds the table at twelve rows, and `CLAUDE.md`'s own instruction is that the
oldest row is **MOVED** in the same commit as the row that displaces it — never deleted, because a
row is the only record of why something was done.

⚠️ AND IT IS A MOVE, PROVEN AS ONE. The row's bytes are asserted to arrive in the history file
unchanged, so a rotation cannot quietly reword or truncate what it is archiving. A hand edit of a
7 KB table row on a cp1252 console is exactly where a character goes missing.

⛔ IT DOES NOT WRITE THE NEW ROW. That is the author's, in the commit that earns it.

    python scripts/measurements/whats-new-rotate.py            # report what would move
    python scripts/measurements/whats-new-rotate.py --apply    # move it
"""

from __future__ import annotations

import pathlib
import sys

CLAUDE = pathlib.Path("CLAUDE.md")
HISTORY = pathlib.Path("docs/whats-new-history.md")


def say(line=""):
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def main() -> int:
    for path in (CLAUDE, HISTORY):
        if not path.is_file():
            say("REFUSED: %s not found -- run from the repository root." % path)
            return 1

    claude = CLAUDE.read_bytes().decode("utf-8")
    if "\r\n" in claude:
        say("REFUSED: CLAUDE.md carries CRLF; this script writes LF only.")
        return 1
    lines = claude.split("\n")

    rows = [i for i, line in enumerate(lines) if line.startswith("| 20")]
    if not rows:
        say("REFUSED: no dated row matched -- the matcher broke, which reads like an empty table.")
        return 1

    oldest = rows[-1]
    row = lines[oldest]
    say("rows in CLAUDE.md : %d" % len(rows))
    say("oldest row        : %s" % row[:60])
    say("its length        : %d characters" % len(row))

    if "--apply" not in sys.argv:
        say()
        say("Nothing moved. Pass --apply to move it, in the SAME COMMIT as the row that")
        say("displaces it -- which is `CLAUDE.md`'s own instruction.")
        return 0

    del lines[oldest]
    CLAUDE.write_bytes("\n".join(lines).encode("utf-8"))

    history = HISTORY.read_bytes().decode("utf-8")
    if "\r\n" in history:
        say("REFUSED: the history file carries CRLF; refusing to flip it.")
        return 1
    # Oldest first, so the moved row goes at the END -- which is what that file's own header says.
    history = history.rstrip("\n") + "\n" + row + "\n"
    HISTORY.write_bytes(history.encode("utf-8"))

    # ⚠️ PROVEN A MOVE. Without this the script could silently truncate a 7 KB row and the only
    # symptom would be a shorter history file nobody reads.
    moved = HISTORY.read_bytes().decode("utf-8")
    if moved.count(row) != 1:
        say("REFUSED: the row landed %d times in the history file." % moved.count(row))
        return 1
    if row in CLAUDE.read_bytes().decode("utf-8"):
        say("REFUSED: the row is still in CLAUDE.md -- that is a copy, not a move.")
        return 1

    say()
    say("moved, byte-for-byte: CLAUDE.md now has %d rows." % (len(rows) - 1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
