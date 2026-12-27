#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""A real permission CODE written inside a user-facing string — owner decision 144 ruling 7.

WHY THIS EXISTS
---------------
Decision 144 §٤ states the rule in one line: «الرمز المكتوب داخل نصّ يصير اسم صلاحيته بين «…»» —
a code written inside a text becomes that permission's NAME, and no other word changes. Its table
names NINE cells, and closure B item 6 carries them («تسع خانات ... تطبع الرمز، وتعليم الحارس»).

MEASURED 5 December 2026: all nine are DONE. `perm:claim.delete` carries «يلغي مطالبة سُجّلت
بالخطأ», `smCaseNoReviewers` carries «فحص العقوبات», `roleMatrixNeedsCatalogue` carries the full
ratified name. The ARABIC side of the rule is satisfied — 0 findings over 240 catalogue codes and
every Arabic string in the dictionary.

⟶ So item 6's remaining half is «تعليم الحارس», and this is it. A rule that is satisfied and
  unguarded is a rule that comes back: a code is the easiest thing in the world to paste into a
  sentence explaining a permission, which is exactly how the nine got there.

WHAT IT CHECKS, AND WHY THE TWO LANGUAGES ARE NOT THE SAME QUESTION
-------------------------------------------------------------------
ARABIC — budget ZERO, no exemptions. The substitution's replacement is a RATIFIED ARABIC NAME
         (§٢/§٣ of `docs/decision-144-ratified-strings.md`), so every Arabic site has somewhere to
         go and the rule is completable. It is complete, and this keeps it so.

ENGLISH — a DECLARED, EXACT list that may only SHRINK. Measured the same day: EIGHT English halves
         still carry a code, and they are the same sites plus `aml.alert.open` and
         `access-recertification.review.routine`. ⛔ They are NOT silently fixed here, for a
         reason worth writing down: decision 144's replacement is an Arabic name, and substituting
         it into an English sentence would put Arabic in the English dictionary — while decision
         160 ruling 2 forbids the mirror of that. An English name for a permission is not a thing
         this product has; the catalogue's `name` is developer-facing and decision 127 reserves
         the ratified names to the owner. So the English debt is REPORTED and PINNED rather than
         guessed at.

THE NON-VACUITY FLOORS ARE THE POINT
------------------------------------
Both sides of this comparison have failed before, in this repository, in the direction that
reports success:

  * The catalogue is DOUBLE-quoted in the seed. Reading only `'...'` yields FOUR codes and then
    every string «contains no code» — the recorded role-grid parse fault, which read n=0 for
    every role.
  * A value matcher that stops matching yields zero strings, and zero strings contain zero codes.

So this refuses to report at all below either floor, and says which side broke.

Comments are stripped FIRST. This file's own docstring names codes; so do the dictionaries', and
a code quoted in a comment explaining why it was removed is not a render — the
comment-quotes-the-pattern class, which has bitten this repository eighteen times.
"""
from __future__ import annotations

import glob
import io
import re
import sys

sys.stdout.reconfigure(encoding="utf-8")

SEED = "packages/db/prisma/seed-data/permissions.ts"
DICTS = "apps/web/lib/i18n/translations/*.ts"

CODE_FLOOR = 100
STRING_FLOOR = 500

# The ENGLISH halves still carrying a code, exactly. Measured 2026-12-05. MAY ONLY SHRINK.
DECLARED_ENGLISH = {
    "smCaseNoReviewers",
    "roleMatrixNeedsCatalogue",
    "perm:access-recertification.review.routine",
    "perm:aml.alert.open",
    "perm:claim.delete",
    "perm:commission-reversal.create",
    "perm:refund.raise",
    "perm:rfq.communication.log",
}

ARABIC = re.compile(r"[؀-ۿ]")
KEY_VALUE = re.compile(
    r"\n\s+('(?:[^'\\]|\\.)*'|[A-Za-z][A-Za-z0-9_]*):\s*"
    r"((?:'(?:[^'\\]|\\.)*'(?:\s*\+\s*)?)+)",
    re.S,
)


def strip_comments(src: str) -> str:
    src = re.sub(r"/\*.*?\*/", " ", src, flags=re.S)
    return re.sub(r"(?m)^\s*//.*$", " ", src)


def catalogue_codes(seed_src: str) -> set[str]:
    found = re.findall(r"code:\s*[\"']([a-z0-9][a-z0-9.\-]*)[\"']", seed_src)
    return {c for c in found if "." in c}


def scan(root: str = "."):
    seed_src = io.open(f"{root}/{SEED}", encoding="utf-8").read()
    codes = catalogue_codes(seed_src)
    arabic_hits: list[tuple[str, str, list[str], str]] = []
    english_hits: list[tuple[str, str, list[str], str]] = []
    strings_read = 0
    for path in sorted(glob.glob(f"{root}/{DICTS}")):
        src = strip_comments(io.open(path, encoding="utf-8").read())
        for key, raw in KEY_VALUE.findall(src):
            value = "".join(re.findall(r"'((?:[^'\\]|\\.)*)'", raw))
            strings_read += 1
            hits = sorted({c for c in codes if c in value})
            if not hits:
                continue
            name = path.replace("\\", "/").split("/")[-1]
            row = (name, key.strip("'"), hits, value)
            if ARABIC.search(value):
                arabic_hits.append(row)
            else:
                english_hits.append(row)
    return codes, strings_read, arabic_hits, english_hits


def report(root: str = ".") -> int:
    codes, strings_read, arabic_hits, english_hits = scan(root)

    print()
    print("  a permission code written inside a user-facing string")
    print()
    print(f"  catalogue codes read from the seed   {len(codes):>6}")
    print(f"  dictionary strings read              {strings_read:>6}")

    if len(codes) < CODE_FLOOR:
        print()
        print(f"  REFUSING TO REPORT — only {len(codes)} codes parsed out of {SEED}.")
        print("  That is this parser breaking, not the catalogue shrinking. The codes are")
        print("  DOUBLE-quoted there; a single-quote matcher reads four and then every")
        print("  string 'contains no code'.")
        return 1
    if strings_read < STRING_FLOOR:
        print()
        print(f"  REFUSING TO REPORT — only {strings_read} dictionary strings parsed.")
        print("  A zero here would make 'no string carries a code' vacuously true.")
        return 1

    print(f"  ARABIC halves carrying a code        {len(arabic_hits):>6}   (budget 0)")
    print(
        f"  ENGLISH halves carrying a code       {len(english_hits):>6}"
        f"   (declared {len(DECLARED_ENGLISH)})"
    )
    print()

    errors = 0

    if arabic_hits:
        print("  FAILED — decision 144 ruling 7: an Arabic string names a permission by its CODE.")
        print("  Replace the code with that permission's ratified name between «…», from §٢/§٣ of")
        print("  docs/decision-144-ratified-strings.md, and change NO other word.")
        for name, key, hits, value in arabic_hits:
            print(f"    {name}  {key}   codes={', '.join(hits)}")
            print(f"        {value[:140]}")
        errors += 1

    seen_english = {key for _, key, _, _ in english_hits}
    new_english = sorted(seen_english - DECLARED_ENGLISH)
    gone_english = sorted(DECLARED_ENGLISH - seen_english)
    if new_english:
        print("  FAILED — a NEW English half names a permission by its code:")
        for key in new_english:
            print(f"    {key}")
        print("  Either give it the permission's name, or add it to DECLARED_ENGLISH with a reason.")
        errors += 1
    if gone_english:
        print("  FAILED — DECLARED_ENGLISH is STALE; these no longer carry a code:")
        for key in gone_english:
            print(f"    {key}")
        print("  Remove them from the set — a declaration that outlives its reason is how a gate")
        print("  stops meaning anything. The count may only shrink.")
        errors += 1

    if errors == 0:
        print("  ok     no Arabic string names a permission by its code, and the English")
        print("         halves that still do are exactly the declared eight.")
    return 1 if errors else 0


# --- self-test -------------------------------------------------------------------------------
SELF_TEST_SEED = 'export const PERMISSIONS = [\n  { code: "customer.read" },\n  { code: "claim.discard" },\n]\n'


def self_test() -> int:
    cases = []

    codes = catalogue_codes(SELF_TEST_SEED)
    cases.append(("the seed's DOUBLE-quoted codes are read", codes == {"customer.read", "claim.discard"}))
    cases.append(
        (
            "a single-quote-only matcher would have read nothing — the recorded fault",
            not re.findall(r"code:\s*'([a-z.]+)'", SELF_TEST_SEED),
        )
    )

    arabic_with_code = "\n    someKey: 'لا تملك claim.discard فلا يمكنك ذلك',\n"
    found = KEY_VALUE.findall(arabic_with_code)
    value = "".join(re.findall(r"'((?:[^'\\]|\\.)*)'", found[0][1])) if found else ""
    cases.append(("an Arabic value carrying a code is caught", "claim.discard" in value and bool(ARABIC.search(value))))

    english_with_code = "\n    someKey: 'You do not hold claim.discard',\n"
    found_en = KEY_VALUE.findall(english_with_code)
    value_en = "".join(re.findall(r"'((?:[^'\\]|\\.)*)'", found_en[0][1])) if found_en else ""
    cases.append(
        (
            "an English value is classified as English, not Arabic",
            "claim.discard" in value_en and not ARABIC.search(value_en),
        )
    )

    commented = "/*\n * claim.discard is named here in prose\n */\n    k: 'نص بلا رمز',\n"
    stripped = strip_comments(commented)
    cases.append(("a code quoted in a COMMENT is not a render", "claim.discard" not in stripped))

    line_commented = "    // claim.discard in a line comment\n    k: 'نص',\n"
    cases.append(
        ("a code in a LINE comment is not a render", "claim.discard" not in strip_comments(line_commented))
    )

    placeholder = "\n    k: 'لا تملك {code} فلا يمكنك ذلك',\n"
    found_ph = KEY_VALUE.findall(placeholder)
    value_ph = "".join(re.findall(r"'((?:[^'\\]|\\.)*)'", found_ph[0][1])) if found_ph else ""
    cases.append(
        (
            "a {code} PLACEHOLDER is not a code — permissionRefusal's own template",
            not any(c in value_ph for c in codes),
        )
    )

    multi = "\n    k: 'أول '\n      + 'claim.discard ثان',\n"
    found_m = KEY_VALUE.findall(multi)
    value_m = "".join(re.findall(r"'((?:[^'\\]|\\.)*)'", found_m[0][1])) if found_m else ""
    cases.append(("a CONCATENATED value is read whole", "claim.discard" in value_m))

    print()
    print("  self-test")
    print()
    failed = 0
    for label, ok in cases:
        print(("  ok    " if ok else "  FAIL  ") + label)
        if not ok:
            failed += 1
    print()
    print(f"  self-test: {len(cases) - failed} passed, {failed} failed")
    return 1 if failed else 0


if __name__ == "__main__":
    if "--self-test" in sys.argv:
        sys.exit(self_test())
    sys.exit(report())
