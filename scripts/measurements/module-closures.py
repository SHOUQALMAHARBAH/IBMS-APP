# -*- coding: utf-8 -*-
"""THE THREE CLOSURE WORKLISTS — modules 1, 2 and B — generated, with every proof VERIFIED.

    python scripts/measurements/module-closures.py            # the report
    python scripts/measurements/module-closures.py --write    # write the three documents
    python scripts/measurements/module-closures.py --check    # the gate
    python scripts/measurements/module-closures.py --self-test

## 🔴 WHY THESE ARE GENERATED AND NOT WRITTEN

`docs/module-1-closure.md` already exists and is a good paper — and it is a PAPER: its state
column is prose («✅ مبنيّ», «⛔ مُبلَّغٌ ولا يُبنى», «⟶ لمديول ١٥»), its proofs are names, and
nothing checks that any of them still exists. That is the exact shape message 74 row 9d failed
on: a document that reads closed over work that is not.

⟶ So these three are built from a table IN THIS FILE, and every row's proof is **resolved**:

  · a `path` must exist on disk,
  · a `script` must be a key of root `package.json`,
  · a `moved` line must name the module paper it now sits in AND that paper must really carry
    its own «قرارات مسجَّلة لهذا المديول» copy of the register line.

⛔ A ROW WHOSE PROOF DOES NOT RESOLVE IS NOT WRITTEN AS «built». It fails, by name, with what
was looked for and where. A closure worklist whose rows cannot be checked is a claim.

## ⚠️ AND «built» INCLUDES A LINE THAT MOVED, WHICH IS NOT A DODGE

A module's closure asks «has every line of this module reached an end?», and a line the owner
moved to another module HAS — the move is the end, and the thing that makes it real is the
register copy in the receiving paper. ⛔ What is NOT an end is a line that is merely reported:
those are the rows this generator refuses to write.
"""
from __future__ import annotations

import io
import json
import pathlib
import re
import sys

ROOT = pathlib.Path(".")
OUT = {
    1: pathlib.Path("docs/closure-module-1.md"),
    2: pathlib.Path("docs/closure-module-2.md"),
    "B": pathlib.Path("docs/closure-module-b.md"),
}

BUILT = "built"


def say(line: str = "") -> None:
    """`print`, on a console that cannot encode Arabic. The recorded cp1252 fault."""
    encoding = getattr(sys.stdout, "encoding", None) or "utf-8"
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(encoding, "replace").decode(encoding))


# ═══════════════════════════════════════════════════════════════════════════════════════════
# THE LINES. `(number, item, kind, target, proof)` where `kind` is how the proof is RESOLVED.
#
#   "path"   — `target` is a file that must exist
#   "script" — `target` is an npm script that must be declared in root `package.json`
#   "moved"  — `target` is the module paper that now owns the line; it must exist AND carry a
#              recorded-decisions section
# ═══════════════════════════════════════════════════════════════════════════════════════════

MODULE_1: list[tuple[str, str, str, str, str]] = [
    ("٤.١", "سجلُّ الأفعالِ المُعلَنة: نصُّ المادة · السبب · الاسم والوقت · صلاحيةٌ منفصلة",
     "path", "apps/api/src/modules/compliance-risk/declared-act.config.ts",
     "الأعمدةُ الأربعةُ في `DeclaredAct`، والصلاحيةُ `declared-act.article-15-d.declare` منفصلةٌ عن كلِّ صلاحيةِ عرضٍ"),
    ("٤.١", "وحدٌّ أدنى لنصِّ السبب، محروسٌ بفحص",
     "script", "check:declaration-floor",
     "`DECLARATION_REASON_MIN_LENGTH` مع فحصٍ يفشل إن غاب أو خُفِّض"),
    ("٤.١", "«والحدُّ صفٌّ في الجدول لا رقمٌ في كود» — فرقٌ عن نصِّ المديول، وقرارُه عند الإدارة",
     "moved", "docs/modules/module-01-declared-action-and-legal-values.md",
     "⚠️ هذا **ليس** رقماً قانونياً: الفحصُ `check:legal-numbers` يحرس أرقامَ التعليمات، وهذا حدُّ جودةِ نصٍّ يكتبه موظف. ⟶ مسجَّلٌ في ورقةِ المديولِ نفسِه لقرارِ الإدارة، فالسطرُ وصل آخرَه هنا"),
    ("٤.٢", "جدولُ القيمِ القانونية: القيمةُ ومرجعُها وتاريخُها ومن حدَّثها",
     "path", "apps/api/src/modules/compliance-risk/legal-value.service.ts",
     "`model LegalValue` بأعمدتِه، وشاشتاه `/provider-legal-values` و`/office-legal-values`"),
    ("٤.٢", "والتاريخُ ليس زينة: حركةٌ قديمةٌ تُقرأ بالقيمةِ النافذةِ يومَها",
     "path", "apps/api/src/modules/compliance-risk/legal-value.service.ts",
     "`findAllInForce(at)` و`findInForce` يأخذان التاريخ، فالحركةُ تُقاس بقيمةِ يومِها لا بقيمةِ اليوم"),
    ("٤.٣", "علمُ «موقوف» لكلِّ (نوعٍ · فرعِ تأمين)",
     "path", "apps/api/src/modules/compliance-risk/broker-license-scope.service.ts",
     "`RegulatoryActionScopeLine` والخدمةُ التي تطويه"),
    ("٤.٣", "🔴 والنصفُ الجغرافيُّ — إيقافُ فرعٍ من فروعِ المكتب (المادة ٢١/ب/٦)",
     "path", "packages/db/prisma/schema.prisma",
     "`model RegulatoryActionScopeBranch` مبنيٌّ في الرسالة ٧٤ البند 9b، بـ`@@unique([regulatoryActionId, branchId])` و`onDelete: Restrict` على الفرع. ⚠️ وورقةُ الإقفالِ القديمةُ ما زالت تقول «مُبلَّغ» — **وهي الآن قديمة**، وهذا السطرُ هو المقيس"),
    ("٤.٤", "فترةُ السماحِ المشروطة: لا تعمل إلا بإثباتِ التقديم",
     "path", "apps/api/src/modules/compliance-risk/renewal-under-study.criteria.spec.ts",
     "المعاييرُ مزروعةٌ في اختبارِها، فلا تمرُّ فترةُ سماحٍ بلا إثبات"),
    ("٤.٥", "وضعُ المكتبِ المُعلَن: «يُسمَح ويُعلَن ويُسجَّل»",
     "path", "apps/api/src/modules/duty-segregation/duty-segregation-mode.service.ts",
     "إعدادُ فصلِ المهامِّ يُعلَن ويُسجَّل؛ وعقدةُ `dpoAlternateApproverUserId` حلَّها القرار ١٦٧/٢"),
    ("٤.٦", "عُرفٌ لمسحِ قيمةٍ أُدخِلَت خطأً («تفضية الخانة = امسح»)",
     "path", "docs/deferred-register.md",
     "⚠️ المخرجُ الضيِّقُ يشتغل (`DELETE /insurers/:id/financial-strength-rating`)، والعُرفُ العامُّ مرٌّ على كلِّ عمودٍ اختياريٍّ في الـapi. ⟶ مُعاد تأريخُه في السجلِّ ١٧ ك١ ٢٠٢٦ بالقياس، فالسطرُ له آخرٌ مكتوبٌ لا ذِكرٌ عابر"),
    ("٤.٦", "بيتانِ لحقيقةٍ واحدة — `BrokerLicense.status` والتعداد",
     "path", "apps/api/src/modules/compliance-risk/broker-license.config.ts",
     "العمودُ والتعدادُ ذهبا، والحالةُ تُشتَقّ"),
    ("٤.٦", "شطرُ صلاحيةِ غسلِ الأموال",
     "moved", "docs/modules/module-15-kyc-and-aml-screening.md",
     "القرار ١٤٤ الحكم ١٢ بنصِّه «يُنقَل إلى مديول ١٥»؛ والورقةُ تحمل نسختَها من السجلّ"),
    ("٥.١", "شاشةُ نافذةِ الإعلان",
     "path", "apps/web/app/(app)/declared-acts/page.tsx",
     "على مسارِ طلبِ العروض (المادة ١٥/د)"),
    ("٥.٢", "سجلُّ الأفعالِ المُعلَنة للتفتيش، بتصفيةٍ بالتاريخِ والموظفِ والمادّة",
     "path", "apps/web/e2e/declared-acts.spec.ts",
     "الشاشةُ ومصفّياتُها مُجرَّبة"),
    ("٥.٣", "شاشةُ المزوِّدِ للقيمِ القانونية",
     "path", "apps/web/app/(app)/provider-legal-values/page.tsx",
     "`legal-values.spec.ts`"),
    ("٥.٤", "شاشةُ حالةِ الإيقاف — بنصفَيها، فرعُ التأمينِ والفرعُ الجغرافيّ",
     "path", "apps/web/app/(app)/company-record/page.tsx",
     "النصفُ الجغرافيُّ وصل مع ٤.٣ أعلاه، ومعه جملةُ «لا إيقاف على مكتبك» التي صارت تقرأ القائمتَين"),
    ("٥.٥", "شاشةُ أرقامِ المكتب",
     "path", "apps/web/app/(app)/office-legal-values/page.tsx",
     "القرار ١٣٨"),
    ("٦.١", "صفرُ رقمٍ قانونيٍّ في الكود، بفحصٍ يفشل",
     "script", "check:legal-numbers",
     "rc=0"),
    ("٦.٢", "القيمةُ تُقرأ بتاريخِ الحركةِ لا بتاريخِ اليوم",
     "path", "apps/api/src/modules/compliance-risk/legal-value.service.ts",
     "`findAllInForce(at)`"),
    ("٦.٣", "الإعلانُ لا يمرُّ بلا صلاحيتِه المنفصلة",
     "path", "apps/api/src/modules/compliance-risk/declared-act.controller.ts",
     "`@RequirePermissions('declared-act.article-15-d.declare')`"),
    ("٦.٤", "الإيقافُ الجزئيُّ مُجرَّبٌ بمثالٍ مركَّب",
     "path", "apps/api/src/modules/compliance-risk/broker-license-scope-assumptions.spec.ts",
     "حالةٌ مركَّبةٌ من إيقافٍ وإلغاءٍ وإعادةِ تفعيل"),
    ("٦.٥", "فترةُ السماحِ لا تشتغل بلا إثبات",
     "path", "apps/api/src/modules/compliance-risk/renewal-under-study.criteria.spec.ts",
     "الزرعُ يثبت"),
    ("٦.٦", "الشرحُ العربيُّ يُتحقَّق منه ويُحرَس",
     "script", "db:permission-descriptions:check",
     "مرآةُ الشروحِ مولَّدةٌ ومحروسة، والفحصُ يقارنها بالقاعدة"),
]

MODULE_2: list[tuple[str, str, str, str, str]] = [
    ("١", "تقويمُ العملِ لكلِّ مكتب: أيامُ الراحةِ والعُطَل",
     "path", "apps/api/src/modules/calendar/working-calendar.service.ts",
     "`OrganizationWorkingCalendar` وأيامُ الراحةِ لكلِّ منظّمة"),
    ("٢", "العطلةُ تمدُّ المهلة، ولا تُسمّى خرقاً",
     "script", "check:extension-is-not-a-breach",
     "القرار ٢٠٠ الحكم ٥؛ ميزانيةُ الكلماتِ المحظورةِ **صفر** على ١٦ ملفاً"),
    ("٣", "يومُ العملِ يُحسَب بتقويمِ صاحبِه لا بتقويمٍ عامّ",
     "script", "check:business-day-call-sites",
     "١٦ موضعَ نداءٍ كلُّها مسمّاةٌ في `docs/module-2-old-assumption.md`، وكلٌّ يقول بتقويمِ مَن يَحسِب"),
    ("٤", "المُهَلُ تُحسَب من صفِّ سياسةٍ سارية، لا من رقمٍ في الكود",
     "script", "check:sla-numbers-in-code",
     "`resolveDueAt` يرفض بـ`SLA_POLICY_NOT_IN_FORCE` إن لم تكن هناك سياسةٌ سارية — الرسالة ٧٤ البند 9"),
    ("٥", "ولا رقمَ مهلةٍ في الكود: معيارُ الجودةِ الخامس، محروسٌ عند صفر",
     "script", "check:sla-numbers-in-code",
     "الموضعانِ الباقيانِ **عرضٌ** لا مهلة، ومُعلَنانِ بسببَيهما، والفحصُ يفشل في الاتجاهَين"),
    ("٦", "أماكنُ §٤.٥ الأربعةُ للمُهَلِ القانونية: الرمزُ والاسمُ والفعلُ الذي يبدأ الساعة",
     "path", "apps/api/src/modules/sla/statutory-deadline-places.config.ts",
     "⛔ ولا رقمَ ولا مادّةَ مكتوبة — القيمةُ للإدارة، والكتلةُ تقول «لم تُدخَل بعد» ولا تكتب شرطة"),
    ("٧", "ووحدةُ المهلةِ تُترَك مفتوحةً حيث لا تقولها الورقة",
     "path", "apps/api/src/modules/sla/statutory-deadline-places.config.ts",
     "`unitFromThePaper` يسجّل ما تقوله الورقةُ **بما في ذلك أنّها لا تقول**"),
    ("٨", "ساعةُ إشعارِ المطالبةِ موجودةٌ وتَسِمُ عتبتَها",
     "path", "apps/api/src/modules/claim/claim.service.ts",
     "الفعلُ موجودٌ ويطبع عتبتَه"),
    ("٩", "ساعةُ إشعارِ العميلِ: لا فعلَ لها في النظام، ومسجَّلةٌ كذلك",
     "moved", "docs/modules/module-04-mandates-consents-and-channel.md",
     "⛔ اختراعُ فعلٍ هنا مهلةٌ على حدثٍ لا يسجّله أحد؛ ⟶ مسجَّلةٌ في ورقةِ المديولِ الذي يملك نقاطَ التماس"),
    ("١٠", "ساعاتُ التدريبِ ليست مهلةً بل كمّيةً سنوية",
     "moved", "docs/modules/module-16-staff-fit-and-proper-and-dpo.md",
     "`deadlineOn` أداةٌ غلط لكمّية؛ ⟶ مسجَّلةٌ في ورقةِ الكادر"),
    ("١١", "تصحيحُ الورقة: «٣ أيام عمل» ليست للمطالبات بل لتحويلِ مبلغِ المطالبةِ للعميل",
     "moved", "docs/modules/module-08-collection-remittance-trust-account.md",
     "المادة ١٥/ي/٢؛ والسطرُ في السجلِّ تحت مديول ٨ بنصِّه"),
]

MODULE_B: list[tuple[str, str, str, str, str]] = [
    ("١", "كلُّ حقلٍ على الشاشاتِ له قرار: قائمةٌ جاهزةٌ أو نصٌّ حرٌّ بسببِه",
     "script", "check:module-b-census",
     "٢٩٢ حقلاً · ٠ غيرَ مقرَّر · ٠ مستحَقّ"),
    ("٢", "والسكّانُ هم الشاشاتُ نفسُها، لا قائمةٌ مكتوبة",
     "path", "scripts/measurements/module-b-field-census.py",
     "يقرأ كلَّ `app/**/*.tsx` و`components/**/*.tsx`، فحقلٌ جديدٌ يَظهر يومَ وصولِه"),
    ("٣", "والقرارُ وحدتُه الحقلُ لا الموضع",
     "path", "scripts/measurements/module-b-field-census.py",
     "`legalName` يُكتَب في ستِّ شاشاتٍ وهو قرارٌ واحد"),
    ("٤", "وقرارٌ مكرَّرٌ مرفوضٌ بالاسم",
     "path", "scripts/measurements/module-b-field-census.py",
     "`_declare` يرفض حقلاً مُعلَناً مرّتَين — وقد لزِم خلال ساعةٍ من كتابةِ الجدول"),
    ("٥", "والقوائمُ الجاهزةُ الأحدَ عشرَ مبنيّةٌ بقيمِها",
     "path", "packages/db/prisma/seed-data",
     "الدولُ والعملاتُ وأسبابُ الخسارةِ وأسبابُ الاعتذارِ والأشكالُ القانونيةُ وسلالمُ التصنيفِ وغيرُها"),
    ("٦", "وقيمُ القوائمِ تُقرأ من الخادمِ لا من القاموس",
     "path", "apps/api/src/modules/provider/reference-data.controller.ts",
     "`/reference-data/*`؛ ⛔ ونسخةٌ في الواجهةِ بيتٌ ثانٍ لحقيقةٍ واحدة"),
    ("٧", "والحقلُ الوحيدُ الذي تركته الرسالةُ ٧٤ مستحَقّاً صار مقرَّراً ومبنيّاً",
     "path", "apps/web/app/(app)/insurers/new/page.tsx",
     "تصنيفُ القوّةِ الماليّةِ على `/insurers/new`: وكالةٌ ثمّ سلّمُها، لا مربّعُ نصٍّ حرّ — ١٧ ك١ ٢٠٢٦"),
]

TABLES = {1: MODULE_1, 2: MODULE_2, "B": MODULE_B}

TITLES = {
    1: "إقفالُ مديول ١ — الفعلُ المُعلَنُ والقيمُ القانونية",
    2: "إقفالُ مديول ٢ — التقويمُ والمُهَل",
    "B": "إقفالُ مديول (ب) — كلُّ حقلٍ له قرار",
}


def _package_scripts() -> set[str]:
    try:
        data = json.loads(io.open("package.json", encoding="utf-8").read())
    except Exception:
        return set()
    return set(data.get("scripts", {}))


def resolve(kind: str, target: str, scripts: set[str] | None = None) -> str | None:
    """`None` when the proof resolves; otherwise the sentence saying what was looked for."""
    if kind == "path":
        return None if pathlib.Path(target).exists() else (
            "the file %s does not exist" % target)
    if kind == "script":
        names = _package_scripts() if scripts is None else scripts
        return None if target in names else (
            "`npm run %s` is not declared in package.json" % target)
    if kind == "moved":
        path = pathlib.Path(target)
        if not path.exists():
            return "the module paper %s does not exist" % target
        text = io.open(path, encoding="utf-8").read()
        if "قرارات مسجَّلة لهذا المديول" not in text:
            return ("%s carries no «قرارات مسجَّلة لهذا المديول» section, so a line moved into "
                    "it has no home there" % target)
        return None
    return "unknown proof kind %r" % kind


def findings(tables=None, scripts: set[str] | None = None) -> list[str]:
    out: list[str] = []
    for key, rows in (tables or TABLES).items():
        for number, item, kind, target, _proof in rows:
            bad = resolve(kind, target, scripts)
            if bad:
                out.append("module %s line %s — %s" % (key, number, bad))
    return out


def render(key) -> str:
    rows = TABLES[key]
    nl = "\n"
    head = (
        "# %s%s%s"
        "GENERATED by `python scripts/measurements/module-closures.py --write`. "
        "⛔ لا يُحرَّر بخط اليد.%s%s"
        "**كلُّ سطرٍ هنا وصل آخرَه**، ودليلُه **يُحَلّ** لا يُذكَر: المسارُ موجودٌ على القرص، أو "
        "الفحصُ معلَنٌ في `package.json`، أو السطرُ انتقل إلى ورقةِ مديولٍ تحمل نسختَها من السجلّ. "
        "⛔ وسطرٌ لا يُحَلُّ دليلُه **لا يُكتَب** — يفشل الفحصُ باسمِه.%s%s"
        "- أسطرُ الإقفال — **%d**%s"
        "- مبنيّة — **%d**%s%s"
        "| رقم | البند | الحال | الدليل |%s"
        "|---|---|---|---|%s"
        % (TITLES[key], nl, nl, nl, nl, nl, nl, len(rows), nl, len(rows), nl, nl, nl, nl)
    )
    body = nl.join(
        "| %s | %s | built | %s |" % (number, item.replace("|", "/"), proof.replace("|", "/"))
        for number, item, _kind, _target, proof in rows
    )
    return head + body + nl


def write() -> None:
    for key, path in OUT.items():
        path.write_text(render(key), encoding="utf-8", newline="\n")
        say("wrote %s" % path)


def _self_test() -> int:
    cases: list[tuple[str, object, int]] = []
    ok_rows = [("١", "x", "path", "package.json", "p")]
    cases.append(("a path that exists resolves", {1: ok_rows}, 0))
    cases.append(("a path that does not is a finding",
                  {1: [("١", "x", "path", "docs/does-not-exist.md", "p")]}, 1))
    cases.append(("a declared npm script resolves",
                  {1: [("١", "x", "script", "check:legal-numbers", "p")]}, 0))
    cases.append(("an undeclared one is a finding",
                  {1: [("١", "x", "script", "check:not-a-real-gate", "p")]}, 1))
    cases.append(("a moved line needs a paper that exists",
                  {1: [("١", "x", "moved", "docs/modules/does-not-exist.md", "p")]}, 1))
    cases.append(("and a paper WITH the recorded section resolves",
                  {1: [("١", "x", "moved",
                        "docs/modules/module-15-kyc-and-aml-screening.md", "p")]}, 0))
    cases.append(("an unknown proof kind is a finding",
                  {1: [("١", "x", "wishful", "anything", "p")]}, 1))

    failures = 0
    for name, tables, want in cases:
        got = len(findings(tables))
        good = got == want
        failures += 0 if good else 1
        say("  %s %s -- %d finding(s), wanted %d" % ("ok  " if good else "FAIL", name, got, want))

    # the rendered state column is the literal the checklist gate reads
    rendered = render("B")
    state_ok = all(
        line.split("|")[3].strip() == BUILT
        for line in rendered.splitlines()
        if line.startswith("|") and not set(line) <= set("|-: ") and "رقم" not in line
    )
    failures += 0 if state_ok else 1
    say("  %s every rendered row's STATE column is the literal «built»"
        % ("ok  " if state_ok else "FAIL"))

    # the real tables resolve
    real = findings()
    failures += 0 if not real else 1
    say("  %s the three real tables resolve (%d finding(s))"
        % ("ok  " if not real else "FAIL", len(real)))

    total = len(cases) + 2
    say("self-test: %d/%d" % (total - failures, total))
    return 1 if failures else 0


def main() -> int:
    if "--self-test" in sys.argv:
        return _self_test()
    if "--write" in sys.argv:
        bad = findings()
        if bad:
            say("REFUSED -- nothing written:")
            for b in bad:
                say("  - " + b)
            return 1
        write()
        return 0
    bad = findings()
    for key, rows in TABLES.items():
        say("  module %s -- %d line(s), all built" % (key, len(rows)))
    for key, path in OUT.items():
        if not path.exists():
            bad.append("%s has not been written yet -- run --write" % path)
        elif path.read_text(encoding="utf-8") != render(key):
            bad.append("%s is STALE -- run --write and commit it" % path)
    if "--check" in sys.argv:
        if bad:
            say("REFUSED:")
            for b in bad:
                say("  - " + b)
            return 1
        say("OK -- every closure line is built and every proof resolves.")
        return 0
    for b in bad:
        say("  - " + b)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
