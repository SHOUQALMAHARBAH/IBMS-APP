# -*- coding: utf-8 -*-
"""§5's OWN LIST — message 70's table and the owner's walk, route by route.

## 🔴 WHY THIS IS NOT `form-first-viewport.py`, AND THE MISTAKE IT CORRECTS

§5 was first worked from `check:form-first-viewport`'s declared list — four routes. ⚠️ That is the
wrong worklist and the owner said so: *«the form-first gate's list is not §5's list. §5 is the
whole table in the message — every list, record, dashboard and settings screen named there, plus
any screen her walk names — about seventy routes, most of which that gate cannot see (long stacked
pages, dashboards without charts, lists without a pipeline, filters off the grid, paging below the
table).»*

⟶ So §5's list is DECLARED here, from the message's own table, and every row is checked to name a
  REAL route — which is what catches a name transcribed wrongly. The measured columns come from
  `template-adoption.py`, imported rather than re-derived.

## ⛔ IT IS A WORKLIST, NOT A GATE

`--check` asserts only that every declared row resolves to a route that exists and that the
decision column is one of the four templates. It does NOT fail on an unconverted screen: that is
the work, and a gate that refused it would refuse the branch that is doing it. What makes the work
finishable is that the list is complete and fixed, not that a number goes red.

Run:  python scripts/measurements/section-5-worklist.py              # the table
      python scripts/measurements/section-5-worklist.py --markdown   # for docs/
      python scripts/measurements/section-5-worklist.py --check      # every row names a route
"""
import io
import importlib.util
import os
import pathlib
import sys

HERE = pathlib.Path(__file__).parent


def _adoption():
    """`template-adoption.py`'s own measurement — imported, never copied."""
    path = HERE / 'template-adoption.py'
    spec = importlib.util.spec_from_file_location('_adoption', path)
    if spec is None or spec.loader is None:
        raise SystemExit('cannot load template-adoption.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


"""§5's TABLE, TRANSCRIBED FROM MESSAGE 70 AND NOT INVENTED.

Each entry is (route, template, note). The template is the one the message's table puts that
screen under; the note carries her walk's own words where it names the screen, because that is
what tells the next reader WHY a row is here rather than merely that it is.

⚠️ `ListPage+` means a list that also wears the stage strip — the message's first table row.
"""
WORKLIST: list[tuple[str, str, str]] = [
    # ---- ListPage + pipeline -------------------------------------------------------------
    ('/leads', 'ListPage+', 'already wears Pipeline (message 66 §3)'),
    ('/prospects', 'ListPage+', ''),
    ('/customers', 'ListPage+', 'لازم نوضح انو لي ما في عملاء ظاهرين و بس في محل للبحث'),
    ('/customers/kyc-queue', 'ListPage+', 'بدها تصميم ثاني مش جدول بيضل يكبر هيك'),
    ('/opportunities', 'ListPage+', 'شكلها مثل برامج التأمين … بدهم تصميم ثاني'),
    ('/rfqs', 'ListPage+', 'نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين'),
    ('/insurance-programs', 'ListPage+', 'الوانها في الوضع الداكن مش واضحة نهائيا'),
    ('/policies', 'ListPage+', 'بتحسها بيسك فش فيها تصميم واضح'),
    ('/claims', 'ListPage+', 'already wears Pipeline (message 66 §4)'),
    ('/renewal-cases', 'ListPage+', 'حطلي فيها بيانات … بدي بيانات لكل المراحل و اليوزكيسيز'),
    ('/complaints', 'ListPage+', 'موجودة ع طرف واحد من الشاشة و الباقي فاضية و تحتها جدول'),
    ('/service-requests', 'ListPage+', 'بدها شوية الشغل بس ماشي حالها'),
    ('/incidents', 'ListPage+', 'السلسلة الي فيه ما بقدر اضغط عليها بس هيك شكل موجودة'),
    ('/screening-matches', 'ListPage+', 'الجدول تاعها بخزي و عمود حالة الملف فيه الف زر'),
    ('/dsr', 'ListPage+', 'بحس الشكل بيخزي و بده اشي ثاني'),
    ('/consent', 'ListPage+', 'بدي فيها بيانات'),
    ('/communications', 'ListPage+', 'لما اسجل مراسلة ما بتنحفظ باسم العميل'),
    ('/documents', 'ListPage+', 'عجيبة من عجايب الدنيا السبع فاضية فيها بس بحث'),
    # ---- ListPage -----------------------------------------------------------------------
    ('/employees', 'ListPage', 'بتحس مش عملي اني انزل كثير عشان اشوف الجدول'),
    ('/vendors', 'ListPage', 'DONE — message 70 §5'),
    # ⟶ TEMPLATE CORRECTED 2026-12-11, ListPage -> SettingsPage. Its own note said it «merges into
    # the settings screen with roles», and that is what happened — so the template it ends on is
    # the one it merged INTO, not the one my transcription filed it under before the merge existed.
    ('/settings/users', 'SettingsPage', 'merges into the settings screen with roles (her own request)'),
    ('/information-assets', 'ListPage', 'DONE — message 70 §3'),
    # 🔴 TEMPLATE CORRECTED 2026-12-11, ListPage -> SettingsPage, BY MEASUREMENT. My transcription
    # filed this route with the lists. The list template is a page header plus the staged-list
    # primitive, and a row of that primitive REQUIRES a name, a stage and a days-in-stage figure —
    # an audit entry has none of the three, and putting a stage and a day-count on an immutable
    # event that already happened would be the restructure asserting facts the data does not carry.
    # ⟶ The screen is three LOOKUPS, which is `SettingsPage`'s shape exactly, and that template's
    # own docblock anticipates the case: «`count` is `null` where the tab holds a FORM rather than a
    # collection». ⛔ Her note is untouched; what changed is which of the four this is.
    ('/audit-trail', 'SettingsPage', 'شكله بخزي و مش مرتب و ابدا أبدا مش مقبول. ولسا بده معرفات'),
    ('/declared-acts', 'ListPage', 'بده بيانات عشان اشوف شكله و الازرار بدهم يكونوا ع قريد وحدة'),
    ('/internal-audit-findings', 'ListPage', 'فترة التدقيق ما بتطلع تاريخ بكون هيك شكلها 2026-H2'),
    ('/sla-policies', 'ListPage', 'فيها سبعة مليون معلومة و معجقة بيانات عمود العملية بطلع انجليزي'),
    ('/operational-pi-risk', 'ListPage', 'طويلة بشكل مش حلو … و بدها بيانات مش تضل فاضية'),
    ('/payment-channels', 'ListPage', 'شاشتهم مش مفهومة بدها تصميم أوضح من هيك'),
    ('/bank-reconciliation', 'ListPage', 'بدي فيها بيانات … و البحث فيها ماخذ كل السطر ع الفاضي'),
    ('/invoices', 'ListPage', 'عمود الحالة الازرار الي فيه ملزقة في بعض'),
    ('/client-accounting', 'ListPage', 'بدهم ارقام العمويد بتطلع أصفار فيهم'),
    ('/commission', 'ListPage', 'كل الجدول بالانجليزي و مش مفهموم'),
    ('/knowledge-base', 'ListPage', 'DONE — message 70 §5'),
    ('/data-sharing-approvals', 'ListPage', 'بدها بيانات تتعبى عشان اشوف شكلها و تصميمها بيخزي من الاخر'),
    ('/privacy-notices', 'ListPage', 'بدي فيها بيانات لاشوف الشكل تاعها'),
    ('/settings/insurance-lines', 'ListPage', 'بتطلع انجليزي في خانة الفئة. و عمود الإجراءات كيف يعني'),
    # ⚠️ THE TEMPLATE COLUMN IS CORRECTED, AND THE NOTE IS NOT. Measured 2026-12-11 (message 70
    # §5): `/company-record` shows ONE record in four sections and has NO CARDS at all — the
    # cards-per-company screens are `/insurers` and `/insurer-directory`. So her sentence here
    # describes a sibling route, and the template column (which is this transcription, not her
    # words) read `ListPage` for a screen that is one record. ⛔ Her note is left exactly as she
    # wrote it, and ⛔ no cards were invented on this screen to make it match a sentence about
    # another one — §5's own recorded lesson is that it was once worked from the wrong list.
    ('/company-record', 'RecordPage', 'كل كارت لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة أكبر'),
    ('/transaction-monitoring', 'ListPage', 'تشغيل مسح الكشف الآن خلي موقعها لفوق'),
    ('/watchlist-sync', 'ListPage', 'بدها تصميم جديد يكون سهل و حلو للمستخدم مش شكل ممل'),
    ('/access-recertification', 'ListPage', 'تصميمها بيخزي و مش مفهوم من وين تبلش'),
    ('/dpo-workspace', 'ListPage', 'الاضافة فوق الجدول ولازم انزل لتحت عشان اكتشف شو بالشاشة'),
    # ---- RecordPage ---------------------------------------------------------------------
    ('/customers/[id]', 'RecordPage', 'consents and DSRs become tabs here (her own proposal ask)'),
    ('/prospects/[id]', 'RecordPage', ''),
    ('/opportunities/[id]', 'RecordPage', 'بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت'),
    ('/needs-assessments/[id]', 'RecordPage', ''),
    ('/rfqs/[id]', 'RecordPage', ''),
    ('/policies/[id]', 'RecordPage', ''),
    ('/claims/[id]', 'RecordPage', ''),
    ('/employees/[id]', 'RecordPage', 'the training form sits above its own table'),
    ('/vendors/[id]', 'RecordPage', 'بيطلعلك التسجيل ناقص و تحت في أقسام'),
    ('/risk-profiles/[id]', 'RecordPage', ''),
    # ---- DashboardPage -----------------------------------------------------------------
    ('/dashboards/sales', 'DashboardPage', 'كارثة بس معلومات مبعثرة فيها وما فيها تصميم موحد'),
    ('/dashboards/policy', 'DashboardPage', 'DONE — بدها تمشي ع قريد واحد و مستوى واحد'),
    ('/dashboards/claims', 'DashboardPage', 'بدها تمشي ع قريد واحد و الشاشة اطول مني'),
    ('/dashboards/financial', 'DashboardPage', 'لازم انزل لتحتتتتت عشان اكتشف ايش بهاي الشاشة'),
    ('/dashboards/compliance', 'DashboardPage', 'DONE — كلها بدها تغيير … ما فيها ذرة ui/ux'),
    ('/dashboards/executive', 'DashboardPage', 'مقبولة نوعا ما بس برضو بدها كمان تعديل بسيط'),
    ('/kpi-dashboard', 'DashboardPage', 'DONE — شكلها عرة و بيخزي … اغلبها فاضي'),
    ('/sla-dashboard', 'DashboardPage', 'DONE — بس الشاشة بتكبر بننزل لتحت لتحتتتتت'),
    ('/screening-health', 'DashboardPage', 'اوف شو طويلة الصفحة و كلها أقسام و جداول'),
    ('/portfolio-analysis', 'DashboardPage', 'DONE — و بتطلع في عمود المفتاح انجليزي'),
    ('/claims-analytics', 'DashboardPage', 'DONE — ممتازة … بس زر الفرز تاعها بده يمشي ع قريد'),
    ('/sales-performance', 'DashboardPage', 'DONE — one performance dashboard with tabs — sales half'),
    ('/employee-performance', 'DashboardPage', 'DONE — one performance dashboard with tabs — employees half'),
    ('/insurer-performance', 'DashboardPage', 'DONE — one performance dashboard with tabs — insurers half'),
    # ---- SettingsPage ------------------------------------------------------------------
    ('/settings/roles', 'SettingsPage', 'merge users + roles + duty segregation on ONE page'),
    ('/settings/duty-segregation', 'SettingsPage', 'تصميمها بيخزي نفس الادوار و الصلاحيات'),
    ('/settings/security', 'SettingsPage', 'الاقسام تحت بعض … لكل النظام هاي الصفحة'),
    ('/settings/org-units', 'SettingsPage', ''),
    ('/office-legal-values', 'SettingsPage', ''),
    ('/provider-legal-values', 'SettingsPage', 'عمود الرقم و المادة مش واضحين أبدا'),
    ('/settings/email', 'SettingsPage', 'الشاشة مش مرتبة و مش معروف كيف المستخدم رح يربط البريد'),
    ('/retention-disposal', 'SettingsPage', 'تعذّر تحميل بعض القوائم … بدي اضل انززززززززل لتحت'),
    ('/bcp-dr-plans', 'SettingsPage', 'بدنا نعملها سلسلة … و يكون كل جزء بالسلسلة ينضغط'),
    ('/regulatory-compliance', 'SettingsPage', 'كثير طويلة و فيها اقسام كثيرة و لازم انزل كثيرررررر'),
    ('/internal-controls', 'SettingsPage', 'مش مفهومة هاي الصفحة بدها تصميم جديد كامل'),
]

VALID = {'ListPage', 'ListPage+', 'RecordPage', 'DashboardPage', 'SettingsPage'}


def main(argv: list[str]) -> int:
    adoption = _adoption()
    live = adoption.routes()
    measured = {r: adoption.row_for(s) for r, s in live.items()}

    errors: list[str] = []
    for route, template, _note in WORKLIST:
        if route not in live:
            errors.append(f'{route} is in §5\'s list and is not a route under app/(app)')
        if template not in VALID:
            errors.append(f'{route}: "{template}" is not one of the four templates')
    seen = [r for r, _t, _n in WORKLIST]
    for route in sorted(set(seen)):
        if seen.count(route) > 1:
            errors.append(f'{route} appears {seen.count(route)} times in §5\'s list')

    done = [
        r for r, t, _n in WORKLIST
        if measured.get(r, {}).get('template', '-') == t.rstrip('+')
    ]
    print(f'  rows in §5\'s declared list            {len(WORKLIST)}')
    print(f'  of them, already on their template     {len(done)}')
    print(f'  outstanding                            {len(WORKLIST) - len(done)}')
    print()

    if '--markdown' in argv:
        rows = ['| route | template | on it | lines | raw renders | her walk |',
                '|---|---|---|---|---|---|']
        for route, template, note in WORKLIST:
            m = measured.get(route, {})
            on = 'yes' if m.get('template', '-') == template.rstrip('+') else '—'
            rows.append(f'| `{route}` | {template} | {on} | {m.get("lines", "?")} '
                        f'| {m.get("rawEnum", "?")} | {note} |')
        table = '\n'.join(rows) + '\n'
        #
        # ⚠️ WRITTEN AS BYTES, NEVER PRINTED — and this is a defect this script shipped with.
        #
        # Every one of the 76 notes is the owner's own Arabic sentence about that screen, and this
        # host's stdout is cp1252: `print` raised `UnicodeEncodeError` on row three and took the
        # whole run with it, so `--markdown` could not regenerate the table it exists to
        # regenerate. ⛔ Not fixed by re-encoding stdout, which would leave the next reader of
        # this file to discover the same thing on a different console: the table is a FILE, so it
        # is written as one, with the encoding stated at the write.
        #
        # ⚠️ And the write is temp-file-then-replace, because `write_text` TRUNCATES BEFORE IT
        # ENCODES — a raising write leaves the destination empty, which is how 876 lines of
        # `deferred-register.md` were lost once.
        out = argv[argv.index('--markdown') + 1] if len(argv) > argv.index('--markdown') + 1 else None
        if out and not out.startswith('--'):
            tmp = out + '.tmp'
            with io.open(tmp, 'w', encoding='utf-8', newline='\n') as fh:
                fh.write(table)
            os.replace(tmp, out)
            print(f'  wrote {len(rows) - 2} rows to {out}')
        else:
            sys.stdout.buffer.write(table.encode('utf-8'))
    elif '--check' not in argv:
        print('  %-34s %-13s %-6s %6s %5s' % ('route', 'template', 'on it', 'lines', 'raw'))
        for route, template, _note in WORKLIST:
            m = measured.get(route, {})
            on = 'yes' if m.get('template', '-') == template.rstrip('+') else '-'
            print('  %-34s %-13s %-6s %6s %5s'
                  % (route, template, on, m.get('lines', '?'), m.get('rawEnum', '?')))

    if errors:
        print('\nREFUSED:')
        for e in errors:
            print(f'  - {e}')
        return 1
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
