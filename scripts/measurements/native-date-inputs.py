"""EVERY DATE IN THE PRODUCT GOES THROUGH ONE PRIMITIVE. Budget: ZERO.

## WHY THIS GATE EXISTS

Owner decision 199 ruling 2 item 12: *«Date fields show `mm/dd/yyyy`: use the design-system
`DateField` everywhere (sweep all native date inputs).»* Message 72 did the sweep — 53 sites —
and reported the row done. On 14 December the coordinator opened the proof shot of `/audit-trail`
and read two date fields showing `mm/dd/yyyy` and `03/04/2026`.

⟶ Both of those ARE the primitive. `DateField`/`DateInput` wrap `<input type="date">` deliberately,
  and their own headers argue it at length: a hand-built calendar would have to invent the Arabic
  month and weekday vocabulary, which decision 125 forbids. The browser renders the placeholder in
  ITS OWN order, which no page setting reaches — measured in Chromium with `lang` unset, `en-GB`
  and `ar-JO`, all three identical. So what the primitive adds is the ECHO: the chosen day printed
  through `formatDate` in the shape decision 156 ruled, so `03/04` cannot be read as 4 March when
  3 April was meant.

**So the sweep was right and nothing holds it.** A new screen written next month with a bare
`<input type="date">` or a `<TextInput type="date">` loses the echo, and nothing fails. That is
what this is: the sweep, turned into a floor.

## WHAT IT REFUSES

  1. `type="date"` anywhere outside the ONE primitive file.
  2. A TEXT input wearing a date placeholder — `/dashboards/policy` had two, carrying a
     «YYYY-MM-DD» hint, and a reader cannot tell those from a date control except by the calendar
     not opening.

## ⛔ COMMENTS ARE STRIPPED FIRST, AND THAT IS NOT OPTIONAL

This repository has paid for the comment-quotes-the-pattern class SIX times — five in
`check:raw-controls`, once in `template-adoption.py`, once in `check:css-properties`. Measured
here before the stripper existed: of the 12 `type="date"` occurrences outside the primitive,
**ALL TWELVE were comments** explaining why the primitive is shaped as it is. A gate that counted
those would refuse the branch that wrote the explanation.

Newlines are KEPT when stripping, because every finding is reported with a line number.

    python scripts/measurements/native-date-inputs.py              # report
    python scripts/measurements/native-date-inputs.py --check      # gate, for CI
    python scripts/measurements/native-date-inputs.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")

# The ONE file allowed to render a native date control. `DateField` and `DateInput` both live here
# and both carry the echo; splitting them into two files would make this a list of two, which is
# the first step towards a list of ten.
PRIMITIVE = pathlib.Path("apps/web/components/ui/DateField.tsx")

# Where product screens live. ⛔ `e2e/` is NOT in the population: a spec DRIVING a date control is
# not a screen rendering one, and `page.fill('input[type=date]')` is how these get tested.
ROOTS = ("app", "components", "lib")

# Budget ZERO, and it is not a ratchet. A date control either goes through the primitive or it
# does not; there is no inherited population to work down, because message 72 already swept it.
BUDGET = 0

NATIVE = re.compile(r"""type\s*=\s*(?:["']date["']|\{\s*['"]date['"]\s*\})""")

# A text box wearing a date's clothes. Six of these shipped across four dashboards -- `<TextInput>`
# carrying `dashDatePlaceholder`, whose value IS `YYYY-MM-DD` -- indistinguishable from a date
# field except that no calendar opens, no ceiling applies and no echo confirms the day.
DATE_SHAPE = re.compile(
    r"YYYY|yyyy|MM/DD|DD/MM|mm/dd|dd/mm|سنة-شهر-يوم"
)

# The literal form: `placeholder="YYYY-MM-DD"`.
DATE_SHAPED_PLACEHOLDER = re.compile(
    r"placeholder\s*=\s*\{?\s*['\"`][^'\"`]*"
    r"(?:YYYY|yyyy|MM/DD|DD/MM|mm/dd|dd/mm|سنة-شهر-يوم)"
    r"[^'\"`]*['\"`]"
)

# And the form that actually shipped: `placeholder={t('someKey')}`, resolved against the dictionary.
PLACEHOLDER_KEY = re.compile(r"placeholder\s*=\s*\{\s*t\(\s*'([A-Za-z0-9_]+)'")


def say(line=""):
    """`print`, on a cp1252 console. The recorded fault; fixed at the print site."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def strip_comments(source: str) -> str:
    """Blank out `//`, `/* */` and `{/* */}`, KEEPING every newline.

    ⚠️ The newlines are load-bearing: every finding below is reported as `file:line`, and a
    stripper that collapsed them would report the wrong line and send the next reader to the wrong
    place. ⛔ Not a parser — a parser is a second TypeScript, and the only thing this needs to know
    is which bytes are not code.
    """
    out = []
    i, n = 0, len(source)
    in_line = in_block = False
    quote = None
    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if in_line:
            if ch == "\n":
                in_line = False
                out.append(ch)
            else:
                out.append(" ")
            i += 1
            continue
        if in_block:
            if ch == "*" and nxt == "/":
                in_block = False
                out.append("  ")
                i += 2
                continue
            out.append("\n" if ch == "\n" else " ")
            i += 1
            continue
        if quote:
            out.append(ch)
            if ch == "\\":
                if i + 1 < n:
                    out.append(nxt)
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in "\"'`":
            quote = ch
            out.append(ch)
            i += 1
            continue
        if ch == "/" and nxt == "/":
            in_line = True
            out.append("  ")
            i += 2
            continue
        if ch == "/" and nxt == "*":
            in_block = True
            out.append("  ")
            i += 2
            continue
        out.append(ch)
        i += 1
    return "".join(out)


def date_shaped_keys(root: pathlib.Path = WEB) -> set[str]:
    """Dictionary keys whose VALUE is a date shape, e.g. `dashDatePlaceholder` = `YYYY-MM-DD`.

    ## 🔴 WHY THE KEY HAS TO BE RESOLVED RATHER THAN MATCHED

    The first version of this gate looked for a date shape in the placeholder LITERAL and reported
    zero — while four dashboards carried six text boxes a reader typed a date into, because their
    placeholder is `{t('dashDatePlaceholder')}` and the shape lives in the dictionary. A matcher
    anchored on the call site measures how a placeholder is WRITTEN rather than what it SAYS, which
    is the `check:route-coverage` lesson in another costume.

    ⟶ The keys are derived from the dictionary, so a SECOND such key cannot slip through by being
      spelled differently — which is the trap `check:rendered-stored-values` recorded in exactly
      these words about a closed list of field names.
    """
    keys: set[str] = set()
    for path in sorted((root / "lib/i18n/translations").glob("*.ts")):
        source = strip_comments(path.read_text(encoding="utf-8"))
        for line in source.splitlines():
            m = re.match(r"\s*([A-Za-z][A-Za-z0-9_]*)\s*:\s*(['\"`])(.*?)\2\s*,?\s*$", line)
            if m and DATE_SHAPE.search(m.group(3)):
                keys.add(m.group(1))
    return keys


def findings(root: pathlib.Path = WEB):
    """Every site, as (path, line, what).

    NON-VACUITY IS THE CALLER'S PROBLEM AND IS CHECKED THERE: a matcher that silently stops
    matching reports zero sites, which is exactly what a clean sweep looks like.
    """
    out = []
    files = []
    for sub in ROOTS:
        files.extend(sorted((root / sub).rglob("*.tsx")))
        files.extend(sorted((root / sub).rglob("*.ts")))
    keys = date_shaped_keys(root)
    for path in files:
        if path == PRIMITIVE:
            continue
        source = strip_comments(path.read_text(encoding="utf-8"))
        for number, line in enumerate(source.splitlines(), start=1):
            if NATIVE.search(line):
                out.append((path, number, "a native date input outside the primitive"))
            if DATE_SHAPED_PLACEHOLDER.search(line):
                out.append((path, number, "a text input wearing a date-shaped placeholder"))
                continue
            m = PLACEHOLDER_KEY.search(line)
            if m and m.group(1) in keys:
                out.append(
                    (
                        path,
                        number,
                        "a text input whose placeholder key %r reads as a date shape" % m.group(1),
                    )
                )
    return out, len(files)


def run_self_test():
    import tempfile

    cases = [
        ('<input type="date" />', True),
        ("<TextInput type='date' />", True),
        ('<TextInput type={"date"} />', True),
        ('<DateInput value={v} onChange={c} />', False),
        ('{/* ⛔ IT IS STILL <input type="date">, and that is a decision */}', False),
        ('// the native type="date" control renders mm/dd/yyyy', False),
        ('/* a block comment naming type="date" twice: type="date" */', False),
        ('<TextInput placeholder="YYYY-MM-DD" />', True),
        ("<TextInput placeholder={t('dashDatePlaceholder')} />", True),
        ("<TextInput placeholder={t('prosnSectorPlaceholder')} />", False),
        ('<TextInput placeholder="اسم العميل" />', False),
    ]

    failed = 0
    with tempfile.TemporaryDirectory() as tmp:
        base = pathlib.Path(tmp)
        for sub in ROOTS:
            (base / sub).mkdir(parents=True, exist_ok=True)
        # A dictionary for `date_shaped_keys` to resolve against. ⚠️ WITHOUT THIS THE KEY CASES
        # PROVE NOTHING: an absent translations directory yields an empty key set, so
        # `placeholder={t('dashDatePlaceholder')}` would pass for the wrong reason -- the gate
        # unable to see it rather than the site being clean.
        (base / "lib/i18n/translations").mkdir(parents=True, exist_ok=True)
        (base / "lib/i18n/translations/probe.ts").write_text(
            "\n".join(
                [
                    "    dashDatePlaceholder: 'YYYY-MM-DD',",
                    "    prosnSectorPlaceholder: 'مثال: الصناعات التحويلية',",
                ]
            ),
            encoding="utf-8",
        )
        for index, (body, must_find) in enumerate(cases):
            probe = base / "app" / ("case%d.tsx" % index)
            probe.write_text(body, encoding="utf-8")
            found = bool(findings(base)[0])
            ok = found == must_find
            if not ok:
                failed += 1
            say("  %s %s" % ("ok  " if ok else "FAIL", body[:62]))
            probe.unlink()

    say("  self-test: %d passed, %d failed" % (len(cases) - failed, failed))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv:
        say("  self-test")
        return run_self_test()

    check = "--check" in sys.argv
    if not PRIMITIVE.is_file():
        say("REFUSED: %s not found -- run this from the repository root." % PRIMITIVE)
        return 1

    # NON-VACUITY, FIRST. Every assertion below reports an empty list on success, so a matcher
    # that broke would print a clean sweep. The FLOOR is that the primitive itself still contains
    # the thing being looked for -- if `NATIVE` stops matching `DateField.tsx`, it has stopped
    # matching everything.
    primitive_source = strip_comments(PRIMITIVE.read_text(encoding="utf-8"))
    native_in_primitive = sum(
        1 for line in primitive_source.splitlines() if NATIVE.search(line)
    )
    if native_in_primitive < 2:
        say("REFUSED: the matcher finds %d native date input(s) in the primitive itself."
            % native_in_primitive)
        say("`DateField` and `DateInput` each render exactly one, so the floor is 2. Fewer")
        say("means the MATCHER broke, which reads exactly like a clean sweep.")
        return 1

    sites, scanned = findings()

    say("native date inputs outside %s" % PRIMITIVE.as_posix())
    say("  files scanned        : %d   (comments stripped first)" % scanned)
    say("  in the primitive     : %d   (the non-vacuity floor is 2)" % native_in_primitive)
    say("  sites found          : %d   (budget %d)" % (len(sites), BUDGET))

    if sites:
        say()
        for path, number, what in sites:
            say("  %s:%d -- %s" % (path.as_posix(), number, what))

    if not check:
        return 0

    say()
    if len(sites) > BUDGET:
        say("FAIL: %d date control(s) do not go through the primitive." % len(sites))
        say()
        say("Use `DateField` (it draws its own label) or `DateInput` (inside a `Field`,")
        say("which already has one). Both carry the ECHO, which is the whole point: the")
        say("browser renders `mm/dd/yyyy` in ITS OWN order and no page setting reaches it,")
        say("so `03/04` is read back as the day it was understood to be.")
        say()
        say("⛔ Do NOT raise the budget. It is zero because message 72 already swept the")
        say("   53 inherited sites; there is no population to work down.")
        return 1

    say("OK: every date control in the product goes through one primitive.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
