"""`check:sla-numbers-in-code` — MODULE 2 QUALITY CRITERION 5, «ولا رقمَ مهلةٍ في الكود».

🔴 NO LIVE DEADLINE IS EVALUATED FROM A NUMBER IN THIS REPOSITORY'S SOURCE. Message 74 row 9.

`SLA_REGISTRY` is the SEED's baseline: `SLA_POLICY_SEEDS` is built from it once, and the
`SlaPolicy` ROWS are what every live deadline is computed from. Until row 9, `resolveDueAt` fell
back to `computeDueAtFromRegistry` whenever no policy row was in force — so a deadline WAS
evaluated from a constant, and nothing on any screen said so.

## ⚠️ WHAT THIS GATE SEPARATES, WHICH IS THE WHOLE OF CRITERION 5

«رقمَ مهلةٍ في الكود» is a number a DEADLINE is evaluated from. A number drawn beside a bar is a
label. The two look identical in source — both are `entry.duration` — and the difference is what
the caller does with it:

  * **EVALUATE** — the value reaches a date computation. Budget ZERO.
  * **DISPLAY** — the value is rendered, or compared against a rendered figure. DECLARED, each
    with its reason, because a displayed limit that disagrees with the policy is a second home
    for one fact even though it is not a deadline.

## ⛔ A DECLARED SET RATHER THAN A COUNT

This repository's own shape (`check:css-properties` made the argument): a count survives a
SUBSTITUTION — two sites could become two different sites — and says nothing about why either is
allowed. It fails in BOTH directions, so a repair is recorded by deleting its row.

Run: `python scripts/measurements/sla-numbers-in-code.py [--self-test]`
"""

import pathlib
import re
import sys

REPO = pathlib.Path(__file__).resolve().parents[2]
API = REPO / "apps" / "api" / "src"

# ══════════════════════════════════════════════════════════════════════════════════════════
# The two sites that read a registry duration to DISPLAY it, each with its reason.
# ══════════════════════════════════════════════════════════════════════════════════════════
DECLARED_DISPLAY = {
    "apps/api/src/modules/home/home.service.ts": (
        "the denominator of the home screen's limit bar — a figure a reader SEES, not a date "
        "anything is measured against. ⚠️ Read from the registry rather than typed at the call "
        "site, which is that file's own note: a bar cannot then drift from the obligation it "
        "claims to measure"
    ),
    "apps/api/src/modules/sla-dashboard/sla-dashboard.config.ts": (
        "a timer's `configuredDuration` on the monitoring dashboard. ⚠️ A POLICY TAKES "
        "PRECEDENCE where one exists; the registry answers only for a timer that has none, and "
        "the field is rendered rather than counted from"
    ),
}

# ══════════════════════════════════════════════════════════════════════════════════════════
# A THIRD SHAPE, DECLARED ON 2026-12-24 (MODULE 5, OWNER DECISION 211 ANSWER 5): A ROW WRITER.
#
# The seed builder turns the registry into `SlaPolicy` ROWS for the default office. A site that
# calls that SAME builder to write the SAME row for another office — a newly registered one —
# is the seed's baseline reaching a second office, not a deadline computed from a constant: what
# it produces is a row the office then edits on the durations screen, and every live figure is
# read from that row. ⛔ It is declared BY FILE, with a structural condition rather than a
# wave-through: the file must go through `buildSlaPolicySeed` and must NOT name the registry
# computation, so a row writer that started counting a date would fail here by name.
# ══════════════════════════════════════════════════════════════════════════════════════════
DECLARED_ROW_WRITERS = {
    "apps/api/src/modules/sla/rfq-quote-response-baseline.ts": (
        "the quote-response period's baseline ROW for a newly registered office — the nine "
        "working days leave the schema default and must exist as a row in every office, or "
        "creating a request for quotes is refused there (`SLA_POLICY_NOT_IN_FORCE`). The office "
        "edits the row afterwards; nothing here computes a date"
    ),
}
ROW_WRITER_MUST_USE = re.compile(r"\bbuildSlaPolicySeed\s*\(")
ROW_WRITER_MUST_NOT = re.compile(r"\bcomputeDueAtFromRegistry\b|\bdeadlineOn\b")

# ══════════════════════════════════════════════════════════════════════════════════════════
# The one file that keeps the registry computation, and the STRUCTURAL check on it.
#
# 🔴 `sla-timer.service.ts` holds `computeDueAtFromRegistry`, which is what `SLA_POLICY_SEEDS` is
# built from and what a test asserting «the default has not moved» drives. ⛔ Removing it would
# break the seed while every runtime test stayed green.
#
# ⟶ So the check on this file is not «does it import the registry» — it does, on purpose — but
#   «does `resolveDueAt` RETURN that computation». That is the exact line row 9 moved, and it is
#   the one a future edit would put back.
SEED_BASELINE_FILE = "apps/api/src/modules/sla/sla-timer.service.ts"

#: The shape of the fallback this row removed. ⚠️ Matched inside `resolveDueAt`'s no-policy
#: branch, which is where it lived — a mention anywhere else in the file is the seed baseline.
FALLBACK_RETURN = re.compile(
    r"if\s*\(!policy\)\s*\{[\s\S]{0,800}?computeDueAtFromRegistry"
)

#: The import that brings a registry duration into a file at all.
IMPORTS_REGISTRY = re.compile(r"from\s+'[^']*sla-registry\.config'")

#: A file that only takes the TYPE is not reading a number.
TYPE_ONLY = re.compile(r"import\s+type\s*\{[^}]*\}\s*from\s+'[^']*sla-registry\.config'")


def say(message: str) -> None:
    """Print on a cp1252 console without crashing — the recorded fault, fixed at the print site."""
    try:
        print(message)
    except UnicodeEncodeError:
        enc = sys.stdout.encoding or "utf-8"
        print(message.encode(enc, "replace").decode(enc, "replace"))


def strip_comments(text: str) -> str:
    out = re.sub(r"/\*[\s\S]*?\*/", lambda m: "\n" * m.group(0).count("\n"), text)
    return re.sub(r"//[^\n]*", "", out)


def findings(root: pathlib.Path = API):
    """Files that read a registry duration and are neither declared nor the registry itself."""
    out = []
    files = sorted(root.rglob("*.ts"))
    for path in files:
        if path.name.endswith(".spec.ts"):
            continue
        if path.name == "sla-registry.config.ts":
            continue
        source = strip_comments(path.read_text(encoding="utf-8"))
        if not IMPORTS_REGISTRY.search(source):
            continue
        if TYPE_ONLY.search(source) and not re.search(
            r"import\s*\{[^}]*\}\s*from\s+'[^']*sla-registry\.config'", source
        ):
            # ⚠️ A TYPE-ONLY IMPORT IS NOT A NUMBER. `sla-policy-seed.builder.ts` takes
            #    `SlaRegistryEntry` to build the seed rows and reads no duration of its own.
            continue
        try:
            rel = path.relative_to(REPO).as_posix()
        except ValueError:
            # ⚠️ The self-test writes to a temp directory outside the repo; a path that cannot be
            #    made relative is a fixture, and its own name is enough to report.
            rel = path.name
        if rel in DECLARED_DISPLAY:
            continue
        if rel in DECLARED_ROW_WRITERS:
            # ⛔ Declared, and held to its shape: it builds a ROW through the seed builder and
            #    names no date computation. Anything else in that file is a finding.
            if not ROW_WRITER_MUST_USE.search(source) or ROW_WRITER_MUST_NOT.search(source):
                out.append((rel, source))
            continue
        # ⛔ The SEED BUILDER is the registry's declared purpose, not a finding.
        if rel.endswith("sla-policy-seed.builder.ts"):
            continue
        if rel == SEED_BASELINE_FILE:
            # 🔴 DECLARED, AND CHECKED STRUCTURALLY RATHER THAN WAVED THROUGH: the finding here is
            #    the FALLBACK coming back, not the import.
            if FALLBACK_RETURN.search(source):
                out.append((rel, source))
            continue
        out.append((rel, source))
    return out, len(files)


def evaluates(source: str) -> bool:
    """Does this file hand a registry duration to a DATE computation?

    ⚠️ IT MATCHES THE CALL, NOT THE FILE. `sla-timer.service.ts` both refuses on a missing policy
    AND keeps `computeDueAtFromRegistry` for the seed baseline, so «the file imports the
    registry» is the wrong question — «is a registry duration reaching `applyDuration` or
    `addBusinessDays` on a path a request takes» is the right one.
    """
    return bool(
        re.search(r"applyDuration\(\s*[^)]*entry\.(?:regulatoryChannel)?[Dd]uration", source)
    )


def main() -> int:
    if "--self-test" in sys.argv:
        return run_self_test()

    sites, scanned = findings()
    say("registry durations read outside the seed baseline")
    say("  files scanned           : %d   (comments stripped first)" % scanned)
    say("  declared DISPLAY sites  : %d" % len(DECLARED_DISPLAY))
    say("  declared ROW writers    : %d" % len(DECLARED_ROW_WRITERS))
    say("  undeclared              : %d   (budget 0)" % len(sites))

    problems = []
    for rel, _source in sites:
        if rel == SEED_BASELINE_FILE:
            problems.append(
                "%s: `resolveDueAt`'s no-policy branch reaches `computeDueAtFromRegistry` again. "
                "That is a live deadline computed from a figure in this repository's source — "
                "module 2 quality criterion 5, «ولا رقمَ مهلةٍ في الكود». It must REFUSE "
                "(`SLA_POLICY_NOT_IN_FORCE`); the registry computation stays for the SEED." % rel
            )
            continue
        problems.append(
            "%s reads a registry duration and is neither declared as a DISPLAY site nor the "
            "seed builder. A live deadline computed from a figure in this repository's source "
            "is module 2 quality criterion 5's own subject — move it to the `SlaPolicy` row, or "
            "declare it here with what it draws." % rel
        )

    # ⚠️ AND THE SEED BASELINE MUST STILL BE THERE. A change that deleted
    #    `computeDueAtFromRegistry` altogether would silence this gate and break the seed.
    baseline = REPO / SEED_BASELINE_FILE
    if not baseline.exists() or "computeDueAtFromRegistry" not in baseline.read_text(
        encoding="utf-8"
    ):
        problems.append(
            "%s no longer carries `computeDueAtFromRegistry`, which `SLA_POLICY_SEEDS` is built "
            "from. ⛔ The registry's numbers have ONE legitimate reader and this was it."
            % SEED_BASELINE_FILE
        )

    # ⚠️ THE OTHER DIRECTION: a declared row that no longer reads the registry.
    for declared, why in sorted(DECLARED_DISPLAY.items()):
        path = REPO / declared
        if not path.exists():
            problems.append("%s is declared here and does not exist" % declared)
            continue
        if not IMPORTS_REGISTRY.search(strip_comments(path.read_text(encoding="utf-8"))):
            problems.append(
                "%s is DECLARED as reading a registry duration (%s) and no longer does — delete "
                "the declaration, or it covers the next site in that file." % (declared, why)
            )

    for declared, why in sorted(DECLARED_ROW_WRITERS.items()):
        path = REPO / declared
        if not path.exists():
            problems.append("%s is declared here as a row writer and does not exist" % declared)
            continue
        if not IMPORTS_REGISTRY.search(strip_comments(path.read_text(encoding="utf-8"))):
            problems.append(
                "%s is DECLARED as a row writer (%s) and no longer reads the registry — delete "
                "the declaration." % (declared, why)
            )

    if problems:
        say("")
        for p in problems:
            say("  - %s" % p)
        say("")
        say("FAIL: %d finding(s)." % len(problems))
        return 1

    say("")
    say("OK: no live deadline is evaluated from a number in code; both display sites declared.")
    return 0


def run_self_test() -> int:
    import tempfile

    cases = [
        # A file reading the registry and not declared.
        ("import { getSlaRegistryEntry } from '../sla/sla-registry.config';", True),
        # A TYPE-only import is not a number.
        ("import type { SlaRegistryEntry } from '../sla/sla-registry.config';", False),
        # Nothing to do with it.
        ("import { x } from './y';", False),
        # ⚠️ A COMMENT naming the registry is not an import.
        ("// reads SLA_REGISTRY one day, from './sla-registry.config'", False),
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

    # The real tree must pass, which is the case that keeps the rest honest.
    real = len(findings()[0]) == 0
    if not real:
        failed += 1
    print("  %s  the real tree has no undeclared site" % ("ok  " if real else "FAIL"))
    print("  self-test: %d passed, %d failed" % (len(cases) + 1 - failed, failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
