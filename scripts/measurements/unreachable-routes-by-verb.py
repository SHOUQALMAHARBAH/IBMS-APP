# -*- coding: utf-8 -*-
"""A SECOND pass over IMPROVEMENTS § 1.44, closing the blind spot the first one declares.

`unreachable-routes.py` is verb-agnostic and says so in its own docstring: it answers "does any web
code address this path at all". That makes its count a LOWER BOUND, because a route whose path is
called with a different method reads as reachable. `POST /insurance-lines` is the case that exposed
it — the web calls `GET /insurance-lines` for a picker, so the POST looked covered while nothing
can add a line of business.

This pass pairs the helper with the method:

    apiGet -> GET        apiPost -> POST      apiPatch -> PATCH
    apiPut -> PUT        apiDelete -> DELETE  apiFetchBlob -> GET

WHAT IT DELIBERATELY DOES NOT DECIDE
------------------------------------
`apiFetch`, `authFetch` and `request` take the method as an option, so a path reached only through
one of those is reported as METHOD-UNKNOWN rather than as unreachable. Guessing would libel working
code, which is the mistake the first pass had to be corrected for four times. A METHOD-UNKNOWN row
is a question for a person, not a finding.

Run from the repo root. **IT IS A GATE**: `ci.yml` runs this script's `--check` directly, as the
`frontend` step named *Screen pass — no route unreachable by method*. Not through
`npm run check:screen-pass` — that is the LOCAL chain, and `ci.yml` names the two scripts itself.

CORRECTED 2026-11-05. This line said "A measurement, never a gate — the same reasoning as its
sibling", and the sibling's header carried the same claim in longer form. Both were true when
written and both became false when the scripts were wired into `check:screen-pass`. Two files
telling their reader they are harmless, while CI fails on them, is the worst version of a stale
claim: these are the files somebody opens to find out why a build went red.
"""
import io
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import importlib.util

spec = importlib.util.spec_from_file_location(
    'unreachable_routes',
    os.path.join(os.path.dirname(os.path.abspath(__file__)), 'unreachable-routes.py'),
)
base = importlib.util.module_from_spec(spec)

# The sibling has no `if __name__ == '__main__'` guard: importing it runs its whole
# report and then reads `sys.argv[1]`. Rather than edit a script whose output is the
# established record, borrow its functions with its own main body neutralised — argv
# faked so its final write has a target, and stdout swallowed so its report does not
# interleave with this one. Its FUNCTIONS are the contract being reused; its printing
# is not.
_argv, _stdout = sys.argv, sys.stdout
sys.argv = [spec.origin, os.devnull]
sys.stdout = io.StringIO()
try:
    spec.loader.exec_module(base)
finally:
    sys.argv, sys.stdout = _argv, _stdout

HELPER_METHOD = {
    'apiGet': 'GET',
    'apiPost': 'POST',
    # The multipart upload helper. Without this row the first multipart caller in the app reads as
    # no caller at all — `apiPost` matches its prefix and then fails on the required '('.
    'apiPostFormData': 'POST',
    'apiPatch': 'PATCH',
    'apiPut': 'PUT',
    'apiDelete': 'DELETE',
    'apiFetchBlob': 'GET',
}
OPAQUE = {'apiFetch', 'authFetch', 'request'}

# ---------------------------------------------------------------------------- the ratchet
#
# Decision 34's fault (3), the half the by-path pass is structurally blind to. Gated SEPARATELY from
# its sibling's figure rather than summed, because the two are found by different matchers: one total
# would let this matcher break (reporting 0) while the other rose by the same amount, and the gate
# would stay green across a real regression.
#
# Measured 2026-10-22: 530 api routes against 388 verb-aware web paths, 9 addressed by path but not
# by method, 0 reached only through an opaque helper. Matched the screen-pass measurement document.
MISSING_METHOD_BUDGET = 9

# THE THIRD FIGURE, ADDED 2026-11-05 — and this is the pass where the recorded case actually lands.
#
# A method addressed ONLY from inside a client helper nothing calls. Both passes counted these as
# reachable since they were written, because each reads the path and verb out of every resolvable
# call site INCLUDING the one inside the helper's own declaration. The blind spot was written down
# in a COMMENT in the sibling and in `dead-client-helpers.py` — prose a reader of the output never
# sees — while `--check` printed "at its declared budget" and nothing else.
#
# `PATCH /insurers/:id` is the proven case and it is HERE rather than in the sibling, which is why
# fixing only the by-path pass would have left it invisible: that pass is verb-agnostic, so
# `insurers/*` reads as addressed because `GET /insurers/:id` genuinely is. Separating GET from PATCH
# is this script's whole job, and it is the only one of the two that can see this row.
#
# Measured 2026-11-05: 535 api routes, 388 verb-aware web paths, 20 of 346 route-addressing client
# helpers called by nothing, 19 routes in this bucket — 18 by the end of the batch, see below.
#
# AND THE FIRST RUN OF IT DISPROVED A SPOT-CHECK THE INSTRUMENT HAD RECORDED ABOUT ITSELF.
# `dead-client-helpers.py` said `listSlaHolidays` "really is called by nothing ... and its route is
# still perfectly reachable, through that other helper". It is not: `getHolidayYear` addresses
# `GET /sla/holidays/year/:year`, a DIFFERENT route, so `GET /sla/holidays` is addressed by the dead
# helper alone. A hand spot-check of a route is only as good as whether the two paths were compared.
#
# 19 -> 18 IN THE SAME BATCH, AND THIS GATE FIRED ON THE AUTHOR WHO ADDED IT — which is the only kind
# of evidence that a two-directional ratchet works. `PATCH /insurers/:id` left the bucket because
# `InsurerEditPanel` is the first caller `updateInsurer` has ever had.
#
# IT IS THE *WIRED* KIND OF DROP, and the sibling's own history insists the two be told apart: a fall
# here can mean a control was built (progress) or that the matcher stopped being wrong (an instrument
# correction). This one is a control. The dead-helper figure moves with it — 20 of 346 becomes 19 of
# 346, because `updateInsurer` is simply no longer one of them. Both numbers move together on
# purpose; if only one moves, read the matcher before the code.
# ⚠️ 18 → 17 in message 74 row 8: `GET /sla/policies/statutory-places` is addressed by a
#    helper the durations screen calls, which resolved one of the inherited rows with it.
#    Lowered in the commit that earned it — this half is what stops the ratchet becoming
#    a ceiling.
# ⚠️ 17 → 15 IN MESSAGE 79, and it is the WIRED kind of drop, not a matcher correction:
#    `/settings/org-units` grew the control that brings a retired department or branch back, so
#    `POST /admin/departments/:id/reactivate` and `POST /admin/branches/:id/reactivate` leave the
#    bucket together. ⚠️ The sibling's figure falls by the same two (9 → 7), which is what this
#    file's own note above asks to be checked: if only one moves, read the matcher before the code.
# 15 → 14 ON 2026-12-28 (module 15 item 6): the customer file's «أعد الفحص» calls `rerunScreening`,
# so `POST /kyc-records/:id/rescreen` is no longer addressed only from a helper nothing calls.
# ⚠️ Both route budgets fall by the same one. `POST /kyc-records/:id/schedule-review` STAYS in the
# bucket on purpose: a risk review records the next date with who and why, so nothing needs it.
# 14 → 13 at the rebase of module 15 onto module 3: each lowered it by one from 15.
# 13 → 12 IN MODULE 12's LEFTOVERS (owner decision 235 question ٢٣): the route above is DELETED
# with its client helper, so both budgets fall by the same one again.
# 12 -> 11 on 2026-12-29, module 12 item 5: the same route as the by-path fall — the service
# request hand-over is called from its panel now.
# 11 -> 10 on 2026-12-29, module 18: `GET /renewal-cases/:id` has its record page now.
# 10 -> 5 on 2026-12-30, module 8 (decision 241, left from module 7 item 7): four client helpers
# nothing called are deleted with the routes that had no other reader.
DEAD_ONLY_METHOD_BUDGET = 5

# Blank is not zero, on both sides — see the sibling's floors for the argument, which applies
# identically here and for the same two failure shapes.
MINIMUM_API_ROUTES = 400
MINIMUM_VERB_AWARE_PATHS = 300


def web_calls_by_verb():
    """{path -> live methods}, {path -> methods reached only from a dead helper}, opaque paths.

    The second map is the blind spot this pass shared with the by-path one until 2026-11-05: the
    method was recorded from every resolvable call site INCLUDING the one inside a client helper's
    own declaration, so `PATCH /insurers/:id` counted as addressed by method while nothing in
    `apps/web` called `updateInsurer`. See `dead_helpers.py`.
    """
    by_path = {}
    dead_by_path = {}
    opaque_paths = set()
    dead_spans = base.dead_helpers.dead_helper_spans()
    for root_dir in base.WEB:
        for root, _, files in os.walk(root_dir):
            if 'node_modules' in root or '.next' in root:
                continue
            for f in files:
                if not f.endswith(('.ts', '.tsx')):
                    continue
                src = io.open(
                    os.path.join(root, f), encoding='utf-8', errors='replace'
                ).read()
                spans = dead_spans.get(os.path.abspath(os.path.join(root, f)), [])
                for m in base.CALL.finditer(src):
                    helper = m.group(1) or m.group(2)
                    sink = dead_by_path if base.dead_helpers.inside_any(spans, m.start()) else by_path
                    # EVERY path literal in the first argument, not just one anchored at its
                    # start. `base.PATHARG` requires the argument to BEGIN with a quote, which
                    # a ternary does not -- and this pass is where that matters, because it
                    # separates GET from POST: a path POSTed with a bare literal and GET
                    # through a ternary read as "GET unreachable". Two false positives came
                    # from that, one of them recorded as a hand-checked finding. See FAILURE
                    # MODE 5 in unreachable-routes.py.
                    #
                    # AND ONE LEVEL OF HELPER INDIRECTION — `base.resolve_first_arg_paths` rather
                    # than `base.first_arg_paths`, so both passes share ONE resolver. They did not
                    # before: failure mode 5 was fixed here and left in the by-path pass, and
                    # failure mode 7 (a path returned by a same-file helper, `invitePathFor`) was
                    # then fixed there and would have been left here. Two passes with two different
                    # resolvers can disagree about whether a path is addressed at all, which is the
                    # one thing that must not vary between them: their whole division of labour is
                    # that this one separates GET from POST over the SAME set of addressed paths.
                    found, _resolved = base.resolve_first_arg_paths(src, src[m.end():])
                    for raw in found:
                        path = base.norm(raw)
                        if not path:
                            continue
                        # `/cheques${query(input)}`: the query is glued to the last segment, so the
                        # path is the segment. A wildcard that IS a segment (`/cheques/*`) stays.
                        # The by-path pass has read it so since 2026-12; this one had not, and
                        # module 8's `GET /cheques` showed it.
                        if path.endswith('*') and not path.endswith('/*'):
                            path = path[:-1]
                        if helper in OPAQUE:
                            # An opaque call stays opaque wherever it sits: the method is unknown,
                            # so "unknown AND dead" is not a sharper claim than "unknown".
                            opaque_paths.add(path)
                            continue
                        method = HELPER_METHOD.get(helper)
                        if method:
                            sink.setdefault(path, set()).add(method)
    return by_path, dead_by_path, opaque_paths


def main():
    routes = base.api_routes()
    by_path, dead_by_path, opaque = web_calls_by_verb()

    # The first pass's own answer, so the delta is visible rather than asserted. Dead paths are
    # included for the same reason they are there: "the first pass already reports this one" has to
    # mean the same thing in both scripts, or the two disagree about which rows each one owns.
    path_only = set(by_path) | set(dead_by_path) | opaque

    missing_method = []
    unknown_method = []
    dead_only_method = []
    for method, path, controller in routes:
        # A route closed by a ruling has no button ON PURPOSE. The sibling asserts each one in both
        # directions (it exists; no web code addresses it), so it is not «a verb nobody calls»
        # here — `POST /claims/follow-up-sweep` read as one the day its button was removed,
        # because `GET /claims/:id` shares its shape (module 13 part 0 item 5).
        if (method, path) in base.CLOSED_BY_A_RULING:
            continue
        matched_paths = [w for w in path_only if base.segments_match(w, path)]
        if not matched_paths:
            continue  # the first pass already reports this one
        methods = set()
        dead_methods = set()
        opaque_hit = False
        for w in matched_paths:
            methods |= by_path.get(w, set())
            dead_methods |= dead_by_path.get(w, set())
            if w in opaque:
                opaque_hit = True
        row = (method, path, controller)
        if method in methods:
            continue
        # THE NEW ROW, and it is checked BEFORE the two older buckets. A method addressed only from
        # inside a helper nothing calls is a sharper finding than "not addressed by method": the
        # client exists, so the fix is a control rather than a client.
        if method in dead_methods:
            dead_only_method.append(row)
            continue
        (unknown_method if opaque_hit else missing_method).append(row)

    print('api routes                :', len(routes))
    print('web paths (verb-aware)    :', len(by_path))
    print('web paths (opaque helper) :', len(opaque))
    print()
    print(
        'ADDRESSED BY PATH BUT NOT BY METHOD: %d routes — these are ADDITIONAL to the'
        % len(missing_method)
    )
    print('first pass, which counts them as reachable.')
    print()
    for method, path, controller in sorted(missing_method, key=lambda r: (r[2], r[1], r[0])):
        print('    %-6s /%s' % (method, path))
        print('           %s' % controller)
    print()
    print(
        'ADDRESSED ONLY FROM A HELPER NOTHING CALLS: %d route(s) — the client exists and no'
        % len(dead_only_method)
    )
    print('screen calls it, so the fix is a CONTROL, not a client function.')
    print()
    for method, path, controller in sorted(dead_only_method, key=lambda r: (r[2], r[1], r[0])):
        print('    %-6s /%s' % (method, path))
        print('           %s' % controller)
    print()
    print(
        'METHOD UNKNOWN (reached only through apiFetch/authFetch/request): %d — a question,'
        % len(unknown_method)
    )
    print('not a finding.')
    for method, path, controller in sorted(unknown_method, key=lambda r: (r[2], r[1], r[0])):
        print('    %-6s /%s   (%s)' % (method, path, controller))

    if '--check' not in sys.argv:
        return 0

    if len(routes) < MINIMUM_API_ROUTES:
        print()
        print('unreachable-routes-by-verb: REFUSED — only %d api route(s) parsed against a floor '
              'of %d. The controller matcher has drifted.' % (len(routes), MINIMUM_API_ROUTES))
        return 1
    if len(by_path) < MINIMUM_VERB_AWARE_PATHS:
        print()
        print('unreachable-routes-by-verb: REFUSED — only %d verb-aware web path(s) against a '
              'floor of %d. With the web side empty every route reads as method-unreachable, which '
              'is a broken parser wearing the costume of a catastrophe.'
              % (len(by_path), MINIMUM_VERB_AWARE_PATHS))
        return 1

    dead_actual = len(dead_only_method)
    if dead_actual > DEAD_ONLY_METHOD_BUDGET:
        print()
        print('unreachable-routes-by-verb: FAILED — %d route(s) addressed ONLY from a helper '
              'nothing calls, against a budget of %d.' % (dead_actual, DEAD_ONLY_METHOD_BUDGET))
        print('A route in this bucket has a client function and no control: writing another client '
              'function will not move it. Wire a screen to the one that exists, or delete it.')
        print('Do NOT raise the budget.')
        return 1
    if dead_actual < DEAD_ONLY_METHOD_BUDGET:
        print()
        print('unreachable-routes-by-verb: FAILED — only %d remain, so lower '
              'DEAD_ONLY_METHOD_BUDGET to %d.' % (dead_actual, dead_actual))
        print('This half is what stops the ratchet becoming a ceiling.')
        return 1

    actual = len(missing_method)
    if actual > MISSING_METHOD_BUDGET:
        print()
        print('unreachable-routes-by-verb: FAILED — %d route(s) addressed by path but NOT by '
              'method, against a budget of %d.' % (actual, MISSING_METHOD_BUDGET))
        print('These are INVISIBLE to the by-path pass, which counts them as reachable because a '
              'sibling verb on the same path is called. That is how `PATCH /customers/:id` shipped '
              'with no caller the day after the by-path measurement was taken — and it made a '
              'statutory correction request impossible to close.')
        print('Do NOT raise the budget.')
        return 1
    if actual < MISSING_METHOD_BUDGET:
        print()
        print('unreachable-routes-by-verb: FAILED — only %d remain, so lower '
              'MISSING_METHOD_BUDGET to %d.' % (actual, actual))
        print('This half is what stops the ratchet becoming a ceiling.')
        return 1

    print()
    print('unreachable-routes-by-verb: at its declared budgets — %d addressed by path but not by '
          'method, %d addressed only from a helper nothing calls.'
          % (MISSING_METHOD_BUDGET, DEAD_ONLY_METHOD_BUDGET))
    return 0


if __name__ == '__main__':
    sys.exit(main())
