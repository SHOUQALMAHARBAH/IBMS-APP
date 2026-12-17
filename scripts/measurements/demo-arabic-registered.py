#!/usr/bin/env python3
"""Every Arabic sentence the demo seeders write has a row in the engineer's register.

Decision 191 hands the writing of Arabic to the engineer and decision 180 ruling 4 is what keeps
the words the owner's: a sentence written and not registered is one she cannot read or change.
`check:error-sentences` already asserts that the register EXISTS and that every refusal CODE has a
row; nothing checked the Arabic that is neither a refusal nor a dictionary key -- the demo content
the seeders post, which is what she actually reads on a screen.

## THE FAULT THIS WAS WRITTEN FOR, MEASURED

Message 71 item 11 registered its demo content by GROUP: «`DSR_REQUESTS` x4» with one member
quoted and «and four others» after it. A per-sentence sweep then found **16 of 24 sentences
unregistered** -- a group heading proves nothing about the fifth member. Both directions matter,
so a row naming a sentence no longer in the seeder fails too: a stale register row is a sentence
the owner believes she has approved.

## WHAT COUNTS AS REGISTERED

The whole sentence, or its first six words, appearing anywhere in the register. The register
quotes a long value and the quote is what she reads, so a prefix match is enough to prove the row
is about THIS sentence -- and six words is long enough that two different sentences do not share
one.

## THE POPULATION IS DECLARED, NOT GUESSED

Only the seeders below are scanned. `seed-demo-core.ts` carries Arabic that predates the register
by many messages (names, site labels, a claims-history summary) and bringing it in would be a
measurement of older work wearing this gate's name -- it is declared as out of scope with its
reason, which is the shape every other gate here uses.

Budget is ZERO and both directions fail by name.
"""

from __future__ import annotations

import pathlib
import re
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
REGISTER = ROOT / "docs" / "arabic-written-by-engineer.md"

# The seeder `--write-section` generates the register's demo section from.
SRC = ROOT / "apps" / "api" / "scripts" / "seed-demo-part-c.ts"
# Part D's groups are generated separately — see the note in `write_section`.
SRC_D = ROOT / "apps" / "api" / "scripts" / "seed-demo-part-d.ts"
REG = REGISTER

# The seeders in scope. Each one's Arabic was written under decision 191.
#
# 🔴 FOUND BY GLOB, NOT NAMED -- AND THE REASON IS THAT THE NAMED VERSION FAILED THE DAY A SECOND
# PART WAS WRITTEN. This tuple held `seed-demo-part-c.ts` alone. Message 72 item 15 added
# `seed-demo-part-d.ts` with twelve new Arabic sentences in it, and this gate read «25 of 25
# registered, 0 missing, budget 0» -- a clean pass over a file it was not opening. ⟶ The one
# thing that would have caught an unregistered sentence reported success instead.
#
# ⚠️ SIXTH RECORDED INSTANCE OF «a sweep is only as wide as the population it opens», and the
# second IN THIS COMMIT: `seed-demo-part-c.spec.ts` had the identical defect for the identical
# reason. Both are closed by construction now, so a part E is read the day it is written.
#
# ⛔ The glob is deliberately narrow (`seed-demo-part-<letter>.ts`) rather than every file in the
# directory: `seed-demo-core.ts` is OUT_OF_SCOPE below with its reason, and a wider glob would
# silently overturn that declaration instead of leaving it to be argued.
IN_SCOPE = tuple(
    sorted(
        "apps/api/scripts/" + p.name
        for p in (ROOT / "apps" / "api" / "scripts").glob("seed-demo-part-?.ts")
    )
)

# ⛔ Out of scope, with the reason. Not an exemption from the rule -- a statement that these
# predate it, so a figure taken here would be about work this gate was not written to measure.
OUT_OF_SCOPE = {
    "apps/api/scripts/seed-demo-core.ts": (
        "Arabic shipped from message 66 onwards (person names, site labels, audit findings); "
        "registering it retrospectively is a decision about older work, not this gate's subject"
    ),
}

ARABIC = re.compile(r"[؀-ۿ]")
PREFIX_WORDS = 6


def say(text: str) -> None:
    """Print a line that may carry Arabic on a console that cannot encode it.

    ⚠️ This console is cp1252, and a gate that raises `UnicodeEncodeError` while printing its
    FIRST real finding exits with a traceback instead of the finding -- the recorded fault,
    which has already cost this repository a gate's output once. Fixed on the source line
    rather than by re-encoding stdout, which would leave the next reader to find it again on a
    different console.
    """
    out = sys.stdout
    encoding = out.encoding or "utf-8"
    out.write(text.encode(encoding, errors="backslashreplace").decode(encoding) + "\n")


def literals(text: str) -> list[str]:
    """Every single-quoted literal containing Arabic, in source order, de-duplicated."""
    seen: dict[str, None] = {}
    for value in re.findall(r"'([^'\n]*)'", text):
        value = value.strip()
        if value and ARABIC.search(value):
            seen.setdefault(value, None)
    return list(seen)


def registered(sentence: str, register: str) -> bool:
    if sentence in register:
        return True
    words = sentence.split()
    if len(words) < 3:
        return False
    return " ".join(words[:PREFIX_WORDS]) in register


def quoted_in_register(register: str) -> list[str]:
    """Sentences the register quotes, as whole table-cell quotations."""
    return [m.strip() for m in re.findall(r"\*\*«([^»]+)»\*\*", register)]


def main() -> int:
    register = REGISTER.read_text(encoding="utf-8")

    scanned = 0
    missing: list[tuple[str, str]] = []
    all_literals: set[str] = set()

    for rel in IN_SCOPE:
        path = ROOT / rel
        if not path.exists():
            print("  MISSING FILE  %s is declared in scope and does not exist" % rel)
            return 1
        found = literals(path.read_text(encoding="utf-8"))
        scanned += len(found)
        all_literals.update(found)
        for sentence in found:
            if not registered(sentence, register):
                missing.append((rel, sentence))

    # Non-vacuity: a matcher that finds nothing reports a clean result.
    if scanned == 0:
        print("  VACUOUS  no Arabic literal was found in any seeder in scope --")
        print("           the matcher is broken, which reads exactly like a clean pass")
        return 1

    # The other direction: a row IN THIS SECTION quoting a sentence no seeder carries any more.
    #
    # ⚠️ The quotes are parsed OUT OF the section rather than taken from the whole register and
    # tested for containment in it — which is how the first version reported «العميل» and
    # «النوع», two §١٨ rows, as stale here: a one-word quote is a substring of almost any
    # section's prose, so containment attributed another section's rows to this one.
    section_quotes = quoted_in_register(_demo_section(register))
    prefixes = {" ".join(s.split()[:PREFIX_WORDS]) for s in all_literals}
    stale = [
        q
        for q in section_quotes
        if ARABIC.search(q)
        and q not in all_literals
        and not any(q.startswith(p) for p in prefixes)
    ]

    print("demo-arabic-registered")
    print("  seeders in scope                  %d" % len(IN_SCOPE))
    print("  Arabic sentences in them          %d" % scanned)
    print("  of those, registered              %d" % (scanned - len(missing)))
    print("  NOT registered (budget 0)         %d" % len(missing))
    print("  stale rows in the demo section    %d" % len(stale))
    for rel in OUT_OF_SCOPE:
        print("  out of scope: %s" % rel)

    if missing:
        print()
        print("  Every sentence below is written by the engineer and has no row in")
        print("  docs/arabic-written-by-engineer.md. Decision 180 ruling 4: the register is")
        print("  what keeps the words the owner's, so add a row naming the site, what the")
        print("  sentence is, and the sentence whole.")
        for rel, sentence in missing[:20]:
            print("    " + rel)
            say("      " + sentence[:90])
        if len(missing) > 20:
            print("    ... and %d more" % (len(missing) - 20))
        return 1

    if stale:
        print()
        print("  Every row below quotes a sentence no seeder in scope carries any more. A")
        print("  stale row is a sentence the owner believes she has approved. Remove it in")
        print("  the commit that removed the sentence.")
        for q in stale[:20]:
            say("      " + q[:90])
        return 1

    print()
    print("  ok     every Arabic sentence in the demo seeders has a register row, and")
    print("         no row in that section quotes a sentence that has gone")
    return 0


def _demo_section(register: str) -> str:
    """The register section this gate owns, so a stale row elsewhere is not its business."""
    marker = "## §٢٦"
    if marker not in register:
        return ""
    start = register.index(marker)
    rest = register[start + len(marker) :]
    end = rest.find("\n## ")
    return rest if end == -1 else rest[:end]


def write_section() -> int:
    """Rebuild §٢٦ of the register from the seeder: one row per sentence.

    ⚠️ Replaces the section's table whatever its header reads, so re-running is safe --
    the first version of this generator anchored on the header it was about to replace, so a
    second run could not find it. Proven idempotent: two runs, one sha256.
    """
    src = SRC.read_text(encoding='utf-8')
    # PART D's sentences are generated from their OWN source and their own group reasons. ⛔ Not
    # by widening `src`: the catch-all at the end of this function attributes anything it does not
    # recognise to «the office's PI insurer», so folding part D in would have given twelve correct
    # sentences a reason that is false about every one of them.
    src_d = SRC_D.read_text(encoding='utf-8')
    # A field's value, possibly wrapped onto the next line by prettier.
    FIELD = re.compile(r"^\s{4}([a-zA-Z]+):\s*(?:\n\s*)?'([^']*)',?\s*$", re.M)
    
    DSR_RIGHT = {
        "ACCESS": "حقِّ الوصولِ إلى بياناته",
        "CORRECTION": "حقِّ تصحيحِ بياناته",
        "OBJECTION": "حقِّ الاعتراضِ على المعالجة",
        "DELETION": "حقِّ إتلافِ بياناته",
    }
    RISK_KIND = {
        "operational": "تشغيليّة",
        "cyber": "سيبرانيّة",
        "financial": "ماليّة",
        "compliance": "التزاميّة",
        "reputational": "سمعيّة",
    }
    SERVICE_KIND = {
        "certificate": "شهادةِ تأمين",
        "copy": "نسخةٍ من الوثيقة",
        "change": "تعديلِ بياناتِ الاتّصال",
    }
    
    
    def block(name: str, where: str = '') -> str:
        m = re.search(r"^const " + name + r" = \[\n(.*?)^\] as const;", where or src, re.S | re.M)
        assert m, name
        return m.group(1)


    def items(name: str, where: str = '') -> list[dict]:
        out = []
        for chunk in re.split(r"^  \{\n", block(name, where), flags=re.M)[1:]:
            chunk = chunk.split("\n  },")[0]
            out.append({k: v for k, v in FIELD.findall(chunk + "\n")})
        return out
    
    
    rows: list[tuple[str, str, str]] = []
    
    for it in items("DSR_REQUESTS"):
        right = DSR_RIGHT[it["type"]]
        rows.append(
            (
                "`DSR_REQUESTS` · " + it["type"],
                "نصُّ الطلبِ كما يَكتبُه صاحبُ البيانات، عن " + right,
                it["requestText"],
            )
        )
    
    for it in items("DATA_SHARING"):
        rows.append(
            (
                "`DATA_SHARING` · " + it["channel"],
                "وصفُ مشاركةِ بياناتٍ خارجَ المكتبِ، كما يَصِفُها طالبُ الموافقة",
                it["description"],
            )
        )
    
    for it in items("RISK_REGISTER"):
        kind = RISK_KIND[it["riskType"]]
        rows.append(
            (
                "`RISK_REGISTER` · " + it["riskType"] + " · المخاطرة",
                "مخاطرةٌ " + kind + " كما يُسجِّلُها الالتزام",
                it["description"],
            )
        )
        rows.append(
            (
                "`RISK_REGISTER` · " + it["riskType"] + " · المعالجة",
                "معالجةُ المخاطرةِ ال" + kind + " المُقترحةُ في السجلِّ نفسِه",
                it["mitigationAction"],
            )
        )
    
    for it in items("SERVICE_REQUESTS"):
        rows.append(
            (
                "`SERVICE_REQUESTS` · " + it["requestType"],
                "تفصيلُ طلبِ " + SERVICE_KIND[it["requestType"]] + " كما يُدوِّنُه الموظّف",
                it["detail"],
            )
        )
    
    # ── PART D — message 72 item 15, the four screens that held zero rows ──────────────────────
    ASSET_KIND = {
        "customer_data": "بياناتِ العملاء",
        "policy_data": "بياناتِ الوثائق",
        "document_store": "مستودعِ المستندات",
        "backup": "النسخِ الاحتياطيّة",
        "integration": "الربطِ مع جهةٍ خارجيّة",
        "other": "أصلٍ آخَر",
    }
    KB_KIND = {
        "product_knowledge": "معرفةِ المنتَج",
        "insurer_appetite": "رغبةِ شركاتِ التأمين",
        "rate_guide": "دليلِ التسعير",
        "regulatory_update": "التحديثِ الرقابيّ",
    }

    for it in items("INFORMATION_ASSETS", src_d):
        rows.append(
            (
                "`INFORMATION_ASSETS` · " + it["assetType"],
                "اسمُ أصلِ معلوماتٍ من نوعِ " + ASSET_KIND[it["assetType"]]
                + " في جردِ المكتب",
                it["name"],
            )
        )

    for it in items("KB_ARTICLES", src_d):
        rows.append(
            (
                "`KB_ARTICLES` · " + it["category"] + " · العنوان",
                "عنوانُ مقالةٍ في قاعدةِ المعرفةِ عن " + KB_KIND[it["category"]],
                it["titleAr"],
            )
        )
        rows.append(
            (
                "`KB_ARTICLES` · " + it["category"] + " · المتن",
                "متنُ المقالةِ نفسِها — ما يَقرؤُه الموظّفُ حين يَفتحُها",
                it["bodyAr"],
            )
        )

    m_label = re.search(
        r"^const RECERTIFICATION_CYCLE_LABEL = '([^']*)';", src_d, re.M
    )
    assert m_label, "RECERTIFICATION_CYCLE_LABEL"
    rows.append(
        (
            "`RECERTIFICATION_CYCLE_LABEL`",
            "اسمُ دورةِ مراجعةِ الصلاحيات — ما يَقرؤُه المُراجِعُ أعلى قائمتِه",
            m_label.group(1),
        )
    )

    # The three singles: the PI event, the two PI insurer names, the office's own claims history.
    rest = sorted(
        {
            s
            for s in re.findall(r"'([^'\n]*)'", src)
            if ARABIC.search(s) and s not in {r[2] for r in rows}
        }
    )
    SINGLE_REASON = [
        (
            "خطأ في نقل حدّ التغطية",
            "`PI_RISK_EVENT`",
            "واقعةُ مسؤوليةٍ مهنيّةٍ اكتُشِفَت قبلَ وصولِها إلى العميل",
        ),
        (
            "أُرسلت نسخة الوثيقة",
            "`SERVICE_REQUEST_OUTCOME`",
            "نتيجةُ الطلبِ الذي أنجزَه الموظّف — ما جرى فعلاً، لا كلمةُ «تمّ»",
        ),
        (
            "لا مطالبات مسؤولية مهنية",
            "`claimsHistorySummary`",
            "سجلُّ مطالباتِ تغطيةِ المكتبِ نفسِه — لا مطالبةَ في ثلاثِ سنوات",
        ),
    ]
    for s in rest:
        site = reason = None
        for head, st, rs in SINGLE_REASON:
            if s.startswith(head):
                site, reason = st, rs
                break
        if site is None:
            site = "اسمُ مؤمِّنِ المسؤوليةِ المهنيّة"
            reason = "المكتبُ يَشتري تغطيتَه من شركةٍ قائمةٍ فعلاً، فالاسمُ اسمُها"
        rows.append((site, reason, s))
    
    table = "| الموضِع | ما هي | الجملة |\n|---|---|---|\n"
    for site, reason, sentence in rows:
        assert "|" not in sentence and "|" not in site, sentence
        table += "| " + site + " | " + reason + " | **«" + sentence + "»** |\n"
    
    reg = REG.read_text(encoding="utf-8")
    
    # Replace the section's table whatever its header reads, so re-running is safe: the first version
    # anchored on the header it was about to replace, so a second run could not find it.
    lines = reg.split("\n")
    sec = next(i for i, l in enumerate(lines) if l.startswith("## §٢٦"))
    start = next(i for i in range(sec, len(lines)) if lines[i].startswith("| الموضِع |"))
    end = start
    while end + 1 < len(lines) and lines[end + 1].startswith("|"):
        end += 1
    lines[start : end + 1] = table.rstrip("\n").split("\n")
    reg = "\n".join(lines)
    
    OLD_NOTE = "| `DSR_REQUESTS` ×٤ |"
    assert OLD_NOTE not in reg
    
    raw = REG.read_bytes()
    assert raw.count(b"\r\n") == 0
    REG.write_bytes(reg.encode("utf-8"))
    return len(rows)


def _parts_the_generator_cannot_read() -> list[str]:
    """Parts in scope that `write_section` does not read, so rebuilding would DISCARD their rows.

    🔴 THE GENERATOR READS TWO FILES AND THE GATE READS FOUR. `write_section` rebuilds §٢٦ from
    `seed-demo-part-c.ts` and `seed-demo-part-d.ts` by name, with a hand-written reason per
    constant -- so a rebuild silently removes every row belonging to part E (four holiday and
    working-week sentences, 2026-12-14) and part F (nine target and legal-hold sentences,
    2026-12-16), which were both registered by hand.

    ⚠️ AND THE DAMAGE WOULD NOT HAVE BEEN SILENT FOR LONG -- the next `main()` would report
    thirteen unregistered sentences -- but it would be thirteen rows of the owner's register
    deleted by a tool she was told keeps them. ⛔ So the rebuild REFUSES instead of being made
    cleverer: teaching the generator to read a fifth part means inventing a reason sentence for
    every constant in it, and a wrong reason attributed to a correct sentence is the exact fault
    the catch-all at the end of `write_section` already caused once.
    """
    known = {
        "apps/api/scripts/" + SRC.name,
        "apps/api/scripts/" + SRC_D.name,
    }
    return [rel for rel in IN_SCOPE if rel not in known]


if __name__ == "__main__":
    if "--write-section" in sys.argv:
        unread = _parts_the_generator_cannot_read()
        if unread:
            say(
                "REFUSED: --write-section rebuilds section 26 from %s and %s alone, and these\n"
                "parts are in scope but not read by it:\n  - %s\n"
                "Rebuilding would DELETE their hand-registered rows from the owner's register.\n"
                "Add the rows by hand, as parts E and F were, or teach this generator to read\n"
                "them WITH a reason sentence per constant -- never by widening `src`."
                % (SRC.name, SRC_D.name, "\n  - ".join(unread))
            )
            sys.exit(1)
        n = write_section()
        say("register section 26 rebuilt from the seeder: %d rows, one per sentence" % n)
        sys.exit(0)
    sys.exit(main())
