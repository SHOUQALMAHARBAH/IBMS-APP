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
RENDER = re.compile(r"(?<![=\w])\{(\w+)\.(" + FIELDS + r")\}")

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
        print("    %s  L%d  %s" % (k, line, text))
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
            print("  - %s" % e)
        return 1

    print("  OK: no stored value is rendered raw, and every declared render still occurs.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
