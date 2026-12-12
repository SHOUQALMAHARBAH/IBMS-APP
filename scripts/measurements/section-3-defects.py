# -*- coding: utf-8 -*-
"""§3's FOURTEEN DEFECTS — the owner's walk, defect by defect, with its state.

## 🔴 WHY THIS FILE EXISTS

§5 was first worked from the wrong list and the owner corrected it; the difference was
seventy-three rows. §3 was heading the same way: message 70's §3 names fourteen defects, two of
them (items 2 and 4) were closed in PR #101, and the other twelve lived in a message rather than
in the repository — so «the fourteen defects» was a number nobody could check.

⟶ The fourteen are DECLARED here, each with the owner's own sentence from
`IBMS-DOC/walk/owner-walk-findings-2026-12-10.txt`, the cause as measured, and its state.

## ⛔ IT IS A WORKLIST, NOT A GATE ON THE WORK

`--check` asserts only that the list is complete, that every state is one of the three declared
words, and that a fixed row names where it was fixed. It does NOT fail on an open defect: that is
the job, and a check that refused it would refuse the branch doing it.

## ⚠️ AND THE STATE COLUMN IS WRITTEN, NOT MEASURED — WHICH IS STATED RATHER THAN HIDDEN

A screen's template can be read off its imports (`template-adoption.py` does exactly that), and
that is why §5's worklist can measure itself. A DEFECT cannot: «the correspondence does not save
under the customer's name» is a behaviour, and the only honest machine answer is the test that
proves it. ⟶ So a `fixed` row must name its test, and `--check` refuses one that does not. The
test is the evidence; this column is the index to it.

Run:  python scripts/measurements/section-3-defects.py            # the table
      python scripts/measurements/section-3-defects.py --check    # the list is well-formed
"""
import io
import os
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]

OPEN = 'open'
FIXED = 'fixed'
REPORTED = 'reported'  # measured, and the fix is not this engineer's to take
STATES = (OPEN, FIXED, REPORTED)

# (number, her words, the cause as measured, state, evidence)
#
# ⛔ «her words» is SLICED from the walk file, never paraphrased. Where her sentence runs long it
# is cut at a clause boundary and the cut is visible as «…».
DEFECTS: list[tuple[int, str, str, str, str]] = [
    (
        1,
        'لما تنتهي الجلسة و بدي ادخل بكلمة السر و الكود كمان مرة ما بتقبل الكود و ما بخليني ادخل '
        'الا اعمل تسجيل خروج و اسجل كمان مرة. فاهم كيف يعني مش شغالة.',
        'The step-up request was itself what revoked the session: validateAndTouch enforced '
        'idleTimeoutMinutes (the LOCK threshold) as a termination, and POST /auth/step-up reaches '
        'it like every other route — so the lock was structurally unlockable. And markSteppedUp '
        'writes only lastStepUpAt, so even a reachable step-up left the session expired.',
        FIXED,
        'resume-locked-session.inventory.spec.ts + session.service.spec.ts '
        '(6 cases, two plants)',
    ),
    (
        2,
        'لما اضغط ع السلسة بتطلعلي هاي المشكلة "Console Error … Removing a style property during '
        'rerender (borderColor) when a conflicting property is set (border)"',
        'STEP_NODE set the `border` SHORTHAND while STEP_NODE_BY_STATE overrides `borderColor`, '
        'so clicking a stage removed the longhand under the shorthand.',
        FIXED,
        'test/style-shorthand-conflict.test.ts (message 70 §1-§2, PR #101)',
    ),
    (
        3,
        'شاشة إدارة الحوادث السلسلة الي فيه ما بقدر اضغط عليها بس هيك شكل موجودة … و الكاردز الي '
        'فيها ما بتفتح هي بس شكل وفيها رقم لما اضغط عليها ما بصير شي',
        'MEASURED, A PRIMITIVE GAP AND NOT A PER-SCREEN ONE: `Tile` had no `onOpen` and no '
        '`href`, so every figure tile on FIVE screens was unpressable, while `KpiTile` beside it '
        'has carried `onOpen`/`openLabel` all along. Fixing the screens one at a time would have '
        'been five answers to one question.',
        FIXED,
        'e2e/incidents.spec.ts (the four tiles are buttons AND the press filters the table), '
        'with a plant; raw-controls UI_SITES declares the new control site',
    ),
    (
        4,
        'شاشة الاصول المعلوماتية … لما حاولت اسجل اصل طلعلي " حدث خطأ ما- حاول مرة أخرى"',
        'ownerUserId is @IsUUID() and the picker started empty, so an empty string reached the '
        'api — and the screen worded that field refusal with actionErrorText, which returns ONE '
        'line for a whole act.',
        FIXED,
        'e2e/information-assets.spec.ts (message 70 §3, PR #101)',
    ),
    (
        5,
        'المراسلات لما اسجل مراسلة ما بتنحفظ باسم العميل يعني بسجل مراسلة و لما اروح بدي اسندها '
        'عند الفرص ما بلاقيها اصلا في مشكلة ولا ايش؟',
        'TWO HALVES. (a) The same class as finding 4: `CreateCommunicationDto.customerId` is '
        '@IsUUID() and REQUIRED, the picker had no form name, the form was bare, and the screen '
        'worded that FIELD refusal with actionErrorText — one line for a whole act — so a reader '
        'who typed a name without choosing it got «حدث خطأ ما» and no row was written. '
        '(b) MEASURED, `CommunicationLog` had NO opportunity column at all (only customerId, '
        'rfqId, rfqInsurerId), so «اسندها عند الفرص» had nothing to address.',
        FIXED,
        'migration 20270106100000 (3 properties proven in its own DO block) + '
        'e2e/communications.spec.ts (the chosen opportunity reaches the REQUEST, and the field is '
        'withheld from the 2 of 4 roles lacking opportunity.read), with a plant',
    ),
    (
        6,
        'حسابات العملاء و شركات التأمين بدهم ارقام العمويد بتطلع أصفار فيهم',
        'MEASURED ON HER OWN DEV DATABASE, AND THE ZEROS ARE CORRECT ARITHMETIC ON ABSENT DATA '
        'rather than a computation defect. /client-accounting: 10 invoices, 7 receipts, 3 '
        'genuinely outstanding — and all three are due 2027-01-06, which is 27 days in the '
        'FUTURE, so every OVERDUE bucket is zero by construction and the money sits in the '
        '`current` bucket that AR_AGEING_BUCKET_KEYS already carries. /insurer-accounting: the '
        '`Remittance` table holds ZERO rows, so «remitted to date» and «remittances» are zero '
        'for the same reason. The raw query, the HAVING clause and the bucketing were all read '
        'and are right. The remedy is the section-4 seed («بدي بيانات لكل المراحل و اليوزكيسيز»), '
        'which the OWNER runs — ⛔ not a change to a correct computation.',
        REPORTED,
        '',
    ),
    (
        7,
        'تعذّر تحميل بعض القوائم، وما ظهر منها صالحٌ للاستخدام. القوائم التي لم تُحمَّل: الحجوزات '
        'القانونية · دفعات الإتلاف — بتطلع هاي الرسالة شو قصدك فيها؟',
        'SHE IS RIGHT BY THIS REPOSITORY OWN RULE. `commonListsMissing` — the sentence THIRTEEN '
        'screens show — named WHAT failed and never WHAT TO DO, and check:load-error-way-forward '
        'exists to refuse exactly that: «an error message that does not say what to fix is a dead '
        'end». ⚠️ AND THAT GATE COULD NOT SEE IT: its population was keys whose NAME ends in a '
        'load-error word, and this one is named for what it IS rather than for its class — so a '
        'sentence in the shape the gate bans sat outside the population written to find it. '
        '⛔ The clause is COPIED from `commonTryAgain` three lines above rather than composed '
        '(decision 180 ruling 1), and the «what you can see is usable» half STAYS — it is the one '
        'thing that stops a reader abandoning a screen that works.',
        FIXED,
        'check:load-error-way-forward, population widened 122 -> 123 keys so the class is covered '
        'next time, with a plant: the original sentence restored FAILS it by name',
    ),
    (
        8,
        'نتائج التدقيق الداخلي فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2 و مش مفهوم '
        'بالزبط شو يسجل الموظف',
        'MEASURED: `auditPeriodLabel` is free text (@IsString() @Length(1, 300)) and ALL EIGHT '
        'rows on her own dev database carry the exact string 2026-H2 — her screenshot is every '
        'row, not an outlier. A period is two DATES, which also answers the second half of her '
        'sentence: a box labelled «period» accepts anything and says nothing about what to enter.',
        FIXED,
        'migration 20270106110000 (both-or-neither and end-not-before-start CHECKs, with a '
        'non-vacuity probe) + two coded refusals + e2e/internal-audit-findings.spec.ts (the date '
        'controls, a formatted range, and an OLD row still reading its label), with a plant',
    ),
    (
        9,
        'سجل التدقيق … ولسا في حقول بتطلب معرفات للكيانات',
        'THREE FIELDS, AND THE MEASUREMENT SETTLES WHICH ONE COULD MOVE. Of the two roles that '
        'can read this screen (COMPLIANCE_OFFICER, EXTERNAL_AUDITOR), NEITHER holds policy.read, '
        'claim.read or claim.all-owners.read — so a Policy or Claim picker would be a control '
        'whose every search 403s, which is decision 170 empty-beneath-its-own-gate defect, and '
        'granting a code to make a field work is forbidden (131). picker-search.config.ts says '
        'it itself: «the audit trail three are each a different kind of gap that must not be '
        'closed». The workflow-history section already has a Customer picker and the document '
        'section a document one, both gated. What CAN be helped without a route or a code is the '
        'entity TYPE — and a `datalist` rather than a `select`, because AuditLogEntry.entityType '
        'is a bare String with no enum, an OPEN set, so a closed list would make the field '
        'NARROWER than the data it searches.',
        FIXED,
        'e2e/audit-trail.spec.ts — the eighteen worded suggestions are offered AND a type outside '
        'them is still typeable, which is what makes the datalist the honest shape',
    ),
    (
        10,
        'معدلات العمولة كل الجدول بالانجليزي و مش مفهموم هو هذا للعرض ولا بيقدر الشخص يعدل عليه؟',
        'TWO HALVES, AND THE SECOND WAS A STALE CLAIM IN THE SCREEN OWN COPY. (a) The line column '
        'rendered `insuranceLine`, the STORED ENGLISH catalogue string, and the web may NOT look '
        'the Arabic up (the catalogue is behind a route gated on five codes a commission reader '
        'need not hold). The debt was ONE `include` wide: `insuranceLineId` is a real foreign key '
        'the repository simply did not select, and bilingual-names.py had predicted the day. '
        'Measured: all 42 agreements are mapped and InsuranceLine.nameAr is NOT NULL. '
        '(b) «is it display-only or can I edit it?» had an answer on screen and it was WRONG: the '
        'intro said «ويعدّل الجدولَ الالتزامُ والمديرون» and decision 167/7 removed '
        'commission-rate.manage from COMPLIANCE_OFFICER on 30 November. Measured: that code is '
        'BRANCH_DEPARTMENT_MANAGER alone; Compliance holds commission-rate.read.',
        FIXED,
        'e2e/commission.spec.ts — the Arabic cell asserted IN ARABIC (the only run in which it is '
        'testable) with the English token absent, plus the corrected intro read as a compliance '
        'officer; with a plant. bilingual-names.py stale declaration removed, which that gate '
        'demanded by name.',
    ),
    (
        11,
        'شاشة فروع التامين الي بهذا الحساب بتطلع انجليزي في خانة الفئة. و عمود الإجرارءات كيف يعني',
        '`l.category` rendered the STORED ENUM (GENERAL / LIFE) at an Arabic reader, FOUR LINES '
        'from the <select> above it that translates the identical two values — the same shape as '
        '/vendors. ⛔ No new Arabic: ENUM_LABEL.InsuranceLineCategory already carried both. ⚠️ A '
        'DIRECT lookup rather than lookupOptional, which is stronger and is a property of the '
        'type: `category` is the narrow union and the map is TOTAL over it, so a third category '
        'is a compile error rather than a blank cell.',
        FIXED,
        'tsc (the total Record over the narrow union is the check) + '
        'e2e/insurance-lines.spec.ts asserts the worded cell',
    ),
    (
        12,
        'سياسات مستوى الخدمة … عمود العملية بطلع انجليزي مش بالعربي … و لسا بطلع في عواميد انجليزي',
        'MEASURED ON HER OWN DATABASE, AND IT WAS THE WHOLE COLUMN RATHER THAN ONE CELL: twenty '
        'SlaPolicy rows, every processType a snake_case identifier AND every policyName an '
        'English sentence beside it, with workflowState NULL on all twenty so the third line '
        'never rendered anything. The twenty Arabic names are WRITTEN under decision 191, not '
        'sliced: Arabic for several of these processes does exist but is scattered through '
        'PERMISSION DESCRIPTIONS, and composing a label out of fragments of those is decision '
        '125 own prohibition — a permission description is a sentence about who may act, not a '
        'name for the act. Every NOUN was checked to ship already, so a reader meets the same '
        'word here as on the screen that owns each subject.',
        FIXED,
        'lib/sla/sla-process-names.ts + 20 registered pairs (register §١٥) + '
        'e2e/sla-policies.spec.ts asserted IN ARABIC with the identifier AND the English '
        'policyName both absent, 27/27, with a plant. check:inline-styles SCREEN 962 -> 960 and '
        'check:opacity-muting 89 -> 87, because both muted lines under the name — one of them the '
        'policy CODE an inspector cites — were faded with opacity.',
    ),
    (
        13,
        'ما بدي هذا الاسم يظهر هيك مرحباً، Platform Operator بدي اياه " مرحبا، كيفك يا هندسة"',
        'The greeting interpolated `user.fullName`, and for the platform and sample accounts '
        'that is an ENGLISH ROLE LABEL rather than a person\'s name — so an Arabic reader was '
        'greeted «مرحباً، Platform Operator». ⟶ HER OWN SENTENCE, given verbatim, which carries no '
        'name slot. ⚠️ And nothing is lost, checked rather than assumed: AppNavbar renders the '
        'name AND its initials on every screen, and homeSignedInAs names the reader\'s ROLES one '
        'line below — which is the fact a home screen owes. ⛔ The name was NOT moved into that '
        'line instead: it reads «تسجيل الدخول باسم …», so it would place the exact string she '
        'objected to one line lower.',
        FIXED,
        'the dictionary pair plus the removed parameter; screen-copy.test.ts and the 39 i18n '
        'files pass (515 tests). The sentence is HERS and is NOT in the engineer register.',
    ),
    (
        14,
        'الفواتير … عمود الحالة الازرار الي فيه ملزقة في بعض و ضيف داتا ع عمود تم تحويله الى '
        'المؤمن … بس زر الفرز تاعها بده يمشي ع قريد و مستوى مع الليبل الي جنبها',
        'THREE HALVES, TWO CLOSED AND ONE MEASURED AS SEED WORK. (a) claims-analytics: its '
        'group-by control was a bare <label> carrying display: inline-flex and its own vertical '
        'margins, so it sat on no line; it is a Field inside FilterBar now (message 70 section 5). '
        '(b) MEASURED, the invoice buttons really were stuck together: InvoiceCollectionControls '
        'drew its three controls as SIBLINGS, two spacing themselves with their own marginTop and '
        'nothing between the status WORD and the first — so whichever pair an invoice status '
        'showed sat at whatever distance its own margin gave it. ONE wrapper owns the spacing now, '
        'and a `gap` rather than margins because a gap applies BETWEEN children only, which is '
        'what per-child margins could not do when at most two of three are ever on screen. '
        '(c) «add data to the remitted column» is SEED work: 7 invoices sit at RECONCILED — the '
        'exact status the remit control needs — with ZERO Remittance rows, and remittance.record '
        'IS held by FINANCE_COLLECTIONS_OFFICER, so the seeder can press it and simply stops at '
        'RECONCILED. That is a precise, actionable note for the section-4 seed the OWNER runs.',
        FIXED,
        'e2e/invoices.spec.ts — the assertion is STRUCTURAL (one element owns the spacing) rather '
        'than a computed gap, which would pin a token value and break when it is retuned; with a '
        'plant. check:inline-styles SCREEN 964 -> 962.',
    ),
]


def main(argv: list[str]) -> int:
    errors: list[str] = []

    numbers = [d[0] for d in DEFECTS]
    if numbers != list(range(1, 15)):
        errors.append(
            f'§3 names FOURTEEN defects; this list declares {numbers}'
        )

    for number, words, cause, state, evidence in DEFECTS:
        if state not in STATES:
            errors.append(f'{number}: "{state}" is not one of {STATES}')
        # ⚠️ A `fixed` row must name its evidence. The state column is written rather than
        # measured (see the module docstring), so the test is the only thing that makes a claim
        # of «fixed» checkable by anybody other than its author.
        if state == FIXED and len(evidence.strip()) < 10:
            errors.append(
                f'{number} claims {FIXED} and names no test — the state column is '
                'written, so a fixed row without evidence is an assertion, not a record'
            )
        if state != FIXED and evidence.strip():
            errors.append(
                f'{number} is {state} and names evidence — which reads as fixed'
            )
        if len(words.strip()) < 20:
            errors.append(f'{number}: her sentence is missing or too short to identify')
        if not cause.strip():
            errors.append(f'{number}: no cause recorded, not even "not yet measured"')

    counts = {s: sum(1 for d in DEFECTS if d[3] == s) for s in STATES}
    print(f'  §3 defects declared                    {len(DEFECTS)}')
    print(f'    fixed                                {counts[FIXED]}')
    print(f'    reported (not this engineer\'s fix)   {counts[REPORTED]}')
    print(f'    open                                 {counts[OPEN]}')
    print()

    if '--check' not in argv:
        print('  %-3s %-9s %s' % ('#', 'state', 'evidence / cause'))
        for number, _words, cause, state, evidence in DEFECTS:
            print(
                '  %-3s %-9s %s'
                % (number, state, evidence or cause[:70])
            )

    if '--markdown' in argv:
        rows = ['| # | state | her words | cause | evidence |', '|---|---|---|---|---|']
        for number, words, cause, state, evidence in DEFECTS:
            rows.append(
                f'| {number} | {state} | {words} | {cause} | {evidence or "—"} |'
            )
        table = '\n'.join(rows) + '\n'
        out = argv[argv.index('--markdown') + 1] if len(argv) > argv.index('--markdown') + 1 else None
        if out and not out.startswith('--'):
            # ⚠️ UTF-8 BYTES THROUGH A TEMP FILE. Every sentence here is the owner's own Arabic and
            # this host's stdout is cp1252; and `write_text` TRUNCATES BEFORE IT ENCODES, so a
            # raising write would leave the destination empty. Both are recorded faults.
            tmp = out + '.tmp'
            with io.open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
                fh.write(table)
            os.replace(tmp, out)
            print(f'  wrote {len(rows) - 2} rows to {out}')
        else:
            sys.stdout.buffer.write(table.encode('utf-8'))

    if errors:
        print('\nREFUSED:')
        for e in errors:
            print(f'  - {e}')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
