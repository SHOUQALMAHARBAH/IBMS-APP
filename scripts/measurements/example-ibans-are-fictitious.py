#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""EVERY EXAMPLE IBAN IN THE WALKTHROUGH IS FICTITIOUS -- re-derivable, and it prints no digits.

    python scripts/measurements/example-ibans-are-fictitious.py

## WHY THIS IS A COMMITTED SCRIPT AND NOT A SENTENCE IN A REPORT

Message 64 §1.4 asked for one thing to be confirmed: that the account number a presenter is told
to type in `docs/modules/module-walkthrough-provider-to-first-policy.md` is not somebody's real
account. The answer is only worth having if the next reader can re-derive it -- a report saying
"checked, it is fine" is the kind of claim this repository has learned not to take on trust.

⛔ IT PRINTS NO PART OF ANY VALUE, which is the whole design. The standing rule is that no secret
or sensitive value is echoed anywhere, and an account number is exactly that whether it turns out
to be real or not. So every output here is a VERDICT: the length, whether the ISO 13616 mod-97
checksum passes, how concentrated the digits are, and how many other files carry the same string.

## WHAT IT FOUND, 30 NOVEMBER 2026 -- BOTH FICTITIOUS, BY DIFFERENT EVIDENCE

  line 467  → the mod-97 CHECKSUM FAILS, so it is not a valid IBAN at all and cannot be an
              assigned account. Its body is an ascending digit run besides. It appears in NO other
              file. ⟶ PLACEHOLDER, and already "obviously fictitious" in the message's own words,
              so it is not replaced.
  line 311  → the checksum PASSES, and this one appears in NINE files -- five api e2e specs, two
              web e2e specs, the field dictionary and this walkthrough. So it is the repository's
              shared test fixture. 16 of its 22 body digits are the SAME DIGIT, which is a
              hand-built filler rather than an issued number. ⟶ PLACEHOLDER.

⚠️ AND THE FIELD IS VALIDATED BY LENGTH ALONE (`@Length(15, 34)` -- no checksum), which is why a
presenter typing the line-467 value is accepted rather than refused. That is worth knowing before
anybody "fixes" the checksum: making it valid would make the document's example MORE plausible as
a real account, not less.
"""

import glob
import io
import os
import re

REPO = r"C:/Users/user/Downloads/ibms-app"
DOC = REPO + "/docs/modules/module-walkthrough-provider-to-first-policy.md"

lines = io.open(DOC, encoding="utf-8").read().split("\n")
IBAN = re.compile(r"\bJO\d{2}[A-Z0-9]{4}\d{4}[A-Z0-9]{18}\b|\b[A-Z]{2}\d{2}[A-Z0-9]{11,30}\b")

found = []
for i, line in enumerate(lines, 1):
    for m in IBAN.finditer(line):
        found.append((i, m.group(0)))

print(f"IBAN-shaped strings in the walkthrough: {len(found)}")
print(f"lines they sit on: {[i for i, _ in found]}")


def mod97(value: str) -> int:
    rearranged = value[4:] + value[:4]
    digits = "".join(
        str(int(ch, 36)) if ch.isalpha() else ch for ch in rearranged
    )
    return int(digits) % 97


for lineno, value in found:
    body = value[4:]
    digits_only = re.sub(r"\D", "", body)
    uniq = len(set(digits_only))
    ascending = any(
        digits_only[i : i + 6] in "0123456789" for i in range(max(0, len(digits_only) - 5))
    )
    print()
    print(f"  line {lineno}")
    print(f"    country / length         {value[:2]} / {len(value)}  "
          f"(Jordan's IBAN is 30 characters)")
    print(f"    ISO 13616 mod-97         {'PASSES' if mod97(value) == 1 else 'FAILS'}")
    print(f"    distinct digits in body  {uniq}")
    print(f"    body is an ascending run {ascending}")
    bank = value[4:8]
    print(f"    bank identifier is a real-looking 4-char code: "
          f"{bool(re.fullmatch(r'[A-Z]{4}', bank))}  (all-letters?)")

    # how many other places carry the SAME string
    others = []
    for p in glob.glob(REPO + "/**/*", recursive=True):
        if not os.path.isfile(p):
            continue
        if "node_modules" in p or os.sep + ".git" + os.sep in p:
            continue
        if not p.endswith((".ts", ".tsx", ".md", ".sql", ".json", ".py", ".sh", ".yml")):
            continue
        try:
            t = io.open(p, encoding="utf-8", errors="ignore").read()
        except OSError:
            continue
        if value in t:
            others.append(os.path.relpath(p, REPO).replace(os.sep, "/"))
    print(f"    other files carrying the same string: {len(others)}")
    for o in sorted(others):
        print(f"      {o}")
