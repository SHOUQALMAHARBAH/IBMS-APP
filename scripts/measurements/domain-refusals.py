#!/usr/bin/env python
# -*- coding: utf-8 -*-
"""OWNER DECISIONS 178 AND 180 — EVERY DOMAIN REFUSAL THE api RAISES, AND WHETHER IT CARRIES A CODE.

    python scripts/measurements/domain-refusals.py              # the inventory
    python scripts/measurements/domain-refusals.py --check       # the gate
    python scripts/measurements/domain-refusals.py --json <path> # the full data

## IT IS A GATE NOW, AND THE REASON IS DECISION 180

This file began as MEASURE ONLY: decision 178 ruling 3 said the owner would ratify a sentence per
group before anything was built. She then read the engineer's own measurement of that answer
sheet — 460 refusals in 417 groups, 386 of them a single site — and WITHDREW the step: «الترجمة
ع المهندس ع حسب الموضع الي فيه الخطأ، لانو 455 رفض كثار و مش هقدر اقررهم كلهم» (decision 180,
30 November 2026). So ruling 4 is built, and this script is what keeps it honest.

## WHAT THE GATE CHECKS, AND THE THREE ARE DIFFERENT CLAIMS

  1. THE UNCODED COUNT, against a budget that MAY ONLY FALL. A refusal in a status decision 172
     has no sentence for (400, 403, 422) and no `code` reaches a reader as «حدث خطأ ما». The
     budget is the honest remainder, not an aspiration.
  2. THE TWO CODE LISTS AGREE — `apps/api/src/common/domain-refusal-codes.ts` and
     `apps/web/lib/i18n/domain-refusal.ts`, in BOTH directions, because `apps/web` has no import
     path to the api. A code with no sentence is a blank line on a screen; a sentence with no code
     is rot.
  3. EVERY ENGINEER-WRITTEN SENTENCE IS IN THE REGISTER decision 180 ruling 4 mandates
     (`docs/arabic-written-by-engineer.md`), and ⛔ no RATIFIED sentence is — a register that
     quietly claimed her words would be useless for the one thing it is for.

⚠️ AND A REFUSAL THAT ALREADY CARRIED A CODE BEFORE THIS BATCH COUNTS AS CODED. Six did
(`EMAIL_OAUTH_APP_NOT_CONFIGURED`, `OPPORTUNITY_NOT_OPEN_FOR_RFQ`, `NO_FLOOR_DECLARATION_REQUIRED`
and the three retention-extension ones). They have their own screen treatment that predates this
union, so check 2 does NOT demand them — it compares the two lists of NEW codes. Folding them in
would have meant rewriting three working screens to prove a point about a list.

## What a "domain refusal" is here, and what it is not

A 4xx thrown from a service or a guard, carrying a reason the server knows. That is the
population decision 178 is about: after message 62 took the api's English off every screen,
these all arrive as «حدث خطأ ما — حاول مرة أخرى.» — so a broker who typed the wrong current
password, chose a password they had used before, or uploaded a customer file missing a column
sees the same six words for three different mistakes and cannot tell which he made.

EXCLUDED, each for its own reason rather than by one filter:

  * A VALIDATION-PIPE failure. Decision 172 already solved those: the pipe sends
    `code: 'VALIDATION_FAILED'` plus `fields: [{field, rule, params}]`, and the web renders her
    sentence per field. A refusal carrying that code is not in this population.
  * A 5xx. Not a refusal — nobody decided it, and «حدث خطأ ما» is the honest answer.
  * A throw in a TEST or a SPEC. Not reachable by a reader.
  * A `throw` re-raising something already thrown (`throw err`). It carries no new reason.

## ⚠️ WHAT THIS MEASURES WELL AND WHAT IT MEASURES BADLY, STATED RATHER THAN IMPLIED

Well: the exception class, the file, the line, the literal text, and whether the message is a
template (an interpolation means the reason carries a figure her sentence would need a
placeholder for).

Badly: the CONDITION. It is reported as the nearest enclosing `if` and that is a heuristic —
a throw at the end of a long branch gets a condition that is true but not the whole story.
Read it as a pointer to the line, never as the specification.

Badly: the SCREEN. The route→screen map is a best-effort join through
`unreachable-routes.py`'s own `api_routes()` and `segments_match()` — reused rather than
re-implemented, because a second home for route matching is the copy that drifts. A refusal in
a service reached from several routes attributes to all of them, and a service reached from
none attributes to «(no route resolved)» rather than to a guess. Those are REPORTED as such.

## Grouping

Identical reasons are grouped on the message with every interpolation replaced by a token, so
`Vendor ${id} not found.` and `Vendor ${other} not found.` are one group and not two. That is
what ruling 3's answer sheet needs: one sentence per group, not one per throw.
"""

import collections
import io
import os
import re
import sys

# ---------------------------------------------------------------------------------------
# THIS SCRIPT PRINTS ARABIC, AND IT RUNS INSIDE `npm run check:error-sentences`, SO IT MAY
# NOT DEPEND ON THE CONSOLE CODEPAGE.
#
# Windows resolves stdout to cp1252, so the first Arabic character raises
# `UnicodeEncodeError: 'charmap' codec can't encode`. CI is Linux and defaults to UTF-8 — so
# the crash appears ONLY on the machine the gate is developed on: green in CI, broken
# locally, which is the worst direction. It happened here the moment the gate moved from a
# hand-invoked measurement (where `PYTHONIOENCODING=utf-8` was being passed) into a `check:`
# chain, where nobody passes an environment variable. Same device as its sibling gates.
# ---------------------------------------------------------------------------------------
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8")
    except (AttributeError, OSError):  # already UTF-8, or not reconfigurable
        pass

import json
import importlib.util

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
API = os.path.join(REPO, 'apps', 'api', 'src')
WEB_ROOTS = [
    os.path.join(REPO, 'apps', 'web', 'app'),
    os.path.join(REPO, 'apps', 'web', 'components'),
    os.path.join(REPO, 'apps', 'web', 'lib'),
]

sys.path.insert(0, HERE)

# The documented borrow. `unreachable-routes.py` has no `__main__` guard, so importing it runs
# its whole report and reads `sys.argv[1]`; `unreachable-routes-by-verb.py` established this
# exact shape — argv faked so its final write has a target, stdout swallowed so its report does
# not interleave with this one. Its FUNCTIONS are the contract; its printing is not.
_spec = importlib.util.spec_from_file_location(
    'unreachable_routes', os.path.join(HERE, 'unreachable-routes.py')
)
_routes_mod = importlib.util.module_from_spec(_spec)
_argv, _stdout, _cwd = sys.argv, sys.stdout, os.getcwd()
sys.argv = [_spec.origin, os.devnull]
sys.stdout = io.StringIO()
try:
    os.chdir(REPO)  # it uses repo-relative roots
    _spec.loader.exec_module(_routes_mod)
finally:
    sys.argv, sys.stdout = _argv, _stdout
    os.chdir(_cwd)

# 4xx only. The value is the HTTP status, printed so a reader can see that this really is the
# refusal population and not every throw in the codebase.
FOUR_XX = {
    'BadRequestException': 400,
    'UnauthorizedException': 401,
    'PaymentRequiredException': 402,
    'ForbiddenException': 403,
    'NotFoundException': 404,
    'MethodNotAllowedException': 405,
    'NotAcceptableException': 406,
    'RequestTimeoutException': 408,
    'ConflictException': 409,
    'GoneException': 410,
    'PreconditionFailedException': 412,
    'PayloadTooLargeException': 413,
    'UnsupportedMediaTypeException': 415,
    'UnprocessableEntityException': 422,
    'ImATeapotException': 418,
    'MisdirectedException': 421,
    'PreconditionRequiredException': 428,
}

# The four a broker meets most, in decision 178's own order. Used only to sort the report.
PRIORITY = [
    ('password change', re.compile(r'password', re.I)),
    ('import', re.compile(r'\bimport|\bcolumn\b|\bcsv\b|\bheader\b', re.I)),
    ('sanctions provider', re.compile(r'sanction|screen|watchlist|ofac|\bpep\b', re.I)),
    ('office registration', re.compile(r'establishment|subdomain|organization|registrat|licen', re.I)),
]

INTERPOLATION = re.compile(r'\$\{[^}]*\}')

# What decision 172 ALREADY answers, read off `refusalSentence`'s own branches in
# `apps/web/lib/i18n/field-error.ts` rather than guessed at. The classification matters because
# it is the difference between a group that needs a sentence and one that already has one.
#
#   401  #34 «انتهت جلستك…» — covered, and `authErrorText` handles the five credential screens
#   404  #31 «السجل غير موجود…» — covered by a generic that is apt for a missing record
#   409  #29 «عُدِّل السجل…» — covered BUT the api's 409 is ALSO its duplicate refusal, and
#        `field-error.ts` says so in its own words: the two are «not distinguishable from the
#        status alone», so a duplicate reads as a concurrent edit. PARTIAL, not covered.
#   0    #33 network
#
# Everything else — 400, 403, 422 — falls to the `default` branch, which is #32
# «حدث خطأ ما — حاول مرة أخرى.». THAT is the population decision 178 exists for.
COVERAGE = {
    401: ('covered', '#34 errSessionExpired'),
    404: ('covered', '#31 errRecordGone'),
    409: ('partial', '#29 errChangedMeanwhile — but a DUPLICATE reads as a concurrent edit'),
}
FALLS_TO_GENERIC = '#32 «حدث خطأ ما» — the reason is LOST'


def sources(root, skip_tests=True):
    for base, _, files in os.walk(root):
        for f in sorted(files):
            if not f.endswith('.ts') and not f.endswith('.tsx'):
                continue
            if skip_tests and ('.spec.' in f or '.test.' in f or '.e2e-' in f):
                continue
            yield os.path.join(base, f)


def blank_comments(src):
    """Comments blanked, every newline KEPT so a reported line number is real.

    String bodies are kept: the message literals are the subject. The quote state exists so a
    `//` inside an `https://` URL is not mistaken for a comment — the recorded hazard that
    truncates the rest of a real line.
    """
    out = []
    i, n = 0, len(src)
    quote = None
    while i < n:
        ch = src[i]
        if quote:
            out.append(ch)
            if ch == '\\' and i + 1 < n:
                out.append(src[i + 1])
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in ('"', "'", '`'):
            quote = ch
            out.append(ch)
            i += 1
            continue
        two = src[i:i + 2]
        if two == '//':
            end = src.find('\n', i)
            stop = n if end < 0 else end
            out.append(' ' * (stop - i))
            i = stop
            continue
        if two == '/*':
            end = src.find('*/', i + 2)
            stop = n if end < 0 else end + 2
            out.append(''.join('\n' if c == '\n' else ' ' for c in src[i:stop]))
            i = stop
            continue
        out.append(ch)
        i += 1
    return ''.join(out)


def balanced(src, open_at):
    """The span of a parenthesised argument list starting at `open_at` (the '(')."""
    depth = 0
    i = open_at
    quote = None
    while i < len(src):
        ch = src[i]
        if quote:
            if ch == '\\':
                i += 2
                continue
            if ch == quote:
                quote = None
            i += 1
            continue
        if ch in ('"', "'", '`'):
            quote = ch
        elif ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
            if depth == 0:
                return src[open_at + 1:i]
        i += 1
    return ''


def first_string_literal(arg_text):
    """The first string literal in an argument list, or '' when the arg is an object/variable."""
    m = re.search(r"""(['"`])((?:\\.|(?!\1).)*)\1""", arg_text, re.S)
    if not m:
        return ''
    return re.sub(r'\s+', ' ', m.group(2)).strip()


def nearest_condition(lines, idx):
    """The nearest enclosing `if (...)` above `idx`. A HEURISTIC — see the module docstring."""
    for back in range(idx, max(-1, idx - 25), -1):
        line = lines[back].strip()
        m = re.match(r'(?:\}\s*else\s+)?if\s*\((.*)', line)
        if m:
            cond = m.group(1).rstrip()
            if cond.endswith(') {'):
                cond = cond[:-3]
            elif cond.endswith('{'):
                cond = cond[:-1].rstrip().rstrip(')')
            return re.sub(r'\s+', ' ', cond).strip() or '(unconditional)'
        if re.match(r'(?:}\s*)?catch\s*\(', line):
            return '(inside a catch)'
    return '(no enclosing if found)'


def collect_refusals():
    found = []
    thrown_classes = set()
    for path in sources(API):
        src_raw = io.open(path, encoding='utf-8', errors='replace').read()
        src = blank_comments(src_raw)
        lines = src.split('\n')
        for m in re.finditer(r'\bthrow\s+new\s+([A-Za-z]+Exception)\s*\(', src):
            cls = m.group(1)
            thrown_classes.add(cls)
            if cls not in FOUR_XX:
                continue
            arg = balanced(src, src.index('(', m.end() - 1))
            # Decision 172's pipe refusal is NOT in this population.
            if 'VALIDATION_FAILED' in arg:
                continue
            text = first_string_literal(arg)
            code = None
            # OWNER DECISION 178 RULING 4's OWN FORM FIRST: `refusal('CODE', 'message', params)`.
            # The helper exists so `tsc` refuses an undeclared code, and the code is its FIRST
            # ARGUMENT rather than an object key — which this matcher read for `{ code: 'X' }`
            # only, and so scored every converted site as UNCODED while the gate read green.
            #
            # 🔴 AND IT WAS CASE-SENSITIVE, WHICH HID THREE CODED REFUSALS FOR A WHOLE MESSAGE.
            # `license-gate.service.ts` imports the helper as `refusal as codedRefusal` — it has
            # a LOCAL `refusal(act, standing)` that composes the English — so its three calls read
            # `codedRefusal('LICENCE_…'`, and `refusal\(` does not match `Refusal(`. The three
            # licence codes message 67-B built were therefore counted UNCODED, and the budget of
            # 435 absorbed them in silence: the gate was green, the codes were right, and the
            # census said their reason was lost. ⟶ Any identifier ENDING in `refusal`/`Refusal`
            # whose first argument is a quoted upper-snake literal is the helper under some name.
            # The same class as this file's own `{ code: 'X' }` blindness, one alias further out.
            cm = re.search(r"[A-Za-z]*[Rr]efusal\(\s*'([A-Z][A-Z0-9_]*)'", arg)
            if cm:
                code = cm.group(1)
                # ⚠️ AND THE MESSAGE IS THE SECOND LITERAL in that form. Taking the first would
                # group every converted refusal under its own CODE as if the code were its text.
                rest = arg[cm.end():]
                text = first_string_literal(rest) or text
            if code is None:
                cm = re.search(r"code:\s*'([A-Z0-9_]+)'", arg)
                if cm:
                    code = cm.group(1)
            if code is None:
                cm = re.search(r'code:\s*([A-Z][A-Z0-9_]+)\b', arg)
                if cm:
                    code = cm.group(1) + ' (constant)'
            line_no = src.count('\n', 0, m.start()) + 1
            found.append({
                'file': os.path.relpath(path, REPO).replace('\\', '/'),
                'line': line_no,
                'exception': cls,
                'status': FOUR_XX[cls],
                'message': text,
                'has_interpolation': bool(INTERPOLATION.search(text)),
                'code': code,
                'condition': nearest_condition(lines, line_no - 1),
            })
    return found, thrown_classes


def web_path_sites():
    """Every api path literal in the web, mapped to the file holding it.

    `unreachable-routes.py`'s `web_calls()` returns a SET of paths and cannot say WHICH file, so
    this is its own scan — the one piece that could not be borrowed.
    """
    sites = {}
    pat = re.compile(r"""['"`](/[A-Za-z0-9_\-/:${}.]*)['"`]""")
    for root in WEB_ROOTS:
        for path in sources(root):
            src = blank_comments(io.open(path, encoding='utf-8', errors='replace').read())
            for m in pat.finditer(src):
                p = m.group(1)
                if len(p) < 2 or p.startswith('//'):
                    continue
                sites.setdefault(p, set()).add(
                    os.path.relpath(path, os.path.join(REPO, 'apps', 'web')).replace('\\', '/')
                )
    return sites


def screens_for(api_path, sites):
    """Which web files address this api route path.

    `api_routes()` yields `(VERB, normalised_path, controller_file)` tuples — borrowed as they
    are rather than reshaped, so this file holds no second idea of what a route is.
    """
    out = set()
    for web_path, files in sites.items():
        try:
            if _routes_mod.segments_match(_routes_mod.norm(web_path), api_path):
                out |= files
        except Exception:
            continue
    return out


def group_key(entry):
    """Identical reasons, with interpolations tokenised so one sentence can serve the group."""
    if entry['message']:
        return INTERPOLATION.sub('{}', entry['message'])
    return '(no literal message: %s)' % entry['exception']


def priority_of(text):
    for i, (label, pat) in enumerate(PRIORITY):
        if pat.search(text):
            return i, label
    return len(PRIORITY), ''


def main():
    if '--check' in sys.argv:
        return gate()
    refusals, thrown_classes = collect_refusals()

    # NON-VACUITY FIRST. A matcher that stops matching reports a clean nothing, and a clean
    # nothing here would read as «no refusal carries a reason», which is the opposite of true.
    if len(refusals) < 100:
        print('domain-refusals: REFUSED — only %d refusal(s) parsed, which is below the floor '
              'this inventory is only meaningful above. The matcher is broken, not the codebase.'
              % len(refusals))
        return 1
    unknown = sorted(c for c in thrown_classes if c not in FOUR_XX and c != 'HttpException')
    routes = _routes_mod.api_routes()
    sites = web_path_sites()

    groups = {}
    for entry in refusals:
        groups.setdefault(group_key(entry), []).append(entry)

    # Screens, resolved once per controller file rather than once per refusal.
    controller_screens = {}
    for entry in refusals:
        f = entry['file']
        # A throw lives in a service; its screens come from the controller(s) of its MODULE.
        module_dir = os.path.dirname(f)
        if module_dir not in controller_screens:
            found = set()
            for _verb, api_path, controller in routes:
                cdir = os.path.dirname(controller.replace(os.sep, '/'))
                # EITHER DIRECTION, and the second is the one that was missing: a service often
                # sits BELOW its controller (`modules/auth/services/auth.service.ts` against
                # `modules/auth/auth.controller.ts`), so testing only "controller nested under
                # the service's directory" resolved zero screens for every such module.
                if (
                    cdir == module_dir
                    or cdir.startswith(module_dir + '/')
                    or module_dir.startswith(cdir + '/')
                ):
                    found |= screens_for(api_path, sites)
            controller_screens[module_dir] = found
        entry['screens'] = sorted(controller_screens[module_dir])

    ordered = sorted(
        groups.items(),
        key=lambda kv: (priority_of(kv[0])[0], -len(kv[1]), kv[0]),
    )

    print('')
    print('  owner decision 178 — every domain refusal the api raises with a reason')
    print('  MEASURE ONLY. Nothing here is built until the owner ratifies a sentence per group.')
    print('')
    print('  api sources scanned        %d' % sum(1 for _ in sources(API)))
    print('  4xx refusals with a reason %d' % len(refusals))
    print('  distinct reasons (grouped) %d' % len(groups))
    print('  already carrying a code    %d' % sum(1 for r in refusals if r['code']))
    print('  reasons taking a figure    %d' % sum(1 for r in refusals if r['has_interpolation']))
    print('  web path literals mapped   %d' % len(sites))
    print('  api routes parsed          %d' % len(routes))
    if unknown:
        print('')
        print('  ⚠️ exception classes thrown but NOT classified 4xx (reported, not counted):')
        for c in unknown:
            print('       %s' % c)

    by_status = {}
    for r in refusals:
        by_status[r['status']] = by_status.get(r['status'], 0) + 1
    print('')
    print('  by status, with what decision 172 already says for it:')
    for s in sorted(by_status):
        verdict, which = COVERAGE.get(s, ('NOT COVERED', FALLS_TO_GENERIC))
        print('    %d  %4d   %-12s %s' % (s, by_status[s], verdict, which))

    # THE HEADLINE. The answer sheet's real size is the refusals whose reason is lost today.
    lost = sum(n for s, n in by_status.items() if s not in COVERAGE)
    partial = sum(n for s, n in by_status.items() if COVERAGE.get(s, ('', ''))[0] == 'partial')
    lost_groups = sum(
        1 for k, v in groups.items() if v[0]['status'] not in COVERAGE
    )
    print('')
    print('  ⟶ %d refusal(s) in %d distinct group(s) reach a reader as «حدث خطأ ما», their reason'
          % (lost, lost_groups))
    print('    lost entirely. That is the answer sheet decision 178 ruling 3 asks for.')
    print('  ⟶ %d more carry a 409, which gets #29 «عُدِّل السجل» — right for a concurrent edit'
          % partial)
    print('    and WRONG for a duplicate, which `field-error.ts` records as a stated judgement.')

    # ⚠️ HOW BIG THE ANSWER SHEET REALLY IS, which is the finding the owner needs before she
    # starts writing. Decision 178 ruling 3 asks for «جملة مقترحة لكل رفض» — a sentence per
    # refusal — and on these figures that is 413 sentences. The concentration is what makes it
    # tractable: a few groups carry many sites, and a long tail carries one each.
    uncovered = [(k, v) for k, v in ordered if v[0]['status'] not in COVERAGE]
    by_size = sorted(uncovered, key=lambda kv: -len(kv[1]))
    total_uncovered = sum(len(v) for _, v in uncovered)
    print('')
    print('  ── HOW BIG THE ANSWER SHEET IS, AND WHERE IT CONCENTRATES ──')
    print('')
    running = 0
    for n in (10, 20, 50, 100):
        running = sum(len(v) for _, v in by_size[:n])
        if n <= len(by_size):
            print('    the top %3d group(s) cover %3d of %d refusal(s)  (%d%%)'
                  % (n, running, total_uncovered,
                     round(100.0 * running / max(1, total_uncovered))))
    singles = sum(1 for _, v in uncovered if len(v) == 1)
    print('    %d of %d group(s) are a SINGLE site — the long tail is most of the list.'
          % (singles, len(uncovered)))

    print('')
    print('  ── THE UNCOVERED GROUPS, HER FOUR FAMILIES FIRST (decision 178\'s own order) ──')
    print('  Only the groups whose reason is LOST today are listed; a 401/404 already has a')
    print('  sentence and needs none of her words. Full list in the JSON below.')
    for key, entries in [kv for kv in ordered if kv[0] in dict(uncovered)][:40]:
        rank, label = priority_of(key)
        head = '  [%s] ' % label if label else '  '
        print('')
        print('%s%d site(s) · %s' % (head, len(entries), entries[0]['exception']))
        shown = key if key else '(no literal message)'
        print('    reason: %s' % shown[:300])
        codes = sorted({e['code'] for e in entries if e['code']})
        print('    code:   %s' % (', '.join(codes) if codes else '— none, so the web cannot tell it apart'))
        verdict, which = COVERAGE.get(
            entries[0]['status'], ('NOT COVERED', FALLS_TO_GENERIC)
        )
        print('    172: %s — %s' % (verdict, which))
        # 🔴 AND THE 180 MAP IS A SECOND, DIFFERENT QUESTION — SAID OUT LOUD, BECAUSE THE LINE
        # ABOVE READ AS A FALSE STATEMENT ON A REPAIRED SITE.
        #
        # «172: NOT COVERED — the reason is LOST» is true of decision 172's THIRTY-FOUR field
        # sentences and says nothing about decision 180's per-site map. A group that now carries a
        # code AND a sentence printed that line unchanged, so the report called a repaired site
        # lost — the «a gate that cannot see the repair reports the repair as the regression»
        # shape, one layer up in the REPORT rather than in the matcher.
        if codes:
            print(
                '    180: COVERED by code — the web renders its own sentence, keyed on %s'
                % ', '.join(codes)
            )
        else:
            print('    180: not coded yet — one `refusal(...)` wrap and one sentence')
        for e in entries[:6]:
            print('      %s:%d' % (e['file'], e['line']))
            print('        when: %s' % e['condition'][:160])
            if e['screens']:
                print('        screens: %s' % ', '.join(e['screens'][:4]))
            else:
                print('        screens: (no route resolved — reported, not guessed)')
        if len(entries) > 6:
            print('      … and %d more site(s)' % (len(entries) - 6))

    # ⛔ NOT WRITTEN BY DEFAULT, AND THAT IS DELIBERATE.
    #
    # The first version wrote 666 KB of generated JSON into `docs/` on every run. A committed
    # artifact derived from source is a second home for one fact, and the copy is the one that
    # drifts — this repository's own standing instruction is to RE-RUN a measurement rather than
    # recall it, and a stale 666 KB inventory in `docs/` is precisely the thing somebody reads
    # instead of re-running. So the printed report above is the deliverable, and the JSON is
    # written only when a caller asks for a path.
    json_at = None
    for i, a in enumerate(sys.argv):
        if a == '--json' and i + 1 < len(sys.argv):
            json_at = sys.argv[i + 1]
    payload = {
        'totalRefusals': len(refusals),
        'distinctReasons': len(groups),
        'groups': [
            {
                'reason': k,
                'exception': v[0]['exception'],
                'status': v[0]['status'],
                'siteCount': len(v),
                'codes': sorted({e['code'] for e in v if e['code']}),
                'priority': priority_of(k)[1],
                'sites': [
                    {
                        'file': e['file'],
                        'line': e['line'],
                        'condition': e['condition'],
                        'screens': e['screens'],
                    }
                    for e in v
                ],
            }
            for k, v in ordered
        ],
    }
    print('')
    if json_at:
        data = json.dumps(payload, ensure_ascii=False, indent=2).encode('utf-8')
        tmp = json_at + '.tmp'
        # Encode first, temp file, os.replace — `open(path, 'w')` truncates BEFORE the write, and
        # a raising encode leaves the file EMPTY. A recorded failure that happened anyway once.
        with open(tmp, 'wb') as fh:
            fh.write(data)
        os.replace(tmp, json_at)
        print('  full inventory written to %s (%d bytes)' % (json_at, len(data)))
    else:
        print('  %d group(s) in full are available with `--json <path>` — not written by default,'
              % len(payload['groups']))
        print('  because a committed copy of a measurement is the copy that goes stale.')
    print('')
    # This paragraph read «NOTHING IS BUILT FROM THIS. Decision 178 ruling 3: the owner
    # ratifies a sentence per group on an answer sheet first», and it was TRUE for five days.
    # Decision 180 WITHDREW 178 ruling 3 after reading the engineer's own measurement of the
    # sheet's size, and decision 191 then handed the writing to the engineer outright. So the
    # instruction that stood here forbade exactly the work message 68 §2 did WITH THIS CENSUS,
    # which is the stalest a sentence can get: a tool telling its own user not to use it.
    print('  ⮟ EVERY GROUP HERE CARRIES A CODE AND A SENTENCE (decisions 180 · 191). The uncoded')
    print('     budget is 0, so a NEW refusal without one fails this gate rather than reaching a')
    print('     reader as «حدث خطأ ما». Add it to DOMAIN_REFUSAL_CODES on both sides of the wire,')
    print('     write its Arabic from what the refusal IS, and register the sentence in')
    print('     docs/arabic-written-by-engineer.md — which is what keeps the words hers (180/4).')
    return 0



# ════════════════════════════════════════════════════════════════════════════════════════════════
# THE GATE — OWNER DECISIONS 178 RULING 4 AND 180.
#
# THE BUDGET MAY ONLY FALL. 435 measured on 30 November 2026, after message 64 §3 built the
# mechanism and converted 25 refusals — the four families the owner named as what a broker meets
# most (the password change, the import, sanctions screening, office registration) plus the ones
# §1 and §2 coded on their way past.
#
# 🔴 IT IS NOT ZERO, AND SAYING SO IS THE POINT OF THE FIGURE. Message 64 asked for zero; 435
# refusals in 393 groups still reach a reader as «حدث خطأ ما», and each needs a code AND a sentence
# written for its own site — 393 sentences, which is the size the engineer measured and reported
# before building. The MECHANISM is complete, so every remaining conversion is a one-line
# `refusal(...)` wrap plus a sentence: the next pass is mechanical rather than a design problem,
# and this figure is what makes its progress visible.
#
# ⚠️ AND THE FIGURE MOVED THE MOMENT THE MATCHER WAS TAUGHT THE NEW FORM. It read 448 at first,
# because it looked for `{ code: 'X' }` and the helper puts the code in its FIRST ARGUMENT — so
# every site this batch converted scored as uncoded while the gate read green. A gate that cannot
# see the repair is a gate that will report the repair as the regression.
#
# ════════════════════════════════════════════════════════════════════════════════════════════════
# 🔴 IT IS ZERO NOW — MESSAGE 68 §2, 6 DECEMBER 2026. And the paragraph above is KEPT as the
# record of why it was not, because the figure's whole value was making that visible.
#
# The last pass read **432 refusals in 391 groups**, and all 391 now carry a code with a sentence
# written for that site (384 new codes; four pairs of groups share one where the situation and the
# remedy are the same thing said twice, and two reuse a code that already existed). 432 throw
# sites across 103 files were wrapped.
#
# ⚠️ AND THE «BEFORE» FIGURE WAS 432 AND NOT THE 435 EVERY PREVIOUS REPORT CARRIED, FOR THE THIRD
# INSTANCE OF THIS FILE'S OWN BLINDNESS CLASS. The code test was `refusal\(` — CASE-SENSITIVE —
# and `license-gate.service.ts` imports the helper as `refusal as codedRefusal` because it owns a
# local `refusal(act, standing)` that composes the English. So message 67-B's three licence codes
# were counted as uncoded for a whole message: the gate was green, the codes were right, and the
# census said their reason was lost. First it was `{ code: 'X' }` against the first argument; then
# it was `@RequirePermissions(CONSTANT)` in the permission-mark spec; now it is an ALIAS. ⟶ The
# matcher reads any identifier ending in `refusal`/`Refusal`.
#
# ⛔ A BUDGET OF ZERO MEANS A NEW UNCODED 4xx FAILS BY NAME, which is the whole point of it being
# a figure rather than a wish. Raising it back is not a repair.
# ════════════════════════════════════════════════════════════════════════════════════════════════
UNCODED_BUDGET = 0

LOST_STATUSES = (400, 403, 422)

WEB_CODES_FILE = os.path.join(REPO, 'apps', 'web', 'lib', 'i18n', 'domain-refusal.ts')
API_CODES_FILE = os.path.join(
    REPO, 'apps', 'api', 'src', 'common', 'domain-refusal-codes.ts'
)
REGISTER_FILE = os.path.join(REPO, 'docs', 'arabic-written-by-engineer.md')


def _codes_in(path, const_name):
    """The codes declared in one `as const` array, comment-free.

    ⚠️ COMMENT-FREE, because both files QUOTE their codes in the prose explaining them — the
    comment-quotes-the-pattern class, which this repository has now hit nineteen times.
    """
    src = blank_comments(io.open(path, encoding='utf-8').read())
    at = src.find(const_name + ' = [')
    if at < 0:
        return None
    end = src.find('] as const', at)
    if end < 0:
        return None
    return [m.group(1) for m in re.finditer(r"'([^']*)'", src[at:end])]


def _register_sentences():
    """The dictionary KEYS and codes the engineer's register claims AS ROWS.

    ⚠️ THE FIRST CELL ONLY, and that is load-bearing rather than tidy. The register's own
    «كيف يُقرأ «الموضع»» section says the first column is the site — and its PROSE names ratified
    codes precisely in order to DISCLAIM them («⛔ و`INSURANCE_COMPANY_ALREADY_IN_DIRECTORY` ليست
    منّي», «⛔ هو ليس في هذا السجلِّ»). A matcher reading every backticked token in the file
    therefore read all six disclaimers as claims and reported a correct register as broken — which
    is the measured first result of the comparison below, and the reason it reads cells now.
    """
    if not os.path.exists(REGISTER_FILE):
        return None, None
    text = io.open(REGISTER_FILE, encoding='utf-8').read()
    keys, codes = set(), set()
    for line in text.split('\n'):
        if not line.startswith('|'):
            continue
        first = line.split('|')[1] if line.count('|') >= 2 else ''
        for tok in re.findall(r'`([A-Za-z][A-Za-z0-9_]*)`', first):
            (codes if tok[0].isupper() else keys).add(tok)
    return keys, codes


def _web_sentence_map():
    """`DOMAIN_REFUSAL_SENTENCE` as code -> key, plus the set declared RATIFIED.

    Read as TEXT for the reason every mirror in this repository is: `scripts/` has no import path
    into `apps/web`, and a second hand-written copy of either list is the copy that drifts.
    """
    if not os.path.exists(WEB_CODES_FILE):
        return None, None
    text = io.open(WEB_CODES_FILE, encoding='utf-8').read()
    # ⚠️ THE OPENING BRACE IS FOUND, NOT MATCHED IN ONE REGEX. The first version read
    # `Record<[^>]*>\s*=\s*\{` — and the moment the map grew past 54 entries `prettier` broke the
    # type parameters across three lines, so `[^>]*` could not span them and the gate reported
    # «DOMAIN_REFUSAL_SENTENCE is gone» about a file that had only been reformatted. A gate that
    # cannot survive its own repository's formatter is a gate that goes red on a correct tree.
    start = text.find('DOMAIN_REFUSAL_SENTENCE')
    if start < 0:
        return None, None
    brace = text.find('{', start)
    if brace < 0:
        return None, None
    end = text.find('\n};', brace)
    if end < 0:
        return None, None
    body_text = text[brace:end]
    pairs = dict(
        re.findall(r"^\s*([A-Z][A-Z0-9_]*):\s*\n?\s*'([a-zA-Z][A-Za-z0-9]*)'", body_text, re.M)
    )
    rat = re.search(
        r'RATIFIED_REFUSAL_SENTENCES:\s*readonly DomainRefusalCode\[\]\s*=\s*\[(.*?)\n\];',
        text,
        re.S,
    )
    ratified = set(re.findall(r"'([A-Z][A-Z0-9_]*)'", rat.group(1))) if rat else set()
    # NON-VACUITY, because an empty map would make every later check pass by reading nothing —
    # which is exactly how the missing comparison above went unnoticed for a whole message.
    if len(pairs) < 50:
        return None, None
    return pairs, ratified


def gate():
    problems = []
    # ⚠️ `collect_refusals` returns a PAIR — the entries and the classes it saw thrown. A first
    # version of this gate unpacked it as a list and died on `e['status']`.
    entries, _thrown = collect_refusals()
    groups = {}
    for e in entries:
        if e['status'] not in LOST_STATUSES:
            continue
        key = group_key(e)
        g = groups.setdefault(
            key,
            {
                'count': 0,
                'codes': set(),
                'where': f"{e['file']}:{e['line']}",
                # Carried so the FAILURE can name the sentence, not only the line — the file
                # and line alone send a reader to a `throw` whose reason is three lines up.
                'reason': e.get('reason') or e.get('message') or '',
            },
        )
        g['count'] += 1
        if e.get('code'):
            g['codes'].add(e['code'])
    uncoded_groups = [g for g in groups.values() if not g['codes']]
    uncoded = sum(g['count'] for g in uncoded_groups)
    coded = sum(g['count'] for g in groups.values() if g['codes'])

    print()
    print('  owner decisions 178 ruling 4 and 180 — the domain refusals, and their codes')
    print()
    print(f'  refusals in a status with no sentence (400/403/422)   {uncoded + coded:>4}')
    print(f'    carrying a code                                    {coded:>4}')
    print(f'    UNCODED — they reach a reader as «حدث خطأ ما»       {uncoded:>4}   budget {UNCODED_BUDGET}')
    print(f'    uncoded GROUPS, each needing its own sentence       {len(uncoded_groups):>4}')
    print()

    if uncoded > UNCODED_BUDGET:
        problems.append(
            f'{uncoded} uncoded refusals against a budget of {UNCODED_BUDGET}. Every 4xx a '
            'service raises with a reason the server knows must carry a `refusal(...)` code, or '
            'the reason is lost and the reader gets «حدث خطأ ما» (owner decisions 178/180).'
        )
        # ⚠️ AND IT NAMES THEM, which it did not until 6 December 2026. Proven by a plant: one
        # `refusal(...)` wrapper removed, and the gate answered «1 uncoded refusals against a
        # budget of 0» plus the rule — with no file, no line and no sentence, leaving the
        # developer to find it across 103 files. `check:load-error-way-forward` exists in this
        # repository to say that an error which does not name what to fix is a dead end, and a
        # gate's own output is held to its own standard. Capped, with the remainder counted, so
        # a large regression prints a list somebody can read.
        SHOW = 20
        for g in sorted(uncoded_groups, key=lambda x: x['where'])[:SHOW]:
            problems.append(
                '    uncoded: %s — %s'
                % (g['where'], ' '.join(g['reason'].split())[:96])
            )
        if len(uncoded_groups) > SHOW:
            problems.append(
                '    … and %d more uncoded group(s) not listed; re-run without `--check` for '
                'the full inventory.' % (len(uncoded_groups) - SHOW)
            )
    elif uncoded < UNCODED_BUDGET:
        problems.append(
            f'UNCODED_BUDGET is {UNCODED_BUDGET} and the measured figure is {uncoded}. The budget '
            'may only fall — tighten it in the same commit that earned it, or the next '
            'regression hides inside the gap.'
        )

    api_codes = _codes_in(API_CODES_FILE, 'DOMAIN_REFUSAL_CODES')
    web_codes = _codes_in(WEB_CODES_FILE, 'DOMAIN_REFUSAL_CODES')
    if api_codes is None:
        problems.append(f'DOMAIN_REFUSAL_CODES is gone from {API_CODES_FILE}')
    elif web_codes is None:
        problems.append(f'DOMAIN_REFUSAL_CODES is gone from {WEB_CODES_FILE}')
    else:
        print(f'  declared codes   api {len(api_codes):>3}   web {len(web_codes):>3}')
        missing_web = sorted(set(api_codes) - set(web_codes))
        missing_api = sorted(set(web_codes) - set(api_codes))
        if missing_web:
            problems.append(
                'the api declares code(s) the web has no sentence for, which render as a BLANK '
                'line on a screen: ' + ', '.join(missing_web)
            )
        if missing_api:
            problems.append(
                'the web has a sentence for code(s) the api does not declare — rot, and a reader '
                'can never reach it: ' + ', '.join(missing_api)
            )
        for shape in api_codes:
            if not re.fullmatch(r'[A-Z][A-Z0-9_]*', shape):
                problems.append(
                    f'«{shape}» is not a code: upper snake case, ASCII, no spaces, no full stop. '
                    'A code that reads as prose is the thing this whole mechanism replaces.'
                )

    keys, register_codes = _register_sentences()
    if keys is None:
        problems.append(
            'docs/arabic-written-by-engineer.md is missing. Decision 180 ruling 4 makes it the '
            'register the owner reads in her final walk, and a sentence built without a row in '
            'it is the one failure the amendment cannot survive.'
        )
    else:
        print(f'  register rows name {len(keys):>3} dictionary keys and {len(register_codes):>3} codes')
        # 🔴 AND THIS COMPARISON DID NOT EXIST UNTIL MESSAGE 68 §2, THOUGH THIS FILE'S OWN
        # DOCSTRING HAS CLAIMED IT SINCE IT BECAME A GATE: «3. EVERY ENGINEER-WRITTEN SENTENCE IS
        # IN THE REGISTER … and ⛔ no RATIFIED sentence is». What the code did was read the file
        # and PRINT two counts. So decision 180 ruling 4 — the one mechanism that keeps the words
        # the owner's rather than the engineer's — rested on a claim in a comment.
        #
        # ⚠️ The same class as message 66 §21, where `domain-refusal.ts` named
        # `domain-refusal-codes.test.ts` and there was no such file anywhere in the repository.
        # A comment asserting a check is not a check, and this one guarded the register.
        sentences, ratified = _web_sentence_map()
        if sentences is None:
            problems.append(
                'DOMAIN_REFUSAL_SENTENCE is gone from %s, so the register cannot be checked '
                'against it.' % WEB_CODES_FILE
            )
        else:
            engineers = [c for c in sentences if c not in ratified]
            unregistered = sorted(
                c for c in engineers
                if c not in register_codes and sentences[c] not in keys
            )
            claimed = sorted(
                c for c in ratified
                if c in register_codes or sentences.get(c) in keys
            )
            print(f'  engineer-written sentences {len(engineers):>3}   ratified {len(ratified):>3}')
            if unregistered:
                problems.append(
                    'decision 180 ruling 4: %d engineer-written refusal sentence(s) have no row in '
                    'docs/arabic-written-by-engineer.md, so the owner cannot read them in her final '
                    'walk: %s' % (len(unregistered), ', '.join(unregistered[:12])
                                  + (' …' if len(unregistered) > 12 else ''))
                )
            if claimed:
                problems.append(
                    "the engineer's register claims %d RATIFIED sentence(s), which makes it useless "
                    'for the one thing ruling 4 built it for: %s'
                    % (len(claimed), ', '.join(claimed))
                )
    print()

    for e in problems:
        print(f'  ERROR  {e}')
    if problems:
        print()
        return 1
    print('  ok     the uncoded count is at its budget, the two code lists agree in both')
    print('         directions, and the engineer-Arabic register is in place')
    print()
    return 0

if __name__ == '__main__':
    sys.exit(main())
