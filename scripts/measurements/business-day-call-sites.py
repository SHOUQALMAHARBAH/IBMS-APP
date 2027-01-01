"""EVERY PLACE THIS SYSTEM COUNTS A WORKING DAY, AND ON WHOSE DAYS IT COUNTS THEM TODAY.

## 🔴 THIS IS MODULE 2's FIRST DELIVERABLE, AND IT IS A DELIVERABLE BECAUSE OF WHAT IT PREVENTS

`docs/modules/module-02-calendar-and-deadlines.md` §6 item 1, in its own words: *«تقريرُ الافتراضِ
القديمِ أولاً — على أيِّ أيامٍ تحسب الدالّةُ اليوم، وأيُّ الـ١٨ موضعاً يتغيّر. هذا تسليمُك الأوّل،
قبل أيِّ كود.»* And §7 item 3: *«ما يُنزَّل التقويمُ قبل تقريرِ الافتراضِ القديم — وإلّا غيّرنا
أرقاماً قديمةً بصمت.»*

⟶ The hazard is specific and it is not «a bug». Every deadline in this product is computed from a
  weekend that is **hard-coded** — `JORDAN_WEEKEND_DAYS = [5, 6]` — and most call sites pass no
  holiday calendar at all. Giving each organisation its own working week will move dates that are
  already on screen and already in the database. **Which ones, and by how much, is answerable
  only before the change.** Afterwards there is nothing to compare against.

## WHAT IT MEASURES, AND WHY EACH COLUMN IS THERE

  * **the call** — file and line, so a reader can open it.
  * **what it counts** — the unit the duration is in. `calendarDays`, `months` and un-windowed
    `minutes`/`hours` never consult a calendar at all, so they are NOT in the population; saying
    so is half the report, because «18 sites» would otherwise be read as 18 wrong answers.
  * **whose days today** — `JORDAN_WEEKEND_DAYS` unless the caller passes `weekendDays`.
  * **holidays today** — whether a calendar reaches this call. Measured, not assumed.
  * **changes when the calendar lands** — the answer this report exists for.

## ⛔ AND IT STRIPS COMMENTS FIRST

Six recorded instances of the comment-quotes-the-pattern class in this repository. `business-days.
util.ts`'s own header names `addBusinessDays()` and five call sites in prose; counting those would
make the util its own biggest caller.

    python scripts/measurements/business-day-call-sites.py              # the report
    python scripts/measurements/business-day-call-sites.py --markdown   # the table for the paper
    python scripts/measurements/business-day-call-sites.py --check      # gate: the paper is current
    python scripts/measurements/business-day-call-sites.py --self-test  # prove it can fail
"""

from __future__ import annotations

import pathlib
import re
import sys

API = pathlib.Path("apps/api/src")
WEB = pathlib.Path("apps/web")
PAPER = pathlib.Path("docs/module-2-old-assumption.md")

UTIL = "business-days.util"

# The three entry points that consult a calendar. ⛔ `utcDateKey` and `parseTimeOfDay` are NOT
# here: they are string helpers that cannot produce a date.
CALLS = ("addBusinessDays", "applyDuration", "isBusinessDay", "addWorkingMinutes")

# A unit that never reads `businessDayOptions`. Saying so is half the report: without it «18
# sites» reads as eighteen wrong answers, and most of them are right.
CALENDAR_FREE_UNITS = ("calendarDays", "months")


def say(line=""):
    """`print`, on a cp1252 console. The recorded fault; fixed at the print site."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


def strip_comments(source: str) -> str:
    """Blank `//` and `/* */`, KEEPING newlines — every finding is a line number."""
    out = []
    i, n = 0, len(source)
    in_line = in_block = False
    quote = None
    while i < n:
        ch = source[i]
        nxt = source[i + 1] if i + 1 < n else ""
        if in_line:
            out.append("\n" if ch == "\n" else " ")
            if ch == "\n":
                in_line = False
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


def importers():
    """Every non-spec file that imports the util, in both workspaces."""
    out = []
    for root in (API, WEB):
        for path in sorted(root.rglob("*.ts")):
            if path.name.endswith((".spec.ts", ".test.ts")):
                continue
            if "node_modules" in path.parts:
                continue
            text = path.read_text(encoding="utf-8")
            if UTIL in strip_comments(text):
                out.append(path)
    return out


def call_sites():
    """(path, line, call, window) for every real call, comments stripped."""
    out = []
    for path in importers():
        source = strip_comments(path.read_text(encoding="utf-8"))
        lines = source.splitlines()
        for number, line in enumerate(lines, start=1):
            for call in CALLS:
                # `name(` but not `import { name }` and not `function name(`
                if re.search(r"(?<![A-Za-z0-9_.])%s\s*\(" % call, line) and not re.search(
                    r"(?:function|import|export)\s", line
                ):
                    window = "\n".join(lines[number - 1 : number + 11])
                    out.append((path, number, call, window))
    return out


def resolve_constant(name):
    """The `unit:` of a duration declared as a named constant, searched across both workspaces.

    🔴 WHY THIS EXISTS: the first run reported «READ IT: the unit could not be determined» for SIX
    of thirteen call sites — every one of which passes a NAMED constant rather than an object
    literal (`DSR_EXTENSION_DURATION`, `SLA_DASHBOARD_DUE_SOON_WINDOW`, the registry's own entry).

    ⚠️ Reporting that honestly was right and leaving it there would not be: a report whose job is
    «which answers change» cannot answer «read it yourself» for half its population. ⟶ The
    declaration is found and its unit read.

    ⛔ It returns `None` rather than guessing when the name is not a single declaration — a wrong
    unit here would put a site in the wrong half of the report, which is worse than an unknown.
    """
    if not re.fullmatch(r"[A-Z][A-Z0-9_]*", name or ""):
        return None
    for root in (API, WEB):
        for path in root.rglob("*.ts"):
            if "node_modules" in path.parts:
                continue
            source = strip_comments(path.read_text(encoding="utf-8"))
            m = re.search(
                r"(?:const|readonly)\s+%s[^=]*=\s*\{(.{0,400}?)\}" % re.escape(name),
                source,
                re.S,
            )
            if m:
                unit = re.search(r"unit:\s*'([A-Za-z]+)'", m.group(1))
                if unit:
                    return unit.group(1)
    return None


def call_arguments(window, call):
    """The text between a call's own parentheses, by matching them.

    ⛔ NOT a regex over a window. `applyDuration(baseDate, toSlaDuration(a, b, c))` nests, and a
    lazy match to the first `)` would cut the arguments in half — which would miss exactly the
    calendar this report is looking for.
    """
    m = re.search(r"(?<![A-Za-z0-9_.])%s\s*\(" % re.escape(call), window)
    if m is None:
        return ""
    depth, i = 0, m.end() - 1
    while i < len(window):
        if window[i] == "(":
            depth += 1
        elif window[i] == ")":
            depth -= 1
            if depth == 0:
                return window[m.end() : i]
        i += 1
    # An unbalanced call means the window cut it off; the wider window is the honest fallback,
    # and it errs toward «already correct», so the caller's own non-vacuity floor is what catches
    # a matcher that broke.
    return window


def classify(path, call, window):
    """(unit, whose days today, holidays today, does the answer change).

    ⚠️ THE UNIT IS READ FROM THE CALL'S OWN WINDOW, which is why the window is twelve lines: a
    duration literal is frequently written across several after prettier has wrapped it. A
    LINE-oriented read is how `check:date-formatting` missed two sites for a month — recorded.
    """
    unit = None
    m = re.search(r"unit:\s*'([A-Za-z]+)'", window)
    if m:
        unit = m.group(1)
    elif call in ("addBusinessDays", "isBusinessDay"):
        unit = "businessDays"
    elif call == "addWorkingMinutes":
        unit = "minutes (windowed)"
    else:
        # A named constant, or a value the caller was handed. Resolve the first; say so for the
        # second rather than guessing.
        named = re.search(
            r"%s\s*\(\s*[^,]+,\s*([A-Za-z_][A-Za-z0-9_.]*)" % re.escape(call), window
        )
        if named:
            whole = named.group(1)
            unit = resolve_constant(whole.split(".")[-1])
            if unit is None and "." in whole:
                unit = "from the row (`%s`)" % whole
            if unit is None:
                # A LOCAL, declared earlier in this same file. ⚠️ Searched in the file rather than
                # across the tree, because a lowercase name is not unique and the wrong
                # declaration would put a site in the wrong half of this report.
                source = strip_comments(path.read_text(encoding="utf-8"))
                local = re.search(
                    r"(?:const|let)\s+%s\b(.{0,600}?)unit:\s*'([A-Za-z]+)'"
                    % re.escape(whole.split(".")[0]),
                    source,
                    re.S,
                )
                if local:
                    unit = local.group(2)
                else:
                    # ⚠️ READ BY HAND FIRST, THEN TAUGHT. The last unresolved site was
                    # `computeDueAtFromRegistry`, whose `duration` is a TERNARY over two fields of
                    # a registry ENTRY — so there is no single unit to resolve, and saying
                    # «businessDays» would be false for the twenty-odd entries that are not.
                    # ⟶ The honest answer is that the unit comes from the registry and varies,
                    # which is a fact about the SITE rather than a failure to read it.
                    varies = re.search(
                        r"(?:const|let)\s+%s\b(.{0,400}?)entry\." % re.escape(whole.split(".")[0]),
                        source,
                        re.S,
                    )
                    if varies:
                        unit = "from SLA_REGISTRY (varies by workflow)"

    # 🔴 THE CALL'S OWN ARGUMENTS, NOT ITS NEIGHBOURHOOD. The first version tested the whole
    # twelve-line window, and `sla-timer.service.ts:248` — the regulatory fast track, which passes
    # NO calendar — was reported as already correct because four lines BELOW it a different branch
    # builds a holiday set. A false «no, this does not change» is the worst answer this report can
    # give: it is a date that moves with nobody expecting it.
    args = call_arguments(window, call)
    #
    # ⚠️ `options` AND `calendar` ARE ON THE LIST NOW, and the reason is that the first version of
    # this matcher named `follow-up.util.ts` as still hard-coded while its parameter had become
    # REQUIRED — it hands its caller's calendar straight through under the name `options`, which is
    # what a pure function's parameter is called. A matcher that only recognises the SHAPE of a
    # calendar misses the one call site that cannot possibly be missing one.
    passes_options = bool(
        re.search(
            r"businessDayOptions|holidays|weekendDays|businessDayOptionsFor"
            r"|\boptions\b|\bcalendar\b|\bstageCalendar\b",
            args,
        )
    )

    if unit in CALENDAR_FREE_UNITS:
        return unit, "-", "-", "no — this unit never reads a calendar"
    if passes_options:
        # ⚠️ ORDERED BEFORE THE «unknown unit» BRANCH, and the first version was not — which made
        # `computePolicyDueAt` report «READ IT» while being the ONE call site in the product that
        # already hands the calendar down. A site whose answer is already the caller's is the most
        # interesting row in this table, and it was the one the report could not name.
        return unit or "the policy's", "the caller's", "yes", "yes — the caller decides whose week"
    if unit is None:
        return "?", "?", "?", "READ IT: the unit could not be determined"
    return (
        unit,
        "JORDAN_WEEKEND_DAYS (Fri+Sat, hard-coded)",
        "no",
        "YES — an office on another week gets a different date",
    )


def rows():
    out = []
    for path, number, call, window in call_sites():
        unit, whose, holidays, changes = classify(path, call, window)
        out.append(
            {
                "file": path.as_posix(),
                "line": number,
                "call": call,
                "unit": unit,
                "whose": whose,
                "holidays": holidays,
                "changes": changes,
            }
        )
    return out


def markdown(found):
    lines = [
        "| الموضِع | الاستدعاء | الوحدة | على أيامِ مَن اليوم | العُطَل | يتغيّر؟ |",
        "|---|---|---|---|---|---|",
    ]
    for r in found:
        # ⚠️ THE UNIT IS NOT WRAPPED WHEN IT ALREADY CARRIES A BACKTICK. «from the row
        # (`stage.offset`)» inside `...` produces NESTED code spans, which markdown renders as
        # broken text — and `check:markdown-tables` cannot see it, because the row's PIPES are
        # still correct.
        unit = r["unit"]
        lines.append(
            "| `%s:%d` | `%s` | %s | %s | %s | %s |"
            % (
                r["file"],
                r["line"],
                r["call"],
                unit if "`" in unit else "`%s`" % unit,
                r["whose"],
                r["holidays"],
                r["changes"],
            )
        )
    return "\n".join(lines)


def run_self_test():
    import tempfile

    cases = [
        ("a plain business-day call with no calendar", "addBusinessDays(start, 7);", True),
        ("a call that passes the calendar", "addBusinessDays(s, 7, businessDayOptions);", True),
        ("a calendar-days duration", "applyDuration(now, { value: 30, unit: 'calendarDays' });", True),
        ("the import itself", "import { addBusinessDays } from './business-days.util';", False),
        ("a comment naming the call", "// addBusinessDays(start, 7) is what this used to do", False),
        ("a block comment naming it twice", "/* addBusinessDays( and addBusinessDays( */", False),
    ]
    failed = 0
    with tempfile.TemporaryDirectory() as tmp:
        base = pathlib.Path(tmp)
        global API, WEB
        kept = (API, WEB)
        API, WEB = base / "api", base / "web"
        API.mkdir(parents=True)
        WEB.mkdir(parents=True)
        try:
            for name, body, must_find in cases:
                probe = API / "probe.ts"
                probe.write_text(
                    "import { addBusinessDays, applyDuration } from './business-days.util';\n"
                    + body
                    + "\n",
                    encoding="utf-8",
                )
                # The import line itself must never count, so it is in every probe.
                found = [r for r in rows() if r["line"] > 1]
                ok = bool(found) == must_find
                if not ok:
                    failed += 1
                say("  %s %s" % ("ok  " if ok else "FAIL", name))
                probe.unlink()
        finally:
            API, WEB = kept

    say("  self-test: %d passed, %d failed" % (len(cases) - failed, failed))
    return 1 if failed else 0


def main():
    if "--self-test" in sys.argv:
        say("  self-test")
        return run_self_test()

    found = rows()

    # NON-VACUITY. A matcher that stopped matching reports zero call sites, which reads exactly
    # like «nothing counts working days here» — the opposite of this file's whole subject.
    if len(found) < 8:
        say("REFUSED: only %d call site(s) found. The util is imported by %d non-spec file(s),"
            % (len(found), len(importers())))
        say("so a single-figure count means the MATCHER broke, not the tree.")
        return 1

    # ⚠️ A SECOND, INDEPENDENT FLOOR: `business-days.util.ts`'s own header records the measurement
    # this script re-derives — «the holidays reach exactly ONE evaluation path:
    # `sla-status.config.ts`». Two readings by different methods agreeing is what makes either
    # worth quoting; one of them silently changing is what this catches.
    #
    # ⚠️ 1 -> 9 ON 2026-12-14, AND THE FLOOR MOVED RATHER THAN BEING REMOVED. Row 13 wired every
    # site that counts working days through `WorkingCalendarService`, so the figure this re-derives
    # is nine; `sla-status.config.ts` is still among them and is still named, because it is the
    # one path that was already caller-decided and a check that stopped naming it would stop
    # noticing if it regressed.
    #
    # 9 -> 10 ON 2026-12-29 (module 18 item 10): the renewal list says how many WORKING days are
    # left, counted on the office's own calendar.
    #
    # 10 -> 12 (closing stage 1): the privacy report counts a request's first WORKING day on it.
    decided = [r for r in found if r["changes"].startswith("yes")]
    if len(decided) != 12 or not any(
        "sla-status.config.ts" in r["file"] for r in decided
    ):
        say("REFUSED: %d call site(s) take the caller's calendar; this check expects 12 and"
            % len(decided))
        say("`sla-status.config.ts` among them. Two readings of the same tree disagree, so one of")
        say("them is wrong -- read `business-days.util.ts`'s header and this file before trusting")
        say("either. ⚠️ A FALLING figure is the dangerous direction: it means a call site stopped")
        say("passing a calendar, which is a date that moves with nobody expecting it.")
        say("header says there is exactly ONE and names `sla-status.config.ts`. Two readings")
        say("disagree, so one of them is wrong — read both before trusting either.")
        return 1

    if "--markdown" in sys.argv:
        say(markdown(found))
        return 0

    # 🔴 `--write` WRITES THE TABLE INTO THE PAPER AS UTF-8 BYTES, AND IT EXISTS BECAUSE
    # `--markdown` CANNOT BE PIPED ON THIS HOST.
    #
    # Every row carries a `—` and several carry Arabic, so `print` raises `UnicodeEncodeError` on
    # this cp1252 console; and capturing the output of a run that `say()` has already re-encoded
    # gives back mojibake, which is what a first attempt at regenerating the paper produced
    # («'utf-8' codec can't decode byte 0x97»). ⛔ The fix is NOT to re-encode stdout — that leaves
    # the next reader to rediscover it on a different console. The table is a FILE, so it is
    # written as one, which is the repair message 70 §5 already chose for the §٥ worklist.
    #
    # ⚠️ IT REPLACES THE TABLE AND NOTHING ELSE. The paper's prose is the BEFORE measurement — what
    # each site counted on before any of it was wired — and a regeneration that overwrote it would
    # destroy the only record of what the system used to do.
    if "--write" in sys.argv:
        paper = PAPER
        body = paper.read_bytes().decode("utf-8")
        lines = body.split("\n")
        start = None
        for i, line in enumerate(lines):
            if line.startswith("|---|---|---|---|---|---|"):
                start = i - 1
                break
        if start is None:
            say("REFUSED: the six-column table is not in %s" % PAPER)
            return 1
        end = start
        while end < len(lines) and lines[end].startswith("|"):
            end += 1
        table = markdown(found).split("\n")
        paper.write_bytes(
            "\n".join(lines[:start] + table + lines[end:]).encode("utf-8")
        )
        say("wrote %d row(s) into %s" % (len(table) - 2, PAPER))
        return 0

    changing = [r for r in found if r["changes"].startswith("YES")]
    free = [r for r in found if r["changes"].startswith("no")]
    say("every place this system counts a working day")
    say("  non-spec importers        : %d" % len(importers()))
    say("  call sites                : %d" % len(found))
    say("  answers that CHANGE       : %d   (hard-coded Fri+Sat, no holidays)" % len(changing))
    say("  already caller-decided    : %d"
        % len([r for r in found if r["changes"].startswith("yes")]))
    say("  never read a calendar     : %d   (calendarDays / months)" % len(free))
    say()
    for r in found:
        say("  %s:%d  %s(%s)  %s" % (r["file"], r["line"], r["call"], r["unit"], r["changes"]))

    if "--check" not in sys.argv:
        return 0

    # The paper has to carry THIS table, or it is a claim about a measurement nobody re-ran.
    if not PAPER.is_file():
        say()
        say("REFUSED: %s does not exist. Module 2 §7 item 3: the calendar does not land" % PAPER)
        say("before the old-assumption report, «or we changed old numbers in silence».")
        return 1
    text = PAPER.read_text(encoding="utf-8")
    missing = [
        "%s:%d" % (r["file"], r["line"]) for r in found if "%s:%d" % (r["file"], r["line"]) not in text
    ]
    say()
    if missing:
        say("FAIL: %d call site(s) are not in %s:" % (len(missing), PAPER))
        for site in missing:
            say("  %s" % site)
        say()
        say("Re-generate its table with --markdown. A report that does not name a site is a")
        say("site whose old answer nobody recorded before it changed.")
        return 1
    say("OK: all %d call sites are named in %s." % (len(found), PAPER))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
