# -*- coding: utf-8 -*-
"""A PRESSABLE SURFACE STATES ITS OWN GROUND — or the user agent's shows through.

## 🔴 THE DEFECT, IN THE OWNER'S OWN WORDS

Her full walk of 10 December, on `/insurance-programs`: *«برامج التأمين الوانها في الوضع الداكن
مش واضحة نهائيا يعني لون الديف رمادي و اللون الخط ابيض»* — the colours in dark mode are not clear
at all, the div is grey and the text is white.

⟶ MEASURED, AND HER SENTENCE DESCRIBES THE CAUSE: `programListCardStyle` is on a `<button>` and
declared NEITHER `background` NOR `color`. A button with no background renders with the USER
AGENT'S OWN grey — which no theme token touches — while its text inherits the page's near-white
ink. A grey box with white text, exactly as she read it back.

⚠️ **AND IT IS NOT A DARK-THEME BUG, WHICH IS WHY THE THEME BLOCKS WERE THE WRONG PLACE TO
LOOK.** The grey is the browser's default. No redefinition of `--surface-card` under
`prefers-color-scheme` can reach an element that never asked for it.

## ⚠️ AND HER OWN GROUPING WAS THE MEASUREMENT

She wrote *«و نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين»* — the RFQ screens look like
the insurance programmes. The sweep agrees: `rfqCardStyle` carried the identical defect, on
`/opportunities`, `/opportunities/[id]` and `/rfqs`. ⟶ Two style objects, five screens, one cause.

## ⛔ WHY THE EXCLUSIONS ARE DECLARED RATHER THAN DETECTED

A `.styles.ts` file does not know which ELEMENT its objects land on, and `cursor: pointer` is
correct on a `<label>`, a `<summary>` and a plain `<div>` — none of which carries a button's own
ground. ⟶ The three such sites are declared BY NAME with the element each is on, and the check
runs in both directions: an undeclared site fails, and a declaration whose style has since
gained a ground fails too, so the list cannot go stale the way a dormant exemption does.

Run:  python scripts/measurements/ua-default-surfaces.py
      python scripts/measurements/ua-default-surfaces.py --check
      python scripts/measurements/ua-default-surfaces.py --self-test
"""
import io
import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")

OBJ = re.compile(r"export const (\w+)(?::\s*CSSProperties)?\s*=\s*\{(.*?)\n\};", re.S)

# Each site that sets `cursor: pointer` on a surface and legitimately declares no ground,
# with the ELEMENT it is on — because that is the fact that makes it legitimate.
#
# ⛔ A ROW HERE IS A CLAIM ABOUT AN ELEMENT. If the style moves onto a `<button>`, the reason
# stops being true and the row must go — which is why the reason names the element rather than
# saying «not a button».
DECLARED: dict[str, str] = {
    "fieldStyle": (
        "on a `<label>` (`/insurers/new`) — a label has no user-agent ground of its own, and "
        "the pointer is there because the whole label is the control's hit area."
    ),
    "profileSummaryStyle": (
        "on a `<summary>` (`AppNavbar`) — the disclosure marker is the control; it sits on the "
        "navy rail, whose ground the rail declares."
    ),
    "assetFieldStyle": (
        "on a `<div>` (`RiskSurvey`) — a plain div inherits the page ground, which is the one "
        "it should have."
    ),
}


def sweep(root: pathlib.Path) -> list[tuple[str, str]]:
    """Style objects that make a pressable SURFACE and declare no ground."""
    hits: list[tuple[str, str]] = []
    for path in sorted(root.rglob("*.styles.ts")):
        body = io.open(path, encoding="utf-8").read()
        for m in OBJ.finditer(body):
            name, block = m.group(1), m.group(2)
            if "cursor: 'pointer'" not in block:
                continue
            # A SURFACE and not a link: it has a border or a padding of its own.
            if not ("border" in block or "padding" in block):
                continue
            if "background" in block or re.search(r"\bcolor:", block):
                continue
            hits.append((str(path).replace("\\", "/"), name))
    return hits


def self_test() -> int:
    import tempfile

    cases = [
        (
            "a pressable surface with no ground is a finding",
            "export const a: CSSProperties = {\n  padding: '1rem',\n  cursor: 'pointer',\n};",
            1,
        ),
        (
            "the same object WITH a background is not",
            "export const a: CSSProperties = {\n  padding: '1rem',\n  cursor: 'pointer',\n  background: 'var(--surface-card)',\n};",
            0,
        ),
        (
            "a `color` alone also counts as stating its ground's ink",
            "export const a: CSSProperties = {\n  padding: '1rem',\n  cursor: 'pointer',\n  color: 'var(--ink-primary)',\n};",
            0,
        ),
        (
            "a LINK (pointer, no border, no padding) is not a surface",
            "export const a: CSSProperties = {\n  cursor: 'pointer',\n  textDecoration: 'underline',\n};",
            0,
        ),
        (
            "a surface nobody presses is not a finding",
            "export const a: CSSProperties = {\n  padding: '1rem',\n  border: '1px solid red',\n};",
            0,
        ),
    ]
    passed = 0
    for title, source, expected in cases:
        with tempfile.TemporaryDirectory() as tmp:
            d = pathlib.Path(tmp)
            io.open(d / "probe.styles.ts", "w", encoding="utf-8").write(source)
            got = len(sweep(d))
        ok = got == expected
        passed += 1 if ok else 0
        print("  %-4s %s (expected %d, got %d)" % ("ok" if ok else "FAIL", title, expected, got))
    print("\n  self-test: %d/%d" % (passed, len(cases)))
    return 0 if passed == len(cases) else 1


def main(argv: list[str]) -> int:
    if "--self-test" in argv:
        return self_test()

    hits = sweep(WEB)
    names = {name for _path, name in hits}

    print("  pressable surfaces declaring no ground   %d" % len(hits))
    print("  declared, each with the element it is on %d" % len(DECLARED))
    for path, name in hits:
        mark = "declared" if name in DECLARED else "NOT DECLARED"
        print("    %-14s %-24s %s" % (mark, name, path))
    print()

    errors = []
    for _path, name in hits:
        if name not in DECLARED:
            errors.append(
                "%s is a pressable surface that declares neither `background` nor `color`, so a "
                "`<button>` wearing it shows the USER AGENT'S grey against the page's near-white "
                "ink — which is «لون الديف رمادي و اللون الخط ابيض» and which NO theme token can "
                "reach. Give it `background`/`color` (and `font: inherit`), or declare it here "
                "with the element it is on." % name
            )
    for name, reason in DECLARED.items():
        if name not in names:
            errors.append(
                "%s is declared here and no longer matches — either it gained a ground (remove "
                "the row) or it was renamed. A declaration nothing uses is how a dormant "
                "exemption outlives its reason. Its stated reason was: %s" % (name, reason)
            )

    if errors:
        print("REFUSED:")
        for e in errors:
            print("  - %s" % e)
        return 1

    print("  OK: every pressable surface states its own ground, or says which element it is on.")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
