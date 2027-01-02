# -*- coding: utf-8 -*-
"""A PANEL THAT CAN ACT CAN SAY WHY THE ACT FAILED, INSIDE ITSELF. Budget: ZERO.

## 🔴 WHY THIS GATE EXISTS — WALK 2 ROW 19, 24 DECEMBER 2026

The coordinator recorded a receipt of JOD 9,000 against an invoice of 3,424 and read this:

  > «رفض القبض (٩٠٠٠ على فاتورة ٣٤٢٤) تظهر جملته **خلف** اللوحة المعتمة فلا تُقرأ. والنمط يُفحَص
  >  في كل لوحة جانبية»

The refusal was raised, worded correctly, given `role="alert"` — and rendered ON THE PAGE, behind
`panelScrim`, the overlay a side panel dims everything with. ⟶ The act failed and the only thing
the reader could see was a form that had not changed.

⛔ AND THE LAST CLAUSE OF HER ROW IS THE RULE: «and the pattern is checked in every side panel».

## THE RULE, AND THE FIRST VERSION OF IT WENT BLIND ON THE WALK'S OWN DEFECT

«No refusal is rendered outside an OPEN panel» is the true statement and it is about RUNTIME — a
reader has the panel open, and an element elsewhere in the tree is behind the scrim. A source gate
cannot see which panel is open.

⟶ What it CAN see is the property that makes the defect possible: **a panel must have somewhere
  inside itself to put a refusal.** Without one there is exactly one place left, and that place is
  behind the scrim.

🔴 THE FIRST DRAFT NARROWED THE POPULATION TO PANELS WITH AN ACT IN THEIR OWN MARKUP — a
`<Button onClick=…>` or a `type="submit"` — and that read ZERO on `/invoices`, **the screen the
coordinator was looking at**, because its panel's only children are `<KeyValue>` and
`<InvoiceCollectionControls>`: the button is one component down. Measured by planting the defect
back: the gate stayed green over it.

⟶ SO THE POPULATION IS EVERY PANEL, and a panel leaves it by DECLARATION. A panel must carry the
  `error=` prop or render a refusal element (`role="alert"`, `ErrorState`, `FieldError`, or a
  `<Form>`, which renders its own) in its subtree — ⛔ or be named in `READ_ONLY` with the reason.

⚠️ THAT DIRECTION IS DELIBERATE. A panel added tomorrow is in the population whether or not its
act is visible from this file, which is the opposite of a matcher that stops seeing a rule the
moment somebody extracts a component — the class this repository has now paid for four times.

⛔ Comments are stripped first — the eleventh-plus instance of that class here.

    python scripts/measurements/panel-refusals.py              # report
    python scripts/measurements/panel-refusals.py --check      # gate, for CI
    python scripts/measurements/panel-refusals.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
ROOTS = ("app", "components")
BUDGET = 0

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")

OPEN_TAG = re.compile(r"<SidePanel\b")
CLOSE_TAG = "</SidePanel>"

#: Panels that genuinely cannot refuse anything, each with the reason.
#: ⛔ A NAME HERE IS A CLAIM, and the gate checks the file still renders a panel at all — a
#: declaration describing nothing is one the next reader will trust.
READ_ONLY: dict[str, str] = {
    "apps/web/components/insurer/GeneralFormFieldsPanel.tsx": (
        "The boxes of every version of one line's general form, read and closed. It raises no act and "
        "reads nothing: the versions came with the list behind it."
    ),
    "apps/web/components/audit/AuditEntryPanel.tsx": (
        "One entry of the audit log, read and closed. It raises no act; a failed or refused read is "
        "an ErrorState inside the panel's own body, one component down."
    ),
    "apps/web/components/ui/Pipeline.tsx": (
        "The PRIMITIVE's own host for a caller's panel. It raises no act and holds no error: "
        "whatever a caller mounts inside brings its own refusal, and giving this an `error` prop "
        "would be a second way to say the same thing one component out."
    ),
    "apps/web/app/(app)/client-accounting/page.tsx": (
        "The money of one customer by insurance (owner decision 253), read and closed. It raises no "
        "act; a read that fails is an ErrorState with «retry» inside the panel, from `CustomerMoney`."
    ),
    "apps/web/components/trust-account/LedgerTab.tsx": (
        "MODULE 8 item 1 -- the movements of one customer or insurer, read and closed. It raises no "
        "act; a read that fails is `MoneyLoadFailed` inside the panel, from `PartyMovements`."
    ),
    "apps/web/components/record-life/NineRecordsPanel.tsx": (
        "MODULE 11 item 1 -- the rows of one record, read only. A list that does not load says so "
        "inside the panel, from `Rows`; nothing here is saved."
    ),
    "apps/web/app/(app)/customer-statements/page.tsx": (
        "MODULE 17 -- each panel holds one form of `StatementForms.tsx`, an `ActForm` that says its "
        "own refusal above its boxes and under the box it is about."
    ),
    "apps/web/app/(app)/customer-statements/[id]/page.tsx": (
        "MODULE 17 -- the panels hold the forms of `StatementForms.tsx`, each an `ActForm` with its "
        "own refusal; the panel that sends passes `error=`."
    ),
}

#: Somewhere a refusal can land inside the panel.
#:   · `error=` on the panel itself — the slot this gate's own repair added;
#:   · an `ErrorState` / `role="alert"` / `FieldError` rendered in the subtree;
#:   · a `<Form>`, or the `<ActForm>` built on it, which renders every failing control's sentence
#:     and the summary line itself.
REFUSAL_SLOT = re.compile(
    r"\berror=|<ErrorState\b|role=\"alert\"|<FieldError\b|<(?:Act)?Form\b"
)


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


def panel_spans(body: str) -> list[tuple[int, int]]:
    """`(start, end)` of every `<SidePanel …>…</SidePanel>`, nesting-aware.

    ⚠️ THE OPENING TAG IS SCANNED WITH BRACE DEPTH, not with `[^>]*`. Every panel in the product
    passes `onClose={() => …}`, whose ARROW carries a `>` — so an attribute-span regex stops four
    props early and never sees the props after it. The first draft of this gate did exactly that
    and read `error=` on NONE of the twenty panels.
    """
    spans: list[tuple[int, int]] = []
    for match in OPEN_TAG.finditer(body):
        depth = 0
        i = match.end()
        while i < len(body):
            char = body[i]
            if char == "{":
                depth += 1
            elif char == "}":
                depth -= 1
            elif char == ">" and depth == 0:
                break
            i += 1
        # Self-closing: `<SidePanel … />` has no subtree.
        if body[i - 1 : i] == "/":
            spans.append((match.start(), i + 1))
            continue
        close = body.find(CLOSE_TAG, i)
        end = len(body) if close == -1 else close + len(CLOSE_TAG)
        spans.append((match.start(), end))
    return spans


def files() -> list[pathlib.Path]:
    out: list[pathlib.Path] = []
    for root in ROOTS:
        base = WEB / root
        if not base.exists():
            continue
        out.extend(p for p in base.rglob("*.tsx") if ".next" not in p.parts)
    return sorted(out)


def findings() -> tuple[list[str], int, int]:
    out: list[str] = []
    panels = 0
    declared = 0
    seen_declared: set[str] = set()

    for path in files():
        body = strip_comments(path.read_text(encoding="utf-8"))
        key = path.as_posix()
        spans = panel_spans(body)
        if spans and key in READ_ONLY:
            seen_declared.add(key)
            declared += len(spans)
            panels += len(spans)
            continue
        for start, end in spans:
            panels += 1
            span = body[start:end]
            if REFUSAL_SLOT.search(span):
                continue
            number = body[:start].count("\n") + 1
            out.append(
                "%s:%d — a side panel with nowhere inside it for a refusal. The panel dims the "
                "page behind it, so a sentence rendered out there is one nobody reads. Pass the "
                "act's error to the panel's `error=` prop, or declare the file in READ_ONLY with "
                "why it can never refuse." % (path.as_posix(), number)
            )

    for key in READ_ONLY:
        if key not in seen_declared:
            out.append(
                "%s is declared READ_ONLY here and renders no `<SidePanel>` any more. A "
                "declaration that describes nothing is one the next reader will trust." % key
            )

    if panels == 0:
        out.append("No file renders a `<SidePanel>` — this gate can see nothing.")
    return out, panels, declared


def report() -> None:
    found, panels, declared = findings()
    say(
        "panel refusals — %d side panel(s), %d declared read-only, budget %d"
        % (panels, declared, BUDGET)
    )
    if found:
        say()
        for item in found:
            say("  - %s" % item)
    say()
    say("%d finding(s), budget %d" % (len(found), BUDGET))


def self_test() -> int:
    failures = 0

    def check(label: str, got: object, want: object) -> None:
        nonlocal failures
        if got != want:
            say("  SELF-TEST FAILED: %s — got %r, want %r" % (label, got, want))
            failures += 1
        else:
            say("  ok  %s" % label)

    acting_no_slot = (
        "<SidePanel\n"
        "  open\n"
        "  onClose={() => setId(null)}\n"
        "  heading={t('x')}\n"
        ">\n"
        "  <TextInput value={v} onChange={c} />\n"
        "  <Button onClick={() => void save()}>{t('save')}</Button>\n"
        "</SidePanel>"
    )
    acting_with_prop = acting_no_slot.replace(
        "  heading={t('x')}\n", "  heading={t('x')}\n  error={actionError}\n"
    )
    acting_with_inner = acting_no_slot.replace(
        "  <TextInput", "  {e ? <ErrorState title={e} /> : null}\n  <TextInput"
    )
    read_only = (
        "<SidePanel open onClose={() => setId(null)} heading={t('x')}>\n"
        "  <KeyValue rows={rows} />\n"
        "</SidePanel>"
    )

    def flagged(source: str) -> bool:
        return any(
            not REFUSAL_SLOT.search(source[a:b]) for a, b in panel_spans(source)
        )

    check("an acting panel with no slot is flagged", flagged(acting_no_slot), True)
    check("the `error=` prop satisfies it", flagged(acting_with_prop), False)
    check("an ErrorState inside satisfies it", flagged(acting_with_inner), False)
    check(
        "an ActForm is a Form, and says its own refusals",
        flagged("<SidePanel open heading={h}>\n  <ActForm labels={l} />\n</SidePanel>"),
        False,
    )
    check(
        "🔴 a panel whose only child is a COMPONENT is still in the population",
        flagged(
            "<SidePanel open onClose={() => x()} heading={h}>\n"
            "  <KeyValue rows={rows} />\n"
            "  <InvoiceCollectionControls invoice={i} />\n"
            "</SidePanel>"
        ),
        True,
    )
    check(
        "⚠️ and that is the shape the first draft went blind on",
        flagged(read_only),
        True,
    )

    check(
        "🔴 an arrow in an earlier prop does not end the opening tag",
        "error={actionError}"
        in acting_with_prop[panel_spans(acting_with_prop)[0][0] : panel_spans(acting_with_prop)[0][1]],
        True,
    )
    check(
        "a self-closing panel carrying the prop satisfies it",
        flagged("<SidePanel open onClose={() => x()} heading={h} error={e} />"),
        False,
    )
    check(
        "two panels in one file are measured separately",
        len(panel_spans(read_only + "\n" + acting_no_slot)),
        2,
    )
    check(
        "a comment holding a panel is stripped",
        len(panel_spans(strip_comments("/* <SidePanel open>x</SidePanel> */\nconst a = 1;"))),
        0,
    )
    check(
        "the stripper keeps line numbers",
        len(strip_comments("/* a\n b */\nconst x = 1;\n").splitlines()),
        3,
    )

    say()
    say("self-test: %d failure(s)" % failures)
    return 1 if failures else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        raise SystemExit(self_test())
    if "--check" in sys.argv:
        found, _panels, _declared = findings()
        for item in found:
            say("  - %s" % item)
        say("%d finding(s), budget %d" % (len(found), BUDGET))
        raise SystemExit(1 if len(found) > BUDGET else 0)
    report()
