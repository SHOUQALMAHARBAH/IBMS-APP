#!/usr/bin/env python
"""
THE DECISION REGISTER: A NUMBER CITED IN CODE, A FILE THAT SAYS WHAT IT MEANS, AND A ROW
THAT POINTS AT THE FILE -- GATED IN BOTH DIRECTIONS.

    python scripts/measurements/decision-index-fit.py             # report
    python scripts/measurements/decision-index-fit.py --check      # gate, both directions
    python scripts/measurements/decision-index-fit.py --self-test  # prove it can fail

## Why this exists

`OWNER DECISION 48` is cited 74 times across 57 files and, until 2026-11-08, there was no file
anywhere saying what decision 48 is. The same held for 46 other numbers. The only way to learn
one was to ask the owner, whose standing instruction is that nobody should have to.
`docs/decision-<n>-<slug>.md` answers each, and `ibms-brain/meta/decision-index.md` indexes
them. **This gate is what stops the next decision being cited without a file** -- which is how
the hole opened in the first place, one citation at a time.

It fails in BOTH directions, because the two failures have different fixes:

  * a number cited in code with no file  -> somebody cited a decision nobody wrote down
  * a file with no citation in code      -> the decision left the code and the file is stale

## The derivation, declared here rather than restated anywhere

Case-insensitive `decision` (or `decisions`), optional single separator, then the number, over
**tracked, decodable files under `apps/` and `packages/`**. That is the method each decision
file states in its own text, and each ends it with the owner's clause: *the figure of whoever
re-runs it beats mine*. So this script is the arbiter and the prose follows it.

A 4-digit run beginning `19` or `20` is a DATE, never a decision number. That exclusion is the
reason the owner's own first count said 48 with a phantom `202` read out of `2026-10-29`.

## The phantoms are DECLARED AND ASSERTED, not silently dropped

Re-running the method gives **52** distinct numbers. Four are the matcher rather than a
decision, and each is ASSERTED to still be a phantom -- if one ever becomes a real citation the
script RAISES rather than reporting a missing file, because the alternative is a red build on a
correct tree. The bias, as everywhere in this directory: when in doubt, REAL.

## What it does not do

It does not check that a file's CONTENT is correct -- only that it exists, is indexed, that its
index row repeats its own first sentence, and that any citation count it states is the measured
one. Prose correctness is the owner's, and three pairs of eyes are the process for it.
"""

from __future__ import annotations

import os
import re
import subprocess
import sys

# ---------------------------------------------------------------------------------------
# THIS GATE PRINTS ARABIC, AND IT RUNS INSIDE `npm run check:docs`, SO IT MAY NOT DEPEND
# ON THE CONSOLE CODEPAGE.
#
# Without this it crashes with `UnicodeEncodeError: 'charmap' codec can't encode` the
# moment it reports decision 98's exception -- whose text contains the section heading
# `## القرار بجملة` -- on any Windows shell, because Python resolves stdout to cp1252
# there. CI is Linux and defaults to UTF-8, so the failure appears ONLY on the machine the
# gate is developed on: it passes in CI and refuses locally, which is the worst direction.
#
# The sibling measurement scripts that print Arabic document `PYTHONIOENCODING=utf-8` in
# their header instead. That is fine for a script a person invokes by hand and wrong for
# one inside a `check:` chain, where the invocation is `npm run` and nobody passes an
# environment variable. A gate must not fail for a reason unrelated to what it measures.
# ---------------------------------------------------------------------------------------
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, OSError):  # already UTF-8, or not reconfigurable
        pass
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
DOCS = os.path.join(ROOT, "docs")
INDEX = os.path.join(ROOT, "ibms-brain", "meta", "decision-index.md")

AR_DIGITS = "٠١٢٣٤٥٦٧٨٩"
_AR_TO_EN = {AR_DIGITS[i]: str(i) for i in range(10)}

# "decision"/"decisions", one optional short separator that is NOT a digit, then digits.
CITE = re.compile(
    r"decisions?\b([^0-9A-Za-z؀-ۿ]{0,4})([0-9]+)", re.IGNORECASE
)

# AND THE REST OF A MULTI-NUMBER CITATION, which is how decision 33 hid for as long as the
# register existed. `decisions 32 and 33` appears nine times in the tree; every matcher
# anchored on the word `decision` immediately before a number sees the 32 and is blind to
# the 33 -- so 33 was cited nine times, had no file, had no row, and nothing could say so.
# Walked repeatedly, so `decisions 82-87` yields all six.
CITE_TAIL = re.compile(
    r"\s*(?:and|&|,|-|–|—|to)\s*#?([0-9]+)\b", re.IGNORECASE
)

# ---------------------------------------------------------------------------------------
# DECLARED PHANTOMS -- the matcher's own false positives, each with the text that produces
# it. Every one is ASSERTED below: if the producing text disappears, this list is stale and
# the script says so instead of quietly trusting it.
# ---------------------------------------------------------------------------------------
PHANTOMS: dict[int, tuple[frozenset[str], str]] = {
    409: (
        frozenset({"apps/api/src/modules/client-decision/dto/capture-client-decision.dto.ts"}),
        "an HTTP status in `(409)` immediately after the word `ClientDecision`",
    ),
    6: (
        frozenset({"apps/api/src/modules/opportunity/opportunity.service.ts"}),
        "`Decision (6 outcomes)` -- the count of a process's outcomes, not a decision number",
    ),
    17: (
        frozenset({"packages/db/prisma/schema.prisma"}),
        "`Client Decision #17` -- the backlog's PROCESS number in Domain B, not a decision",
    ),
    1: (
        frozenset({
            "apps/api/src/modules/rbac/services/access-recertification.service.spec.ts"}),
        "the fixture id string `'act-decision-1'`",
    ),
    # The two below are produced by the multi-number tail walk only -- a count joined to a
    # real citation by a dash, which reads as a second decision number and is not one.
    16: (
        frozenset({
            "apps/api/src/modules/management-reporting/compliance-dashboard.service.spec.ts"}),
        "`decision 3 — 16 same-table registry pairs` -- a count of pairs, not a decision",
    ),
    # 229 WAS HERE UNTIL 2026-12-25 -- `DECISION 36 — 229 -> 230`, the permission catalogue's
    # size joined to a real citation by a dash. Then the owner gave decision 229 (the twelve
    # answers for module 10), and a number cannot be both a declared false positive and a real
    # ruling: the two sentences that produced it were reworded («the catalogue went from 229 to
    # 230») rather than the declaration kept, so every 229 the matcher now finds is the ruling.
}

# ---------------------------------------------------------------------------------------
# A REAL DECISION THAT IS CITED AND HAS NO FILE -- DECLARED SO THE GATE IS NOT
# PERMANENTLY RED, AND ASSERTED SO THE DECLARATION CANNOT GO STALE.
#
# A permanently-red gate is one everybody learns to ignore; this repository already
# records that about `markdown-table-columns.py`. So a known gap is declared with its
# measurement, and the gate fails the moment it is closed (the declaration is then stale)
# or the moment an UNDECLARED number appears -- which is the job.
#
# IT IS EMPTY, AND IT WAS EMPTIED BY THE GATE DOING EXACTLY THAT. Decision 33 was declared
# here on 2026-11-08: cited 10 times, ALWAYS inside the phrase `decisions 32 and 33` and
# never once on its own, so every matcher anchored on the word `decision` immediately
# before a number read the `32` and was blind to the `33` -- which is why it had no file
# and no row for the whole life of the register. Its file was Arabic register content and
# was the owner's; she wrote it the same day, and the gate then went red naming this
# declaration as stale, which is the one proof a declaration list cannot rot.
#
# ⟶ KEEP THIS ACCOUNT. The hole was a matcher's shape, not anybody's oversight, and the
#   only thing stopping it reopening is `CITE_TAIL` plus the two self-test cases that
#   plant the second and fourth numbers of a chain.
# ---------------------------------------------------------------------------------------
# AND IT REFILLED ON 2026-11-11 WITH DECISION 87, which was the second real decision this
# repository cited and could not explain.
#
# ⟶ CLOSED 2026-11-13. The owner wrote BOTH owed files, from her project paper of 13 October:
#   `docs/decision-87-three-prohibited-acts-history-and-status.md` and
#   `docs/decision-82-grace-period-history-and-status.md`. The declaration went stale the moment
#   87 gained a file and this gate said so by name, which is the second time that has happened
#   and the whole reason the list exists.
#
# AND THE SHAPE OF THOSE TWO FILES IS WORTH THE NOTE, because it is new here: each records what
# was decided on a date and then says, PART BY PART, what a later decision of hers reversed.
# Most of both is reversed -- 87's two hard refusals became "warn and record and do not refuse"
# (decision 126) and its fifteen-character floor is struck (decision 129); 82's permitted
# issuance window is gone (decision 35, then 128). ⛔ So neither index row may carry only the
# file's own sentence: that sentence is what was true in October, and a reader who takes it as
# current builds the refusal the owner removed. Both rows lead with the strike, exactly as
# decision 60's does.
#
# THE FLOOR ITSELF DID NOT MOVE and nothing in that account changed: ten characters everywhere,
# her answer verbatim in decision 129 section 5, which is still its one home.
# ⟶ CLOSED 2026-12-01, AND BOTH ENTRIES DIED THE WAY THEY SAID THEY WOULD. The owner wrote
#   both owed papers and they landed in message 65 §1:
#   `docs/decision-168-office-deactivation.md` and `docs/decision-171-grant-whole-screen.md`.
#   Each entry above had stated its own death condition in its own words -- *«this entry goes
#   STALE the day `docs/decision-171-*.md` lands -- which is the only thing that makes a
#   declaration list something other than a place to hide»* -- and that is exactly what
#   happened: the file appeared, this gate said so by name, and the declaration came out.
#
#   THAT IS THE THIRD TIME (decision 33's chain, then 87 and 82, now 168 and 171) and it is
#   the only evidence that matters about a list like this one. A declared gap that nobody can
#   forget is a different object from a gap nobody wrote down, and the difference is visible
#   only at the moment the gap closes. Both papers now carry HER verbatim text, which is what
#   the entries refused to write from a summary -- so the refusal cost two weeks of a declared
#   hole and bought a register that still contains only her words.
#
# EMPTY AGAIN, DELIBERATELY. The mechanism is the point, not the contents.
KNOWN_MISSING: dict[int, str] = {}

# ---------------------------------------------------------------------------------------
# A DECISION THAT IS NEVER CITED ON ITS OWN DECLARES ITS OWN COUNTING METHOD.
#
# `measured_count` resolves the narrow `decision <n>` that the files themselves declare.
# For decision 33 that measures ZERO -- the string never occurs, because the citation is
# always `decisions 32 and 33` -- so the figure check would have called a correct file
# wrong by its whole count.
#
# ASSERTED: if the narrow form ever appears, this declaration is stale and the gate says
# so, because at that point the ordinary method applies and this special case would be
# measuring something nobody declared.
# ---------------------------------------------------------------------------------------
CITED_ONLY_JOINTLY: dict[int, str] = {
    33: r"decisions 32 and 33",
}

# ---------------------------------------------------------------------------------------
# AND A SITE THAT NO DECLARED METHOD CAN SEE, RECORDED RATHER THAN SILENTLY PICKED OVER.
#
# Decision 33 is cited in TEN places. Nine carry `decisions 32 and 33` on one line; the
# tenth, `retention-notice.config.ts`, breaks it across a line inside a block comment --
# `decisions 32 and` then ` *  33.` -- so every literal search finds nine.
#
# ⟶ THAT IS THIS GATE'S OWN BLIND SPOT ONE LEVEL DOWN. Decision 33 hid inside a
#   multi-number citation; then its own COUNT hid across a line wrap. Same shape, found
#   by re-measuring rather than recalling.
#
# THE FILE'S FIGURE STAYS AT NINE AND THAT IS DELIBERATE. Nine is the correct answer to
# the question every other decision file's declared method asks, and decision 33's file
# states it in THREE places (the measurement, «كلُّ الـ٩ مواضع», and «تسعَ مرّاتٍ»).
# Declaring the wrap-tolerant method would have forced one digit to ten and left the file
# contradicting itself twice -- the one-fact-two-homes defect in miniature -- and bringing
# the other two into line needs «عشرَ مرّاتٍ», which is numeral agreement and therefore
# morphology, the one operation nobody here may perform on the owner's behalf.
#
# So the tenth site is declared HERE, where no Arabic is at stake, and ASSERTED: the day
# somebody joins that wrapped line the two counts agree, this declaration is stale, and
# the gate says so. That is the only thing that stops a known gap becoming a forgotten one.
# ---------------------------------------------------------------------------------------
WRAPPED_CITATIONS: dict[int, tuple[str, int]] = {
    33: ("apps/api/src/modules/pdpl/retention-notice.config.ts", 1),
}
WRAP_TOLERANT = r"decisions[\s*/]+32[\s*/]+and[\s*/]+33"

# Decision files that predate the numbered convention and are addressed by slug alone. They
# are NOT indexed by number and are deliberately out of scope; `decision-98-...` is the one
# numbered precedent and IS in scope.
#
# AND THE SET IS EMPTY AS OF 2026-11-08, WHICH IS THE WHOLE POINT OF DECLARING IT.
# `docs/decision-98-widened-and-concentration.md` was the one entry: 288 lines of ENGLISH
# measurement record -- two scripted measurements and the owner's verbatim widening of
# decision 98's logic -- carrying no `## القرار بجملة` section for an index row to repeat.
# The index therefore had 48 rows against 49 files, and this declaration is what kept that
# a NAMED exception with a reason rather than a figure nobody reconciled.
#
# The comment here stated the choice as the owner's -- *whether 98 gets a five-section file
# and a row, or the index sentence names it as the exception; both answers need Arabic
# written*. She chose the row, and wrote the Arabic for it. So the row landed, this gate
# FAILED on its own declaration going stale (`decision 98 now HAS an index row`) plus a
# second error nobody had predicted -- the file still had no sentence section for the row to
# repeat -- and the fix was to give the file that section with the sentence sliced
# BYTE-IDENTICALLY from her own row, never retyped. The index is 49 of 49 now.
#
# Leaving this dict empty is deliberate. It is the mechanism, and the mechanism is what
# makes the next exception a declared one; `KNOWN_MISSING` above is empty for the same
# reason and for the same history.
NOT_AN_INDEX_ROW: dict[int, str] = {}

# A NUMBERED file that is an ANNEX to a decision rather than a decision of its own.
#
# ## 🔴 THIS GATE SILENTLY PICKED ONE OF TWO FILES FOR A NUMBER, AND 144 IS THE FIRST TO HAVE TWO
#
# `on_disk` is one file per number (`on_disk[int(n)] = name`), filled in sorted filename order,
# so the LAST file for a number won and the earlier one vanished from every check below. Decision
# 144 ships with an annex -- `decision-144-ratified-strings.md`, the table the engineer slices every
# Arabic string from -- and `ratified` sorts after `answers`, so the annex became "decision 144's
# file" and the index row was checked against a document that has no `## القرار بجملة` section at
# all. The gate said so, loudly, which is why this is a declaration and not a surprise.
#
# ⛔ The fix is NOT to skip the annex through `SLUG_ONLY`: that set is for a decision file with no
# number, its error message says exactly that, and hiding a numbered file in it would make the next
# reader believe the annex has no number. An annex is a different fact and gets its own home.
#
# Checked in BOTH directions, because a declaration that cannot go stale is a comment:
#   * a declared annex whose file is gone, or whose parent decision has no file, is STALE and fails;
#   * a SECOND numbered file for a number that is NOT declared here fails by name -- which is the
#     silent overwrite above, now impossible.
ANNEXES: dict[str, int] = {
    "decision-144-ratified-strings.md": 144,
    "decision-146-ratified-strings.md": 146,
    "decision-150-ratified-strings.md": 150,
    "decision-151-ratified-strings.md": 151,
    # Two engineers each wrote down their part of one ruling: this one holds the four checks only.
    "decision-237-four-situations-the-engineer-proves-in-every-module.md": 237,
}

# A DECISION PAPER THAT STATES ITS RULINGS ONLY AS A TABLE -- 2026-11-17, THE FIRST OF 79.
#
# Decision 150 answers two demo-path walks as eight rulings in a table and never states one
# sentence that governs. Every other multi-ruling paper she has written -- 141, 144, 146 --
# opens with `## القرار بجملة`, and the index row repeats it. This one has no such section,
# so `ONE_SENTENCE` finds nothing and the row for 150 would go UNCHECKED in the one direction
# that matters: whether the index still says what the document says.
#
# ⛔ The file is NOT re-headed to suit the gate. A decision paper is copied verbatim; the gate
#    reads her text, her text is not rewritten to suit a matcher. That rule has held for four
#    widenings and it holds here.
# ⛔ AND THIS IS NOT AN AMNESTY. The row is still pinned -- to the ANCHORS below, each of which
#    is a ruling cell SLICED out of the table. Every anchor must appear in the file and in the
#    index row, so a row written from memory still fails, and so does a row left behind by an
#    edit to the paper. Five spans are pinned where the ordinary path pins one.
#
# Checked in THREE directions, because a declaration that cannot go stale is a comment:
#   * an anchor no longer in the file fails -- the paper moved under the row;
#   * an anchor not in the index row fails -- the row drifted from the paper;
#   * and the day the paper GAINS a one-sentence section this declaration is STALE and fails,
#     so the ordinary pin takes over instead of this one quietly outliving its reason.
#
# Comparison strips `**` from both sides: a ruling cell may carry its own inner bold (ruling 1
# does), so an anchor normalised on one side only reports zero occurrences of a span that is
# plainly there. That was measured while writing this.
RULINGS_TABLE_ONLY: dict[int, list[str]] = {
    # 🔴 DECISION 220, 2026-12-24 — THE THIRD PAPER OF THIS SHAPE, AND THE FIRST WRITTEN AS A
    # NUMBERED LIST RATHER THAN A TABLE.
    #
    # It answers one question — «نعمل مكتب c يكون معلن انه ع الوضع المدمج …» — as four numbered
    # rulings under «كلام الإدارة», and never states a sentence that governs. ⛔ The paper is NOT
    # re-headed to carry one: a decision paper is copied verbatim and this gate PINS that copy, so
    # editing it to match a regex would falsify the thing the regex exists to protect — the call
    # this file has already made four times above.
    #
    # ALL FOUR ARE PINNED, by 151's own reasoning: on a paper whose rulings are its whole content
    # there is no principled way to call one less load-bearing than another, and the unpinned one
    # is the one a row could drift on.
    220: [
        # ruling 1 — a third demo office, combined mode, data on every screen, two accounts
        "مكتب تجربة ثالث، معلَن على الوضع المدمج، ببيانات في كل شاشة، وبحسابين: حساب فيه كل "
        "صلاحيات المكتب، وحساب أدمن المكتب كما يولد أي مكتب جديد",
        # ruling 2 — rule 131's «two demo offices» becomes three, and nothing is loosened
        "يعدّل «مكتبَي التجربة» في القاعدة ١٣١ إلى ثلاثة. لا دور كهذا في أي مكتب حقيقي ولا في "
        "قالب المكتب الجديد",
        # ruling 3 — the all-permissions account takes every new code automatically
        "الحساب الشامل يأخذ كل صلاحية جديدة تلقائياً عند تحديث بيانات التجربة",
        # ruling 4 — offices A and B keep their accounts; the role views and the two-person
        # separation are tried only from them
        "حسابات المكتبين الأولين تبقى: ما يراه كل دور، والفصل بين شخصين، لا يُجرَّبان إلا منها",
    ],
    150: [
        # ruling 1 -- the three empty screens become lists, and the links come first
        "تصير مثل «الوثائق» و«المطالبات»، قائمة بكل ما يحقّ للموظف أن يراه ومعها بحث. "
        "وإن لم يتّسع الوقت قبل نسخة العرض: تُبنى الوصلات الناقصة أولاً، ثم القوائم",
        # ruling 2 -- «الإحلال» becomes «التنسيب»
        "«التنسيب» في النصوص الخمسة",
        # ruling 3 -- the «العملية N —» prefix is deleted
        "يُحذَف من الخمسة والعشرين، ولا تتغيّر كلمة بعده",
        # ruling 5 -- «الخط» becomes «فرع التأمين»
        "«فرع التأمين» في النصوص التسعة عشر، تطبيقاً للقرار ١٤٦، وجدول المواضع يُعرَض "
        "على الإدارة قبل أن يذهب للمهندس",
        # the struck exception: `rfqNewRefusalAct` keeps «سعر» against decision 144 ruling 8-أ
        "تبقى «إنشاء طلب عرض سعر» استثناءً لهذه الجملة وحدها",
    ],
    # Decision 151 is the SECOND paper of this shape, which is why the block above says "the
    # first of 79" and this entry exists rather than that comment being rewritten. It answers a
    # second walk as seven rulings in a table and never states one sentence that governs.
    #
    # All SEVEN are pinned, not a chosen five: on a paper whose rulings are its whole content
    # there is no principled way to call one ruling less load-bearing than another, and the one
    # left unpinned would be the one a row could drift on. Ruling 6 is the only one this batch
    # builds against (no seeded role holds `license-renewal.declare`); the other six are copy.
    #
    # ⚠️ Her own continuation — `## تكملة القرار ١٥١` — was appended BELOW this table, so every
    # line under it has already moved once. The slicer that produced these anchors is keyed on
    # CONTENT and never on a line number, for exactly that reason.
    151: [
        # ruling 1 -- the dead sentence on the users screen is deleted
        "تُحذَف «يُنشئ التسجيل الذاتي حساباً بلا أي دور — ومن ثمّ بلا أي صلاحية.» ويبقى "
        "الباقي. يُغلق الخانة الفارغة التي تركها المهندس بعد القرار ١٤٠",
        # ruling 2 -- the seven internal clause references go; the ISO one stays
        "يُحذَف المرجع من سبعة نصوص. ويبقى «البند 8.1 من معيار ISO 27001» لأنه معيار "
        "خارجي",
        # ruling 3 -- Arabic mandatory, English optional; built AFTER the demo build
        "في القسم وفرع المكتب العربي إجباري والإنجليزي اختياري. الدور يبقى كما هو. "
        "**يُبنى بعد نسخة العرض.**",
        # ruling 4 -- «الالتزام» everywhere, and the table goes to her before the engineer
        "«الالتزام» في كل اسم شاشة أو دور أو قسم، **وجدول المواضع يُعرَض على الإدارة "
        "قبل المهندس.**",
        # ruling 5 -- the two spans on the licence screen that talk about the code
        "يُحذَف «، وليست محفوظةً كحقل» و«وقد حلَّ هذا محلَّ زرٍّ واحدٍ … بلا ما يُستندُ "
        "إليه.» ولا تتغيّر كلمة غيرهما",
        # ruling 6 -- the new permission is granted LIVE; no seeded role holds it (decision 131)
        "محمد ينشئ الدور ويمنحه الصلاحية أمام الوسطاء. **لا يُزرَع دور يحملها.** القرار "
        "١٣١ يبقى بلا استثناء حتى في بيانات العرض",
        # ruling 7 -- the two «المحاربه» customers stay; they are hers
        "يبقيان. هما تجربة من الإدارة وليسا بيانات أحد. **لا يُحذَف شيء.**",
    ],
}

SLUG_ONLY = {
    "decision-corporate-customer-identifier.md",
    "decision-correcting-a-customers-details.md",
    "decision-insurer-field-split.md",
    "decision-one-field-finds-a-customer.md",
    "decision-reviewing-your-own-access.md",
    "decision-role-scope.md",
    "decisions-2026-09-28.md",
}

# A count claim inside a decision file. Both shapes state the same fact; the footer is the one
# that carries the declared method.
#
# BOTH ARABIC NOUN FORMS, AND THE REASON IS THE WHOLE POINT OF THIS GATE'S OWN ERROR MESSAGE.
# A number from 3 to 10 takes the genitive plural «مواضع»; 11 to 99 takes the singular
# accusative «موضعاً». This pattern accepted only the SINGULAR, so a figure in the lower band
# was invisible to the figure check -- and every figure corrected in message 27 happened to be
# >= 11, so the gap never showed. Decision 33's is the register's first count below 11.
#
# ⟶ THE GATE THAT EXISTS TO SAY *correct the digit and never re-word the noun* COULD NOT SEE
#   THE OTHER NOUN FORM. Both are read now, and `--self-test` plants the plural shape.
#
# AND ONE NOUN FORM IS SETTLED AS WRONG-AND-KEPT, BY THE OWNER, 2026-11-08. Decision 52's
# footer reads «٢ موضعاً» where two takes a DUAL («موضعين»). It was reported in message 27 and
# her answer was *«ما بيفرق، خليه زي ما هو»* -- leave it. So that is a recorded decision and not
# an uncorrected error: do not "fix" it. This gate does not and must not check grammar -- it
# checks that a stated FIGURE equals the measurement -- so nothing here flags it, deliberately.
CLAIM_FOOTER = re.compile(
    r"مذكورٌ في \*\*([" + AR_DIGITS
    + r"]+)\*\* (?:موضعاً|مواضع)"
)
CLAIM_HEADER = re.compile(
    r"مستشهد به في ([" + AR_DIGITS
    + r"]+) (?:موضع|مواضع)"
)
# THE HEADING, NOT THE CHECK, IS WHAT WIDENED HERE -- 2026-11-11.
#
# The pinned property is unchanged: the index row must repeat its file's own one-sentence section,
# byte-for-byte after whitespace normalisation. What changed is which HEADINGS count as that
# section. Decisions 128 and 129 arrived numbering their sections, so the heading reads
# `## ١ — القرار بجملة واحدة` and `## ١ — القرار ١٢٩ بجملة واحدة`; the old pattern anchored
# `## ` immediately before `القرار بجملة` and matched neither.
#
# The failure mode that makes this worth widening rather than renaming the owner's headings: a file
# whose section the matcher cannot find is reported as *having no section*, and the row it should
# be pinned to then goes UNCHECKED in the only direction that matters. A decision file is copied in
# verbatim and is not ours to re-head, so the reader has to accept the shapes the author writes.
#
# Both new shapes are permanent self-test cases below, so a later narrowing cannot quietly put the
# hole back -- the same reasoning as `CITE_TAIL`'s multi-number walk.
# The heading that carries a decision's own sentence, in every form the owner has written it:
#
#   ## القرار بجملة                    ## ١ — القرار بجملة واحدة
#   ## ١ — القرار ١٢٩ بجملة واحدة      ## ١ — القرار بجملتين
#
# `بجملتين` — the DUAL, "in two sentences" — was added 2026-11-12 for decision 132, which the owner
# wrote as two rulings and headed accordingly. ⛔ The alternative was to edit her heading to the
# singular so the gate would match, and that is the one thing this repository never does: the
# gate reads her text, her text is not rewritten to suit the gate. Her Arabic is the authority and
# a matcher is a tool.
#
# AND THE THIRD WIDENING, 2026-11-14, FOR A NEW SHAPE OF FILE RATHER THAN A NEW SHAPE OF HEADING:
#
#   ## القرار بجملة (كما كان في ١٣ ت١)
#
# Decisions 82 and 87 are HISTORY-AND-STATUS files -- they record what was decided on a date and
# then say, part by part, what a later decision of hers reversed. So the heading qualifies its own
# sentence with the date it was true on, because the sentence is NOT what governs today. The
# qualifier is parenthetical and the sentence below it is still the one the index row repeats, so
# the matcher takes an optional trailing `(...)` and nothing else changes.
#
# ⚠️ The parenthetical is deliberately NOT captured. It is a note ABOUT the sentence, not part of
# it, and folding it into the pinned text would make the index row repeat a date qualifier instead
# of the decision -- which is the opposite of what this pin is for.
# 🔴 THE INLINE FORM — DECISIONS 198 AND 199, 2026-12-13.
#
# Every paper before them states its one sentence as a HEADING followed by a paragraph. These two
# state it inline on one line: `**القرار بجملة:** …`. The matcher found nothing, so both rows
# would have gone UNCHECKED in the one direction that matters -- whether the index still says what
# the document says -- and the gate reported «has no '## القرار بجملة' section» about papers that
# plainly have one.
#
# ⛔ THE PAPERS ARE NOT RE-HEADED TO SUIT THE GATE. A decision paper is copied verbatim and this
# gate PINS that copy, so editing one to match a regex would falsify the thing the regex exists to
# protect. The gate is widened instead -- the same call this file already made for decision 150's
# table-only form, recorded above.
#
# ⚠️ The inline alternative is written to stop at the end of the LINE, where the heading form runs
# to the next `##`. A one-line statement followed by prose would otherwise swallow the prose into
# the pinned sentence, and the index row would be asked to repeat a paragraph.
ONE_SENTENCE = re.compile(
    r"## (?:[" + AR_DIGITS + r"]+ — )?القرار (?:[" + AR_DIGITS + r"]+ )?"
    r"(?:بجملة(?: واحدة)?|بجملتين)(?: \([^)\n]*\))?\s*\n+(.+?)(?=\n##|\Z)"
    r"|\*\*القرار بجملة:\*\*\s*(.+?)\s*(?=\n|\Z)",
    re.S,
)


def _ar_to_int(s: str) -> int:
    return int("".join(_AR_TO_EN.get(c, c) for c in s))


def _tracked_bodies(root: str) -> dict[str, str]:
    """Every TRACKED file under apps/ and packages/, by path.

    ## 🔴 THIS GATE IS BLIND TO AN UNTRACKED FILE, AND THAT PRODUCED A FALSE GREEN ON 2026-11-12

    `git ls-files` lists tracked files only, so a BRAND-NEW file's decision citations are invisible
    until it is staged. Measured, with a plant: a new `apps/api/src/__plant.ts` citing a decision
    number that has no file left this gate GREEN while untracked, went RED the moment it was
    `git add`ed, and went green again when removed.

    That is exactly how `article-15-d.config.ts` shipped a citation of the 9 October ruling, which
    has no file: `check:docs` was run before `git add`, reported clean, and CI — which reads a
    committed tree — refused the push.

    ⟶ **SO RUN `git add` BEFORE `check:docs`, OR RUN IT AGAIN AFTER STAGING.** "I ran the gate after
    my last edit" is not sufficient here; the gate's unit is the INDEX, not the working tree, and
    those are different things for precisely the files most likely to carry a new citation.

    Deliberately NOT changed to read the working tree. Scanning untracked files would make the gate
    fail on scratch files, throwaway plants and anything else a working tree legitimately holds —
    and this repository's own `_to_delete/` history is what that looks like. The tracked set is the
    right unit; what was missing was saying so where a reader meets it.
    """
    out = subprocess.run(
        ["git", "ls-files", "apps", "packages"],
        cwd=root, capture_output=True, text=True, check=True,
    ).stdout
    bodies: dict[str, str] = {}
    for rel in (f for f in out.split("\n") if f.strip()):
        try:
            with open(os.path.join(root, rel), "rb") as fh:
                bodies[rel] = fh.read().decode("utf-8")
        except (UnicodeDecodeError, FileNotFoundError, IsADirectoryError, PermissionError):
            continue
    return bodies


def cited_numbers(bodies: dict[str, str]) -> tuple[dict[int, int], dict[int, set[str]]]:
    """-> {number: citation count}, {number: files}. Dates excluded."""
    counts: dict[int, int] = {}
    files: dict[int, set[str]] = {}

    def record(num: str, rel: str) -> bool:
        """-> False if this is a date rather than a decision number."""
        if len(num) == 4 and num[:2] in ("19", "20"):
            return False
        n = int(num)
        counts[n] = counts.get(n, 0) + 1
        files.setdefault(n, set()).add(rel)
        return True

    for rel, text in bodies.items():
        for m in CITE.finditer(text):
            if not record(m.group(2), rel):
                continue
            # walk the tail of a multi-number citation: `decisions 32 and 33`
            pos = m.end()
            while True:
                tail = CITE_TAIL.match(text, pos)
                if not tail or not record(tail.group(1), rel):
                    break
                pos = tail.end()
    return counts, files


def measured_count(bodies: dict[str, str], n: int) -> tuple[int, int]:
    """The figure each decision file declares, and it is a NARROWER pattern than the one
    `cited_numbers` discovers with -- deliberately, because the two answer different
    questions and conflating them was this script's own first defect.

    The files declare: *a case-insensitive search for `decision <n>`* -- the literal
    string, space and all. `cited_numbers` is broader (it also accepts `decision-48` and
    `decision#48`) because its question is *has anybody cited this number in any shape*,
    where a missed shape means a missing file nobody is told about. Using the broad
    pattern here instead reported five correct figures as wrong.
    """
    joint = CITED_ONLY_JOINTLY.get(n)
    pat = re.compile(joint or rf"decision {n}\b", re.IGNORECASE)
    cites, files = 0, set()
    for rel, text in bodies.items():
        k = len(pat.findall(text))
        if k:
            cites += k
            files.add(rel)
    return cites, len(files)


def _norm(s: str) -> str:
    """Compare SENTENCES, not markdown. Emphasis, code ticks and the blockquote marker come off,
    and runs of whitespace collapse — so a sentence wrapped over three lines in a file matches the
    same sentence in a one-line table cell.

    `>` was added 2026-11-12 for decision 132, which the owner wrote as TWO sentences in one
    blockquote:

        > **sentence one**
        >
        > **sentence two**

    Without stripping `>` that normalises to `> one > > two`, and a table cell carrying `one two`
    is a substring of neither direction — so the gate would have refused a correct row and the
    only ways out would have been to put half her decision in the index or to reformat her file.
    `>` is markdown wrapper exactly as `*` and `` ` `` are, and it belongs in the same class.
    """
    return re.sub(r"\s+", " ", re.sub(r"[*`>]", "", s)).strip()


def audit(root: str = ROOT) -> tuple[list[str], list[str]]:
    docs = os.path.join(root, "docs")
    index = os.path.join(root, "ibms-brain", "meta", "decision-index.md")
    errors: list[str] = []
    lines: list[str] = []
    bodies = _tracked_bodies(root)
    counts, files_for = cited_numbers(bodies)

    # ---- the phantoms are still phantoms -------------------------------------------
    #
    # Only meaningful against THIS repository: a synthetic tree contains none of the four
    # producing texts, so asserting there would report four stale phantoms on every
    # self-test run. The marker is a structural directory rather than a flag, because a
    # flag that switches a check off is a hole, and if `apps/api/src/modules` is gone then
    # nothing this gate measures means anything anyway.
    this_repo = os.path.isdir(os.path.join(root, "apps", "api", "src", "modules"))
    if this_repo:
        for n, (where, why) in sorted(PHANTOMS.items()):
            hits = files_for.get(n, set())
            if not hits:
                errors.append(
                    f"declared phantom {n} no longer appears at all -- PHANTOMS is stale, "
                    f"remove it ({why})"
                )
            elif hits - where:
                errors.append(
                    f"declared phantom {n} is now cited somewhere else too: "
                    f"{sorted(hits - where)} -- re-read it before trusting this list ({why})"
                )

        # ---- a joint-only declaration goes stale the day the narrow form appears ---
        for n, _pattern in sorted(CITED_ONLY_JOINTLY.items()):
            narrow = re.compile(rf"decision {n}\b", re.IGNORECASE)
            where = sorted(rel for rel, text in bodies.items() if narrow.search(text))
            if where:
                errors.append(
                    f"decision {n} is declared in CITED_ONLY_JOINTLY but is now cited on "
                    f"its own at {where[:2]} -- the ordinary method applies, so remove it"
                )

        # ---- the wrapped site is still wrapped, and still invisible to the literal ---
        wrap = re.compile(WRAP_TOLERANT, re.IGNORECASE)
        for n, (rel, extra) in sorted(WRAPPED_CITATIONS.items()):
            literal = re.compile(CITED_ONLY_JOINTLY[n], re.IGNORECASE)
            body = bodies.get(rel)
            if body is None:
                errors.append(
                    f"decision {n}'s declared wrapped citation names {rel}, which is no "
                    f"longer a tracked file -- WRAPPED_CITATIONS is stale"
                )
                continue
            seen = len(wrap.findall(body)) - len(literal.findall(body))
            if seen != extra:
                errors.append(
                    f"decision {n}: {rel} was declared to hold {extra} citation(s) that "
                    f"only a wrap-tolerant search can see, and now holds {seen}. If the "
                    f"line was joined, the file's figure and the wrap-tolerant count now "
                    f"agree and this declaration must go; if a new one wrapped, the "
                    f"file's figure under-reports by more than was recorded"
                )

    real = {n for n in counts if n not in PHANTOMS}

    # ---- files on disk -------------------------------------------------------------
    on_disk: dict[int, str] = {}
    annexes_seen: set[str] = set()
    for name in sorted(os.listdir(docs)):
        if not name.startswith("decision") or not name.endswith(".md"):
            continue
        if name in SLUG_ONLY:
            continue
        if name in ANNEXES:
            annexes_seen.add(name)
            continue
        m = re.match(r"decision-(\d+)-", name)
        if not m:
            errors.append(f"docs/{name} is a decision file with no number and is not "
                          f"declared in SLUG_ONLY")
            continue
        n = int(m.group(1))
        if n in on_disk:
            errors.append(
                f"decision {n} has TWO files -- docs/{on_disk[n]} and docs/{name}. One of "
                f"them silently replaced the other in every check below. If the second is an "
                f"ANNEX to the first, declare it in ANNEXES; otherwise one of them is misnumbered"
            )
            continue
        on_disk[n] = name

    # ---- a declared annex is still an annex, in both directions --------------------
    #
    # Guarded by `this_repo` for the same reason PHANTOMS is: a synthetic self-test tree holds
    # none of the real documents, so asserting there would report every real annex stale on
    # every run. The two annex plants below create the marker directory and substitute their
    # own declaration, so the check is PROVEN live rather than switched off.
    for name, parent in sorted(ANNEXES.items() if this_repo else []):
        if name not in annexes_seen:
            errors.append(
                f"declared annex docs/{name} is not in docs/ any more -- ANNEXES is stale, "
                f"remove the entry"
            )
        elif parent not in on_disk:
            errors.append(
                f"docs/{name} is declared an annex of decision {parent}, which has no file "
                f"of its own -- an annex without its decision is the only file for that "
                f"number and must not be skipped"
            )

    lines.append(f"  decision numbers cited in apps/ + packages/   {len(real)}")
    lines.append(f"  declared matcher phantoms, each asserted       {len(PHANTOMS)}")
    lines.append(f"  numbered decision files in docs/              {len(on_disk)}")
    lines.append(f"  declared annexes, each asserted                {len(ANNEXES)}")

    for n in sorted(real - set(on_disk)):
        if n in KNOWN_MISSING:
            lines.append(f"  decision {n}: CITED {counts[n]}x WITH NO FILE, declared and "
                         f"owner-owned")
            lines.append(f"              {KNOWN_MISSING[n]}")
            continue
        where = sorted(files_for[n])[:2]
        errors.append(
            f"decision {n} is cited {counts[n]}x in code and has NO file -- write "
            f"docs/decision-{n}-<slug>.md  (cited at {', '.join(where)})"
        )
    for n in sorted(KNOWN_MISSING):
        if n in on_disk:
            errors.append(
                f"decision {n} now HAS a file ({on_disk[n]}) -- remove it from "
                f"KNOWN_MISSING, which exists only to record that it does not"
            )
        elif n not in real and this_repo:
            errors.append(
                f"decision {n} is declared in KNOWN_MISSING but is no longer cited at all "
                f"-- that declaration is stale"
            )
    for n in sorted(set(on_disk) - real):
        errors.append(
            f"docs/{on_disk[n]} exists and decision {n} is cited NOWHERE in code -- "
            f"either the citation was removed and the file is stale, or it moved"
        )

    # ---- the index -----------------------------------------------------------------
    if not os.path.exists(index):
        errors.append(f"the index is missing: {os.path.relpath(index, root)}")
        return errors, lines
    with open(index, "rb") as fh:
        idx_text = fh.read().decode("utf-8")

    rows: dict[int, tuple[str, str]] = {}
    for line in idx_text.split("\n"):
        if not line.startswith("|"):
            continue
        cells = [c.strip() for c in line.split("|")[1:-1]]
        if len(cells) < 3:
            continue
        head = cells[0].replace("*", "").strip()
        digits = "".join(_AR_TO_EN.get(c, c) for c in head)
        if not digits.isdigit():
            continue
        link = re.search(r"\(([^)]*decision-[^)]+\.md)\)", cells[2])
        rows[int(digits)] = (cells[1], link.group(1) if link else "")

    lines.append(f"  rows in the index                             {len(rows)}")

    for n in sorted(set(on_disk) - set(rows)):
        if n in NOT_AN_INDEX_ROW:
            lines.append(f"  decision {n}: file present, deliberately not a row "
                         f"({NOT_AN_INDEX_ROW[n]})")
            continue
        errors.append(f"docs/{on_disk[n]} has no row in the index")
    for n in sorted(set(rows) - set(on_disk)):
        errors.append(f"the index has a row for decision {n} with no file in docs/")
    for n in sorted(NOT_AN_INDEX_ROW):
        if n in rows:
            errors.append(
                f"decision {n} now HAS an index row -- remove it from NOT_AN_INDEX_ROW, "
                f"which exists only to record that it does not"
            )
        elif n not in on_disk and this_repo:
            errors.append(
                f"decision {n} is declared in NOT_AN_INDEX_ROW but has no file at all -- "
                f"that declaration is stale"
            )

    for n in sorted(set(rows) & set(on_disk)):
        row_text, link = rows[n]
        target = os.path.join(os.path.dirname(index), link.replace("/", os.sep))
        if not link or not os.path.exists(target):
            errors.append(f"index row {n}: link does not resolve -> {link or '(none)'}")
        elif os.path.basename(link) != on_disk[n]:
            errors.append(
                f"index row {n}: link points at {os.path.basename(link)} "
                f"but the file is {on_disk[n]}"
            )
        with open(os.path.join(docs, on_disk[n]), "rb") as fh:
            body = fh.read().decode("utf-8")
        m = ONE_SENTENCE.search(body)
        if n in RULINGS_TABLE_ONLY:
            # Declared above: a paper whose rulings are a table and nothing else. The row is
            # pinned to every declared anchor, in both directions, and the declaration itself
            # goes stale the day the paper gains a one-sentence section.
            if m:
                errors.append(
                    f"decision {n} is declared in RULINGS_TABLE_ONLY but docs/{on_disk[n]} "
                    f"now HAS a one-sentence section -- the ordinary pin applies, so remove "
                    f"the declaration rather than keeping a weaker check beside a stronger one"
                )
                continue
            body_norm = body.replace("**", "")
            row_norm = row_text.replace("**", "")
            for anchor in RULINGS_TABLE_ONLY[n]:
                # 🔴 THE ANCHOR IS THE THIRD SIDE OF THIS COMPARISON AND IT WAS NOT STRIPPED.
                #
                # The comment above this table says "comparison strips `**` from both sides",
                # and it did -- from the body and from the row. The anchor itself was left as
                # written, so a declared span carrying her own inner bold could never be found
                # in a body that had just had every `**` removed: the gate reported *0
                # occurrences of a span plainly in the file*, which is the exact failure mode
                # the slicing rule exists to prevent, one layer further in.
                #
                # Invisible until 2026-11-18 because decision 150's five anchors happen to
                # carry no inner bold. Decision 151's rulings 3, 4, 6 and 7 all do -- four of
                # seven -- and every one of them was reported missing from a file it is in.
                #
                # ⛔ The alternative was to declare the anchors with their `**` stripped out.
                # That is worse: a declared anchor would then be a span that is NOT in the
                # paper, and "every span is sliced" would quietly stop being true of the one
                # place a reader checks it.
                anchor = anchor.replace("**", "")
                if anchor not in body_norm:
                    errors.append(
                        f"decision {n}: declared anchor is no longer in docs/{on_disk[n]} -- "
                        f"the paper moved under the index row: {anchor[:60]}..."
                    )
                elif anchor not in row_norm:
                    errors.append(
                        f"index row {n} no longer repeats the declared anchor it is pinned "
                        f"to -- an index that drifts from its files answers wrongly instead "
                        f"of not answering: {anchor[:60]}..."
                    )
            continue
        if not m:
            errors.append(f"docs/{on_disk[n]} has no '## القرار بجملة' section")
            continue
        # ⚠️ WHICHEVER ALTERNATIVE MATCHED. The heading form captures group 1 and the inline form
        # group 2, so reading group 1 alone hands `None` to `.split` for every paper written the
        # inline way -- which is how the first run of this widening failed, loudly.
        first = _norm((m.group(1) or m.group(2)).split("\n\n")[0])
        if _norm(row_text) not in first and first not in _norm(row_text):
            errors.append(
                f"index row {n} does not repeat its file's first sentence -- an index that "
                f"drifts from its files answers wrongly instead of not answering"
            )

    # ---- every count claim equals the measured figure ------------------------------
    claims = 0
    for n in sorted(on_disk):
        with open(os.path.join(docs, on_disk[n]), "rb") as fh:
            body = fh.read().decode("utf-8")
        stated = [_ar_to_int(x) for x in CLAIM_FOOTER.findall(body)]
        stated += [_ar_to_int(x) for x in CLAIM_HEADER.findall(body)]
        if not stated:
            continue
        cites, _ = measured_count(bodies, n)
        for v in stated:
            claims += 1
            if v != cites:
                errors.append(
                    f"docs/{on_disk[n]} states {v} citations; the method it declares "
                    f"measures {cites}. The file's own clause says the re-run wins -- "
                    f"correct the digit, and do NOT re-word the noun to agree "
                    f"(that is morphology)"
                )
    lines.append(f"  citation figures stated in files, all checked  {claims}")
    return errors, lines


# ---------------------------------------------------------------------------------------
# SELF-TEST -- planted inputs, not a count floor.
#
# A count floor refuses a correct tree the moment the work it guards gets done; this
# repository has already paid for that twice (`literal-colours.py`'s FLOOR = 10 refusing at
# a correct 9). Each case below plants exactly one condition in a throwaway tree and asserts
# the gate names it.
# ---------------------------------------------------------------------------------------
def _self_test() -> int:
    import shutil
    import tempfile
    import time

    cases: list[tuple[str, str]] = []

    def _git(args: list[str], cwd: str) -> None:
        """Run a git command in the throwaway tree, and SAY WHY if it fails.

        `subprocess.run(..., check=True)` raised a bare
        `CalledProcessError: 'git add -A' returned non-zero exit status 128` with no stderr --
        a guard whose failure path tells the reader nothing, which is rule 9 inside the self-test
        of a gate.

        Measured 2026-11-11 on Windows: `npm run check:docs` failed 1 run in 3 this way. The
        self-test builds THIRTEEN throwaway repositories and makes ~26 git calls in the system temp
        directory, creating and `rmtree`-ing a `.git` each time; in isolation the same sequence
        failed 0 times in 15, so the per-call rate is low and the failure is the environment holding
        a handle open (indexer or AV), not the gate.

        ONE retry, and the stderr is printed on the first failure so a persistent fault is still
        visible rather than smoothed away. If the second attempt fails too it raises WITH git's own
        message -- the fixture failing to build must fail the self-test loudly, never pass it.
        """
        for attempt in (1, 2):
            r = subprocess.run(args, cwd=cwd, capture_output=True, text=True)
            if r.returncode == 0:
                return
            msg = (r.stderr or r.stdout or "").strip()
            print(f"  note  `{' '.join(args)}` exited {r.returncode} (attempt {attempt}): {msg}")
            if attempt == 2:
                raise RuntimeError(
                    f"{' '.join(args)} failed twice in {cwd} (exit {r.returncode}): {msg}"
                )
            time.sleep(0.4)

    def build(tmp: str) -> None:
        """A minimal tree the real audit() can run over: one cited decision, one file,
        one index row."""
        for d in ("apps", "packages", "docs", os.path.join("ibms-brain", "meta")):
            os.makedirs(os.path.join(tmp, d), exist_ok=True)
        _git(["git", "init", "-q"], tmp)
        src = os.path.join(tmp, "apps", "thing.ts")
        with open(src, "wb") as fh:
            fh.write(b"// owner decision 7 governs this\n")
        with open(os.path.join(tmp, "docs", "decision-7-a-slug.md"), "wb") as fh:
            fh.write(("# x\n\n## القرار "
                      "بجملة\n\n**one sentence.**\n").encode())
        with open(os.path.join(tmp, "ibms-brain", "meta", "decision-index.md"), "wb") as fh:
            fh.write(("| # | x | y | z |\n|---|---|---|---|\n"
                      "| **7** | **one sentence.** | "
                      "[`d`](../../docs/decision-7-a-slug.md) |  |\n").encode())
        _git(["git", "add", "-A"], tmp)

    def run(tmp: str) -> list[str]:
        return audit(tmp)[0]

    passed = failed = 0
    plants = [
        ("clean tree", None, None),
        ("a cited decision with no file",
         lambda t: open(os.path.join(t, "apps", "more.ts"), "wb").write(
             b"// per owner decision 31 this is so\n"),
         "decision 31 is cited"),
        # THE SILENT OVERWRITE. Until 2026-11-16 a second numbered file for a number simply
        # replaced the first in `on_disk`, so one of the two vanished from every check below
        # and nothing said so. Decision 144 is the first decision to ship with an annex.
        ("a second numbered file for a number, undeclared",
         lambda t: open(os.path.join(t, "docs", "decision-7-second.md"), "wb").write(
             b"# y\n"),
         "has TWO files"),
        # And the declaration cannot rot in either direction.
        ("a declared annex whose file is gone",
         lambda t: (os.makedirs(os.path.join(t, "apps", "api", "src", "modules"),
                                exist_ok=True),
                    ANNEXES.clear(),
                    ANNEXES.__setitem__("decision-7-ghost-annex.md", 7)),
         "is not in docs/ any more"),
        ("a declared annex whose parent decision has no file",
         lambda t: (os.makedirs(os.path.join(t, "apps", "api", "src", "modules"),
                                exist_ok=True),
                    ANNEXES.clear(),
                    ANNEXES.__setitem__("decision-99-orphan-annex.md", 99),
                    open(os.path.join(t, "docs", "decision-99-orphan-annex.md"), "wb").write(
                        b"# y\n")),
         "which has no file of its own"),
        ("a file nothing cites",
         lambda t: open(os.path.join(t, "docs", "decision-88-x.md"), "wb").write(
             b"# x\n"),
         "cited NOWHERE"),
        ("a file with no index row",
         lambda t: (open(os.path.join(t, "apps", "m2.ts"), "wb").write(
             b"// decision 12 applies\n"),
             open(os.path.join(t, "docs", "decision-12-y.md"), "wb").write(b"# y\n")),
         "has no row in the index"),
        ("an index row whose link does not resolve",
         lambda t: _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                          "decision-7-a-slug.md", "decision-7-GONE.md"),
         "link does not resolve"),
        ("an index row that no longer repeats its file's sentence",
         lambda t: _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                          "| **one sentence.** |", "| **something else entirely.** |"),
         "does not repeat its file's first sentence"),
        ("a stated citation figure that disagrees with the measurement",
         lambda t: _patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                          "**one sentence.**",
                          "**one sentence.**\n\n**وهو "
                          "مذكورٌ في **٩** "
                          "موضعاً**"),
         "the method it declares measures"),
        # THE SHAPE THAT HID DECISION 33 FOR THE WHOLE LIFE OF THE REGISTER. The first
        # number of a multi-number citation is seen by any matcher; the second is seen only
        # by the tail walk. Without this case the widening is untested and could silently
        # stop working, putting the hole back.
        ("the SECOND number of a `decisions N and M` citation",
         lambda t: open(os.path.join(t, "apps", "pair.ts"), "wb").write(
             b"// the shipped template's deliberate state (decisions 7 and 54)\n"),
         "decision 54 is cited"),
        ("the fourth number of a longer chain",
         lambda t: open(os.path.join(t, "apps", "chain.ts"), "wb").write(
             b"// per decisions 7, 61, 62 and 63 this holds\n"),
         "decision 63 is cited"),
        # THE NOUN FORM THAT THE FIGURE CHECK COULD NOT SEE. A count of 3-10 takes the
        # genitive plural «مواضع»; the matcher accepted only the 11-99 singular «موضعاً»,
        # so every low figure was unchecked. Decision 33's was the register's first.
        ("a stated figure in the 3-10 band, where the noun is a PLURAL",
         lambda t: _patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                          "**one sentence.**",
                          "**one sentence.**\n\n**وهو "
                          "مذكورٌ في **٩** "
                          "مواضع**"),
         "the method it declares measures"),
        # Proves the joint-only declaration cannot rot: the day a number cited only inside
        # `decisions N and M` starts being cited alone, the ordinary method applies and the
        # special case must go, or it measures something nobody declared.
        ("a joint-only decision that has started being cited on its own",
         lambda t: (os.makedirs(os.path.join(t, "apps", "api", "src", "modules"),
                                exist_ok=True),
                    open(os.path.join(t, "apps", "alone.ts"), "wb").write(
                        b"// per decision 33 the floored category ships bare\n")),
         "declared in CITED_ONLY_JOINTLY but is now cited on"),
        # Proves the wrapped-site declaration cannot become a forgotten gap: joining the
        # line, or wrapping another, must both be named rather than quietly absorbed.
        ("a declared wrapped citation whose file is gone",
         lambda t: os.makedirs(os.path.join(t, "apps", "api", "src", "modules"),
                               exist_ok=True),
         "WRAPPED_CITATIONS is stale"),
        # THE TWO HEADING SHAPES DECISIONS 128 AND 129 ARRIVED WITH. Both are asserted by
        # MUTATING the row away from the sentence: if the matcher cannot find the section at all
        # the gate says "has no section" instead, so these cases fail on the wrong message and the
        # widening is genuinely tested rather than merely exercised.
        ("a numbered one-sentence heading (`## ١ — القرار بجملة واحدة`)",
         lambda t: (_patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة",
                           "## ١ — القرار بجملة واحدة"),
                    _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                           "| **one sentence.** |", "| **drifted.** |")),
         "does not repeat its file's first sentence"),
        ("a heading carrying the decision's own number (`## ١ — القرار ١٢٩ بجملة واحدة`)",
         lambda t: (_patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة",
                           "## ١ — القرار ١٢٩ بجملة واحدة"),
                    _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                           "| **one sentence.** |", "| **drifted.** |")),
         "does not repeat its file's first sentence"),
        # THE DUAL (decision 132) AND THE DATE-QUALIFIED HEADING (decisions 82 and 87).
        #
        # 🔴 The dual was widened for on 2026-11-12 under a comment saying both new shapes are
        # permanent self-test cases -- and it had NONE. The two cases above are the shapes from
        # the batch BEFORE it, so the sentence was true when written and the next widening
        # inherited it without earning it. Found 2026-11-14 while adding the parenthetical, by
        # grepping the plants for `بجملتين` rather than by trusting the comment above them.
        ("the dual heading (`## ١ — القرار بجملتين`)",
         lambda t: (_patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة",
                           "## ١ — القرار بجملتين"),
                    _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                           "| **one sentence.** |", "| **drifted.** |")),
         "does not repeat its file's first sentence"),
        ("a date-qualified heading (`## القرار بجملة (كما كان في ١٣ ت١)`)",
         lambda t: (_patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة",
                           "## القرار بجملة (كما كان في ١٣ ت١)"),
                    _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                           "| **one sentence.** |", "| **drifted.** |")),
         "does not repeat its file's first sentence"),
        # Proves the phantom audit is LIVE rather than switched off by the marker above:
        # a tree that looks like this repository but no longer contains the four producing
        # texts must report them stale, not pass quietly.
        ("a repo-shaped tree where a declared phantom's text is gone",
         lambda t: os.makedirs(os.path.join(t, "apps", "api", "src", "modules"),
                               exist_ok=True),
         "PHANTOMS is stale"),
        # RULINGS_TABLE_ONLY -- decision 150's shape, in all three directions. Without these
        # the declaration is an amnesty with a comment on it, which is the thing this file's
        # own history says a declaration must never be.
        ("a rulings-table paper whose declared anchor is gone from the FILE",
         lambda t: (RULINGS_TABLE_ONLY.clear(),
                    RULINGS_TABLE_ONLY.__setitem__(7, ["an anchor nothing contains"]),
                    _patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة", "## الأحكام")),
         "the paper moved under the index row"),
        ("a rulings-table paper whose anchor is in the file but NOT in the index row",
         lambda t: (RULINGS_TABLE_ONLY.clear(),
                    RULINGS_TABLE_ONLY.__setitem__(7, ["one sentence."]),
                    _patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة", "## الأحكام"),
                    _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                           "| **one sentence.** |", "| **drifted.** |")),
         "no longer repeats the declared anchor"),
        ("a rulings-table declaration that has gone stale -- the paper gained a sentence",
         lambda t: (RULINGS_TABLE_ONLY.clear(),
                    RULINGS_TABLE_ONLY.__setitem__(7, ["one sentence."])),
         "now HAS a one-sentence section"),
        # 🔴 AN ANCHOR CARRYING HER OWN INNER BOLD -- the asymmetry fixed 2026-11-18.
        #
        # NON-VACUOUS BY ITS NEEDLE, which is the whole point. The anchor is declared WITH its
        # `**` and the row is drifted, so the only way to reach "no longer repeats the declared
        # anchor" is for the anchor to have matched the BODY first. Before the fix this case
        # reports "the paper moved under the index row" instead -- a different error, naming a
        # file that had not moved -- so the case fails loudly rather than passing for the wrong
        # reason. Decision 151 has four such anchors; decision 150 had none, which is why the
        # hole lived from the day the declaration was invented until the day it was used twice.
        ("a rulings-table anchor carrying its own inner bold (`**`)",
         lambda t: (RULINGS_TABLE_ONLY.clear(),
                    RULINGS_TABLE_ONLY.__setitem__(7, ["one **bold** sentence."]),
                    _patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "## القرار بجملة", "## الأحكام"),
                    _patch(os.path.join(t, "docs", "decision-7-a-slug.md"),
                           "**one sentence.**", "**one **bold** sentence.**"),
                    _patch(os.path.join(t, "ibms-brain", "meta", "decision-index.md"),
                           "| **one sentence.** |", "| **drifted.** |")),
         "no longer repeats the declared anchor"),
    ]
    # Two plants below mutate ANNEXES, a MODULE-LEVEL dict. Without this snapshot the first
    # of them leaks its ghost entry into every later case, and the self-test stops being a set
    # of independent cases -- which is the kind of order-dependence a self-test exists to rule
    # out, not to acquire.
    annexes_before = dict(ANNEXES)
    rulings_before = {k: list(v) for k, v in RULINGS_TABLE_ONLY.items()}
    for label, mutate, needle in plants:
        tmp = tempfile.mkdtemp(prefix="dec-index-")
        try:
            build(tmp)
            if mutate:
                mutate(tmp)
                _git(["git", "add", "-A"], tmp)
            errs = run(tmp)
            if needle is None:
                ok = not errs
                detail = "no errors" if ok else f"unexpected: {errs}"
            else:
                ok = any(needle in e for e in errs)
                detail = (f"named it" if ok
                          else f"DID NOT NAME IT -- got {errs or '[no errors at all]'}")
            print(f"  {'ok  ' if ok else 'FAIL'}  {label:<56} {detail}")
            passed += ok
            failed += not ok
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
            ANNEXES.clear()
            ANNEXES.update(annexes_before)
            RULINGS_TABLE_ONLY.clear()
            RULINGS_TABLE_ONLY.update({k: list(v) for k, v in rulings_before.items()})
    assert ANNEXES == annexes_before, "the self-test left ANNEXES mutated"
    assert RULINGS_TABLE_ONLY == rulings_before, \
        "the self-test left RULINGS_TABLE_ONLY mutated"
    print(f"\n  self-test: {passed} passed, {failed} failed\n")
    return 1 if failed else 0


def _patch(path: str, old: str, new: str) -> None:
    with open(path, "rb") as fh:
        t = fh.read().decode("utf-8")
    assert old in t, f"self-test plant anchor missing in {path}: {old!r}"
    with open(path, "wb") as fh:
        fh.write(t.replace(old, new, 1).encode("utf-8"))


def main() -> int:
    if "--self-test" in sys.argv:
        return _self_test()
    errors, lines = audit()
    print("\n  decision register fit\n")
    for line in lines:
        print(line)
    print()
    for e in errors:
        print(f"  ERROR  {e}")
    if errors:
        print(f"\n  {len(errors)} error(s)\n")
        return 1 if "--check" in sys.argv else 0
    print("  ok     every cited decision has a file, every file has a row, every row "
          "repeats its\n         file's own sentence, and every stated figure is the "
          "measured one\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
