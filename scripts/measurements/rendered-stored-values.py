#!/usr/bin/env python
"""A STORED VALUE IS NEVER RENDERED RAW — §7's sweep, as a gate.

    python scripts/measurements/rendered-stored-values.py             # report
    python scripts/measurements/rendered-stored-values.py --check     # gate
    python scripts/measurements/rendered-stored-values.py --self-test # prove it can fail

## THE DEFECT, AND WHY IT KEPT COMING BACK ONE SCREEN AT A TIME

Her walk, on `/portfolio-analysis`: *«و بتطلع في عمود المفتاح انجليزي»* — the key column comes out
in English. That one was fixed in message 70 §5. §7's sweep then found the SAME column, raw, on
`/planning-export` — the identical four breakdowns from the identical api shape, one screen worded
and the other not.

⟶ Which is the private-`Stat`-helper class again: a repair on one screen says nothing about its
sibling. So the sweep is a gate, and the budget is ZERO.

## ⚠️ WHAT COUNTS AS A RENDER, AND WHY AN ATTRIBUTE DOES NOT

`template-adoption.py` has a column for this and over-reports by design — its own comment says so.
Measured against it, 9 of its 11 hits were not renders at all: `data-status={x.status}` is a TEST
HOOK, `value={draft.category}` is a `<select>`'s value, and `` key={`${e.kind}-${e.id}`} `` is a
React key. Reporting those as defects is how a census becomes noise nobody reads.

⟶ So a render here is `{x.field}` NOT preceded by `=`, and the `=` test is what separates the two.
⛔ And comments are stripped first: a comment DISCUSSING a raw render is not one, which is the
class `template-adoption.py` was reading in both directions until this message.

## ⛔ AND THE DECLARED SITES ARE DECLARED WITH WHAT THE VALUE IS

Three renders are correct and stay, each for a reason about the DATA rather than about the code:

  * `Pipeline`'s `{row.stage}` and `{labels.stage}` — the caller passes a ReactNode (usually a
    `Badge`) and a translated label. The primitive renders what it is given and must not translate.
  * `PolicyCheckingBlock`'s `{row.key}` — `CoverageFieldRow.key`'s own docblock: *«The item's name
    exactly as stored — Arabic in the demo data, an office's own word elsewhere»*. Decision 192
    ruling 6 shows a name as entered, so wording it would be the product renaming the office's own
    coverage item.
"""
import io
import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")

# The field names that carry a STORED enum, code or classification rather than a sentence.
FIELDS = (
    "status|type|assetType|vendorType|riskTier|category|key|tier|stage|channelType|method|kind"
    "|state|severity|classification|basis|mode|processType|source|unit|currency|frequency"
)

#: 🔴 AND ANY FIELD *ENDING* IN ONE OF THOSE WORDS, WHICH IS A BLINDNESS THIS GATE SHIPPED WITH —
#: found 2026-12-11 while converting `/operational-pi-risk` in message 70 §5.
#:
#: `FIELDS` is a CLOSED SET of whole names, so `{r.riskType}` did not match: `type` is in the list
#: and `riskType` is not the word `type`. That screen rendered the stored `RiskRegisterType` at an
#: Arabic reader **four lines from the `<select>` that translates the identical values** — the
#: identical defect `/vendors`, `/settings/insurance-lines` and `/transaction-monitoring` each
#: carried, found three times by reading and missed here by a matcher with a spelling list.
#:
#: ⚠️ THIS GATE'S OWN HEADER PREDICTED IT, in the other direction: the `fieldErrorsByName.currency`
#: row says «the next map keyed by field name would be spelled differently and slip through, where
#: a declared row has to be read». A name list is the same trap facing the other way.
#:
#: ⛔ The suffixes are CAPITALISED, which is what keeps this narrow: `lowerCamel` means a word
#: boundary, so `riskType`/`policyStatus`/`dataClassification` match while `prototype`, `keystate`
#: and `methodical` cannot. ⛔ And `Key` is deliberately ABSENT from the suffix list — `foreignKey`,
#: `rowKey` and `cacheKey` are React keys and map keys rather than stored classifications, and the
#: bare `key` in `FIELDS` already catches the real case.
#: ⛔ AND `Stage` IS OUT, which the first run of the widened matcher proved. `Pipeline`'s
#: `{row.daysInStage}` and `{labels.daysInStage}` both end in it — and a days-in-stage figure is a
#: NUMBER, not a classification, so both were false hits on the primitive this gate already
#: declares two correct renders for. The bare `stage` in `FIELDS` catches the real case
#: (`{row.stage}`), which is why nothing is lost. Same reasoning as `Key`: a suffix is only safe
#: here if every field ending in it is a stored classification.
SUFFIXES = (
    "Type|Status|Tier|Category|Kind|Severity|Classification|Mode|Source|Unit|Currency"
    "|Frequency|Method|Basis|Channel"
)
def _printable(text: str) -> str:
    """Source text, safe for THIS console.

    🔴 THIS GATE CRASHED WITHOUT IT, the moment the widened matcher had a real finding to
    report. `/internal-controls` renders `{v.entityType} − {v.entityId}` with a U+2212 MINUS SIGN,
    and this host's console is cp1252: `print` raised `UnicodeEncodeError` and took the whole run
    with it, so the gate exited non-zero with a traceback instead of a finding. That is the
    recorded cp1252 fault arriving in a gate's OWN output, and a gate that cannot print its
    finding is a gate that cannot report.

    ⛔ Not fixed by re-encoding stdout, which leaves the next gate here to find it again: the
    SOURCE LINE is the only untrusted text, so it is the only thing made safe.
    """
    enc = sys.stdout.encoding or "utf-8"
    return text.encode(enc, "replace").decode(enc, "replace")


RENDER = re.compile(
    r"(?<![=\w])\{(\w+)\.((?:" + FIELDS + r")|(?:\w+(?:" + SUFFIXES + r")))\}"
)

# site -> why this render is correct. ⛔ A row here is a claim about the DATA.
DECLARED = {
    "components/ui/Pipeline.tsx:{row.stage}": (
        "the caller passes a ReactNode — usually a `Badge` it has already worded. A primitive that "
        "translated what it was handed would be deciding vocabulary for sixty screens."
    ),
    "components/ui/Pipeline.tsx:{labels.stage}": (
        "a column HEADING the caller supplies from the dictionary, which is what `PipelineLabels` "
        "is for."
    ),
    "components/quotation/QuotationsSection.tsx:{fieldErrorsByName.currency}": (
        "⚠️ A FALSE HIT OF THE FIELD-NAME KIND, AND WORTH A ROW RATHER THAN A WIDER PATTERN. The "
        "`currency` here is the FIELD's own name used as a map key — `fieldErrorsByName` is keyed "
        "by field — so what renders is that field's refusal SENTENCE, already in the reader's "
        "language. ⛔ Narrowing the pattern to exclude `fieldErrors*` was considered and refused: "
        "the next map keyed by field name would be spelled differently and slip through, where a "
        "declared row has to be read."
    ),
    # ── 🔴 THE NINE DECISION-49 FALLBACKS, ADDED 2026-12-11 WHEN THE MATCHER WIDENED ─────────
    #
    # `FIELDS` was a closed set of whole field names, so `riskType`, `legalBasis`, `listSource`,
    # `matchType`, `recordCategory` and `changeType` all slipped past it. Widening it to catch any
    # field ENDING in one of those words surfaced fourteen sites at once, and they split cleanly:
    #
    #   * FIVE had a label map in `ENUM_LABEL` already and were FIXED — `{r.riskType}`,
    #     `{r.legalBasis}` twice, `{r.listSource}` and `{e.changeType}`. Their Arabic had been in
    #     the dictionary all along, which is the `/vendors` class exactly.
    #   * NINE are below. Every one is a value with NO label map and an OPEN set, rendered through
    #     decision 49's declared fallback: as stored, in monospace, under its own tooltip, visibly
    #     machine text rather than dressed up as a name.
    #
    # ⛔ A row here is a claim about the DATA, so each says what the value IS and why no word can
    # be written for it. ⛔ And none of them is an amnesty: a label map arriving for any of these
    # makes its row stale, which this gate refuses in the other direction.
    "app/(app)/audit-trail/page.tsx:{r.entityType}": (
        "`AuditLogEntry.entityType` is a bare `String` with no enum behind it — that screen's own "
        "comment records the measurement, and §3 finding 9 settled it: a closed list would make "
        "the field NARROWER than the data it searches. This is the UNLABELLED branch; the labelled "
        "one goes through `WORKFLOW_ENTITY_LABEL` four lines above."
    ),
    "app/(app)/internal-controls/page.tsx:{v.entityType}": (
        "the same open `entityType`, in the same unlabelled branch, under its own "
        "`atEntityTypeUnlabelled` tooltip. ⚠️ THREE SCREENS SHARE THIS VALUE and all three carry "
        "the same fallback, which is why they are three rows rather than one: a row names a SITE, "
        "and a shared reason is still a reason each site has to earn."
    ),
    "app/(app)/sla-dashboard/page.tsx:{r.entityType}": (
        "the same open `entityType`, same unlabelled branch. The SLA dashboard reads the identical "
        "workflow-entity column as `/audit-trail`."
    ),
    "app/(app)/transaction-monitoring/page.tsx:{r.patternType}": (
        "`TransactionMonitoringAlert.patternType` is a free `String` whose five values live only in "
        "a schema doc comment, so a SIXTH is representable today and "
        "`ENUM_LABEL.TransactionMonitoringPattern[x]` would be `undefined` for it — which is the "
        "notification-bell defect, an AML alert with no words at all. This is the branch "
        "`isDeclaredTransactionPattern` narrows to; the labelled one is two lines above."
    ),
    "app/(app)/screening-matches/page.tsx:{r.matchType}": (
        "`ScreeningMatch.matchType` is a bare `string` with NO label map and no enum — the matcher "
        "writes what it matched on — so there is nothing to look up, and a word invented here "
        "would be the product naming somebody else's algorithm."
    ),
    # 🔴 FOUR ROWS LEFT HERE ON 22 DECEMBER 2026 — WALK FINDING M16, and the gate's own
    # reverse-direction check is what removed them.
    #
    # They declared `{n|r|x|s.recordCategory}` as correct renders on `/retention-disposal`, with
    # the reason that the set is OPEN and «inventing Arabic for every Prisma model would be a
    # vocabulary nobody decided». Every clause of that was true, and the OWNER then read the
    # screen and said «Category names in Arabic». ⟶ The nine the product SHIPS are named, the four
    # render sites became one `CategoryName` component, and these four declarations stopped
    # matching anything — which this gate reported BY NAME rather than letting them sit as
    # dormant exemptions outliving their reason.
    #
    # ⚠️ The open-set half survives, one row down: a category an OFFICE named itself still
    # renders as stored.
    #
    # ⚠️ AND NO ROW REPLACES THEM, WHICH IS A MEASUREMENT RATHER THAN AN OMISSION. The fallback
    # still renders the stored word — a category an OFFICE named itself keeps `machineTextStyle`
    # — but it does so as `{value}`, a PROP inside `CategoryName`, and this gate's matcher reads
    # a MEMBER ACCESS on a row. Measured after the change: 9 rendered stored values, 0 undeclared.
    # ⛔ Said here rather than left silent: the gate's population genuinely shrank by four, and a
    # reader who finds that suspicious is right to — it shrank because four renders became one
    # component, not because an exemption was quietly widened.
    "components/policy/PolicyCheckingBlock.tsx:{row.key}": (
        "`CoverageFieldRow.key`'s own docblock: «The item's name exactly as stored — Arabic in the "
        "demo data, an office's own word elsewhere». Decision 192 ruling 6 shows a name as entered, "
        "so wording it would rename the office's own coverage item."
    ),
}


def blank(m: "re.Match[str]") -> str:
    return "".join("\n" if c == "\n" else " " for c in m.group(0))


def sweep(root: pathlib.Path) -> list[tuple[str, int, str, str]]:
    hits = []
    for path in sorted(root.rglob("*.tsx")):
        rel = str(path).replace("\\", "/")
        if "/.next/" in rel or "/e2e/" in rel:
            continue
        src = io.open(path, encoding="utf-8").read()
        src = re.sub(r"/\*.*?\*/", blank, src, flags=re.S)
        src = re.sub(r"//[^\n]*", blank, src)
        for m in RENDER.finditer(src):
            line_start = src.rfind("\n", 0, m.start()) + 1
            line_end = src.find("\n", m.start())
            line = src[line_start : line_end if line_end != -1 else len(src)].strip()
            # ⚠️ A TEMPLATE LITERAL IS NOT A RENDER. `` key={`${e.kind}-${e.id}`} `` reaches a React
            # key or a `data-testid`, never the screen — and it is the single largest source of
            # false hits, nine of eleven when this was first measured.
            if "`" in line:
                continue
            hits.append((rel, src[: m.start()].count("\n") + 1, m.group(0), line[:110]))
    return hits


def key_of(rel: str, what: str) -> str:
    return "%s:%s" % (rel.replace("apps/web/", ""), what)


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        import tempfile

        cases = [
            ("a rendered stored value is a finding", "<Td>{row.status}</Td>", 1),
            ("an attribute is not", '<Tr data-x={row.status}>', 0),
            ("a `<select>` value is not", '<select value={draft.category}>', 0),
            ("a template literal is not", "<Tr key={`${r.kind}-${r.id}`}>", 0),
            ("a sentence field is not in the population", "<Td>{row.description}</Td>", 0),
        ]
        passed = 0
        for title, source, expected in cases:
            with tempfile.TemporaryDirectory() as tmp:
                d = pathlib.Path(tmp)
                io.open(d / "probe.tsx", "w", encoding="utf-8").write(source)
                got = len(sweep(d))
            ok = got == expected
            passed += 1 if ok else 0
            print("  %-4s %s (expected %d, got %d)" % ("ok" if ok else "FAIL", title, expected, got))
        print("\n  self-test: %d/%d" % (passed, len(cases)))
        return 0 if passed == len(cases) else 1

    hits = sweep(WEB)
    seen = set()
    undeclared = []
    for rel, line, what, text in hits:
        k = key_of(rel, what)
        seen.add(k)
        if k not in DECLARED:
            undeclared.append((k, line, text))

    print()
    print("  rendered stored values        %d" % len(hits))
    print("  declared as correct           %d" % len(DECLARED))
    print("  UNDECLARED                    %d" % len(undeclared))
    for k, line, text in undeclared:
        # 🔴 THE LINE IS PRINTED THROUGH THE CONSOLE'S OWN ENCODING, AND THIS GATE CRASHED WITHOUT
        # IT — found 2026-12-11 (message 70 §5), the moment the widened matcher had a real finding
        # to report.
        #
        # `/internal-controls` renders `{v.entityType} − {v.entityId}` with a U+2212 MINUS SIGN,
        # and this host's console is cp1252: `print` raised `UnicodeEncodeError` and took the whole
        # run with it, so the gate exited non-zero with a traceback instead of a finding. That is
        # the recorded cp1252 fault arriving in a gate's OWN output, and a gate that cannot print
        # its finding is a gate that cannot report.
        #
        # ⛔ Not fixed by re-encoding stdout, which leaves the next gate here to find it again: the
        # SOURCE LINE is the only untrusted text, so it is the only thing made safe.
        print("    %s  L%d  %s" % (k, line, _printable(text)))
    print()

    if "--check" not in argv:
        return 0

    errors = []
    for k, line, text in undeclared:
        errors.append(
            "%s at line %d renders a STORED value. Word it through `ENUM_LABEL` with "
            "`lookupOptional` and the stored value as the fallback — a missing label renders "
            "NOTHING, and an empty cell reads as «this record has no value», which is worse than "
            "the token. If the value really is a name shown as entered (decision 192 ruling 6), "
            "declare it here with what the value IS. Line: %s" % (k, line, text)
        )
    for k, why in DECLARED.items():
        if k not in seen:
            errors.append(
                "%s is declared as a correct render and no longer occurs — remove the row in the "
                "commit that changed it, so a dormant exemption cannot outlive its reason. Its "
                "stated reason was: %s" % (k, why)
            )

    if errors:
        print("REFUSED:")
        for e in errors:
            # ⚠️ SAME CONSOLE-ENCODING GUARD AS THE LISTING ABOVE, AND IT WAS NEEDED TWICE: the
            # refusal text QUOTES the offending source line, so the U+2212 that crashed the listing
            # crashed the refusal too. One encode-safe helper would have been tidier; two call
            # sites is what the file has, and both are on untrusted source text.
            print("  - %s" % _printable(e))
        return 1

    print("  OK: no stored value is rendered raw, and every declared render still occurs.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
