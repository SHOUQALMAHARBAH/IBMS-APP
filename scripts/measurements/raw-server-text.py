#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Every place the server's own `message` string still reaches a screen, grouped by screen.

WHY THIS EXISTS
---------------
Owner decision 172: «كل رسالة خطأ في النظام تصير جملة عربية من الجمل الأربع والثلاثين أدناه، تحت
الخانة الغلط نفسها». Message 61 built the machinery — `validationExceptionFactory` sends a rule code,
`field-error.ts` maps it to one of her sentences — and wired three demo-path screens. What it did not
do is the other 289 sites, and a screen with some of her sentences and some of the server's English
is worse than one with none, because the reader cannot tell which they are looking at.

⟶ So the remaining population is COUNTED rather than estimated, grouped by the screen that owns it,
and the budget may only FALL. At zero, no screen renders the api's prose.

🔴 IT READS COMMENT-FREE SOURCE, AND THE REASON IS A MEASURED DEFECT
--------------------------------------------------------------------
`field-error.ts` and `api-client.ts` carry comments that QUOTE the idiom being removed — «This file
used to hold `err instanceof ApiError ? err.message : t('…')`» — and a plain grep counts all three.
That is the comment-quotes-the-pattern class, which this repo has now recorded fifteen times, found
again inside the sentences warning about it. Measured: the raw grep is 4 in `lib/` and the real
figure is 1.

⚠️ AND THE STRIPPER IS STRING-AWARE RATHER THAN POSITIONAL. The recorded hazard with a naive `//`
blank is that it eats the one inside an `https://` URL and silently truncates the rest of the line.
This one tracks string and template-literal state, so a `//` inside a quoted value is not a comment.
Both directions are self-tested below.

NEWLINES ARE KEPT so a reported line number is the real one. A line number nobody can re-derive
cannot carry a rule.

WHAT COUNTS
-----------
Any `<ident>.message` read in non-test source under `apps/web/{app,components,lib}`. ⛔ NOT keyed on
the variable's NAME: the population is `err`, `error`, `viewError` and `first` today, and keying on a
name list means the next author who writes `catch (problem)` is invisible to this gate. Everything is
counted, and the handful of reads that are legitimately NOT an error message are DECLARED below with
a reason and a path that must exist.
"""
from __future__ import annotations

import io
import os
import re
import sys

# This gate PRINTS ARABIC, and Windows hands Python a cp1252 stdout which raises
# UnicodeEncodeError on the first Arabic character. CI is Linux and defaults to UTF-8, so the crash
# appears ONLY on the machine the gate is developed on — green in CI, broken locally, which is the
# worst direction. Same device as `eastern-digits.py`.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, OSError):
        pass

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
WEB = os.path.join(ROOT, "apps", "web")
ROOTS = ("app", "components", "lib")

# ═══════════════════════════════════════════════════════════════════════════════════════════════
# THE BUDGET. IT MAY ONLY FALL. 281 measured on 2026-11-29 before message 62 §2 converted a screen;
# ZERO is the finished state decision 177 asks for, and every per-screen commit tightens this line.
#
# ⚠️ THE OWNER'S OWN FIGURE WAS 290 ACROSS 142 FILES, from a raw grep. The difference is not a
# disagreement: a raw grep counts the three comments in `field-error.ts` and `api-client.ts` that
# QUOTE the idiom being removed, plus the quoted mentions inside strings. 281 is the figure after
# comments and string bodies are masked — which is the population that can actually reach a reader.
# ═══════════════════════════════════════════════════════════════════════════════════════════════
BUDGET = 0

# A `.message` read that is NOT the server's error prose reaching a reader.
#
# Each entry is `path -> (how many sites, why)`. 🔴 THE COUNT IS THE HALF THAT MATTERS: without it an
# exemption silences the whole FILE forever, so the next author to add an `err.message` render to an
# exempt screen would be invisible to this gate — which is exactly the shape of hole the gate exists
# to close. ⟶ The count is asserted in BOTH directions, so a new site in an exempt file fails by name
# and a converted one demands the figure be tightened.
#
# And a path that stops existing fails too, so an entry cannot outlive the file it was written for
# and quietly silence some later file that takes the name.
#
# ⛔ `lib/i18n/action-error.ts` IS DELIBERATELY ABSENT FROM THIS LIST. It used to be the one helper
# that returned `err.message` on purpose — its own header recorded the debt and said closing it
# needed error codes on the wire. Message 61 shipped the codes, so message 62 rewrote its body to
# delegate to `refusalSentence`, and it now reads no message at all. An exemption for it would have
# hidden the very debt it was written to keep visible.
EXEMPT = {
    os.path.join("lib", "auth", "api-client.ts"): (
        3,
        "THE WIRE BOUNDARY ITSELF. This is where the response body is parsed and `ApiError.message` "
        "is constructed — `body.message` is the api's field, not a rendered string. Something has to "
        "read the wire; the rule is that nothing downstream of here renders what it built.",
    ),
    os.path.join("app", "(auth)", "forgot-password", "page.tsx"): (
        2,
        "`res.message` is a SUCCESS body, not an error — the api's 200 confirmation for a password "
        "reset request. ⚠️ REPORTED rather than converted: decision 172 rules on «رسالة خطأ», and "
        "replacing a success sentence is a decision she has not been asked for. It is listed in the "
        "report so the next session sees it.",
    ),
    os.path.join("app", "(app)", "settings", "email", "page.tsx"): (
        1,
        "ONE SITE, AND IT IS RULED. `gapDetail` shows the api's own English to a reader holding "
        "`diagnostics.view` and to nobody else — the frontend directive's reservation of "
        "implementation detail to the System/Security Administrator. ⛔ So it is not converted: that "
        "sentence names the environment variables an operator must set, and her thirty-four "
        "sentences are addressed to a broker rather than to whoever deploys the system. ⚠️ The OTHER "
        "two sites in this file WERE converted — the action error, and the PROSE MATCH that decided "
        "whether this was a deployment gap at all, which now reads a code off the wire.",
    ),
    os.path.join("components", "gate", "CompanyHistoryPane.tsx"): (
        1,
        "NOT AN ERROR AND NOT THE SERVER'S WORDS: `GateRequestEvent.message` is the LETTER the "
        "office sent the company — decision 212's acceptance or apology text, which module 19 "
        "item 16 requires to reach the company byte for byte. Rendering it verbatim is the rule, "
        "and routing it through `refusalSentence` would replace the owner's sentence.",
    ),
    os.path.join("components", "gate", "OfficeGatePanel.tsx"): (
        1,
        "The same field read on the office's side: the text of the letter that went to the "
        "company, shown to the employee who sent it so he can see exactly what the company "
        "received. An event's `message`, never an `ApiError`'s.",
    ),
}


def code_only(src: str) -> str:
    """Blank comments AND string bodies, keeping every newline so line numbers survive.

    Three things this has to get right, each of which a simpler version got wrong:

    ⚠️ A `//` INSIDE A STRING IS NOT A COMMENT. The recorded hazard is `'https://x/y'`, where a naive
    blank truncates the rest of the real line — so string state is tracked before comment state.

    ⚠️ A QUOTED MENTION IS NOT A READ. `'err.message'` appears in test names and in prose; blanking
    string BODIES is what tells a mention from a member access. Caught by this file's own self-test,
    which is why the string half exists at all.

    🔴 BUT A TEMPLATE INTERPOLATION IS CODE. `` `${err.message} ${t('x')}` `` is a real render and
    ships today at `insurer-directory`. So inside a backtick the literal text is blanked and
    everything between `${` and its matching `}` is KEPT — nesting counted, because a interpolation
    can contain another template.
    """
    out: list[str] = []
    i, n = 0, len(src)
    while i < n:
        ch = src[i]
        two = src[i : i + 2]
        if two == "//":
            j = src.find("\n", i)
            j = n if j < 0 else j
            out.append(" " * (j - i))
            i = j
            continue
        if two == "/*":
            j = src.find("*/", i + 2)
            j = n if j < 0 else j + 2
            out.append("".join(c if c == "\n" else " " for c in src[i:j]))
            i = j
            continue
        if ch in "'\"":
            # A plain string: keep the quotes, blank the body, keep newlines (a broken literal).
            out.append(ch)
            i += 1
            while i < n and src[i] != ch:
                if src[i] == "\\" and i + 1 < n:
                    out.append("  " if src[i + 1] != "\n" else " \n")
                    i += 2
                    continue
                out.append("\n" if src[i] == "\n" else " ")
                i += 1
            if i < n:
                out.append(ch)
                i += 1
            continue
        if ch == "`":
            out.append(ch)
            i += 1
            while i < n and src[i] != "`":
                if src[i] == "\\" and i + 1 < n:
                    out.append("  " if src[i + 1] != "\n" else " \n")
                    i += 2
                    continue
                if src[i : i + 2] == "${":
                    depth = 1
                    out.append("${")
                    i += 2
                    while i < n and depth > 0:
                        if src[i] == "{":
                            depth += 1
                        elif src[i] == "}":
                            depth -= 1
                            if depth == 0:
                                break
                        out.append(src[i])
                        i += 1
                    if i < n:
                        out.append("}")
                        i += 1
                    continue
                out.append("\n" if src[i] == "\n" else " ")
                i += 1
            if i < n:
                out.append("`")
                i += 1
            continue
        out.append(ch)
        i += 1
    return "".join(out)


MESSAGE_READ = re.compile(r"\b([A-Za-z_$][A-Za-z0-9_$]*)\.message\b")


def sources():
    for root in ROOTS:
        base = os.path.join(WEB, root)
        for d, _dirs, files in os.walk(base):
            for name in files:
                if not (name.endswith(".ts") or name.endswith(".tsx")):
                    continue
                if ".test." in name or ".spec." in name:
                    continue
                path = os.path.join(d, name)
                yield os.path.relpath(path, WEB), path


def screen_of(rel: str) -> str:
    """The screen a file belongs to, for grouping.

    A page is its route; a component is its own folder, because one component folder serves one area
    and a reader fixing «the claims screens» wants `components/claim/` in the same group as
    `app/(app)/claims/`.
    """
    parts = rel.replace("\\", "/").split("/")
    if parts[0] == "app":
        # app/(app)/customers/[id]/page.tsx -> customers/[id]
        rest = [p for p in parts[1:-1] if not (p.startswith("(") and p.endswith(")"))]
        return "/".join(rest) if rest else parts[1]
    return "/".join(parts[:2])


def census():
    found: dict[str, list[tuple[str, int, str]]] = {}
    exempted: list[tuple[str, int, str]] = []
    per_exempt_file: dict[str, int] = {}
    scanned = 0
    for rel, path in sources():
        scanned += 1
        with io.open(path, encoding="utf-8") as fh:
            body = fh.read()
        code = code_only(body)
        for n, line in enumerate(code.split("\n"), start=1):
            for match in MESSAGE_READ.finditer(line):
                raw = body.split("\n")[n - 1].strip()
                if rel in EXEMPT:
                    exempted.append((rel, n, raw))
                    per_exempt_file[rel] = per_exempt_file.get(rel, 0) + 1
                else:
                    found.setdefault(screen_of(rel), []).append((rel, n, raw))
                del match
    return found, exempted, scanned, per_exempt_file


# Both directions of the stripper, and the shapes this gate must and must not see. Module level so
# the figure the gate PRINTS is `len()` of the list rather than a number typed beside it — the two
# have gone out of step in this repo before.
SELF_TEST_CASES = [
    # (source, how many reads survive, why)
    ("const x = err.message;", 1, "a plain read is found"),
    ("// const x = err.message;", 0, "a line comment is not code"),
    ("  // trailing reason: err.message", 0, "an indented line comment is not code"),
    ("/* err.message */", 0, "a block comment is not code"),
    ("/*\n * err.message\n */", 0, "a multi-line block comment is not code"),
    ("const u = 'https://x/y'; const x = err.message;", 1,
     "the `//` inside a URL is NOT a comment — the recorded hazard"),
    ("const u = \"a//b\";", 0, "no read here, and the `//` in a string eats nothing after it"),
    ("const u = `t//t`; const x = e.message;", 1, "a template literal's `//` is not a comment"),
    ("const m = `${err.message} x`;", 1, "🔴 a TEMPLATE INTERPOLATION is code and must survive"),
    ("const m = `err.message`;", 0, "a template literal's plain text is not a read"),
    ("const s = 'err.message';", 0, "a quoted mention is a string, not a read"),
    ("const x = viewError.message;", 1, "the receiver's NAME is not what is keyed on"),
    ("const x = problem.message;", 1, "a name nobody has used yet is still counted"),
    ("const x = err.messages;", 0, "the word boundary holds — `messages` is a different field"),
("const x = errmessage;", 0, "no member access, no finding"),
]


def self_test() -> list[str]:
    failures = []
    for src, want, why in SELF_TEST_CASES:
        got = len(MESSAGE_READ.findall(code_only(src)))
        if got != want:
            failures.append("  self-test FAILED (%s): wanted %d, got %d from %r" % (why, want, got, src))
    return failures


def check_exemptions_are_live(per_file: dict[str, int]) -> list[str]:
    out = []
    for rel, (expected, _reason) in EXEMPT.items():
        if not os.path.exists(os.path.join(WEB, rel)):
            out.append("  STALE EXEMPTION: %s does not exist — delete the entry or fix the path" % rel)
            continue
        actual = per_file.get(rel, 0)
        if actual != expected:
            out.append(
                "  🔴 EXEMPT FILE MOVED: %s has %d site(s), its entry declares %d.\n"
                "     A NEW site in an exempt file is NOT exempt by inheritance — read it, convert it "
                "if it renders, and only then change the figure." % (rel.replace("\\", "/"), actual, expected)
            )
    return out


def main() -> int:
    print()
    print("  owner decision 172 — the server's own message text still reaching a screen")
    print()

    failures = self_test()
    if failures:
        print("\n".join(failures))
        return 1
    print("  self-test   %d cases, all pass (comments, strings, template interpolation, URL safety)" % len(SELF_TEST_CASES))

    found, exempted, scanned, per_exempt_file = census()
    total = sum(len(v) for v in found.values())

    stale = check_exemptions_are_live(per_exempt_file)
    if stale:
        print("\n".join(stale))
        return 1

    print("  scanned     %d non-test sources under apps/web/{%s}" % (scanned, ",".join(ROOTS)))
    print()

    if found:
        print("  %-46s %5s" % ("screen", "sites"))
        print("  " + "-" * 54)
        for screen in sorted(found, key=lambda s: (-len(found[s]), s)):
            print("  %-46s %5d" % (screen, len(found[screen])))
        print("  " + "-" * 54)
        print("  %-46s %5d" % ("TOTAL", total))
        print()

    print("  DECLARED EXEMPT — a `.message` read that is not error prose on a screen (%d):" % len(exempted))
    for rel, n, raw in exempted:
        print("    %s:%d" % (rel.replace("\\", "/"), n))
    print()
    print("  and each exempt file is at its declared count, so a NEW site there would fail:")
    for rel, (expected, _reason) in sorted(EXEMPT.items()):
        print("    %-46s %d" % (rel.replace("\\", "/"), expected))
    print()

    if total > BUDGET:
        print("  🔴 %d site(s) render the server's own text, against a budget of %d." % (total, BUDGET))
        print()
        for screen in sorted(found, key=lambda s: (-len(found[s]), s)):
            print("  %s" % screen)
            for rel, n, raw in found[screen]:
                print("    %s:%d  %s" % (rel.replace("\\", "/"), n, raw[:96]))
        print()
        print("  Route the error through `fieldErrors` / `refusalSentence` (owner decision 172).")
        return 1

    if total < BUDGET:
        print("  🔴 %d site(s) against a budget of %d — the budget MAY ONLY FALL." % (total, BUDGET))
        print("  Tighten BUDGET in %s to %d." % (os.path.basename(__file__), total))
        return 1

    if total == 0:
        print("  ok     0 sites — NO screen renders the api's own prose (decision 172, finished)")
    else:
        # ⛔ NOT "ok, no screen renders the api's prose". It does, on %d sites. A gate that prints a
        # reassuring sentence while a ratchet is still mid-descent is a gate whose green is read as
        # done — the exact shape of the six recorded notes decision 176 ruling 3 exists to correct.
        print("  ok     %d site(s), AT the budget — still %d screens to convert, and the budget only falls"
              % (total, len(found)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
