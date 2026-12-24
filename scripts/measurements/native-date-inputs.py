"""EVERY DATE IN THE PRODUCT GOES THROUGH ONE PRIMITIVE. Budget: ZERO.

## WHY THIS GATE EXISTS

Owner decision 199 ruling 2 item 12: *«Date fields show `mm/dd/yyyy`: use the design-system
`DateField` everywhere (sweep all native date inputs).»* Message 72 did the sweep — 53 sites —
and reported the row done. On 14 December the coordinator opened the proof shot of `/audit-trail`
and read two date fields showing `mm/dd/yyyy` and `03/04/2026`.

⟶ Both of those ARE the primitive. `DateField`/`DateInput` wrapped `<input type="date">`
  deliberately, and their own headers argued it at length: a hand-built calendar would have to
  invent the Arabic month and weekday vocabulary, which decision 125 forbids. The browser renders
  the placeholder in ITS OWN order, which no page setting reaches — measured in Chromium with
  `lang` unset, `en-GB` and `ar-JO`, all three identical. So what the primitive added was the ECHO.

**So the sweep was right and nothing held it.** A new screen written next month with a bare
`<input type="date">` or a `<TextInput type="date">` loses the echo, and nothing fails. That is
what this started as: the sweep, turned into a floor.

## 🔴 AND ON 22 DECEMBER THE OWNER'S WALK FOUND IT PASSING WITH TEN ON SCREEN

Her pattern ن٧: *«شهر/يوم/سنة: none left»* — and this gate read clean while six screens drew
exactly that, **because it HELD the primitive and the primitive WAS the native box**. Translating
the browser's order was the furthest that design could go; it is not where she asked it to stop.

⟶ `DateBox` draws the visible box itself now — an ordinary text input whose `placeholder` is the
  owner's own «سنة-شهر-يوم», which is the order the VALUE is in — and the browser's calendar is
  kept behind a button on one picker-only input that draws nothing.

⚠️ **So the non-vacuity floor INVERTED, and that is the interesting half.** It used to be
«≥2 native inputs in the primitive»; it is now «EXACTLY 1, and it must be aria-hidden, out of the
tab order, and wearing the invisible-picker style» — plus the visible box must carry the owner's
own order. A gate whose floor was left at «≥2» would have failed this change; a gate whose floor
was simply deleted would pass a primitive that handed the box back to the browser.

## WHAT IT REFUSES

  1. `type="date"` anywhere outside the ONE primitive file.
  2. A TEXT input wearing a date placeholder — `/dashboards/policy` had two, carrying a
     «YYYY-MM-DD» hint, and a reader cannot tell those from a date control except by the calendar
     not opening. ⚠️ **This rule survives ن٧ UNCHANGED and reads oddly now**, because the product's
     own date box IS a text input with that very placeholder. The distinction is the primitive: a
     screen hand-rolling the same pair gets no echo, no bounds and no calendar — the same loss as
     before, differently spelled.
  3. In the primitive itself: more or fewer than one native input, a surviving native input a
     reader can see or reach, or a visible box that does not ask in the owner's own order.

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

# ══════════════════════════════════════════════════════════════════════════════════════════
# A COMPUTED `type`, WHICH THIS GATE WAS BLIND TO — message 74 row 7j.
#
# `NATIVE` above matches a LITERAL `type="date"` or `type={'date'}`. FOUR screens rendered a
# native date control through an EXPRESSION instead:
#
#     type={opts.type ?? 'text'}                            (both registration screens)
#     type={filling?.kind === 'DATE' ? 'date' : 'text'}     (both legal-value screens)
#
# Every one drew the browser's own `mm/dd/yyyy` on an Arabic page, and this gate reported ZERO
# against a budget of ZERO the whole time. It was found by READING A SCREENSHOT — decision 199
# catching what a source matcher could not, which is the premise of the message it belongs to.
#
# ## ⚠️ WHY A SEPARATE PATTERN RATHER THAN A WIDER `NATIVE`
#
# A computed type is not a date control; it is a control whose type this gate CANNOT DECIDE.
# Folding it into `NATIVE` would report `type={inputType}` on a password field as a native date
# input, which is false and teaches everybody to write an exemption. ⟶ Its own finding with its
# own sentence, and the repair is to branch at the CALL SITE so each branch names its control.
#
# ⛔ AND AT THE SAME BUDGET OF ZERO. Four sites existed and all four are repaired in the commit
# that added this, so a fifth is a new one rather than an inherited population.
# ══════════════════════════════════════════════════════════════════════════════════════════
# THE THREE COMPUTED TYPES THAT REMAIN, EACH DECLARED WITH ITS REASON — message 74 row 7j.
#
# ⛔ A DECLARED SET AND NOT A BUDGET, which is this repository's own shape (`check:css-properties`
# made the argument): a count survives a SUBSTITUTION — three sites could become three different
# sites — and it says nothing about why any of them is allowed. This fails in BOTH directions: on
# an undeclared site, and on a declared one that no longer occurs, so a repair is recorded by
# deleting its row rather than left to cover the next regression.
#
# ⚠️ AND EVERY ROW HERE IS KEPT HONEST BY `tsc`, NOT BY THIS COMMENT. All three helpers narrow
# their `type` prop to a CLOSED union, and each branches `'date'` out to `DateInput` above the
# fallback — so the expression the matcher sees provably cannot be a date control, and a fourth
# member added to the union is a compile-time decision rather than a silent one.
DECLARED_COMPUTED = {
    (
        "apps/web/app/(app)/provider-register-office/page.tsx",
        "the TEXT branch of `text()`, whose `'date'` goes to `DateInput` directly above it; the "
        "prop is a closed union",
    ),
    (
        "apps/web/app/(app)/provider-register-insurer/page.tsx",
        "the TEXT branch of the same helper on the insurer registration screen",
    ),
    (
        "apps/web/components/insurer/InsurerEditPanel.tsx",
        "`textField()`'s pass-through `type`, a closed union whose `'date'` member goes to "
        "`DateInput`",
    ),
}

COMPUTED_TYPE = re.compile(
    r"""<\s*(?:input|TextInput)\b[^>]*?type\s*=\s*\{""",
    re.S,
)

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
    seen_declared = set()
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
        # ── THE COMPUTED-TYPE HALF — message 74 row 7j ────────────────────────────────────
        #
        # ⚠️ SCANNED OVER THE WHOLE SOURCE RATHER THAN LINE BY LINE, which the first draft got
        # wrong: `InsurerEditPanel` opens `<TextInput` on one line and carries `type={type}` four
        # lines down, so a per-line matcher reported ZERO over a real site — the same blindness
        # this half exists to close, one level in.
        for m in COMPUTED_TYPE.finditer(source):
            if NATIVE.search(m.group(0)):
                continue
            rel = str(path.relative_to(root.parent.parent)).replace(chr(92), "/")
            if any(rel.endswith(d) for d, _ in DECLARED_COMPUTED):
                seen_declared.add(rel)
                continue
            out.append(
                (
                    path,
                    source.count(chr(10), 0, m.start()) + 1,
                    "a COMPUTED `type` on an input — this gate cannot decide whether it is a "
                    "date control, and four screens shipped one that way while it reported "
                    "zero; branch at the call site so each branch names its own control",
                )
            )

    # ⚠️ THE OTHER DIRECTION. A declared row that no longer occurs is a repair nobody recorded,
    # and leaving it would let the declaration cover the NEXT site at that path.
    #
    # ⛔ OVER THE REAL TREE ONLY. The self-test writes ONE case to a temp directory and calls this
    # function on it, so an unconditional sweep adds three findings to every case — which is what
    # it did: seven cases that expect no finding all failed at once, and the cause was the GATE
    # rather than any of them. A guard that fires on a fixture tells you nothing about the product.
    if root == WEB:
      for declared, why in sorted(DECLARED_COMPUTED):
          if not any(x.endswith(declared) for x in seen_declared):
              out.append(
                  (
                      pathlib.Path(declared),
                      0,
                      "is DECLARED as a computed type (%s) and no longer carries one — delete "
                      "the declaration, or this row covers the next site at that path" % why,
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
        # MESSAGE 74 ROW 7j — the computed type, which this gate missed on four screens.
        ("<input type={opts.type ?? 'text'} />", True),
        ("<TextInput type={kind === 'DATE' ? 'date' : 'text'} />", True),
        # ⛔ AND A MULTI-LINE OPENING TAG IS STILL ONE SITE, not two: the matcher is per LINE, so
        #    the `type={` must sit on a line that also opens the control. That is a REPORTED
        #    bound rather than a silent one — see the header.
        ("<Select type={whatever} />", False),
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
    if native_in_primitive != 1:
        say("REFUSED: the matcher finds %d native date input(s) in the primitive itself."
            % native_in_primitive)
        say("Since walk pattern n7 the primitive renders EXACTLY ONE, and it is the picker-only")
        say("input behind the calendar button. Zero means the MATCHER broke, which reads exactly")
        say("like a clean sweep; more than one means the visible box went back to being the")
        say("browser's, which is the defect this gate was re-pointed at.")
        return 1

    # THE ONE NATIVE INPUT LEFT MUST DRAW NOTHING. It exists so `showPicker()` has something to be
    # called on, in the reader's own month and weekday vocabulary (decision 125). An input that
    # lost its `aria-hidden` is one a reader can reach and type a browser-ordered date into --
    # which is the whole finding, back on one screen instead of all of them.
    picker_lines = [
        i for i, line in enumerate(primitive_source.splitlines()) if NATIVE.search(line)
    ]
    picker_block = "\n".join(
        primitive_source.splitlines()[max(0, picker_lines[0] - 12) : picker_lines[0] + 12]
    )
    for needle, why in (
        ('aria-hidden', "the surviving native input is not aria-hidden"),
        ('tabIndex={-1}', "the surviving native input is still in the tab order"),
        ('dateBoxPicker', "the surviving native input is not styled as the invisible picker"),
    ):
        if needle not in picker_block:
            say("REFUSED: %s." % why)
            say("It is kept ONLY as the thing `showPicker()` opens; anything a reader can see or")
            say("reach is a box drawn in the user agent's own order, which is walk pattern n7.")
            return 1

    # AND THE VISIBLE BOX MUST BE THE PRODUCT'S OWN, asked for in the product's own order. Without
    # this the primitive could drop the text input entirely and every assertion above would still
    # pass on a screen with no date control at all.
    if "placeholder={t('dashDatePlaceholder')}" not in primitive_source:
        say("REFUSED: the primitive's visible box does not carry the owner's own date order.")
        say("`dashDatePlaceholder` is <<sana-shahr-yawm>> / YYYY-MM-DD -- the order the VALUE is")
        say("in. A box that asks for some other order is the defect under a different name.")
        return 1

    sites, scanned = findings()

    say("native date inputs outside %s" % PRIMITIVE.as_posix())
    say("  files scanned        : %d   (comments stripped first)" % scanned)
    say("  in the primitive     : %d   (exactly 1 -- the picker behind the button)"
        % native_in_primitive)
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
