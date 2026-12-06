"""Exactly which leaf `check:*` gates CI runs, and which it does not.

WHY THIS EXISTS
---------------
Six recorded notes in the What's New history say a new gate was put «in `check:screen-pass` and so
in CI». The first half is true of every one of them. **The second half has never been true**: no
workflow file invokes `check:screen-pass`.

Measured 2026-11-29: of **36 leaf gates, CI reaches 19 and does not run 17**. Among the seventeen are
`check:eastern-digits` and `check:role-act-word` (both recorded as being in CI on the commit that
created them), and `check:rendered-identifiers`, `check:typed-identifiers` and `check:four-states` —
three ratchets that past batches tightened BY NAME, each of which can therefore be left red by a
merge without anybody being told.

⛔ THIS IS A MEASUREMENT AND NOT A GATE, deliberately. A gate asserting full coverage could only be
satisfied by editing `.github/workflows/`, which an engineering batch does not commit. So it prints
the figure and the list, and the decision is the owner's.

HOW IT COUNTS
-------------
The TRANSITIVE CLOSURE, not the nine invocations. Three of the `check:*` scripts are bundles
(`check:docs`, `check:guards`, `check:screen-pass`), so "CI runs nine gates" is not the question —
"which leaves does an invocation reach" is. A leaf is a `check:*` script whose body contains no
`npm run check:` of its own.

⚠️ AND IT READS ALL THREE WORKFLOW FILES, not just `ci.yml`. `codeql.yml` and `backup-drill.yml`
could each have added one, and a measurement over the obvious file would have missed it.
"""
import io
import json
import os
import re

ROOT = "C:/Users/user/Downloads/ibms-app"

with io.open(os.path.join(ROOT, "package.json"), encoding="utf-8") as fh:
    scripts = json.load(fh)["scripts"]

LEAVES = set()
BUNDLES = {}
for name, body in scripts.items():
    if not name.startswith("check:"):
        continue
    inner = re.findall(r"npm run (check:[a-z-]+)", body)
    if inner:
        BUNDLES[name] = inner
    else:
        LEAVES.add(name)


def closure(name, seen=None):
    """Every LEAF gate reachable from an invocation of `name`."""
    seen = seen if seen is not None else set()
    if name in LEAVES:
        seen.add(name)
        return seen
    for child in BUNDLES.get(name, []):
        closure(child, seen)
    return seen


invoked = set()
for base, _dirs, files in os.walk(os.path.join(ROOT, ".github", "workflows")):
    for fname in files:
        with io.open(os.path.join(base, fname), encoding="utf-8") as fh:
            invoked |= set(re.findall(r"npm run (check:[a-z-]+)", fh.read()))

reached = set()
for name in invoked:
    reached |= closure(name)

missed = sorted(LEAVES - reached)

print("scripts named `check:*`      %3d  (%d leaves, %d bundles)" % (len(LEAVES) + len(BUNDLES), len(LEAVES), len(BUNDLES)))
print("invoked by a workflow        %3d  %s" % (len(invoked), ", ".join(sorted(invoked))))
print("leaf gates CI REACHES        %3d" % len(reached))
print("leaf gates CI DOES NOT RUN   %3d" % len(missed))
print()
for name in missed:
    print("  %s" % name)

# ---------------------------------------------------------------------------------------------
# THE VERIFICATION SCRIPTS THAT ARE NOT NAMED `check:*` — MESSAGE 68 §3 ROW 7.
#
# The owner's sheet asks for `npm run test:security` to be IN the guard list. It already runs:
# `ci.yml` invokes it twice, `--workspace web` in `frontend` and `--workspace api` in `backend`,
# both under `if: ${{ !cancelled() }}`. What was missing is that NOTHING OBSERVED THAT. This
# script's whole subject is "which gate does CI actually reach", and it matched `npm run check:`
# only — so the one gate in the contract that is not spelled `check:*` was invisible to the
# measurement written to find invisible gates.
#
# ⚠️ AND THAT IS THIS FILE'S OWN LESSON ONE LEVEL OUT. Its header records six notes claiming a
# gate was «in `check:screen-pass` and so in CI» when no workflow invoked that bundle at all. The
# shape «a gate is a `check:*` script» was true of 45 of 46, and the matcher built on the shape of
# the good cases could not see the one exception.
#
# ⛔ STILL A MEASUREMENT AND NOT A GATE, for the reason stated above: the fix for a gap here is an
# edit under `.github/`, which an engineering batch does not commit.
# ---------------------------------------------------------------------------------------------
CONTRACT_SCRIPTS = {
    # name -> why it belongs in the verification contract rather than in a `check:` bundle
    "test:security": "the SCA / known-CVE dependency audit (`scripts/audit-check.mjs`). It reads "
    "the REGISTRY, so it cannot join a `check:` bundle that has to pass offline.",
}
other_invoked = set()
for base, _dirs, files in os.walk(os.path.join(ROOT, ".github", "workflows")):
    for fname in files:
        with io.open(os.path.join(base, fname), encoding="utf-8") as fh:
            body = fh.read()
        for name in CONTRACT_SCRIPTS:
            if re.search(r"npm run %s\b" % re.escape(name), body):
                other_invoked.add(name)

print()
print("verification scripts NOT named `check:*`")
for name, why in sorted(CONTRACT_SCRIPTS.items()):
    assert name in scripts, "%s is declared here and not in package.json" % name
    mark = "CI RUNS IT" if name in other_invoked else "⛔ CI DOES NOT RUN IT"
    print("  %-16s %s" % (name, mark))
    print("                   %s" % why)
