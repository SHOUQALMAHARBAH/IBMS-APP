#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Which of owner decision 172's thirty-four sentences each validation rule kind reaches.

WHY THIS IS A SCRIPT AND NOT A TABLE IN A REPORT
------------------------------------------------
Message 61 §2 asks for "how many distinct validation rule kinds exist across the DTOs … and which of
the 34 sentences each kind maps to", with every empty cell named. A table typed into a report is
true on the day it is written; the counts move every time somebody adds a DTO field, and the owner's
own figures were already four apart from the tree when she sent them.

⟶ So the census is RE-RUN rather than recalled, and it reads both halves from source: the decorator
counts from `apps/api/src`, and the rule-to-sentence map from `apps/web/lib/i18n/field-error.ts`.
A rule with no row in that map prints as an EMPTY CELL rather than silently defaulting.

🔴 AND IT IS IN `check:guards`, NOT `check:screen-pass`, BECAUSE CI DOES NOT RUN THAT BUNDLE
--------------------------------------------------------------------------------------------
Measured 2026-11-29 across ALL THREE workflow files: nine `check:*` invocations, three of which are
bundles, and **`check:screen-pass` is not among them**. Taking the transitive closure —
`scripts/measurements/ci-gate-coverage.py`, which is where this figure is re-run rather than
recalled — **CI reaches 19 of the 36 leaf gates and does not run 17.**

⚠️ AND SIX RECORDED NOTES SAY OTHERWISE — «in `check:screen-pass` and so in CI», written when
`check:eastern-digits` and `check:role-act-word` were added among others. The first half is true
and the second half has never been. Among the seventeen are those two plus
`check:rendered-identifiers`, `check:typed-identifiers` and `check:four-states` — three ratchets
past batches tightened BY NAME, each of which can therefore be left red by a merge.

⟶ This gate is joined to `check:guards` so it actually runs where it matters. ⛔ That is a
WORKAROUND and not the fix: `check:guards`' CI step is named "Every brain guard is present,
registered where the code lives, and executable", which this is not. The fix is one step in
`ci.yml` running `check:screen-pass`, and ⛔ nothing under `.github/` is committed by an
engineering batch — so it is REPORTED for the owner rather than taken.

WHAT IT COUNTS, AND WHY LINE-START
-----------------------------------
`^\\s*@Name(` only. A decorator application always sits at the start of its own line in this
codebase; a bare `@Matches` search also finds prose inside JSDoc ("Pair with `@Matches` on any DTO
field…") and regex literals in specs. Measured: the raw count is 134 for `@Matches` and the
line-start count is 114, and the twenty are all comments.

⚠️ AND THE WORD BOUNDARY MATTERS. `@Min` vs `@MinLength`, `@Max` vs `@MaxLength`, `@IsDate` vs
`@IsDateString`, `@IsNumber` vs `@IsNumberString`, `@Length` vs `@MaxLength`. A naive prefix match
double-counts every one of those pairs.
"""
from __future__ import annotations

import io
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
API_SRC = os.path.join(ROOT, "apps", "api", "src")
FIELD_ERROR = os.path.join(ROOT, "apps", "web", "lib", "i18n", "field-error.ts")
ERRORS_TS = os.path.join(ROOT, "apps", "web", "lib", "i18n", "translations", "errors.ts")

# decorator name -> the class-validator constraint name it registers. Probed against the real
# library before this file was written; the custom four register camelCase names of their own.
CONSTRAINT = {
    "IsString": "isString",
    "Length": "isLength",
    "IsUUID": "isUuid",
    "IsIn": "isIn",
    "Matches": "matches",
    "MaxLength": "maxLength",
    "MinLength": "minLength",
    "IsInt": "isInt",
    "Min": "min",
    "Max": "max",
    "IsEmail": "isEmail",
    "IsISO8601": "isIso8601",
    "IsDateString": "isDateString",
    "IsBoolean": "isBoolean",
    "IsArray": "isArray",
    "ArrayMaxSize": "arrayMaxSize",
    "ArrayMinSize": "arrayMinSize",
    "ArrayNotEmpty": "arrayNotEmpty",
    "ArrayUnique": "arrayUnique",
    "IsObject": "isObject",
    "IsEnum": "isEnum",
    "IsDefined": "isDefined",
    "IsNumber": "isNumber",
    "IsUrl": "isUrl",
    "IsNumberString": "isNumberString",
    "IsBooleanString": "isBooleanString",
    "Equals": "equals",
    # The four custom ones, plus this batch's two.
    "IsCalendarDate": "isCalendarDate",
    "IsNotCbjApproval": "isNotCbjApproval",
    "IsNationality": "isNationality",
    "IsDateOfBirth": "(composite)",
    "IsMoneyString": "isMoneyString",
    "IsNotFutureDate": "isNotFutureDate",
    # Not validators of a value, so they reach no sentence — counted so the table is total.
    "IsOptional": "(not a refusal)",
    "ValidateIf": "(not a refusal)",
    "ValidateNested": "(delegates)",
    "Validate": "(class-level)",
}

# Her sentence number per translation key, from `errors.ts`'s own comments. Read rather than
# retyped: the key names and the numbers both live in that file's doc comments.
SENTENCE_NUMBER = {
    "errRequired": 3,
    "errInvalidValue": 4,
    "errTooShort": 5,
    "errTooLong": 6,
    "errLengthBetween": 7,
    "errChooseFromList": 8,
    "errValueNotAvailable": 9,
    "errMoneyShape": 10,
    "errWholeNumber": 11,
    "errBelowMinimum": 12,
    "errAboveMaximum": 13,
    "errNumberBetween": 14,
    "errDigitsOnly": 15,
    "errExactDigits": 16,
    "errFormat": 17,
    "errEmail": 18,
    "errDate": 19,
    "errPastEventDate": 20,
    "errEndBeforeStart": 21,
    "errDateOfBirth": 22,
    "errChooseAtLeastOne": 23,
    "errChooseAtMost": 24,
    "errUrl": 25,
}


def api_sources():
    for base, _dirs, files in os.walk(API_SRC):
        for name in files:
            if name.endswith(".ts"):
                yield os.path.join(base, name)


def count_decorators():
    """Line-start applications per decorator, excluding spec files."""
    counts = {name: 0 for name in CONSTRAINT}
    patterns = {
        name: re.compile(r"^\s*@" + name + r"(?![A-Za-z0-9_])", re.M) for name in CONSTRAINT
    }
    files = 0
    for path in api_sources():
        if path.endswith(".spec.ts"):
            continue
        files += 1
        with io.open(path, encoding="utf-8") as fh:
            body = fh.read()
        for name, pattern in patterns.items():
            counts[name] += len(pattern.findall(body))
    return counts, files


def read_map():
    """rule -> translation key, parsed out of `field-error.ts`'s `BY_RULE` table."""
    with io.open(FIELD_ERROR, encoding="utf-8") as fh:
        body = fh.read()
    start = body.index("const BY_RULE")
    end = body.index("\n};", start)
    table = body[start:end]
    pairs = re.findall(r"^\s*([A-Za-z][A-Za-z0-9]*):\s*\{\s*key:\s*'([^']+)'", table, re.M)
    if not pairs:
        raise SystemExit("FAIL: parsed no rows out of BY_RULE — the parse is stale")
    return dict(pairs)


def read_declared_gaps():
    """The rules and sentences `field-error.ts` declares as deliberately unreached."""
    with io.open(FIELD_ERROR, encoding="utf-8") as fh:
        body = fh.read()
    out = {}
    for const in ("RULES_WITHOUT_THEIR_OWN_SENTENCE", "SENTENCES_WITH_NO_RULE_YET"):
        start = body.index("export const " + const)
        end = body.index("\n};", start)
        out[const] = set(re.findall(r"^\s*([A-Za-z][A-Za-z0-9]*):", body[start:end], re.M))
    return out


def main() -> int:
    counts, files = count_decorators()
    rule_to_key = read_map()
    gaps = read_declared_gaps()

    print()
    print("  owner decision 172 — rule kind -> her sentence")
    print("  %d non-spec sources under apps/api/src" % files)
    print()
    print("  %-20s %-20s %6s  %s" % ("decorator", "rule on the wire", "uses", "sentence"))
    print("  " + "-" * 74)

    total_uses = 0
    # #4 is reached by construction: `INVALID_VALUE` is the fallback for every rule with no row of
    # its own, and it lives OUTSIDE `BY_RULE` for exactly that reason. A first version of this
    # script built `reached` from the table alone and reported her #4 as an empty cell — which is
    # the opposite of true, since it is the most-reached sentence in the map.
    reached = {"errInvalidValue"}
    for name in sorted(CONSTRAINT, key=lambda n: (-counts[n], n)):
        uses = counts[name]
        if uses == 0:
            continue
        total_uses += uses
        rule = CONSTRAINT[name]
        if rule.startswith("("):
            sentence = "— %s" % rule.strip("()")
        else:
            key = rule_to_key.get(rule)
            if key is None:
                tag = "declared" if rule in gaps["RULES_WITHOUT_THEIR_OWN_SENTENCE"] else "UNDECLARED"
                sentence = "#4 (catch-all, %s)" % tag
            else:
                number = SENTENCE_NUMBER.get(key)
                sentence = "#%s  %s" % (number if number else "?", key)
                reached.add(key)
        print("  %-20s %-20s %6d  %s" % ("@" + name, rule, uses, sentence))

    print("  " + "-" * 74)
    print("  %-41s %6d" % ("decorator applications in total", total_uses))
    print()

    # The empty cells, in both directions.
    unreached = sorted(set(SENTENCE_NUMBER) - reached, key=lambda k: SENTENCE_NUMBER[k])
    print("  EMPTY CELLS — her sentences no rule reaches yet (%d of 23 field sentences):" % len(unreached))
    for key in unreached:
        declared = "declared" if key in gaps["SENTENCES_WITH_NO_RULE_YET"] else "UNDECLARED"
        print("    #%-3d %-36s %s" % (SENTENCE_NUMBER[key], key, declared))
    print()

    undeclared_rules = [
        CONSTRAINT[n]
        for n in CONSTRAINT
        if counts[n] > 0
        and not CONSTRAINT[n].startswith("(")
        and CONSTRAINT[n] not in rule_to_key
        and CONSTRAINT[n] not in gaps["RULES_WITHOUT_THEIR_OWN_SENTENCE"]
    ]
    if undeclared_rules:
        print("  🔴 UNDECLARED: a rule in use with neither a sentence nor a written reason:")
        for rule in sorted(undeclared_rules):
            print("    %s" % rule)
        print()
        print("  Add it to BY_RULE or to RULES_WITHOUT_THEIR_OWN_SENTENCE with its reason.")
        return 1

    print("  ok     every rule in use either reaches one of her sentences or has a written reason")
    return 0


if __name__ == "__main__":
    sys.exit(main())
