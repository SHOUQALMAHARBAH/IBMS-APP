# -*- coding: utf-8 -*-
"""A DASHBOARD DRAWS. Owner decision 204 ruling 3, as a gate.

«اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو من اسمهم لوحات مش وثائق بدنا اشي ابداعي.»

## 🔴 WHY A GATE AND NOT A CHECKLIST

Her ruling is about a CLASS of screen, not about ten files. A checklist of ten routes goes green
the day the tenth lands and says nothing about the eleventh — and «the list was shorter than the
message» is the exact failure message 74 was built for. ⟶ The population is the ROUTES, read off
the filesystem, and a dashboard with no drawing is refused by name.

## WHAT COUNTS AS A DRAWING

A chart COMPONENT: `ChartFrame` from the kit, or one of the three geometric figures that already
had a considered home before the kit existed (`Ring`, `BarList`, `SegmentedBar`). ⛔ A `KpiTile`
is NOT a chart — it is a figure in a box, and a screen of tiles is exactly the «وثائق» her ruling
refuses. ⛔ And neither is a `<Table>`.

## ⚠️ AND THE THRESHOLD IS THREE, WHICH IS HERS

«at least three distinct charts per dashboard» — three, because two charts is a screen that
answers one question from two angles, and her complaint is that a dashboard answers nothing.

## ⛔ THE EXCLUSION IS DECLARED, NOT INFERRED

`/financial-report` is tables by her own ruling — «التقرير المالي يبقى جداول (يُطبَع ويُدقَّق)» —
so it is named here with that reason. A rule like «routes whose name contains report» would let
any screen opt out by being renamed.

    python scripts/measurements/dashboards-are-charts.py              # the report
    python scripts/measurements/dashboards-are-charts.py --check      # the gate
    python scripts/measurements/dashboards-are-charts.py --self-test
"""
import io
import pathlib
import re
import sys

APP = pathlib.Path('apps') / 'web' / 'app' / '(app)'

# 🔴 THE TEN SHE NAMED, which is the population this gate holds — the seven `/dashboards/*` plus
# the three analysis screens. ⚠️ Read from the filesystem for the `/dashboards/*` half, so an
# eighth dashboard is covered the day it lands rather than the day somebody remembers.
NAMED_ANALYSIS = (
    'portfolio-analysis',
    'profitability-analysis',
    'sales-performance',
    # ⚠️ IN THE POPULATION SO ITS EXCLUSION MEANS SOMETHING. Her ruling names this screen
    #    in the same breath as the other ten, to say it stays TABLES — so it has to be a
    #    row this gate can see, or the declaration below refuses as stale and the rule she
    #    actually stated is nowhere.
    'financial-report',
)

# ⛔ DECLARED, WITH HER OWN REASON.
EXCLUDED: dict[str, str] = {
    'financial-report': (
        'her ruling keeps it tables — «التقرير المالي يبقى جداول (يُطبَع ويُدقَّق)»: it is '
        'printed and audited, and a chart is not a thing an auditor ticks'
    ),
}

CHART_COMPONENTS = ('ChartFrame', 'Ring', 'BarList', 'SegmentedBar')

# Her «at least three distinct charts per dashboard».
MINIMUM = 3


def say(line: str = '') -> None:
    """Print on a console that cannot encode Arabic — the recorded cp1252 fault."""
    enc = getattr(sys.stdout, 'encoding', None) or 'utf-8'
    try:
        print(line)
    except UnicodeEncodeError:
        print(line.encode(enc, 'replace').decode(enc))


def routes() -> dict[str, str]:
    """{route -> source}. The `/dashboards/*` family plus the three analysis screens."""
    out: dict[str, str] = {}
    if not APP.exists():
        return out
    dash = APP / 'dashboards'
    if dash.exists():
        for page in sorted(dash.rglob('page.tsx')):
            name = page.parent.name
            out['dashboards/' + name] = io.open(page, encoding='utf-8').read()
    for name in NAMED_ANALYSIS:
        page = APP / name / 'page.tsx'
        if page.exists():
            out[name] = io.open(page, encoding='utf-8').read()
    return out


def _openings(src: str, name: str) -> int:
    return len(re.findall(r'<' + re.escape(name) + r'[\s/>]', src))


def charts_in(src: str) -> int:
    """How many charts the screen draws.

    ⚠️ COUNTED AS JSX OPENINGS, not as import names: a screen that imports `Ring` and never
    renders it draws nothing, and the import is what a careless fix would add.

    🔴 AND A CHART DRAWN THROUGH THE SCREEN'S OWN COMPONENT COUNTS ONCE PER CALL SITE.
    `/dashboards/compliance` factors seven breakdowns into one local `BreakdownTable` that
    renders a `ChartFrame`: the screen draws SEVEN charts and a naive opening count sees ONE,
    which would refuse the best-factored screen in the set and reward seven copy-pasted blocks.
    ⛔ That is a gate teaching the opposite of what the codebase wants.

    ⚠️ ONE LEVEL, DELIBERATELY. A component that renders a component that renders a chart is not
    followed — this reads a single file, and a cross-file graph is a different instrument. The
    one level is what covers the shape that actually occurs: a screen's own private helper.
    """
    total = sum(_openings(src, name) for name in CHART_COMPONENTS)

    # Local components defined in this file whose body opens a chart.
    for m in re.finditer(r'\nfunction ([A-Z]\w*)\s*\(', src):
        name = m.group(1)
        body = src[m.end():]
        nxt = re.search(r'\nfunction [A-Z]\w*\s*\(|\nexport default function ', body)
        body = body[: nxt.start()] if nxt else body
        inside = sum(_openings(body, c) for c in CHART_COMPONENTS)
        if inside:
            # ⛔ MINUS the openings inside the definition, which the sum above already counted:
            #    a chart written once in a helper is not a chart the screen DRAWS. What it draws
            #    is one per CALL SITE. ⚠️ Without this subtraction a helper called twice reads
            #    three, and the self-test for «two is still too few» is what caught it.
            total -= inside
            total += _openings(src, name)
    return total


def findings(found: dict[str, str]) -> list[str]:
    out: list[str] = []
    for route, src in sorted(found.items()):
        leaf = route.split('/')[-1]
        if leaf in EXCLUDED:
            # ⚠️ BOTH DIRECTIONS. An excluded screen that HAS grown charts means the declaration
            #    is stale, and a stale exemption is how a list stops describing the thing it lists.
            if charts_in(src) > 0:
                out.append(
                    '`%s` is declared as tables-only (%s) and renders %d chart component(s). '
                    'Either the declaration is stale or the charts do not belong there.'
                    % (route, EXCLUDED[leaf], charts_in(src))
                )
            continue
        n = charts_in(src)
        if n < MINIMUM:
            out.append(
                '`%s` renders %d chart component(s), below the %d owner decision 204 ruling 3 '
                'asks for: «اللوحات بدي رسمات و تحليلات وأعمدة بتوضح كلشي لانو من اسمهم لوحات مش '
                'وثائق». ⛔ A `KpiTile` is a figure in a box, not a drawing.'
                % (route, n, MINIMUM)
            )
    for leaf, why in sorted(EXCLUDED.items()):
        if not any(r.split('/')[-1] == leaf for r in found):
            out.append(
                '`%s` is declared tables-only and is not a route any more — the declaration is '
                'stale (%s)' % (leaf, why)
            )
    return out


def _self_test() -> int:
    global EXCLUDED
    saved = EXCLUDED
    cases = [
        ('three charts passes', {'dashboards/x': '<Ring /><BarList /><ChartFrame >'}, {}, ''),
        ('two charts refuses', {'dashboards/x': '<Ring /><BarList />'}, {}, 'below the 3'),
        ('no charts refuses', {'dashboards/x': '<KpiTile /><Table />'}, {}, 'renders 0 chart'),
        ('a KpiTile is not a chart', {'dashboards/x': '<KpiTile /><KpiTile /><KpiTile />'}, {}, 'renders 0 chart'),
        ('an IMPORT is not a render', {'dashboards/x': "import { Ring, BarList, ChartFrame } from 'x';"}, {}, 'renders 0 chart'),
        ('a substring is not a component', {'dashboards/x': '<RingBell /><BarListy /><ChartFramed />'}, {}, 'renders 0 chart'),
        ('a declared tables-only screen passes with none', {'dashboards/rep': '<Table />'}, {'rep': 'printed'}, ''),
        ('a declared screen WITH charts refuses', {'dashboards/rep': '<Ring />'}, {'rep': 'printed'}, 'declaration is stale'),
        ('a declaration naming no route refuses', {'dashboards/x': '<Ring /><BarList /><ChartFrame >'}, {'gone': 'printed'}, 'not a route any more'),
        (
            "a screen's OWN component counts once per call site",
            {'dashboards/x': '\nfunction Breakdown() {\n  return <ChartFrame />;\n}\n'
                             '\nexport default function P() {\n'
                             '  return <><Breakdown /><Breakdown /><Breakdown /></>;\n}\n'},
            {},
            '',
        ),
        (
            'and two call sites of such a component is still too few',
            {'dashboards/x': '\nfunction Breakdown() {\n  return <ChartFrame />;\n}\n'
                             '\nexport default function P() {\n'
                             '  return <><Breakdown /><Breakdown /></>;\n}\n'},
            {},
            'below the 3',
        ),
        (
            'a local component that draws NOTHING does not count',
            {'dashboards/x': '\nfunction Row() {\n  return <Table />;\n}\n'
                             '\nexport default function P() {\n'
                             '  return <><Row /><Row /><Row /><Row /></>;\n}\n'},
            {},
            'renders 0 chart',
        ),
    ]
    failures = 0
    for name, found, excl, needle in cases:
        EXCLUDED = excl
        got = findings(found)
        ok = (any(needle in g for g in got) if needle else not got)
        failures += 0 if ok else 1
        say('  %s %s -- %d finding(s)' % ('ok  ' if ok else 'FAIL', name, len(got)))
    EXCLUDED = saved
    say('self-test: %d/%d' % (len(cases) - failures, len(cases)))
    return 1 if failures else 0


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    found = routes()
    say('  dashboard routes  %d' % len(found))
    for route, src in sorted(found.items()):
        leaf = route.split('/')[-1]
        mark = 'tables (declared)' if leaf in EXCLUDED else '%d chart(s)' % charts_in(src)
        say('  %-52s %s' % (route, mark))
    bad = findings(found)
    if '--check' not in sys.argv:
        for b in bad:
            say('  - ' + b)
        return 0
    if bad:
        say('REFUSED -- %d finding(s):' % len(bad))
        for b in bad:
            say('  - ' + b)
        return 1
    say('OK -- every dashboard draws, and the one that does not says why.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
