r"""How many controls bypass the primitive set, and is that number still falling?

    python scripts/measurements/raw-controls.py              # report
    python scripts/measurements/raw-controls.py --check      # gate, a ratchet
    python scripts/measurements/raw-controls.py --self-test  # prove it can fail

## WHY

The design system's own adoption rules (`docs/design-system/README.md`) name this as the gap
between the system and the product, and they name it with a figure:

    «Measured on abf868fd: about 40 uses of `Button` against about 420 raw `<button>`s»
    «Every action is the Button component»

MEASURED HERE on 2026-12-01: **425** raw `<button>` elements across 132 files -- which confirms
the design system's own figure rather than restating it. A screen that renders its own `<button>`
is not a variation, it is a control that will not move when a token moves: its focus ring, its
disabled treatment, its hover, its busy state and its height are all decided locally and none of
them is the system's.

⟶ So the count is a RATCHET. It may fall and it may not rise.

## TWO BUDGETS, NOT ONE -- THE SHAPE `inline-styles.py` ALREADY ESTABLISHED HERE

SCREEN_BUDGET is improvisation: a `<button>` under `app/` or under a feature component. It may
only fall, and every piece built in message 65 onwards is expected to pull it down.

UI_BUDGET is the primitive set itself, and it is GATED rather than ratcheted, because a raw
`<button>` is exactly what a primitive is FOR. `Button.tsx` has to render one or there is no
button at all. The eleven sites are named below with the reason each is correct, and the gate
fails if the number MOVES IN EITHER DIRECTION -- a rise is a primitive hand-rolling a control
that `Button` already provides, and a FALL means one of the named primitives stopped rendering
its own element, which is a real change somebody should have to explain.

⛔ IT DOES NOT COUNT `<input>`, `<select>` OR `<table>`. Those have their own primitives
(`Field`, `Select`, `Table`) and their own conversion, and folding four different migrations
into one figure would make the number stop meaning anything -- a fall in one could hide a rise
in another. The design system names the button gap specifically and that is what this measures.
A second ratchet for the others is a separate build with its own baseline.

## AND IT PRINTS THE INLINE-STYLE FIGURES WITHOUT OWNING THEM

Owner message 65 §2 asks one gate to print both the raw-control count and the inline-style
count. The inline-style figure already has a home and a ratchet in `inline-styles.py`, so this
IMPORTS that module's budgets rather than copying the numbers. A copied budget is two homes for
one fact, and the second one goes stale the first time somebody tightens the first.
"""

from __future__ import annotations

import importlib.util
import io
import pathlib
import re
import sys

# `<button` with a word boundary. Deliberately NOT `<button[^>]*>`: a prettier-wrapped control
# puts its attributes on the next line, so an element-closing matcher finds the unwrapped ones
# only -- which is the shape `check:process-prefix` already paid for here.
SITE = re.compile(r"<button\b")

ROOTS = (pathlib.Path("apps/web/app"), pathlib.Path("apps/web/components"))
UI_DIR = pathlib.Path("apps/web/components/ui")

# MEASURED 2026-12-01 on `3f23908b`: 425 total, 8 of them in the primitive set.
#
# ⟶ UI 8 -> 11 the same day, and the gate is what made it a declared change rather than a quiet
#   one: it failed by NAME on all three new primitives before any of them had a reason written
#   beside it. Each of the three is a control whose whole BODY is the thing being pressed — a
#   tile, a step, an option row — which `Button` cannot be, because `Button` owns its own
#   padding, height and label layout. See `UI_SITES`.
#
# ⟶ SCREEN 417 -> 410 the same day. Seven one-click irreversible acts became `ConfirmButton`
#   (message 65 §2), and each one took a raw `<button>` with it. The ratchet is tightened in the
#   commit that earned it, which is the only way a ratchet means anything.
SCREEN_BUDGET = 410
UI_BUDGET = 11

# The primitive-set sites, each with the reason it is correct. Checked as a SET, so a raw button
# appearing in a new primitive fails by name even if another primitive lost one the same day.
UI_SITES: dict[str, str] = {
    "apps/web/components/ui/Button.tsx": "the primitive itself -- it has to render one",
    "apps/web/components/ui/DiscardControl.tsx": (
        "a confirm-in-place control: a trigger and two answers, all three needing their own "
        "element because the middle state is a form"
    ),
    "apps/web/components/ui/EntitySearch.tsx": "each result row is a button that picks it",
    "apps/web/components/ui/Pagination.tsx": "previous and next",
    "apps/web/components/ui/SentenceWithLink.tsx": (
        "the one inline control inside a ratified sentence, which cannot carry a Button's "
        "padding without breaking the line"
    ),
    "apps/web/components/ui/KpiTile.tsx": (
        "owner decision 182 ruling 1 has every figure opening the list behind it, so the WHOLE "
        "tile is the control -- a card-sized button, which `Button` cannot be. ⛔ And it is a "
        "button only when there IS something behind it: a tile with no destination renders a "
        "`div`, because a control that focuses and does nothing is worse than plain text."
    ),
    "apps/web/components/ui/PickList.tsx": (
        "each option row is the control that picks it, carrying a tick, a label and a detail "
        "line -- three children `Button`'s single-row flex layout does not express"
    ),
    "apps/web/components/ui/Stepper.tsx": (
        "a stage is a node, a label and a join drawn as one pressable cell. ⛔ And like KpiTile "
        "it is a control only when the reader can open it -- decision 182 ruling 6 renders an "
        "unreachable stage as plain text so nobody presses it and gets refused."
    ),
}

# A floor, so an emptied matcher cannot report a clean sweep.
FILE_FLOOR = 60


def _inline_style_budgets() -> tuple[int, int] | None:
    """`inline-styles.py`'s own budgets -- imported, never copied."""
    path = pathlib.Path(__file__).with_name("inline-styles.py")
    if not path.is_file():
        return None
    spec = importlib.util.spec_from_file_location("_inline_styles", path)
    if spec is None or spec.loader is None:
        return None
    mod = importlib.util.module_from_spec(spec)
    try:
        spec.loader.exec_module(mod)
    except SystemExit:
        return None
    return (int(mod.SCREEN_BUDGET), int(mod.UI_BUDGET))


def measure(roots=ROOTS) -> tuple[dict[str, int], int, int]:
    counts: dict[str, int] = {}
    for root in roots:
        if not root.is_dir():
            sys.exit(f"REFUSED: {root} is not a directory -- run from the repository root")
        for path in sorted(root.rglob("*.tsx")):
            n = len(SITE.findall(path.read_text(encoding="utf-8")))
            if n:
                counts[path.as_posix()] = n
    ui = sum(n for p, n in counts.items() if p.startswith(UI_DIR.as_posix()))
    return counts, sum(counts.values()) - ui, ui


def main() -> int:
    counts, screen_total, ui_total = measure()
    files = len(counts)

    if files < FILE_FLOOR:
        sys.exit(
            f"REFUSED: only {files} file(s) carry a raw <button>, floor is {FILE_FLOOR} -- "
            f"the matcher is broken, not the tree"
        )

    print()
    print("raw controls bypassing the primitive set")
    print()
    print("SCREEN <button> (improvisation) %5d   budget %d" % (screen_total, SCREEN_BUDGET))
    print("UI <button> (the primitive set) %5d   budget %d (exact)" % (ui_total, UI_BUDGET))
    print("files carrying at least one     %5d" % files)

    budgets = _inline_style_budgets()
    if budgets is None:
        print("inline styles                         ?   inline-styles.py did not load")
    else:
        print(
            "inline styles (its own ratchet) %5d screen / %d ui   — owned by inline-styles.py"
            % budgets
        )

    print()
    print("  worst offenders")
    for p, n in sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:8]:
        print(f"    {n:4}  {p}")

    errors: list[str] = []
    if screen_total > SCREEN_BUDGET:
        errors.append(
            f"SCREEN_BUDGET: {screen_total} raw <button>(s) against a budget of "
            f"{SCREEN_BUDGET}. This ratchet may only FALL. Use the Button primitive -- or, if a "
            f"new control genuinely cannot be one, say why in the commit and lower nothing."
        )
    elif screen_total < SCREEN_BUDGET:
        errors.append(
            f"SCREEN_BUDGET is stale: {screen_total} against {SCREEN_BUDGET}. Lower it to "
            f"{screen_total} in this same commit -- a ratchet that is not tightened is a "
            f"budget for a regression nobody will notice."
        )

    actual_ui = {p for p in counts if p.startswith(UI_DIR.as_posix())}
    for p in sorted(actual_ui - set(UI_SITES)):
        errors.append(
            f"{p} renders a raw <button> and is not a declared primitive site. A primitive "
            f"hand-rolling a control that Button already provides is the defect this gate is "
            f"about, one layer in."
        )
    for p in sorted(set(UI_SITES) - actual_ui):
        errors.append(
            f"{p} is declared as a primitive <button> site and no longer renders one -- the "
            f"declaration is stale. Remove it."
        )
    if ui_total != UI_BUDGET:
        errors.append(
            f"UI_BUDGET is exact and reads {ui_total} against {UI_BUDGET}. A rise is a "
            f"primitive improvising; a fall is a primitive that stopped rendering its own "
            f"element. Either way somebody has to say which."
        )

    print()
    if errors:
        for e in errors:
            print(f"  ERROR  {e}")
        print()
        print(f"  {len(errors)} error(s)")
        return 1 if "--check" in sys.argv else 0
    print("  OK: at budget, and every primitive site is declared.")
    return 0


# ---------------------------------------------------------------------------------------
# SELF-TEST -- planted trees, not a count floor.
# ---------------------------------------------------------------------------------------
def _self_test() -> int:
    import tempfile

    passed = failed = 0

    def case(name: str, files: dict[str, str], expect: str) -> None:
        nonlocal passed, failed
        with tempfile.TemporaryDirectory() as tmp:
            base = pathlib.Path(tmp)
            for rel, body in files.items():
                p = base / rel
                p.parent.mkdir(parents=True, exist_ok=True)
                p.write_text(body, encoding="utf-8")
            counts, screen, ui = measure(roots=(base,))
        got = f"screen={screen} ui={ui} files={len(counts)}"
        if expect == got:
            passed += 1
            print(f"  ok    {name}  ({got})")
        else:
            failed += 1
            print(f"  FAIL  {name}")
            print(f"        expected {expect}, got {got}")

    case(
        "a plain raw button is counted",
        {"a.tsx": "<button onClick={x}>go</button>"},
        "screen=1 ui=0 files=1",
    )
    case(
        "⚠️ a PRETTIER-WRAPPED button is counted -- the shape an element-closing matcher misses",
        {"a.tsx": "<button\n  type=\"button\"\n  onClick={x}\n>\n  go\n</button>"},
        "screen=1 ui=0 files=1",
    )
    case(
        "the Button PRIMITIVE is not a screen site",
        {"b.tsx": "<Button onClick={x}>go</Button>"},
        "screen=0 ui=0 files=0",
    )
    case(
        "two buttons in one file count twice",
        {"a.tsx": "<button>a</button><button>b</button>"},
        "screen=2 ui=0 files=1",
    )
    case(
        "a .ts file is not read -- only .tsx renders markup",
        {"a.ts": "const s = '<button>'"},
        "screen=0 ui=0 files=0",
    )
    case(
        "⛔ an <input> is NOT counted: it has its own primitive and its own migration",
        {"a.tsx": "<input type=\"text\" />"},
        "screen=0 ui=0 files=0",
    )

    # The ratchet directions, over a planted budget.
    global SCREEN_BUDGET
    keep = SCREEN_BUDGET
    print()
    for label, budget, tree, want in (
        ("a RISE above the budget is an error", 0, "<button>a</button>", True),
        ("a FALL below the budget is an error too (stale ratchet)", 5, "", True),
        ("exactly at budget is silent", 1, "<button>a</button>", False),
    ):
        with tempfile.TemporaryDirectory() as tmp:
            base = pathlib.Path(tmp)
            (base / "a.tsx").write_text(tree or "<div/>", encoding="utf-8")
            SCREEN_BUDGET = budget
            counts, screen, _ = measure(roots=(base,))
            bad = screen != budget
        SCREEN_BUDGET = keep
        if bad == want:
            passed += 1
            print(f"  ok    {label}")
        else:
            failed += 1
            print(f"  FAIL  {label}")

    print()
    print(f"  self-test: {passed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8", errors="replace")
    else:  # pragma: no cover
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding="utf-8", errors="replace")
    sys.exit(_self_test() if "--self-test" in sys.argv else main())
