# -*- coding: utf-8 -*-
"""MESSAGES 70–74, RE-READ AGAINST THE TREE: every artefact they NAME must still be there.

    python scripts/measurements/messages-70-74-reread.py            # the report
    python scripts/measurements/messages-70-74-reread.py --check    # the gate
    python scripts/measurements/messages-70-74-reread.py --self-test

## 🔴 WHY A RE-READ IS A MEASUREMENT AND NOT A READING

Message 75 row 7e asks for messages 70–74 to be re-read line by line «against `main`», with
**the count read and the count found unproven stated** — and «0 found» having to name what was
read. A person re-reading five messages and reporting «all fine» has produced a claim of
exactly the kind this repository keeps catching: message 74's own row 9d was true and the work
was not done, and today's walk found a `/crm` colon fix that the next caller inherited anyway.

⟶ So the re-read is mechanical where it can be. Each row of those messages NAMES things —
files, gates, specs, screens — and every one of those names is a claim that can go stale the
day somebody renames a file. This reads them all and asks one question of each: **is it still
there?**

## ⚠️ WHAT IT CAN AND CANNOT SEE, SAID PLAINLY

It can see a dead path, a gate that no longer exists, and a screen that was deleted. ⛔ It
CANNOT see a sentence that is wrong about behaviour — «the overlay handles four codes» stays
unproven here even when `IdleLockOverlay.tsx` exists. That half is what the walk's own gate and
the specs are for, and claiming otherwise would be the failure this file exists to measure.

⛔ AND IT DOES NOT PARSE PROSE. Only names inside backticks are checked, because those are the
only ones with a single unambiguous referent.
"""
from __future__ import annotations

import io
import json
import pathlib
import re
import sys

CLAUDE = pathlib.Path("CLAUDE.md")
HISTORY = pathlib.Path("docs/whats-new-history.md")

# The five messages' rows carry these markers. ⚠️ A row is matched by the MESSAGE it names
# rather than by its date: messages 70–74 landed across several days and two files.
MESSAGE_MARKS = ("MESSAGE 70", "MESSAGE 71", "MESSAGE 72", "MESSAGE 73", "MESSAGE 74",
                 "message 70", "message 71", "message 72", "message 73", "message 74")

# A backticked token that LOOKS like a file this repository would hold.
PATH_LIKE = re.compile(r"`([A-Za-z0-9_./\[\]()@-]+\.(?:ts|tsx|py|md|sh|prisma|json|css|yml))`")
# A backticked npm script.
SCRIPT_LIKE = re.compile(r"`(?:npm run )?(check:[a-z0-9:-]+)`")

# ⛔ NAMES THAT ARE NOT THIS REPOSITORY'S FILES, declared with the reason. Each was measured as
# a real miss on the first run, and each is a package, an upstream file or a worked example.
NOT_OURS: dict[str, str] = {
    "package.json": "every workspace has one; the bare name names none of them",
    "tsconfig.json": "as package.json",
    "globals.css": "named without its path in several rows; the file is apps/web/app/globals.css",
    "schema.prisma": "named without its path; the file is packages/db/prisma/schema.prisma",
    "ci.yml": "named without its path; the file is .github/workflows/ci.yml, which these "
              "messages may not touch",
    "backup-drill.yml": "as ci.yml",
    "settings.json": "named without its path; `.claude/settings.json`",
    ".styles.ts": "a SUFFIX, not a file — the rows use it to name the per-screen style modules "
                  "as a class",
    "e2e/eye-gates.spec.ts": "🔴 A FILE THAT WAS DELETED ON PURPOSE AND WHOSE ROW SAYS SO. "
                             "Message 72 created it, CI then raced it against the paint sweep "
                             "it had copied (222 route renders became 444 on two vCPUs and both "
                             "failed their non-vacuity floor), and the eye-gates moved onto the "
                             "sweep's own walk. ⛔ The row is history and is not rewritten",
    "e2e/zz-date.spec.ts": "as `e2e/eye-gates.spec.ts` — named in a row that records its own "
                           "removal",
    "module-05.md": "🔴 THE DEFECT FILE ITSELF. Message 74 row 9e records a script writing "
                    "`module-05.md` BESIDE the real paper — the second-home defect, committed by "
                    "the script written to prevent it — and removing it was the fix. ⛔ Its "
                    "absence is the proof, not a stale name",
}

# ⛔ A GATE NAME A ROW GOT WRONG, declared with the correction rather than by editing history.
NOT_A_GATE: dict[str, str] = {
    "check:opacity-as-muting": "🔴 A REAL MISS THIS RE-READ FOUND: one history row names "
                               "`check:opacity-as-muting` and the gate has always been "
                               "`check:opacity-muting`. ⛔ The row belongs to the commit that "
                               "earned it and is not rewritten; the correction lives here, "
                               "which is where a reader checking that name will arrive",
}


def say(line: str = "") -> None:
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def rows(texts: list[str] | None = None) -> list[str]:
    """Every table row of the five messages, from CLAUDE.md and the history file."""
    out: list[str] = []
    sources = texts if texts is not None else [
        io.open(p, encoding="utf-8").read() for p in (CLAUDE, HISTORY) if p.exists()
    ]
    for text in sources:
        for line in text.splitlines():
            if not line.startswith("| 2026-"):
                continue
            if any(mark in line for mark in MESSAGE_MARKS):
                out.append(line)
    return out


def named(lines: list[str]) -> tuple[set[str], set[str]]:
    """(paths, gates) named inside backticks across those rows."""
    paths: set[str] = set()
    gates: set[str] = set()
    for line in lines:
        for m in PATH_LIKE.finditer(line):
            paths.add(m.group(1))
        for m in SCRIPT_LIKE.finditer(line):
            gates.add(m.group(1))
    return paths, gates


def _scripts() -> set[str]:
    try:
        return set(json.loads(io.open("package.json", encoding="utf-8").read()).get("scripts", {}))
    except Exception:
        return set()


# ⚠️ A PATH IN A MESSAGE ROW IS USUALLY WORKSPACE-RELATIVE, because that is how an engineer
# writing about `apps/web` refers to its files. Measured on the first run: 14 of 21 «missing»
# names were real files written without their workspace prefix. ⛔ Not a reason to drop the
# check — a name that resolves under NO prefix is still a dead reference.
PREFIXES = ("", "apps/web/", "apps/api/", "apps/api/src/", "packages/db/", "apps/web/lib/i18n/",
            "docs/", "ibms-brain/meta/lex/", "ibms-brain/meta/context/", "docs/modules/")


def _exists(name: str) -> bool:
    """A bare basename is looked for anywhere under the tree; a path is tried under each prefix."""
    if "/" in name:
        return any(pathlib.Path(pre + name).exists() for pre in PREFIXES)
    for root in ("apps", "packages", "scripts", "docs", "ibms-brain"):
        base = pathlib.Path(root)
        if not base.exists():
            continue
        for _ in base.rglob(name):
            return True
    return pathlib.Path(name).exists()


def findings(lines: list[str] | None = None, scripts: set[str] | None = None) -> list[str]:
    lines = rows() if lines is None else lines
    paths, gates = named(lines)
    names = _scripts() if scripts is None else scripts
    out: list[str] = []
    for p in sorted(paths):
        if p in NOT_OURS:
            continue
        if not _exists(p):
            out.append("`%s` is named by messages 70-74 and is not in the tree" % p)
    for g in sorted(gates):
        if g in NOT_A_GATE:
            continue
        if g not in names:
            out.append("`npm run %s` is named by messages 70-74 and is not declared" % g)
    return out


def _self_test() -> int:
    cases = [
        ("a row naming a file that exists",
         ["| 2026-12-01 | MESSAGE 72 — `package.json` and `scripts/measurements/module-closures.py` |"],
         0),
        ("a row naming a file that does not",
         ["| 2026-12-01 | MESSAGE 72 — `apps/web/does-not-exist.tsx` |"], 1),
        ("a row naming a gate that exists",
         ["| 2026-12-01 | MESSAGE 73 — `npm run check:legal-numbers` |"], 0),
        ("a row naming a gate that does not",
         ["| 2026-12-01 | MESSAGE 73 — `npm run check:not-a-gate` |"], 1),

        ("⚠️ and a declared not-ours name is skipped",
         ["| 2026-12-01 | MESSAGE 70 — `globals.css` |"], 0),
        ("a bare basename is found anywhere under the tree",
         ["| 2026-12-01 | MESSAGE 70 — `module-closures.py` |"], 0),
    ]
    failures = 0
    for name, lines, want in cases:
        got = len(findings(lines))
        ok = got == want
        failures += 0 if ok else 1
        say("  %s %s -- %d finding(s), wanted %d" % ("ok  " if ok else "FAIL", name, got, want))

    # ⛔ A ROW OF ANOTHER MESSAGE IS NOT READ — checked through `rows()`, which is where the
    # filter lives; passing the line straight to `findings` would test nothing.
    other = rows(["| 2026-12-01 | MESSAGE 61 - `apps/web/does-not-exist.tsx` |"])
    ok = len(other) == 0
    failures += 0 if ok else 1
    say("  %s a row of ANOTHER message is filtered out by `rows()`" % ("ok  " if ok else "FAIL"))

    picked = rows()
    ok = len(picked) >= 5
    failures += 0 if ok else 1
    say("  %s the five messages' rows are actually found (%d row(s))"
        % ("ok  " if ok else "FAIL", len(picked)))

    total = len(cases) + 2
    say("self-test: %d/%d" % (total - failures, total))
    return 1 if failures else 0


def main() -> int:
    if "--self-test" in sys.argv:
        return _self_test()
    lines = rows()
    paths, gates = named(lines)
    bad = findings(lines)
    say("  rows of messages 70-74 read   %d" % len(lines))
    say("  file names checked            %d" % len(paths - set(NOT_OURS)))
    say("  gate names checked            %d" % len(gates))
    say("  declared as not ours          %d" % (len(NOT_OURS) + len(NOT_A_GATE)))
    say("  found unproven                %d" % len(bad))
    if "--check" not in sys.argv:
        for b in bad:
            say("  - " + b)
        return 0
    if bad:
        say("REFUSED:")
        for b in bad:
            say("  - " + b)
        return 1
    say("OK -- every file and gate messages 70-74 name is still in the tree.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
