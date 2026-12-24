#!/usr/bin/env python3
"""🔴 A COMMIT MAY NOT DELETE A MIGRATION, THE SCHEMA, OR THE SEED.

    python scripts/measurements/no-deleted-schema-or-migrations.py            # report
    python scripts/measurements/no-deleted-schema-or-migrations.py --check    # gate (staged)
    python scripts/measurements/no-deleted-schema-or-migrations.py --range A B
    python scripts/measurements/no-deleted-schema-or-migrations.py --self-test

## 🔴 WHY THIS EXISTS, AND IT IS NOT HYPOTHETICAL

On 24 December 2026 a commit on `module-3/message-78` deleted **the whole of `packages/db` — 270
files, including `schema.prisma`, every migration and the seed** — and its message did not mention
it, because nothing in the commit was *about* that. The owner found it by reading the diff.

### THE CAUSE, MEASURED RATHER THAN GUESSED

  1. A comparison worktree was created at a temp path, and `ln -s` pointed a `node_modules` inside
     it at the repository's real `node_modules`.
  2. `node_modules/@ibms/db` in this repository is a **Windows JUNCTION back into the working
     tree** — `Get-Item` reports `LinkType: Junction`, `Target: …\packages\db\`.
  3. `git worktree remove --force` deletes the worktree recursively. A junction is a reparse point
     that reports itself as a directory, so the removal walked **through** the link it was given,
     into `@ibms/db`, and emptied `packages/db`.

⚠️ `node_modules` ITSELF SURVIVED — 643 entries, every package present — which is what made the
damage so quiet: nothing failed to resolve, no build broke, and the only visible symptom was a
folder the owner happened to look at.

### ⛔ WHAT THIS GATE IS NOT

It is not a fix for the cause. The cause is a recursive delete given a path that links back into
the repository, and the rule drawn from it is written at the bottom of this file. This gate is the
NET: it makes the one consequence that cannot be recovered from memory — a deleted migration —
fail loudly in the commit that does it.

⚠️ AND A LEGITIMATE DELETION IS STILL POSSIBLE: a migration is never edited, but a spec beside it
may be renamed, and `packages/db` may one day be restructured. ⟶ `ALLOW_DELETION` declares the
escape by PATH with a reason, in the commit that needs it, so the next reader sees the decision
rather than a silent pass.
"""

from __future__ import annotations

import subprocess
import sys

#: Paths whose deletion is refused. A path matches if it starts with one of these.
#:
#: ⚠️ `migrations/` IS THE SHARPEST: a migration that has been applied anywhere can never be
#: recovered by writing it again, because `_prisma_migrations` holds its CHECKSUM — the recorded
#: «Prisma migrate dev checksum drift» fault, one directory over.
GUARDED: dict[str, str] = {
    "packages/db/prisma/schema.prisma": (
        "the schema every migration was generated from, and what `db:divergence` compares the "
        "live database against"
    ),
    "packages/db/prisma/migrations/": (
        "an applied migration cannot be recovered by rewriting it — `_prisma_migrations` holds "
        "its checksum, and a re-written file reads as drift for ever"
    ),
    "packages/db/prisma/seed.ts": (
        "the role catalogue and the permission grid every office starts from; `from-empty.sh` "
        "builds a database from nothing THROUGH it"
    ),
}

#: ⛔ DECLARED EXCEPTIONS, each with the reason and the commit that needed it. Empty on purpose.
ALLOW_DELETION: dict[str, str] = {}


def say(line: str = "") -> None:
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding, "replace"))


def deleted_paths(args: list[str]) -> tuple[list[str], str]:
    """The paths a commit (or the index) deletes."""
    if "--range" in args:
        at = args.index("--range")
        a, b = args[at + 1], args[at + 2]
        cmd = ["git", "diff", "--diff-filter=D", "--name-only", a, b]
        what = "%s..%s" % (a, b)
    else:
        cmd = ["git", "diff", "--cached", "--diff-filter=D", "--name-only"]
        what = "the index"
    out = subprocess.run(cmd, capture_output=True, text=True, check=True).stdout
    return [p.strip() for p in out.splitlines() if p.strip()], what


def findings(paths: list[str]) -> list[str]:
    out: list[str] = []
    for path in paths:
        if path in ALLOW_DELETION:
            continue
        for guarded, why in GUARDED.items():
            if path == guarded or path.startswith(guarded):
                out.append(
                    "%s — DELETED, and it is guarded: %s. If the deletion is intended, declare it "
                    "in ALLOW_DELETION with the reason, in the same commit." % (path, why)
                )
                break
    return out


def self_test() -> int:
    failures = 0

    def check(label: str, got: object, want: object) -> None:
        nonlocal failures
        if got != want:
            say("  SELF-TEST FAILED: %s — got %r, want %r" % (label, got, want))
            failures += 1
        else:
            say("  ok  %s" % label)

    check(
        "🔴 a deleted migration is refused",
        len(findings(["packages/db/prisma/migrations/20261101_x/migration.sql"])),
        1,
    )
    check(
        "🔴 the schema is refused",
        len(findings(["packages/db/prisma/schema.prisma"])),
        1,
    )
    check(
        "🔴 the seed is refused",
        len(findings(["packages/db/prisma/seed.ts"])),
        1,
    )
    check(
        "⚠️ THE MEASURED EVENT: all 270 of `packages/db` — the guarded three are named",
        len(
            findings(
                [
                    "packages/db/package.json",
                    "packages/db/prisma/schema.prisma",
                    "packages/db/prisma/seed.ts",
                    "packages/db/prisma/migrations/20260801_init/migration.sql",
                    "packages/db/prisma/audit-action-parity.spec.ts",
                ]
            )
        ),
        3,
    )
    check(
        "⛔ an ordinary file's deletion is not this gate's business",
        findings(["apps/web/components/ui/Old.tsx", "docs/old-note.md"]),
        [],
    )
    check(
        "⛔ and a path merely CONTAINING a guarded name is not matched",
        findings(["docs/notes-about-schema.prisma.md"]),
        [],
    )
    check(
        "⚠️ every guarded path carries its reason",
        [p for p, why in GUARDED.items() if not why.strip()],
        [],
    )
    check(
        "⚠️ every declared exception carries its reason",
        [p for p, why in ALLOW_DELETION.items() if not why.strip()],
        [],
    )

    say()
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


def main() -> int:
    args = sys.argv[1:]
    if "--self-test" in args:
        return self_test()

    paths, what = deleted_paths(args)
    say("deletions in %s: %d" % (what, len(paths)))
    found = findings(paths)
    if found:
        say()
        for item in found:
            say("  - %s" % item)
        say()
        say("%d finding(s), budget 0" % len(found))
        return 1
    say()
    say("OK — no migration, schema or seed is deleted.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

# ─────────────────────────────────────────────────────────────────────────────────────────────
# 🔴 THE RULE THIS EVENT PRODUCED, which no gate can enforce and every session must know:
#
#   ⛔ NEVER POINT A LINK AT A DIRECTORY THAT LINKS BACK INTO THE WORKING TREE, AND NEVER HAND A
#      RECURSIVE DELETE A PATH THAT CONTAINS ONE.
#
# `node_modules/@ibms/db` is a junction INTO `packages/db`, which is what a workspace install
# makes. So `node_modules` is not a leaf: anything that deletes through it deletes source. ⟶ To
# run a spec against another commit, build in the worktree with its OWN install, or do not link at
# all — and remove a scratch worktree with `git worktree remove` BEFORE linking anything into it,
# or delete the link first with `rm node_modules` (which unlinks) and only then remove the tree.
# ─────────────────────────────────────────────────────────────────────────────────────────────
