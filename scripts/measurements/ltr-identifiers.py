# -*- coding: utf-8 -*-
r"""A PHONE, AN E-MAIL OR A REFERENCE DRAWN WITHOUT `Ltr` READS BACKWARDS. Budget: ZERO.

## WHY THIS GATE EXISTS — OWNER DECISION 233, POINT 3 (27 DECEMBER 2026)

  > «الأرقام والبريد والمراجع من اليسار إلى اليمين في كل مكان تُرسَم فيه، لا في المواضع المسمّاة
  >  وحدها.»

Module 13 part 0 built `components/ui/Ltr` and `ltrIsolate` and put them on the places the walk
had named. The answer to question 13 is «everywhere», and «everywhere» is a population nobody
can hold by hand: the next screen that draws `policy.policyNumber` in a bare `<bdi>` shows
«962795469413+» again, and `toHaveText` cannot see it — the string is the same, only the place
each character is DRAWN differs. So the population is held here, at zero.

## WHAT IT READS

Every `.tsx` under `apps/web/app` and `apps/web/components`, comments stripped. A SITE is a
member access whose last name is an identifier BY THIS CODEBASE'S OWN NAMING — `…Phone`,
`…Email`, `…Reference`, `…Number` (a policy, claim, licence, registration … number; never a
`versionNumber` or a `lineNumber`, which are counts), `…RegistrationNo`, `…Ref` of a decision or
an article, `iban`, `nationalId` — standing where it is DRAWN:

  1. a JSX child            `<Td>{r.policyNumber ?? …}</Td>`, `<bdi>{entry.companyPhone}</bdi>`
  2. a parameter of `t()`   `t('m6PrHistoryRow', { الرقم: entry.referenceNumber })`
  3. a display key          `name: policy.policyNumber ?? …`, `meta: item.subjectEmail`
  4. a drawn string prop    `title={policy.policyNumber ?? …}`
  5. a display fallback     `claim.policyNumber ?? t('commonNameNotResolved'),`

and it is a FINDING unless it is inside `<Ltr>…</Ltr>` or inside `ltrIsolate(…)` /
`ltrIsolateOrNull(…)` / `textIsolate(…)`, or — for a display key — the same object says `ltr:` on that line or one
of the two after it: a list row, a breadcrumb and a picker option each take that flag and draw
the name through `Ltr` themselves. A bare `<bdi>` is NOT enough: it takes its direction from the
first strong character, and a phone number has none.

## WHAT IT DELIBERATELY DOES NOT READ, SAID RATHER THAN HIDDEN

  - A VALUE IN A BOX (`value={draft.email}`), an address (`href=`), a key, a `data-` attribute:
    none is prose in an Arabic line, and an isolate mark typed into a box would be SAVED.
  - A LABEL (`labels.quotationNumber`): the words that NAME a box, kept in an object called
    `labels`, are not the value.
  - A NAME FOR ASSISTIVE TECHNOLOGY (`tabStripLabel=`, `aria-label=`): an isolate mark there is
    read out or matched by a test, and nothing is drawn.
  - A CONDITION (`row.phone ? … : …`, `x.email !== null`): asking whether a value exists draws
    nothing.
  - A value carried through a VARIABLE (`const ref = row.policyNumber; … {ref}`). The gate reads
    names where they are drawn and cannot follow an assignment — the same limit
    `numeric-placeholders.py` states about a figure's type. The live geometry test in
    `e2e/module-13-part-0.spec.ts` is what sees a value however it arrived.

## THE DECLARED EXCEPTIONS

`EXCEPTIONS` names a file and the text of the line, with the reason. An exception that no longer
matches a site FAILS — a stale declaration is a finding in the other direction.

    python scripts/measurements/ltr-identifiers.py              # report
    python scripts/measurements/ltr-identifiers.py --check      # gate, for CI
    python scripts/measurements/ltr-identifiers.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
ROOTS = ("app", "components")
BUDGET = 0

# ── which names are identifiers ──────────────────────────────────────────────────────────────

# `…Number` that is a COUNT or a position, not a reference somebody reads out.
# `sourceReference` is a SENTENCE: where a legal value was read («الجريدة الرسمية، العدد 6048 …»),
# Arabic prose that a left-to-right box would put its full stop on the wrong side of. Measured
# on `packages/db/prisma/seed-data/legal-values.ts` before the first draft of this guard wrapped it.
PROSE_NAMES = {"sourceReference"}
COUNT_NUMBERS = re.compile(
    r"^(?:version|textVersion|line|page|sequence|step|row|round|attempt|instalment|installment)Number$",
    re.I,
)
IDENTIFIER_NAME = re.compile(
    r"^(?:"
    r"[A-Za-z]*(?:Phone|Mobile|Email|Reference|ReferenceNumber|RegistrationNo|EstablishmentNo)"
    r"|phone|mobile|email|reference|iban|nationalId|fromAddress"
    r"|[A-Za-z]*Number"
    r"|[A-Za-z]*(?:article|Article|decision|Decision|gazette|Gazette)Ref"
    r")$"
)


def is_identifier(name: str) -> bool:
    if name in PROSE_NAMES:
        return False
    return bool(IDENTIFIER_NAME.match(name)) and not COUNT_NUMBERS.match(name)


# `row.policyNumber`, `file.adjuster?.licenceNumber`, `c.missing!.phone`
ACCESS = re.compile(r"\b[A-Za-z_$][\w$]*(?:\s*[?!]?\.\s*[A-Za-z_$][\w$]*)*\s*[?!]?\.\s*([A-Za-z_$][\w$]*)\b")

# What follows an access that only ASKS about the value and draws nothing.
CONDITION_AFTER = re.compile(
    r"^\s*(?:\?(?![?.])|&&|\|\||[!=]==?|\.length\b|\)\s*(?:\?(?![?.])|&&|\|\|)|\s*$)"
)
# … but `x.phone ?? t('…')` DRAWS it, and so does a trailing `.trim()`.
HARMLESS_CALLS = re.compile(r"^(?:\s*\.(?:trim|toString|toUpperCase|toLowerCase)\(\))+")

DISPLAY_KEY = re.compile(
    r"\b(?:name|meta|label|title|subtitle|description|detail|primary|secondary|heading|caption)\s*:\s*$"
)
TERM_VALUE = re.compile(r"\bterm\s*:.*\bvalue\s*:\s*(?:\w+\()?$")
DRAWN_PROP = re.compile(r"(?<![\w-])(?:title|heading|label|description|subtitle|caption)=$")
JSX_CHILD_BEFORE = re.compile(r"(?:^\s*|>\s*)$")
OBJECT_KEY_AFTER = re.compile(r"\s*[\w$\u0600-\u06FF]+\s*:")
LTR_FLAG = re.compile(r"\bltr\s*:\s*(?!\s|false\b)")
LABEL_RECEIVER = re.compile(r"^(?:labels?|LABELS?|\w*Labels|\w*_LABEL)\b")
FALLBACK_TO_WORD = re.compile(r"^\s*\?\?\s*t\(")

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")
# Quoted strings on one line, blanked to the same length so a `(` inside one is not a call.
QUOTED = re.compile(r"'(?:[^'\\\n]|\\.)*'|\"(?:[^\"\\\n]|\\.)*\"")

T_CALL = re.compile(r"(?<![\w$.])t\($")
# `invoiceNumberText` words the series and isolates the figure itself (lib/finance/invoice-number.ts).
ISOLATE_CALL = re.compile(r"\b(?:ltrIsolate(?:OrNull)?|textIsolate|invoiceNumberText)\($")
LTR_OPEN = re.compile(r"<Ltr\b[^>]*>")
LTR_CLOSE = "</Ltr>"

# (file, text the line contains) → why it is not a finding.
_FIELD_HELPER = (
    "drawn through this screen's own `field(label, value, ltr)` helper, whose third argument "
    "`true` wraps the value in `Ltr` — the declaration names the call WITH its `true`, so the "
    "flag taken off makes the line a finding again"
)
_ARTICLE_REF = (
    "an article's reference — «22/د» — is a number AND an Arabic letter, read right to left with "
    "the line it stands in: isolated left to right it is drawn «د/22», which is another article"
)
EXCEPTIONS: dict[tuple[str, str], str] = {
    ("components/staff/VacancyWindow.tsx", "{ المادة: view.articleRef }"): _ARTICLE_REF,
    ("app/(app)/company-record/page.tsx", "field('companyTaxNumber', record.identity.taxNumber, true)"): _FIELD_HELPER,
    ("app/(app)/company-record/page.tsx", "field('companyPhone', record.identity.phone, true)"): _FIELD_HELPER,
    ("app/(app)/company-record/page.tsx", "field('companyEmail', record.identity.email, true)"): _FIELD_HELPER,
    ("app/(app)/company-record/page.tsx", "field('companyQuotationEmail', record.identity.quotationEmail, true)"): _FIELD_HELPER,
    ("app/(app)/company-record/page.tsx", "field('companyClaimsEmail', record.identity.claimsEmail, true)"): _FIELD_HELPER,
    ("app/(app)/insurers/[id]/page.tsx", "field('insDetailPhoneLabel', insurer.companyPhone, true)"): _FIELD_HELPER,
    ("app/(app)/insurers/[id]/page.tsx", "field('insDetailEmailLabel', insurer.companyEmail, true)"): _FIELD_HELPER,
}


def say(line: str = "") -> None:
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def strip_comments(text: str) -> str:
    """Comments out, newlines kept — every finding reports a line number."""
    text = BLOCK.sub(lambda m: "\n" * m.group(0).count("\n"), text)
    return LINE.sub("", text)


def blank_strings(text: str) -> str:
    return QUOTED.sub(lambda m: m.group(0)[0] + " " * (len(m.group(0)) - 2) + m.group(0)[-1], text)


def call_spans(text: str) -> tuple[list[bool], list[bool]]:
    """For every character: is it inside a `t(…)` call, and inside `ltrIsolate(…)` or `<Ltr>`?"""
    in_t = [False] * len(text)
    in_ltr = [False] * len(text)
    stack: list[str] = []
    ltr_depth = 0
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "(":
            head = text[max(0, i - 24) : i + 1]
            if ISOLATE_CALL.search(head):
                stack.append("ltr")
            elif T_CALL.search(head):
                stack.append("t")
            else:
                stack.append("")
        elif ch == ")":
            if stack:
                stack.pop()
        elif ch == "<":
            opened = LTR_OPEN.match(text, i)
            if opened:
                ltr_depth += 1
            elif text.startswith(LTR_CLOSE, i) and ltr_depth > 0:
                ltr_depth -= 1
        in_t[i] = "t" in stack
        in_ltr[i] = ltr_depth > 0 or "ltr" in stack
        i += 1
    return in_t, in_ltr


def outer_brace(before: str) -> int | None:
    """Where the outermost `{` still open at the end of `before` stands, or None."""
    stack: list[int] = []
    for index, ch in enumerate(before):
        if ch == "{":
            stack.append(index)
        elif ch == "}" and stack:
            stack.pop()
    return stack[0] if stack else None


def sites(source: str) -> list[tuple[int, str, str]]:
    """(line number, the line, the identifier's name) for every UNWRAPPED drawn identifier."""
    body = strip_comments(source)
    masked = blank_strings(body)
    in_t, in_ltr = call_spans(masked)
    out: list[tuple[int, str, str]] = []
    offset = 0
    lines = masked.split("\n")
    for number, line in enumerate(lines, start=1):
        seen = False
        for match in ACCESS.finditer(line):
            name = match.group(1)
            if not is_identifier(name):
                continue
            start, end = match.start(), match.end()
            if in_ltr[offset + start]:
                continue
            if LABEL_RECEIVER.match(match.group(0)):
                continue
            before = line[:start]
            after = HARMLESS_CALLS.sub("", line[end:])
            # A call on the value (`.includes(`, `.localeCompare(`) is a computation, not a drawing.
            if re.match(r"\s*\.\s*[A-Za-z_$][\w$]*\s*\(", after):
                continue
            fallback = bool(FALLBACK_TO_WORD.match(after))
            if not fallback and CONDITION_AFTER.match(after) and after.strip() != "":
                continue
            # Unwrap what stands between the opening and the value: `text(`, a `${`, a `!`.
            lead = re.sub(r"(?:[\w$.]+\(|\$\{|`[^`]*|\(|\s|!)+$", "", before)
            brace = outer_brace(before)
            jsx_child = (
                brace is not None
                and bool(JSX_CHILD_BEFORE.search(before[:brace]))
                and not OBJECT_KEY_AFTER.match(before[brace + 1 :] + line[start:])
            )
            drawn_prop = brace is not None and bool(DRAWN_PROP.search(before[:brace]))
            # Any other attribute — a value in a box, an address, a name for assistive
            # technology — is not prose in an Arabic line.
            if brace is not None and before[:brace].rstrip().endswith("=") and not drawn_prop:
                continue
            display_key = bool(DISPLAY_KEY.search(lead)) or bool(TERM_VALUE.search(lead))
            if (
                display_key
                and not in_t[offset + start]
                and any(LTR_FLAG.search(l) for l in lines[number - 1 : number + 2])
            ):
                continue
            drawn = (
                in_t[offset + start] or fallback or jsx_child or display_key or drawn_prop
            )
            if drawn and not seen:
                out.append((number, body.split("\n")[number - 1].strip(), name))
                seen = True
        offset += len(line) + 1
    return out


def files() -> list[pathlib.Path]:
    out: list[pathlib.Path] = []
    for root in ROOTS:
        base = WEB / root
        if base.exists():
            out.extend(p for p in base.rglob("*.tsx") if ".next" not in p.parts)
    return sorted(out)


def findings() -> list[str]:
    population = files()
    if not population:
        return ["apps/web holds no screen this gate can read."]
    out: list[str] = []
    used: set[tuple[str, str]] = set()
    for path in population:
        where = path.relative_to(WEB).as_posix()
        for number, line, name in sites(path.read_text(encoding="utf-8")):
            excused = [key for key in EXCEPTIONS if key[0] == where and key[1] in line]
            if excused:
                used.update(excused)
                continue
            out.append(
                "%s:%d — `%s` is drawn without `Ltr`. A value that starts with a digit or a sign "
                "has no direction of its own and an Arabic line re-orders it. Wrap it in "
                "`<Ltr>…</Ltr>` (components/ui/Ltr), or `ltrIsolate(…)` where the slot takes a "
                "string.  ⟶  %s" % (path.as_posix(), number, name, line[:110])
            )
    for key in sorted(set(EXCEPTIONS) - used):
        out.append(
            "EXCEPTIONS names %s «%s» and no such site is drawn any more — remove the declaration."
            % key
        )
    return out


def report() -> None:
    found = findings()
    say("ltr identifiers — %d screen file(s), budget %d" % (len(files()), BUDGET))
    if found:
        say()
        for f in found:
            say("  - %s" % f)
    say()
    say("%d finding(s), budget %d" % (len(found), BUDGET))


def self_test() -> int:
    cases = [
        ("<bdi>{entry.companyPhone}</bdi>", True, "a phone in a bare bdi"),
        ("<Td>{r.policyNumber ?? t('policiesNoNumberYet')}</Td>", True, "a policy number in a cell"),
        ("  {invoice.policyNumber ?? t('commonEmptyField')}", True, "a JSX child on its own line"),
        ("{t('m6PrHistoryRow', { الرقم: entry.referenceNumber })}", True, "a reference as a t() parameter"),
        ("{t('m10SourceLine', { المصدر: row.sourceReference })}", False, "a source sentence is Arabic prose"),
        ("t('emailConnectedTo', {\n  address: status.connectedEmail ?? '',\n})", True, "a t() parameter on a later line"),
        ("name: policy.policyNumber ?? t('policiesNoNumberYet'),", True, "a display key"),
        ("meta: item.subjectEmail,", True, "an e-mail as a row's meta"),
        ("{ term: t('insAgrReferenceLabel'), value: text(v.agreementReference) },", True, "a term/value pair"),
        ("<PageHeader title={policy.policyNumber ?? t('poldPolicyDetails')} />", True, "a drawn string prop"),
        ("tabStripLabel={policy.policyNumber ?? ''}", False, "a name for assistive technology"),
        ("name: policy.policyNumber ?? t('policiesNoNumberYet'),\n  ltr: policy.policyNumber !== null,", False, "a display key whose row says ltr"),
        ("name: policy.policyNumber ?? t('policiesNoNumberYet'),\n  ltr: false,", True, "a display key whose row says ltr: false"),
        ("<Field label={labels.quotationNumber} name=\"quotationNumber\" required>", False, "the words that name a box"),
        ("claim.policyNumber ?? t('commonNameNotResolved'),", True, "a display fallback in a cell list"),
        ("{entry.paymentReference ? ` · ${entry.paymentReference}` : ''}", True, "a reference inside a template in a child"),
        ("<Ltr>{entry.companyPhone}</Ltr>", False, "wrapped in Ltr"),
        ("<Ltr>\n  {row.policyNumber}\n</Ltr>", False, "wrapped in Ltr over three lines"),
        ("name: ltrIsolate(policy.policyNumber ?? t('policiesNoNumberYet')),", False, "isolated in a string slot"),
        ("{t('x', { الرقم: ltrIsolate(entry.referenceNumber) })}", False, "isolated inside t()"),
        ("{t('x', { النسخة: textIsolate(row.backupReference) })}", False, "a reference a person words, isolated by its first letter"),
        ("{invoiceNumberText(invoice.invoiceNumber, t)}", False, "worded by the helper that isolates it"),
        ("value={draft.email}", False, "a value in a box"),
        ("href={`mailto:${entry.companyEmail}`}", False, "an address in an href"),
        ("{row.policyNumber ? (", False, "a condition draws nothing"),
        ("{entry.companyPhone !== null && (", False, "a comparison draws nothing"),
        ("<Td>{row.versionNumber}</Td>", False, "a version number is a count"),
        ("<Td>{row.textVersionNumber}</Td>", False, "a text's version number is a count"),
        ("<Td>{row.customerName}</Td>", False, "a name is not an identifier"),
        ("email: draft.email.trim(),", False, "a payload being built"),
    ]
    failures = 0
    for source, should_fail, label in cases:
        hit = bool(sites(source))
        if hit != should_fail:
            say("  SELF-TEST FAILED: %s (%s)" % (label, source.replace("\n", " ⏎ ")))
            failures += 1
        else:
            say("  ok  %s" % label)

    commented = "/*\n * it used to read <bdi>{entry.companyPhone}</bdi> here.\n */\n"
    if sites(commented):
        say("  SELF-TEST FAILED: a site inside a comment is counted")
        failures += 1
    else:
        say("  ok  a site inside a comment is not counted")

    numbered = sites("/* a\n b */\n\n<bdi>{row.phone}</bdi>\n")
    if [n for n, _, _ in numbered] != [4]:
        say("  SELF-TEST FAILED: the finding is not on its own line number")
        failures += 1
    else:
        say("  ok  a finding reports its own line")

    # THE PLANT, both directions, on a real file: the wrapper taken OFF a shipped site must be
    # found, and the file as shipped must be clean.
    plant = WEB / "components/insurer/InsurerDirectoryPanel.tsx"
    if not plant.exists():
        say("  SELF-TEST FAILED: the plant file is gone (%s)" % plant.as_posix())
        failures += 1
    else:
        shipped = plant.read_text(encoding="utf-8")
        if sites(shipped):
            say("  SELF-TEST FAILED: the plant file is not clean as shipped")
            failures += 1
        elif "<Ltr>{entry.companyPhone}</Ltr>" not in shipped:
            say("  SELF-TEST FAILED: the plant's anchor is gone — it would prove nothing")
            failures += 1
        else:
            broken = shipped.replace(
                "<Ltr>{entry.companyPhone}</Ltr>", "<bdi>{entry.companyPhone}</bdi>"
            )
            found = sites(broken)
            if len(found) != 1 or found[0][2] != "companyPhone":
                say("  SELF-TEST FAILED: the planted bare <bdi> was not found by name")
                failures += 1
            else:
                say("  ok  the plant: a wrapper taken off a shipped phone is found by name")

    # THE DECLARATIONS, both directions: every one still excuses a real site (a stale one is a
    # finding — `findings()` reports it), and the same call WITHOUT its `true` is not excused.
    excused = "{field('companyPhone', record.identity.phone, true)}"
    bare = "{field('companyPhone', record.identity.phone)}"
    key = ("app/(app)/company-record/page.tsx", "field('companyPhone', record.identity.phone, true)")
    if key not in EXCEPTIONS or not sites(excused) or key[1] in bare:
        say("  SELF-TEST FAILED: the declared exception does not name the call with its flag")
        failures += 1
    else:
        say("  ok  a declared exception names the call WITH its flag, and only that")

    say()
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    if "--check" in sys.argv:
        found = findings()
        for f in found:
            say("  - %s" % f)
        say("%d finding(s), budget %d" % (len(found), BUDGET))
        raise SystemExit(1 if len(found) > BUDGET else 0)
    report()
