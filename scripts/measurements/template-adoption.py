# -*- coding: utf-8 -*-
"""WHICH SCREEN WEARS WHICH TEMPLATE — owner decision 195 ruling 1, and §5's worklist.

## WHY THIS EXISTS, AND WHY IT IS NOT `form-first-viewport.py`

`check:form-first-viewport` answers ONE question — does this page open on a create form — and §5
is a much larger instruction: *every* screen in message 70's table, plus any screen her walk
names, on one of the four approved templates. ⚠️ Measured, that gate can see only a fraction of
what §5 asks about: it is blind to a long stacked page, a dashboard with no chart, a list with no
pipeline, a filter row off the grid, and paging below the table. ⟶ Using it as the worklist
understates §5 by roughly sixty routes, which is exactly the mistake this file was written to stop.

## WHAT IT MEASURES, PER ROUTE

  template     which of the four it imports, or `-`
  pipeline     whether it wears `Pipeline` (the list shape, which carries the filter grid and
               the above-table paging for free since message 70 §2)
  formFirst    a create form before the first table INSIDE the default export (the gate's own
               question, reused rather than re-derived)
  lines        the file's length — a PROXY for «ولا صفحة أطول من شاشة ونصف», not a verdict
  rawEnum      renders that look like a stored value reaching the screen

⛔ NONE OF THESE IS A PASS OR A FAIL. This is a worklist, not a gate: a detail page has no
pipeline, a settings pane has no table, and a short screen can still be wrong. The judgement is
the reading; what this removes is the guessing about WHICH screens to read.

Run:  python scripts/measurements/template-adoption.py            # the table
      python scripts/measurements/template-adoption.py --markdown # for docs/
"""
import io
import os
import re
import sys

WEB = os.path.join('apps', 'web')
APP = os.path.join(WEB, 'app', '(app)')

TEMPLATES = ('ListPage', 'RecordPage', 'DashboardPage', 'SettingsPage')

# ⛔ COPIED FROM `four-states.py` / `form-first-viewport.py` rather than re-invented.
TABLE = re.compile(r'<[Tt]able\b')
CREATE_FORM = re.compile(
    r'<form[^>]*onSubmit=\{[^}]*\b(?:onCreate|onAdd|onRecord|onRegister|onLog|onRaise|onSave'
    r'|handleCreate|createPr)\w*'
)
PANEL = re.compile(r'<SidePanel\b|\bpanel=\{|<ListPage\b')
DEFAULT_EXPORT = re.compile(r'^export default function\s+\w+', re.M)
# A value straight from the wire into JSX: `{row.status}`, `{x.assetType}` and the like. It
# OVER-reports (a translated word assigned to a variable looks the same), which is why it is a
# column to read rather than a figure to act on.
RAW_ENUM = re.compile(r'\{(?:\w+)\.(?:status|type|assetType|vendorType|riskTier|category|key|'
                      r'tier|stage|channelType|method|kind)\}')


# 🔴 A PAGE THAT ONLY MOUNTS A COMPONENT IS MEASURED AS THAT COMPONENT.
#
# Added 2026-12-11 (message 70 §5). Her instruction was «merge users + roles + duty segregation on
# ONE page», so `/settings/roles`, `/settings/users` and `/settings/duty-segregation` became
# one-line mounts of `AccessAdministration`. Reading the page file alone, this gate reported all
# three as **18 lines** wearing **no template** — a screen of 1,226 lines on `SettingsPage`
# measured as an empty stub, which would have put the §5 worklist's own count out by three rows in
# the direction that hides work as unfinished.
#
# ⚠️ AND IT IS NARROW BY CONSTRUCTION, the same rule `generate-screen-permission-sets.mjs` grew in
# the same commit: it fires ONLY where the page itself holds no default-export body worth reading
# and mounts exactly ONE local component. ⛔ Not a general child walk — that gate's version of this
# added 50 permission slots across many screens, and since `grantScreen` hands out a screen's
# codes, widening it would have widened what one click grants. This file grants nothing, but the
# rule is kept identical so the two gates cannot disagree about what a screen IS.
MOUNT = re.compile(r"import\s*\{\s*(\w+)\s*\}\s*from\s*'((?:\.\.?/)[^']+)'")
RENDERS = re.compile(r'<(\w+)[\s/>]')


def _delegated(page_path: str, src: str) -> str | None:
    """The source of the single component this page exists to mount, or `None`."""
    # A page with a template name of its own, or with real work in it, is measured as itself.
    if any(re.search(r'\b' + t + r'\b', src) for t in TEMPLATES):
        return None
    if src.count('\n') > 40:
        return None

    mounts = [(m.group(1), m.group(2)) for m in MOUNT.finditer(src)]
    rendered = set(RENDERS.findall(src))
    candidates = [(n, spec) for n, spec in mounts if n in rendered]
    if len(candidates) != 1:
        return None

    name, spec = candidates[0]
    base = os.path.normpath(os.path.join(os.path.dirname(page_path), spec))
    for candidate in (base + '.tsx', base + '.ts'):
        if os.path.isfile(candidate):
            try:
                return io.open(candidate, encoding='utf-8').read()
            except OSError:
                return None
    return None


def routes() -> dict[str, str]:
    out: dict[str, str] = {}
    for root, _dirs, files in os.walk(APP):
        if 'page.tsx' not in files:
            continue
        path = os.path.join(root, 'page.tsx')
        rel = os.path.relpath(path, APP).replace(os.sep, '/')
        route = '/' + os.path.dirname(rel)
        try:
            with open(path, 'rb') as fh:
                src = fh.read().decode('utf-8')
        except (UnicodeDecodeError, OSError):
            continue
        mounted = _delegated(path, src)
        out['/' if route == '/.' else route] = src if mounted is None else src + '\n' + mounted
    return out


def row_for(src: str) -> dict[str, object]:
    found = [t for t in TEMPLATES if re.search(r'\b' + t + r'\b', src)]
    m = DEFAULT_EXPORT.search(src)
    body = src[m.start():] if m else src
    creates = [body[:c.start()].count('\n') for c in CREATE_FORM.finditer(body)]
    tables = [body[:x.start()].count('\n') for x in TABLE.finditer(body)]
    panels = [body[:p.start()].count('\n') for p in PANEL.finditer(body)]
    form_first = bool(
        creates and tables
        and min(creates) < min(tables)
        and not (panels and min(creates) >= min(panels))
    )
    return {
        'template': found[0] if found else '-',
        'pipeline': 'yes' if re.search(r'\bPipeline\b', src) else '-',
        'formFirst': 'YES' if form_first else '-',
        'lines': src.count('\n') + 1,
        'rawEnum': len(RAW_ENUM.findall(src)),
    }


def main(argv: list[str]) -> int:
    data = {r: row_for(s) for r, s in routes().items()}
    markdown = '--markdown' in argv

    done = sum(1 for v in data.values() if v['template'] != '-')
    print(f'  routes under app/(app)                {len(data)}')
    print(f'  on one of the four templates          {done}')
    print(f'  wearing Pipeline                      '
          f'{sum(1 for v in data.values() if v["pipeline"] == "yes")}')
    print(f'  opening on a create form              '
          f'{sum(1 for v in data.values() if v["formFirst"] == "YES")}')
    print(f'  longer than 400 lines                 '
          f'{sum(1 for v in data.values() if int(v["lines"]) > 400)}')
    print(f'  with a raw-looking value render        '
          f'{sum(1 for v in data.values() if int(v["rawEnum"]) > 0)}')
    print()

    if markdown:
        print('| route | template | pipeline | form-first | lines | raw renders |')
        print('|---|---|---|---|---|---|')
        for route in sorted(data):
            v = data[route]
            print(f'| `{route}` | {v["template"]} | {v["pipeline"]} | {v["formFirst"]} '
                  f'| {v["lines"]} | {v["rawEnum"]} |')
        return 0

    print('  %-42s %-14s %-9s %-11s %6s %6s'
          % ('route', 'template', 'pipeline', 'form-first', 'lines', 'raw'))
    for route in sorted(data):
        v = data[route]
        print('  %-42s %-14s %-9s %-11s %6s %6s'
              % (route, v['template'], v['pipeline'], v['formFirst'], v['lines'], v['rawEnum']))
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
