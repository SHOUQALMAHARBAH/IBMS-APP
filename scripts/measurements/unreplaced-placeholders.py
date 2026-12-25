# -*- coding: utf-8 -*-
"""A `{PLACEHOLDER}` THAT REACHES A SCREEN IS PRINTED AS TEXT. Budget: ZERO.

## 🔴 WHY THIS GATE EXISTS — WALK 2 ROW 2, 24 DECEMBER 2026

The coordinator read the same six characters on four screens in a row:

  > «`{link}` مطبوعة كما هي في `/crm` · `/cross-sell` · `/up-sell` · `/risk-profiles`»

⟶ All four are `ChooseCustomerFirst`, which rendered `{t(sentenceKey)}` straight into a `<p>`.
  The four sentences each carry a `{link}` marker, and `SentenceWithLink` — the primitive written
  for exactly this, whose header explains why the marker may not be split into a prefix key and a
  suffix key — was never called from it.

⚠️ AND THE DICTIONARY WAS NEVER WRONG. The same sentence family is rendered correctly by
`/needs-assessments/new` and `/prospects/new`, both through the primitive. ⛔ So the repair was not
to delete `{link}` from four strings: that would have broken the two screens that render it and
lost the link on the four that do not.

## WHAT IT REFUSES, IN TWO DIRECTIONS

A key whose dictionary value carries a `{placeholder}` may reach a screen in exactly two ways:

  1. `t('key', { … })` — the substitution happens inside `translate`. Not this gate's business.
  2. `sentence={t('key')}` — handed to `SentenceWithLink`, which splits on the marker itself.

Anything else is a marker on a screen. So the gate refuses:

  · a SINGLE-ARGUMENT `t('key')` / `tr('key')` whose value holds a placeholder, unless the call is
    the `sentence={…}` attribute of a `SentenceWithLink`;
  · a LITERAL KEY PASSED AS A PROP (`sentenceKey="key"`) whose value holds a placeholder, unless
    the prop is one of `SENTENCE_PROPS` below — a prop whose component is contracted to render it
    through the primitive, which `choose-customer-first.test.ts` is what proves.

⚠️ THE SECOND DIRECTION IS THE ONE THAT WOULD HAVE MISSED THE DEFECT. `ChooseCustomerFirst` takes
its key as a PROP, so the four screens contain no literal `t('crmNoCustomerSelected')` for the
first rule to see at all. A gate built only on rule 1 would have read ZERO findings over the exact
four screens she was looking at.

⛔ AND COMMENTS ARE STRIPPED FIRST — the eleventh-plus instance of that class in this repository.
This file's own header quotes `{link}` and so does the docblock on the repair.

    python scripts/measurements/unreplaced-placeholders.py              # report
    python scripts/measurements/unreplaced-placeholders.py --check      # gate, for CI
    python scripts/measurements/unreplaced-placeholders.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

WEB = pathlib.Path("apps/web")
DICTIONARIES = WEB / "lib" / "i18n" / "translations"
ROOTS = ("app", "components", "lib")
BUDGET = 0

BLOCK = re.compile(r"/\*.*?\*/", re.S)
LINE = re.compile(r"(?<![:'\"\\])//[^\n]*")

# `{link}` / `{count}` / `{الخانة}` — a brace pair around a word, in either script.
PLACEHOLDER = re.compile(r"\{[A-Za-z\u0600-\u06FF][\w\u0600-\u06FF]*\}")

# A dictionary entry: four-space indented `key:` followed by its value, which may be several
# quoted chunks joined with `+` across lines. The value ends at the next entry at the same indent.
ENTRY = re.compile(
    r"^\s{4}([A-Za-z_]\w*):\s*((?:[^,\n]|\n(?!\s{4}[A-Za-z_]\w*:))*)",
    re.M,
)

# `t('key')` with NOTHING else inside the parentheses.
BARE_CALL = re.compile(r"\b(?:t|tr|translate)\(\s*'([A-Za-z_]\w*)'\s*\)")

# `sentenceKey="key"` — a literal dictionary key handed to a component as a prop.
KEY_PROP = re.compile(r"\b(\w*[Kk]ey)\s*=\s*[\"']([A-Za-z_]\w*)[\"']")

#: Props whose RECEIVING component substitutes the marker, so a marker-bearing key may be handed
#: to one. Two mechanisms, and the declaration says which:
#:
#:   · `SentenceWithLink` splits the marker itself — the key is resolved bare and the component
#:     renders the two halves around a link;
#:   · the consumer resolves it WITH PARAMS — `t(prop, { amount: … })`.
#:
#: ⛔ ADDING A NAME HERE IS A CLAIM ABOUT ANOTHER FILE, so each entry NAMES the file that makes it
#: true and the gate checks that file exists and really resolves the prop. A declaration nothing
#: backs is a permission to print a marker, which is the thing this gate exists to refuse.
MARKER_PROPS: dict[str, tuple[str, str]] = {
    "sentenceKey": (
        "apps/web/components/customer/ChooseCustomerFirst.tsx",
        "handed to `SentenceWithLink` as `sentence={t(sentenceKey)}`, which splits the marker; "
        "asserted by apps/web/test/choose-customer-first.test.ts",
    ),
    "remitLabelKey": (
        "apps/web/components/finance/InvoiceCollectionControls.tsx",
        "resolved with its figure — `t(remitLabelKey, { amount: formatMoney(…) })` — so the "
        "marker never reaches the button",
    ),
}

#: The attribute that means «the marker is this component's to split».
SENTENCE_ATTRIBUTE = "sentence="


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


def marker_keys() -> dict[str, list[str]]:
    """key → the markers its value carries, read from the dictionary files as text.

    ⚠️ READ AS TEXT rather than imported, because these are TypeScript modules and this gate runs
    under python — the same choice every sibling measurement here makes.
    """
    out: dict[str, set[str]] = {}
    for path in sorted(DICTIONARIES.glob("*.ts")):
        body = strip_comments(path.read_text(encoding="utf-8"))
        for match in ENTRY.finditer(body):
            found = set(PLACEHOLDER.findall(match.group(2)))
            if found:
                out.setdefault(match.group(1), set()).update(found)
    return {key: sorted(values) for key, values in out.items()}


def source_files() -> list[pathlib.Path]:
    out: list[pathlib.Path] = []
    for root in ROOTS:
        base = WEB / root
        if not base.exists():
            continue
        for path in base.rglob("*.ts*"):
            if ".next" in path.parts or "translations" in path.parts:
                continue
            out.append(path)
    return sorted(out)


def _is_a_type_annotation(body: str, at: int) -> bool:
    """🔴 IS THIS `Key` A PROP, OR THE TAIL OF A TYPE?

    ⚠️ FOUND BY THIS GATE REPORTING ITS OWN FALSE POSITIVE, 24 December, on a file merged from
    another branch:

        const days = (v: number | null, key: TranslationKey = 'insAgrDays') =>
          v === null ? unset : t(key, { days: v });

    `TranslationKey` ends in `Key`, so `KEY_PROP` read `TranslationKey = 'insAgrDays'` as a prop
    handing a marker-carrying key to a component — when it is a PARAMETER'S TYPE with a default,
    and the next line resolves it WITH the figure. ⛔ The marker reaches nobody.

    ⟶ THE READER IS FIXED, NOT THE CODE. Declaring `TranslationKey` in `MARKER_PROPS` would have
      been the wrong answer twice over: it is not a prop, and the declaration would then exempt
      every genuine `TranslationKey=` prop anywhere in the tree — the gate going quiet on a whole
      shape to silence one line. ⚠️ Eleventh instance of that class in this repository, and the
      recorded rule each time is the same: fix the reader.

    The test is positional and narrow: scan back over the identifier and any whitespace, and
    answer true only when the character before it is a `:` — which is a type position in
    TypeScript and nothing else. ⛔ A JSX prop is never preceded by a colon.
    """
    i = at
    # Step back over the identifier itself, which the match starts at.
    while i > 0 and (body[i - 1].isalnum() or body[i - 1] == "_"):
        i -= 1
    while i > 0 and body[i - 1] in " \t":
        i -= 1
    return i > 0 and body[i - 1] == ":"


def _attribute_before(body: str, at: int) -> str:
    """The JSX attribute a call sits inside, looking back from its opening paren.

    ⚠️ IT LOOKS BACK FOR `sentence={` SPECIFICALLY rather than parsing JSX. The call we are
    classifying is `sentence={t('key')}`, so the attribute name is the token immediately before
    the brace that opens the expression — at most a few characters away, whitespace aside.
    """
    window = body[max(0, at - 40):at]
    return window


def findings() -> list[str]:
    keys = marker_keys()
    if not keys:
        return ["apps/web/lib/i18n/translations holds no key this gate can read."]

    out: list[str] = []
    for path in source_files():
        body = strip_comments(path.read_text(encoding="utf-8"))

        for match in BARE_CALL.finditer(body):
            key = match.group(1)
            if key not in keys:
                continue
            if SENTENCE_ATTRIBUTE in _attribute_before(body, match.start()):
                continue
            number = body[: match.start()].count("\n") + 1
            out.append(
                "%s:%d — `%s` carries %s and is resolved with no params. The marker is printed as "
                "text. Pass the figures, or hand it to `SentenceWithLink` as `sentence={…}`."
                % (path.as_posix(), number, key, ", ".join(keys[key]))
            )

        for match in KEY_PROP.finditer(body):
            prop, key = match.group(1), match.group(2)
            if key not in keys or prop in MARKER_PROPS:
                continue
            if _is_a_type_annotation(body, match.start()):
                continue
            number = body[: match.start()].count("\n") + 1
            out.append(
                "%s:%d — `%s=\"%s\"` hands on a key carrying %s, and `%s` is not a declared "
                "marker prop. Either its component substitutes the marker — then declare it in "
                "MARKER_PROPS, naming the file that does — or the marker reaches a reader."
                % (path.as_posix(), number, prop, key, ", ".join(keys[key]), prop)
            )

    # ⚠️ AND THE REVERSE DIRECTION, WHICH IS WHAT KEEPS THE DECLARATIONS HONEST. A declared prop
    # whose named file has gone, or which that file no longer resolves, is a standing permission to
    # print a marker with nothing behind it.
    for prop, (named, reason) in MARKER_PROPS.items():
        target = pathlib.Path(named)
        if not target.exists():
            out.append(
                "MARKER_PROPS[%r] names %s, which is not on disk. A prop is exempt only while "
                "something substitutes its marker." % (prop, named)
            )
            continue
        consumer = strip_comments(target.read_text(encoding="utf-8"))
        # Either resolved WITH params, or handed to the primitive as `sentence={t(prop)}`.
        resolved = re.search(r"\bt\(\s*%s\s*,"
                             % re.escape(prop), consumer) or re.search(
            r"sentence=\{\s*t\(\s*%s\s*\)" % re.escape(prop), consumer
        )
        if not resolved:
            out.append(
                "MARKER_PROPS[%r] says %s substitutes it, and that file neither resolves `%s` "
                "with params nor hands it to `SentenceWithLink`. The declaration has gone stale."
                % (prop, named, prop)
            )

    return out


def report() -> None:
    keys = marker_keys()
    found = findings()
    say(
        "unreplaced placeholders — %d key(s) carry a marker, %d source file(s), budget %d"
        % (len(keys), len(source_files()), BUDGET)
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

    # --- the dictionary reader
    sample = (
        "export const X = {\n"
        "  AR: {\n"
        "    plain: 'لا شيء',\n"
        "    withLink:\n"
        "      'افتح عميلاً من {link} ثم ارجع.',\n"
        "    withCount: 'عددها {count}',\n"
        "  },\n"
        "};\n"
    )
    entries = {m.group(1): sorted(set(PLACEHOLDER.findall(m.group(2)))) for m in ENTRY.finditer(sample)}
    check("a plain value carries no marker", entries.get("plain"), [])
    check("a marker on the CONTINUATION line is found", entries.get("withLink"), ["{link}"])
    check("a same-line marker is found", entries.get("withCount"), ["{count}"])

    # --- the call matcher
    check(
        "a bare call is matched",
        bool(BARE_CALL.search("{t('crmNoCustomerSelected')}")),
        True,
    )
    check(
        "a call WITH params is not matched",
        bool(BARE_CALL.search("t('errRequired', { الخانة: label })")),
        False,
    )
    check(
        "the sentence attribute is recognised",
        SENTENCE_ATTRIBUTE in _attribute_before("<SentenceWithLink sentence={t('k')} />", 34),
        True,
    )
    check(
        "a bare <p> render is NOT recognised as the attribute",
        SENTENCE_ATTRIBUTE in _attribute_before("<p role=\"note\">{t('k')}</p>", 16),
        False,
    )

    # --- the prop matcher, which is the direction that would have missed the walk's own defect
    check(
        "a literal key prop is matched",
        KEY_PROP.search('sentenceKey="crmNoCustomerSelected"').groups()
        if KEY_PROP.search('sentenceKey="crmNoCustomerSelected"')
        else None,
        ("sentenceKey", "crmNoCustomerSelected"),
    )
    check(
        "a non-key prop is not matched",
        bool(KEY_PROP.search('basePath="/crm"')),
        False,
    )
    # --- 🔴 a TYPE ANNOTATION ending in `Key` is not a prop (the gate's own false positive)
    ANNOTATION = (
        "const days = (v: number | null, key: TranslationKey = 'insAgrDays') =>\n"
        "  v === null ? unset : t(key, { days: v });"
    )
    annotation_at = ANNOTATION.index("TranslationKey")
    check(
        "🔴 a parameter's TYPE ending in `Key` is recognised as a type, not a prop",
        _is_a_type_annotation(ANNOTATION, annotation_at),
        True,
    )
    PROP = '<SentenceWithLink sentenceKey="crmNoCustomerSelected" />'
    check(
        "⛔ and a real JSX prop is still NOT a type annotation",
        _is_a_type_annotation(PROP, PROP.index("sentenceKey")),
        False,
    )
    check(
        "⚠️ nor is an object literal's key, which is followed by a colon rather than preceded",
        _is_a_type_annotation("{ sentenceKey: 'x' }", 2),
        False,
    )

    # --- comments
    commented = "/*\n * it printed {link} here.\n */\nconst a = 1;\n"
    check(
        "a marker inside a comment is stripped",
        bool(PLACEHOLDER.search(strip_comments(commented))),
        False,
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
        found = findings()
        for item in found:
            say("  - %s" % item)
        say("%d finding(s), budget %d" % (len(found), BUDGET))
        raise SystemExit(1 if len(found) > BUDGET else 0)
    report()
