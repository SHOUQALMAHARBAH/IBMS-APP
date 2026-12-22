r"""Does `docs/design-system/tokens.json` still agree with `apps/web/app/globals.css`?

    python scripts/measurements/design-token-fit.py              # report
    python scripts/measurements/design-token-fit.py --check      # gate
    python scripts/measurements/design-token-fit.py --self-test  # prove it can fail

## WHY THIS EXISTS

OWNER DECISION 183 RULING 5 says every screen is built from the design system's source, which
is committed at `docs/design-system/`. Its README makes a CHECKABLE claim about itself:

    «ألوان المنتج وخطّه ومسافاته كما هي في الكود اليوم»
    meta.source = ibms-app apps/web/app/globals.css @ abf868fd

So the system is not a separate palette to reconcile -- it is supposed to BE this product's
tokens. A claim like that is true on the day it is written and quietly false a month later, and
the cost of it going false is the worst kind: somebody builds a screen from `tokens.json`,
believes they are using the product's colours, and ships a shade nothing else uses.

⟶ This measures it. Every token, both themes, in four buckets.

## WHAT IT DELIBERATELY DOES NOT DO

⛔ IT DOES NOT CHANGE A TOKEN. The design system's own adoption rules say to report a
difference; a script that silently rewrote `globals.css` to match a JSON file would make the
product's appearance a property of a document nobody re-reads.

⛔ AND `--check` DOES NOT FAIL ON A DIFFERENCE EITHER -- it fails on an UNDECLARED one. The two
known differences are declared below with the reason each is correct, and the gate fails in BOTH
directions: an undeclared difference appears, or a DECLARED one stops being true. The second half
is the one that matters. Without it, this file becomes a list of excuses that outlives the thing
it excuses -- which is the exact failure `KNOWN_MISSING` in `decision-index-fit.py` was built to
avoid, and which it has now demonstrated three times by closing on schedule.

## 🔴 AND ITS FIRST RUN REPORTED 114 MISSING TOKENS OVER AN EMPTY LEFT SIDE

The block matcher was `re.search(r"^:root \{", css)` with no `re.M`, so it matched nothing,
`light` and `dark` came back EMPTY, and every single token was duly reported as absent from
`globals.css`. **The count was large, confident, and meaningless.** A diff is only a diff when
both sides were read, so the non-vacuity check in `report()` refuses to report at all when either block comes back
implausibly small -- the denominator-first rule, applied to the thing doing the measuring.
"""

from __future__ import annotations

import io
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
TOKENS = os.path.join(ROOT, "docs", "design-system", "tokens.json")
CSS = os.path.join(ROOT, "apps", "web", "app", "globals.css")

# ---------------------------------------------------------------------------------------
# THE DECLARED DIFFERENCES. Each is checked in BOTH directions.
#
# `(token, theme)` -> why this difference is correct. A difference not in this map fails the
# gate; an entry here that is no longer a difference ALSO fails it, as stale.
# ---------------------------------------------------------------------------------------
DECLARED: dict[tuple[str, str], str] = {
    ("font-sans", "light"): (
        "a NAMING difference, not a value one. This product names the family `--font-waseet` "
        "(next/font sets it on <html> with the metric-adjusted fallback) and its fallback stack "
        "is a SUPERSET of the design system's. Renaming it is a wide change at `body` with no "
        "design reason behind it, and the system's own rule is to report rather than change."
    ),
    ("sidebar-width-collapsed", "light"): (
        "THE OWNER MOVED IT AFTER THE BOARDS WERE APPROVED. Her note of 22 December 2026 -- the "
        "second of three -- is that the collapsed rail must become ONE icon column of about 56px; "
        "she had measured the rail she met at 248px and then 216px. The design system's boards "
        "say 4.5rem (72px) because they were drawn before that walk, and globals.css says 3.5rem "
        "(56px) because that is her instruction. "
        "AND THE BOARDS ARE NOT EDITED TO MATCH: decision 195 ruling 1 commits them "
        "byte-identically as working pages she approved, so an engineer rewriting a width inside "
        "one of them would be editing her approval rather than recording a later ruling. "
        "So the difference is DECLARED, which is this gate's own instruction for exactly this "
        "case, and it is checked in both directions -- if the boards are ever redrawn at 56px "
        "this entry goes stale and the gate says so. "
        "WARNING, AND IT APPLIES TO EVERY ENTRY IN THIS MAP: report() records a token MISSING "
        "from globals.css as a difference (absent from globals.css), so declaring one also "
        "declares its DISAPPEARANCE -- deleting this property from globals.css now raises "
        "nothing. Self-test case 7 used to plant exactly that and was repointed at "
        "--sidebar-width for this reason. A declared difference buys silence on a wider set than "
        "it looks like it does."
    ),
    ("font-mono", "light"): (
        "the same font through different plumbing: the design system writes the literal family "
        "list, `globals.css` routes through next/font's `var(--font-geist-mono, ...)` with an "
        "identical fallback tail. Writing the literal here would drop the loaded face."
    ),
}

# Properties `globals.css` declares that `tokens.json` does not name. NOT ONE is a conflict, and
# the reason is the same for thirteen of them: the design system expresses the type scale as
# NAMED STYLES (`h1` 1.75rem, `text-base` 0.875rem) rather than as variables, and every size
# matches exactly -- asserted below by `_type_scale_agrees()` rather than taken on trust.
CSS_ONLY_EXPECTED = {
    # the type scale, expressed as named styles in the design system
    "text-xs", "text-sm", "text-base", "text-md", "text-lg", "text-xl", "text-2xl",
    "text-display",
    "leading-tight", "leading-normal", "leading-relaxed",
    "weight-regular", "weight-medium", "weight-semibold", "weight-bold", "weight-extrabold",
    # motion: the design system states four durations in prose; two were already tokens and
    # the other two were added by decision 183 ruling 5. Checked by `_durations_agree()`.
    "transition-fast", "transition-base", "transition-open", "transition-draw",
    "ease-out", "ease-spring",
    # product plumbing the design system does not name
    "focus-ring", "background", "foreground", "font-waseet",
    # The top bar's height. It was a TypeScript constant in `components/app/app.styles.ts` and
    # became a property when owner decision 199 ruling 2 item 6 docked `SidePanel` below the bar:
    # `components/ui/` must not import from `components/app/`, so the value needed a home both
    # could read. It is a measurement of OUR shell rather than a design-system token, which is
    # why the system does not name it and why it belongs on this list.
    "navbar-height",
}

# The design system's prose durations, in the order its README lists them.
DECLARED_DURATIONS = {
    "transition-fast": "120ms",
    "transition-base": "180ms",
    "transition-open": "320ms",
    "transition-draw": "640ms",
}

# `tokens.json` style name -> the `globals.css` property carrying the same size.
TYPE_SCALE = {
    "display-figure": "text-display",
    "h1": "text-2xl",
    "h2": "text-xl",
    "h3": "text-lg",
    "h4": "text-md",
    "text-md": "text-md",
    "text-base": "text-base",
    "text-sm": "text-sm",
    "text-xs": "text-xs",
    "mono": "text-sm",
}


def _read(path: str) -> str:
    with open(path, "rb") as fh:
        return fh.read().decode("utf-8")


def _vars(css: str, start_pat: str) -> dict[str, str]:
    """Custom properties declared in the first block matching `start_pat`.

    ⚠️ `re.M` IS LOAD-BEARING. Without it this returns {} for every pattern anchored at `^`,
    and a diff over {} reports every token as missing. See the module docstring.
    """
    m = re.search(start_pat, css, re.M)
    if not m:
        return {}
    i = css.index("{", m.start())
    depth, j = 0, i
    while j < len(css):
        if css[j] == "{":
            depth += 1
        elif css[j] == "}":
            depth -= 1
            if depth == 0:
                break
        j += 1
    body = re.sub(r"/\*[\s\S]*?\*/", "", css[i:j])
    return {k: v.strip() for k, v in re.findall(r"--([a-z0-9-]+)\s*:\s*([^;]+);", body)}


def _norm(v: str) -> str:
    return re.sub(r"\s+", " ", v.strip().strip(";").lower()).replace(", ", ",")


def _alias(v: str) -> str:
    """`{brand-800}` in tokens.json means «an alias of that token»."""
    m = re.fullmatch(r"\{([a-z0-9-]+)\}", str(v).strip())
    return f"var(--{m.group(1)})" if m else str(v)


def _wanted(ds: dict) -> dict[str, dict[str, str]]:
    want: dict[str, dict[str, str]] = {}
    for t in ds["color"]["tokens"]:
        want[t["name"]] = dict(t["value"])
    for grp in ("spacing", "radius", "layout"):
        for t in ds[grp]["tokens"]:
            want[t["name"]] = {"light": t["value"]}
    for t in ds["shadow"]["tokens"]:
        want[t["name"]] = dict(t["value"])
    want["font-sans"] = {"light": ds["type"]["families"]["sans"]}
    want["font-mono"] = {"light": ds["type"]["families"]["mono"]}
    return want


def _type_scale_agrees(ds: dict, light: dict[str, str]) -> list[str]:
    """Every design-system type size equals the `globals.css` property carrying it."""
    errors: list[str] = []
    seen = 0
    for group in ds["type"]["groups"]:
        for style in group["styles"]:
            prop = TYPE_SCALE.get(style["name"])
            if prop is None:
                errors.append(
                    f"type style {style['name']!r} is in tokens.json and TYPE_SCALE does not "
                    f"map it -- a new style landed and nothing checks its size"
                )
                continue
            seen += 1
            actual = light.get(prop)
            if actual is None:
                errors.append(f"type style {style['name']}: --{prop} is not declared")
            elif _norm(actual) != _norm(style["fontSize"]):
                errors.append(
                    f"type style {style['name']}: tokens.json says {style['fontSize']}, "
                    f"--{prop} says {actual}"
                )
    if seen < 8:
        errors.append(f"non-vacuity: only {seen} type styles compared, expected at least 8")
    return errors


def _durations_agree(light: dict[str, str]) -> list[str]:
    """Each motion token leads with the duration the design system's README names."""
    errors: list[str] = []
    for prop, ms in DECLARED_DURATIONS.items():
        actual = light.get(prop)
        if actual is None:
            errors.append(f"--{prop} is not declared; the design system names {ms}")
        elif not _norm(actual).startswith(ms):
            errors.append(
                f"--{prop} is {actual!r}; the design system's README names {ms} for it"
            )
    return errors


def report() -> tuple[list[str], list[str]]:
    errors: list[str] = []
    lines: list[str] = []

    if not os.path.exists(TOKENS):
        return ([f"the design system is missing: {os.path.relpath(TOKENS, ROOT)}"], lines)

    css = _read(CSS)
    light = _vars(css, r"^:root \{")
    dark = _vars(css, r'^:root\[data-theme="dark"\] \{')

    lines.append("  design token fit — docs/design-system/tokens.json vs globals.css")
    lines.append("")
    lines.append(f"  light properties read from globals.css      {len(light)}")
    lines.append(f"  dark overrides read from globals.css        {len(dark)}")

    # NON-VACUITY FIRST. See the module docstring: this check exists because its absence
    # produced a confident 114-token report over two empty dictionaries.
    if len(light) < 50 or len(dark) < 20:
        errors.append(
            f"non-vacuity: the block matcher read {len(light)} light and {len(dark)} dark "
            f"properties, which is implausibly few. A diff over an empty side reports every "
            f"token as missing -- refusing to report rather than printing that."
        )
        return errors, lines

    ds = json.loads(_read(TOKENS))
    want = _wanted(ds)

    equal = 0
    found: dict[tuple[str, str], str] = {}

    for name, vals in sorted(want.items()):
        for theme, declared in vals.items():
            table = light if theme == "light" else dark
            actual = table.get(name)
            if theme == "dark" and actual is None:
                # No dark override means it inherits light, which is right unless the design
                # system says the two differ.
                if _norm(_alias(declared)) != _norm(_alias(vals.get("light", ""))):
                    found[(name, theme)] = "no dark override, but the design system differs"
                else:
                    equal += 1
                continue
            if actual is None:
                found[(name, theme)] = f"absent from globals.css (design system: {declared})"
                continue
            d, a = _norm(_alias(declared)), _norm(actual)
            if d.startswith("var(--"):
                ref = table.get(d[6:-1])
                if ref is not None and _norm(ref) == a:
                    equal += 1
                    continue
            if d == a:
                equal += 1
            else:
                found[(name, theme)] = f"design system {declared!r} vs globals.css {actual!r}"

    css_only = sorted(set(light) - set(want) - CSS_ONLY_EXPECTED)

    lines.append(f"  token values EQUAL byte for byte           {equal}")
    lines.append(f"  differences found                          {len(found)}")
    lines.append(f"  differences DECLARED, each asserted        {len(DECLARED)}")
    lines.append(f"  in globals.css only, declared as expected  {len(CSS_ONLY_EXPECTED)}")
    lines.append(f"  in globals.css only, UNDECLARED            {len(css_only)}")

    for key, why in sorted(found.items()):
        if key not in DECLARED:
            errors.append(
                f"UNDECLARED difference: {key[0]} [{key[1]}] -- {why}. Either bring the two "
                f"into line or declare it in DECLARED with the reason it is correct."
            )
    for key in sorted(DECLARED):
        if key not in found:
            errors.append(
                f"STALE declaration: {key[0]} [{key[1]}] is declared as a known difference and "
                f"is no longer one. Remove the entry -- a list of excuses that outlives what it "
                f"excuses is worse than no list."
            )
    for name in css_only:
        errors.append(
            f"--{name} is declared in globals.css and is not in tokens.json or "
            f"CSS_ONLY_EXPECTED. A token the design system does not know about is a token a "
            f"screen built from the design system will not use."
        )

    errors.extend(_type_scale_agrees(ds, light))
    errors.extend(_durations_agree(light))

    lines.append("")
    for key, why in sorted(found.items()):
        mark = "ok   " if key in DECLARED else "ERROR"
        lines.append(f"  {mark} {key[0]} [{key[1]}]")
        if key in DECLARED:
            lines.append(f"        declared: {DECLARED[key][:96]}...")
        else:
            lines.append(f"        {why}")

    return errors, lines


# ---------------------------------------------------------------------------------------
# SELF-TEST -- planted conditions, not a count floor.
# ---------------------------------------------------------------------------------------
def _self_test() -> int:
    global TOKENS, CSS
    import tempfile

    real_css = _read(CSS)
    real_tokens = _read(TOKENS)
    passed = failed = 0

    def case(name: str, css_text: str, tokens_text: str, expect: str) -> None:
        nonlocal passed, failed
        global TOKENS, CSS
        with tempfile.TemporaryDirectory() as tmp:
            c = os.path.join(tmp, "globals.css")
            t = os.path.join(tmp, "tokens.json")
            for p, s in ((c, css_text), (t, tokens_text)):
                with open(p, "wb") as fh:
                    fh.write(s.encode("utf-8"))
            keep_c, keep_t = CSS, TOKENS
            CSS, TOKENS = c, t
            try:
                errs, _ = report()
            finally:
                CSS, TOKENS = keep_c, keep_t
        hit = any(expect in e for e in errs)
        if hit:
            passed += 1
            print(f"  ok    {name}")
        else:
            failed += 1
            print(f"  FAIL  {name}")
            print(f"        expected an error containing {expect!r}")
            for e in errs[:4]:
                print(f"        got: {e}")

    # 1. The failure this script's own first run produced.
    case(
        "an empty :root block is refused rather than reported as 114 missing tokens",
        ":root {}\n:root[data-theme=\"dark\"] {}\n",
        real_tokens,
        "non-vacuity",
    )
    # 2. A real token moved out from under the design system.
    case(
        "a colour changed in globals.css is named",
        real_css.replace("--brand-600: #2072b8;", "--brand-600: #2072b9;"),
        real_tokens,
        "UNDECLARED difference: brand-600",
    )
    # 3. A declared difference that stopped being one.
    case(
        "a DECLARED difference that is no longer a difference is named as stale",
        real_css.replace(
            "--font-mono: var(--font-geist-mono, ui-monospace, 'SFMono-Regular', Menlo, monospace);",
            '--font-mono: "Geist Mono", ui-monospace, "SFMono-Regular", Menlo, monospace;',
        ),
        real_tokens,
        "STALE declaration: font-mono",
    )
    # 4. A new property nobody told the design system about.
    case(
        "a new token in globals.css that tokens.json does not know is named",
        real_css.replace("--content-max: 78rem;", "--content-max: 78rem;\n  --surface-raised: #fff;"),
        real_tokens,
        "--surface-raised is declared in globals.css",
    )
    # 5. The type scale drifting apart.
    case(
        "a type size that no longer matches its property is named",
        real_css.replace("--text-2xl: 1.75rem;", "--text-2xl: 1.8rem;"),
        real_tokens,
        "type style h1",
    )
    # 6. A motion duration renamed away from what the README says.
    case(
        "a motion token that no longer leads with its declared duration is named",
        real_css.replace("--transition-open: 320ms", "--transition-open: 300ms"),
        real_tokens,
        "--transition-open",
    )
    # 7. A width going missing from globals.css.
    #
    # 🔴 IT USED TO PLANT `--sidebar-width-collapsed`, AND THAT STOPPED WORKING ON 2026-12-22 IN
    # TWO WAYS AT ONCE — which is worth reading, because the second one is a property of this
    # gate rather than of the plant.
    #
    #   1. The owner's note moved the value to 3.5rem, so the literal `4.5rem` matched nothing and
    #      the plant quietly did NOTHING. A self-test case that mutates a string no longer present
    #      is a case that passes against the unmodified file.
    #   2. ⚠️ AND THE TOKEN NOW CARRIES A `DECLARED` ENTRY, WHICH MASKS ITS ABSENCE. `report()`
    #      records a missing property as a DIFFERENCE («absent from globals.css»), so a token with
    #      a declared difference has its disappearance declared too. ⟶ That is a real weakness in
    #      the DECLARED mechanism and it is named in the entry itself rather than left here.
    #
    # ⟶ So the plant moves to `--sidebar-width`, which is undeclared and is the same KIND of value.
    # ⛔ The case is not deleted: «a width going missing» is a real failure mode and this is the
    # only test of it.
    case(
        "a rail width disappearing from globals.css is named",
        real_css.replace("  --sidebar-width: 15.5rem;\n", ""),
        real_tokens,
        "UNDECLARED difference: sidebar-width",
    )

    print()
    print(f"  self-test: {passed} passed, {failed} failed")
    return 1 if failed else 0


def main() -> int:
    if "--self-test" in sys.argv:
        return _self_test()
    errors, lines = report()
    print()
    for line in lines:
        print(line)
    print()
    if errors:
        for e in errors:
            print(f"  ERROR  {e}")
        print()
        print(f"  {len(errors)} error(s)")
        return 1 if "--check" in sys.argv else 0
    print("  OK: the design system and globals.css agree, and every difference is declared.")
    return 0


if __name__ == "__main__":
    # The report prints Arabic. `npm run` gives python a non-UTF-8 stdout on this host and the
    # recorded `UnicodeEncodeError` is what happens next.
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    else:  # pragma: no cover
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.exit(main())
