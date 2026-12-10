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
        'Not yet measured.',
        OPEN,
        '',
    ),
    (
        7,
        'تعذّر تحميل بعض القوائم، وما ظهر منها صالحٌ للاستخدام. القوائم التي لم تُحمَّل: الحجوزات '
        'القانونية · دفعات الإتلاف — بتطلع هاي الرسالة شو قصدك فيها؟',
        'Not yet measured. /retention-disposal reports a partial load in a sentence that does not '
        'say what to do about it.',
        OPEN,
        '',
    ),
    (
        8,
        'نتائج التدقيق الداخلي فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2 و مش مفهوم '
        'بالزبط شو يسجل الموظف',
        'Not yet measured.',
        OPEN,
        '',
    ),
    (
        9,
        'سجل التدقيق … ولسا في حقول بتطلب معرفات للكيانات',
        'Not yet measured. /audit-trail asks a reader to type an entity id.',
        OPEN,
        '',
    ),
    (
        10,
        'معدلات العمولة كل الجدول بالانجليزي و مش مفهموم هو هذا للعرض ولا بيقدر الشخص يعدل عليه؟',
        'Not yet measured.',
        OPEN,
        '',
    ),
    (
        11,
        'شاشة فروع التامين الي بهذا الحساب بتطلع انجليزي في خانة الفئة. و عمود الإجرارءات كيف يعني',
        'Not yet measured.',
        OPEN,
        '',
    ),
    (
        12,
        'سياسات مستوى الخدمة … عمود العملية بطلع انجليزي مش بالعربي … و لسا بطلع في عواميد انجليزي',
        'Not yet measured. Several screens still render a stored enum raw.',
        OPEN,
        '',
    ),
    (
        13,
        'ما بدي هذا الاسم يظهر هيك مرحباً، Platform Operator بدي اياه " مرحبا، كيفك يا هندسة"',
        'Not yet measured. The home greeting interpolates the account name as stored.',
        OPEN,
        '',
    ),
    (
        14,
        'الفواتير … عمود الحالة الازرار الي فيه ملزقة في بعض و ضيف داتا ع عمود تم تحويله الى '
        'المؤمن … بس زر الفرز تاعها بده يمشي ع قريد و مستوى مع الليبل الي جنبها',
        "The claims-analytics half is closed: its group-by control was a bare <label> carrying "
        'display: inline-flex and is a Field inside FilterBar now. The invoice-status buttons are '
        'not yet measured.',
        OPEN,
        '',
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
