# -*- coding: utf-8 -*-
"""§5's OWN LIST — GENERATED FROM THE FILESYSTEM, one row per `page.tsx`.

## 🔴 WHY THIS FILE WAS REWRITTEN, AND THE CLAIM IT WAS MAKING

It used to carry a DECLARED list of 76 routes transcribed from message 70's table, and its own
header said in so many words that it was «a worklist, not a gate»: `--check` asserted only that
each declared row named a real route, and deliberately did NOT fail on an unconverted screen.

⟶ So «76 of 76» was true and meant less than it read. **The filesystem holds 111 routes.** Thirty
  five of them wore none of the four templates and were not in the table at all, so no figure
  anywhere went red about them — the measurement was complete with respect to its own list, and
  its own list was the thing that was short. That is message 74's whole premise, arriving in the
  gate that was supposed to prevent it.

⟶ **The population is now the filesystem.** Every `page.tsx` under `app/(app)` is a row, so a new
  screen joins this list the day it is written rather than the day somebody remembers to add it,
  and a screen cannot be missing from the worklist by being forgotten.

## ⛔ AND IT IS A GATE NOW: A ROUTE IS ON A TEMPLATE OR IT IS DECLARED

`--check` refuses a route that wears none of the four templates and carries no entry in
`DECLARED_NO_TEMPLATE`. The old header's reasoning for refusing nothing — «a gate that refused it
would refuse the branch that is doing it» — was right while the work was open and is exactly what
let the work stay open: nothing could ever report it unfinished.

⚠️ **The declaration is not an escape hatch, because it is checked in BOTH directions.** A route
declared here that turns out to wear a template is refused too, so a declaration left behind after
a conversion fails rather than quietly excusing a screen nobody looks at again.

Run:  python scripts/measurements/section-5-worklist.py              # the table
      python scripts/measurements/section-5-worklist.py --markdown   # for docs/
      python scripts/measurements/section-5-worklist.py --write      # writes docs/section-5-worklist.md
      python scripts/measurements/section-5-worklist.py --check      # the gate
      python scripts/measurements/section-5-worklist.py --self-test
"""
import io
import importlib.util
import pathlib
import sys

HERE = pathlib.Path(__file__).parent
DOC = pathlib.Path('docs') / 'section-5-worklist.md'


def say(line: str) -> None:
    """Print on a console that cannot encode Arabic.

    ⚠️ THE RECORDED cp1252 FAULT. Most of the notes below are the owner's own words, so a gate
    that printed them directly would raise `UnicodeEncodeError` part-way through its findings and
    read as BROKEN rather than as a refusal — which is worse, because a crashing gate gets re-run
    and then ignored. ⛔ Fixed at the print site and never by re-encoding stdout, which hides it
    from the next console.
    """
    enc = sys.stdout.encoding or 'utf-8'
    sys.stdout.write(line.encode(enc, errors='replace').decode(enc, errors='replace') + '\n')


def _adoption():
    """`template-adoption.py`'s own measurement — imported, never copied."""
    path = HERE / 'template-adoption.py'
    spec = importlib.util.spec_from_file_location('_adoption', path)
    if spec is None or spec.loader is None:
        raise SystemExit('cannot load template-adoption.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


"""🔴 THE FOUR TEMPLATES DO NOT COVER EVERY SHAPE, AND THIS IS WHERE THAT IS SAID OUT LOUD.

Each entry is a route whose screen is none of قائمة · ملف سجل · لوحة · إعدادات, with the reason.

⛔ A ROUTE IS NOT DECLARED HERE BECAUSE CONVERTING IT IS AWKWARD. Each entry names a screen whose
SHAPE is a fifth thing, and there are only three such shapes:

  1. **A form the reader is sent to in order to create one record.** Decision 195 ruling 2 governs
     these rather than any of the four boards — the data comes first and the create form opens in
     a side panel, so the LIST is the screen that wears a board and the form is what it opens.
  2. **A card grid the owner approved by name.** `/insurer-directory` is one: message 74 row 5 is
     her «كل كارت لشركة صح بس لما اضغط ع وحدة منهم تظهرلي شاشة أكبر», and the list template renders
     a TABLE — so converting those cards would undo a row of this very checklist.
  3. **The home screen.** Decision 199 ruling 2 gives `/` its own shape, section by section, and it
     is the one screen the four boards were never about: it reports no population, holds no record
     and sets nothing.

⚠️ AND A CREATE-FORM ENTRY IS A ROUTE WITH A QUESTION OVER IT, not a settled exemption: a create
route still reached from a list that also has a panel is a second way to do one thing.
`check:unreachable-routes` is what measures which are still reached, and this list says so per row
rather than implying the question is closed.
"""
DECLARED_NO_TEMPLATE: dict[str, str] = {
    # ---- 1. a create form the list sends the reader to --------------------------------------
    '/customers/new': 'a create form — 46 lines mounting the shared customer form; /customers opens the panel',
    '/prospects/new': 'a create form; /prospects opens the panel',
    '/insurers/new': 'a create form; /insurers opens the panel',
    '/insurance-programs/new': 'a create form; /insurance-programs opens the panel',
    '/needs-assessments/new': 'a create form; the list links to it (a multi-step interview, not a panel)',
    '/rfqs/new': 'a create form; /rfqs opens the panel',
    '/provider-register-office': 'a registration form with its own success state and pack — the provider registering an office',
    '/provider-register-insurer': 'a registration form — the provider registering a company into the global catalogue',
    # ---- 2. a card grid the owner approved by name --------------------------------------------
    '/insurer-directory': 'a card grid with a detail panel — message 74 row 5 is her own «كل كارت لشركة صح»',
    # ---- 2-b. closing stage 1: one report and its figures ------------------------------------
    '/privacy-report': 'the running report (its day, its period, a list of indicators) beside the earlier ones in a second tab; a board of cards would hide the targets',
    '/privacy-report/[id]': 'an issued report read as it was printed: a header, a note and the same list of figures, with nothing to do but print',
    # ---- 3. the home screen -------------------------------------------------------------------
    '/': 'the home screen — decision 199 ruling 2 gives it its own shape, section by section',
}


"""HER WALK'S OWN WORDS, route by route — carried over verbatim from the declared table.

⛔ These are the owner's sentences and they are not edited, shortened or translated. A row with no
note is a route her walk does not name; that is a fact about the walk, not a gap to fill.
"""
NOTES: dict[str, str] = {
    '/leads': 'already wears Pipeline (message 66 §3)',
    '/customers': 'لازم نوضح انو لي ما في عملاء ظاهرين و بس في محل للبحث',
    '/customers/kyc-queue': 'بدها تصميم ثاني مش جدول بيضل يكبر هيك',
    '/opportunities': 'شكلها مثل برامج التأمين … بدهم تصميم ثاني',
    '/rfqs': 'نفس الشي طلبات عروض الأسعار شكلها مثل برامج التأمين',
    '/insurance-programs': 'الوانها في الوضع الداكن مش واضحة نهائيا',
    '/policies': 'بتحسها بيسك فش فيها تصميم واضح',
    '/claims': 'already wears Pipeline (message 66 §4)',
    '/renewal-cases': 'حطلي فيها بيانات … بدي بيانات لكل المراحل و اليوزكيسيز',
    '/complaints': 'موجودة ع طرف واحد من الشاشة و الباقي فاضية و تحتها جدول',
    '/service-requests': 'بدها شوية الشغل بس ماشي حالها',
    '/incidents': 'السلسلة الي فيه ما بقدر اضغط عليها بس هيك شكل موجودة',
    '/screening-matches': 'الجدول تاعها بخزي و عمود حالة الملف فيه الف زر',
    '/dsr': 'بحس الشكل بيخزي و بده اشي ثاني',
    '/consent': 'بدي فيها بيانات',
    '/communications': 'لما اسجل مراسلة ما بتنحفظ باسم العميل',
    '/documents': 'عجيبة من عجايب الدنيا السبع فاضية فيها بس بحث',
    '/employees': 'بتحس مش عملي اني انزل كثير عشان اشوف الجدول',
    '/vendors': 'DONE — message 70 §5',
    '/settings/users': 'merges into the settings screen with roles (her own request)',
    '/information-assets': 'DONE — message 70 §3',
    '/transaction-monitoring': 'تشغيل مسح الكشف الآن خلي موقعها لفوق',
    '/watchlist-sync': 'بدها تصميم جديد يكون سهل و حلو للمستخدم مش شكل ممل',
    '/access-recertification': 'تصميمها بيخزي و مش مفهوم من وين تبلش',
    '/dpo-workspace': 'الاضافة فوق الجدول ولازم انزل لتحت عشان اكتشف شو بالشاشة',
    '/customers/[id]': 'consents and DSRs become tabs here (her own proposal ask)',
    '/opportunities/[id]': 'بتفتحلك شاشة فيها كثير اقسام و بتضلك تنزل لتحت',
    '/employees/[id]': 'the training form sits above its own table',
    '/vendors/[id]': 'بيطلعلك التسجيل ناقص و تحت في أقسام',
    '/dashboards/sales': 'كارثة بس معلومات مبعثرة فيها وما فيها تصميم موحد',
    '/dashboards/policy': 'DONE — بدها تمشي ع قريد واحد و مستوى واحد',
    '/dashboards/claims': 'بدها تمشي ع قريد واحد و الشاشة اطول مني',
    '/dashboards/financial': 'لازم انزل لتحتتتتت عشان اكتشف ايش بهاي الشاشة',
    '/dashboards/compliance': 'DONE — كلها بدها تغيير … ما فيها ذرة ui/ux',
    '/dashboards/executive': 'مقبولة نوعا ما بس برضو بدها كمان تعديل بسيط',
    '/kpi-dashboard': 'DONE — شكلها عرة و بيخزي … اغلبها فاضي',
    '/sla-dashboard': 'DONE — بس الشاشة بتكبر بننزل لتحت لتحتتتتت',
    '/screening-health': 'اوف شو طويلة الصفحة و كلها أقسام و جداول',
    '/portfolio-analysis': 'DONE — و بتطلع في عمود المفتاح انجليزي',
    '/claims-analytics': 'DONE — ممتازة … بس زر الفرز تاعها بده يمشي ع قريد',
    '/sales-performance': 'DONE — one performance dashboard with tabs — sales half',
    '/employee-performance': 'DONE — one performance dashboard with tabs — employees half',
    '/insurer-performance': 'DONE — one performance dashboard with tabs — insurers half',
    '/settings/roles': 'merge users + roles + duty segregation on ONE page',
    '/settings/duty-segregation': 'تصميمها بيخزي نفس الادوار و الصلاحيات',
    '/settings/security': 'الاقسام تحت بعض … لكل النظام هاي الصفحة',
    '/provider-legal-values': 'عمود الرقم و المادة مش واضحين أبدا',
    '/settings/email': 'الشاشة مش مرتبة و مش معروف كيف المستخدم رح يربط البريد',
    '/retention-disposal': 'تعذّر تحميل بعض القوائم … بدي اضل انززززززززل لتحت',
    '/bcp-dr-plans': 'بدنا نعملها سلسلة … و يكون كل جزء بالسلسلة ينضغط',
    '/regulatory-compliance': 'كثير طويلة و فيها اقسام كثيرة و لازم انزل كثيرررررر',
    '/internal-controls': 'مش مفهومة هاي الصفحة بدها تصميم جديد كامل',
}


"""🔴 THE PAGES THIS WORKLIST'S POPULATION DOES NOT COVER — MESSAGE 75 ROW 0d.

The repository holds **116** `page.tsx`; this worklist counts **111**. The difference is not a
rounding of anything: `measure()` scans `app/(app)`, the SIGNED-IN SHELL, because the four boards
decision 195 ruling 1 approved are the shell's boards — each one draws a rail, a header and a
content column that exist only once there is a session to draw them for.

⚠️ AND «NOT A ROUTE» WOULD BE THE WRONG WORDS FOR THEM. All five ARE routes: a browser
reaches every one of them by typing it, and four are reached by a reader every day. What they are
not is routes OF THE SHELL — they render before sign-in, inside `AuthFrame` rather than inside the
rail, and putting one on `ListPage` would draw a navigation rail for somebody who has not yet
proved who they are.

⛔ So they are named here rather than counted silently. A reader who measures 116 against 111
must be able to find out which five and why from this gate's own output, which is the whole
argument for the population being the filesystem in the first place.
"""
OUTSIDE_THE_SHELL: dict[str, str] = {
    '/login': (
        'the sign-in screen, and decision 195 ruling 1 gives it its OWN approved board — «an '
        'animated sign-in» is named there beside the four and is not one of them'
    ),
    '/forgot-password': 'asks for the address to send a reset link to; there is no session yet',
    '/reset-password': 'opened from the link in that mail, by somebody who cannot sign in',
    '/change-password': (
        'the forced change after a first sign-in or an expiry — a session exists but the shell '
        'is deliberately not drawn, because the one thing the reader may do is change it'
    ),
    '/signup': (
        'a CLOSED DOOR: it redirects to `/login` and renders no form. The page is kept by owner '
        'decision (2026-11-07) and the server half refuses through `selfSignupOpen()` (decision '
        '140), so there is no screen here to put on a board'
    ),
    '/customer-page': (
        'module 4: the office\'s CUSTOMER opens it from the link in his mail. He has no session, no '
        'menu and no list, and the page is one card in the office\'s name'
    ),
    '/customer-page/statement': (
        'module 17: his statement of account, opened the same way as `/customer-page`. He has no '
        'session and no menu, and the page is the paper itself in the office\'s name'
    ),
}


def outside_the_shell() -> list[tuple[str, str, str]]:
    """Every `page.tsx` under `app/` that `measure()` does not reach, with its reason.

    ⛔ READ FROM THE FILESYSTEM, NOT FROM THE DECLARATION. A reason with no file is as much a
    defect as a file with no reason, and both fail below — otherwise this section becomes the
    declared list `section-5-worklist` stopped being.
    """
    app = pathlib.Path('apps') / 'web' / 'app'
    out: list[tuple[str, str, str]] = []
    if not app.exists():
        return out
    for page in sorted(app.rglob('page.tsx')):
        rel = page.relative_to(app).as_posix()
        if rel.startswith('(app)/'):
            continue
        parts = [seg for seg in rel.split('/')[:-1] if not (seg.startswith('(') and seg.endswith(')'))]
        route = '/' + '/'.join(parts)
        out.append((route, rel, OUTSIDE_THE_SHELL.get(route, '')))
    return out


def measure(adoption=None) -> list[tuple[str, str, str, str]]:
    """Every route under `app/(app)`, with the template it wears.

    Returns (route, template or '', note, declared reason or '').
    """
    mod = adoption if adoption is not None else _adoption()
    rows: list[tuple[str, str, str, str]] = []
    for route, src in sorted(mod.routes().items()):
        found = [t for t in mod.TEMPLATES if _has(mod, t, src)]
        rows.append(
            (
                route,
                found[0] if found else '',
                NOTES.get(route, ''),
                DECLARED_NO_TEMPLATE.get(route, ''),
            )
        )
    return rows


def _has(mod, template: str, src: str) -> bool:
    import re

    return bool(re.search(r'\b' + template + r'\b', src))


def findings(rows: list[tuple[str, str, str, str]]) -> list[str]:
    """What refuses the branch."""
    out: list[str] = []
    seen = {r for r, _, _, _ in rows}
    # 🔴 ROW 0d — EVERY PAGE OUTSIDE THE SHELL IS NAMED, AND EVERY NAME IS A PAGE.
    outside = outside_the_shell()
    for route, rel, why in outside:
        if not why.strip():
            out.append(
                '`%s` (apps/web/app/%s) is a page this worklist does not count and nothing says '
                'why. Name it in OUTSIDE_THE_SHELL: 116 files against 111 rows is a gap a reader '
                'must be able to close from this output.' % (route, rel)
            )
    live = {route for route, _, _ in outside}
    for route in sorted(OUTSIDE_THE_SHELL):
        if route not in live:
            out.append(
                '`%s` is declared outside the shell and has no `page.tsx`. A stale declaration is '
                'the defect this gate stopped having when its population became the filesystem.'
                % route
            )

    for route, template, _note, declared in rows:
        if not template and not declared:
            out.append(
                f'{route} wears none of the four templates and is not declared. '
                f'Put it on its board, or declare it in DECLARED_NO_TEMPLATE with the reason.'
            )
        if template and declared:
            out.append(
                f'{route} is declared as wearing no template and wears {template}. '
                f'Remove the declaration — it is stale.'
            )

    for route in sorted(DECLARED_NO_TEMPLATE):
        if route not in seen:
            out.append(f'{route} is declared here and is not a route. Remove it or fix the name.')
    for route in sorted(NOTES):
        if route not in seen:
            out.append(f'{route} carries a walk note and is not a route. Remove it or fix the name.')
    return out


def render(rows: list[tuple[str, str, str, str]], markdown: bool) -> str:
    lines: list[str] = []
    on = sum(1 for _, t, _, _ in rows if t)
    declared = sum(1 for _, t, _, d in rows if not t and d)
    if markdown:
        lines.append('# §5 worklist — every screen and the board it wears')
        lines.append('')
        lines.append(
            'GENERATED by `python scripts/measurements/section-5-worklist.py --write`. '
            'Do not edit by hand.'
        )
        lines.append('')
        lines.append(f'- routes under `app/(app)` — **{len(rows)}**')
        lines.append(f'- on one of the four templates — **{on}**')
        lines.append(f'- declared as none of the four — **{declared}**')
        lines.append('')
        lines.append('| route | board | her walk | declared |')
        lines.append('|---|---|---|---|')
        for route, template, note, dec in rows:
            lines.append(
                f'| `{route}` | {template or "—"} | {note.replace("|", "/")} | {dec.replace("|", "/")} |'
            )
        # 🔴 ROW 0d — THE FILES THIS POPULATION DOES NOT COVER, NAMED.
        outside = outside_the_shell()
        lines.append('')
        lines.append('## The five `page.tsx` outside this count')
        lines.append('')
        lines.append(
            f'The repository holds **{len(rows) + len(outside)}** `page.tsx`; this worklist '
            f'counts **{len(rows)}**, because its population is the SIGNED-IN SHELL — the four '
            'boards decision 195 ruling 1 approved each draw a rail and a header that exist only '
            'once there is a session. ⚠️ All five below ARE routes a browser reaches; what '
            'they are not is routes of the shell, and a rail drawn for somebody who has not '
            'proved who they are is the thing putting one on a board would build.'
        )
        lines.append('')
        lines.append('| route | file | why it is outside the shell |')
        lines.append('|---|---|---|')
        for route, rel, why in outside:
            lines.append(
                f'| `{route}` | `app/{rel}` | {(why or "—").replace("|", "/")} |'
            )
    else:
        lines.append(f'  routes under app/(app)        {len(rows)}')
        lines.append(f'  on one of the four templates  {on}')
        lines.append(f'  declared as none of the four  {declared}')
        lines.append('')
        for route, template, note, dec in rows:
            lines.append(f'  {route:<45} {template or (dec and "declared") or "-":<14} {note}')
        outside = outside_the_shell()
        lines.append('')
        lines.append(
            f'  {len(rows) + len(outside)} page.tsx in the repository; {len(rows)} under '
            f'app/(app). The other {len(outside)} render BEFORE the shell:'
        )
        for route, rel, why in outside:
            lines.append(f'  {route:<45} {"outside":<14} {why}')
    return '\n'.join(lines)


# ───────────────────────────────── self-test ─────────────────────────────────


class _Fake:
    TEMPLATES = ('ListPage', 'RecordPage', 'DashboardPage', 'SettingsPage')

    def __init__(self, pages):
        self._pages = pages

    def routes(self):
        return self._pages


def _self_test() -> int:
    cases: list[tuple[str, dict[str, str], dict[str, str], int, str]] = [
        ('a route on a template passes', {'/a': 'const x = <ListPage />'}, {}, 0, ''),
        ('a route on no template and undeclared REFUSES', {'/a': 'const x = <div />'}, {}, 1, 'none of the four'),
        ('declaring it clears the refusal', {'/a': 'const x = <div />'}, {'/a': 'a create form'}, 0, ''),
        (
            'a DECLARED route that wears a template refuses the other way',
            {'/a': 'const x = <ListPage />'},
            {'/a': 'a create form'},
            1,
            'stale',
        ),
        ('a declaration for a route that does not exist refuses', {'/a': '<ListPage />'}, {'/b': 'x'}, 1, 'is not a route'),
        ('every template counts, not just ListPage', {'/a': '<RecordPage />', '/b': '<DashboardPage />', '/c': '<SettingsPage />'}, {}, 0, ''),
        ('a substring is not a template', {'/a': '<MyListPageThing />'}, {}, 1, 'none of the four'),
        ('two undeclared routes give two findings', {'/a': '<div />', '/b': '<div />'}, {}, 2, ''),
    ]
    failures = 0
    global DECLARED_NO_TEMPLATE, NOTES
    saved, saved_notes = DECLARED_NO_TEMPLATE, NOTES
    # The real NOTES name real routes, and the fake trees below hold none of them -- so without
    # this the note check fires fifty-two times in every case and buries what each one tests.
    NOTES = {}
    for name, pages, declared, want, needle in cases:
        DECLARED_NO_TEMPLATE = declared
        got = findings(measure(_Fake(pages)))
        ok = len(got) == want and (not needle or any(needle in g for g in got))
        failures += 0 if ok else 1
        say(f'  {"ok  " if ok else "FAIL"} {name} -- {len(got)} finding(s)')
    DECLARED_NO_TEMPLATE, NOTES = saved, saved_notes

    # ⚠️ THE NOTE HALF, which is the owner's words and the thing a careless rewrite loses.
    ok = len(NOTES) >= 50 and 'بدي فيها بيانات' in NOTES.get('/consent', '')
    failures += 0 if ok else 1
    say(f'  {"ok  " if ok else "FAIL"} her walk notes survive the rewrite -- {len(NOTES)} rows')
    say(f'self-test: {len(cases) + 1 - failures}/{len(cases) + 1}')
    return 1 if failures else 0


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    rows = measure()
    if '--check' in sys.argv:
        bad = findings(rows)
        on = sum(1 for _, t, _, _ in rows if t)
        say(f'  routes {len(rows)} -- on a template {on} -- declared {len(DECLARED_NO_TEMPLATE)}')
        if bad:
            say(f'REFUSED -- {len(bad)} finding(s):')
            for b in bad:
                say('  - ' + b)
            return 1
        say('OK -- every route is on one of the four boards or is declared.')
        return 0
    text = render(rows, markdown='--markdown' in sys.argv or '--write' in sys.argv)
    if '--write' in sys.argv:
        DOC.parent.mkdir(parents=True, exist_ok=True)
        io.open(DOC, 'w', encoding='utf-8', newline='\n').write(text + '\n')
        say(f'wrote {DOC}')
        return 0
    say(text)
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
