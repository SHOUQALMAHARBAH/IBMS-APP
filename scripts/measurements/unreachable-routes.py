# -*- coding: utf-8 -*-
"""Route-level reachability: every api route against every web client call.

    Usage:  python scripts/measurements/unreachable-routes.py <out.json>   (from the repo root)

IT IS A GATE. `ci.yml` runs `python scripts/measurements/unreachable-routes.py --check` DIRECTLY,
as the `frontend` step named *Screen pass — no route unreachable by path*.

CORRECTED TWICE on 2026-11-05, and the second correction is a precision one worth having: the first
pass at this header said the gate runs "through `npm run check:screen-pass`, which `ci.yml` calls".
`ci.yml` does NOT call that chain — it invokes six `npm run check:*` scripts and then these two
scripts directly as python steps. A reader following the wrong mechanism goes looking for a CI step
that does not exist. `check:screen-pass` is the LOCAL chain; the CI steps are separate and must be
kept in step with it by hand.

CORRECTED 2026-11-05, AND THE CLAIM THAT STOOD HERE IS THE FINDING. This header said "A MEASUREMENT,
NOT A GATE, and deliberately so. Nothing runs this automatically" — with a stated reason: it needed
four corrections before it stopped reporting working screens as unreachable, and a matcher with that
history does not belong behind a red build, because the first false red teaches everyone to ignore it.
That reasoning was good and the sentence became false when the script was wired into
`check:screen-pass`. A file that tells its reader it is harmless while CI fails on it is worse than
either state on its own, and this one is consulted precisely by somebody trying to find out why a
build went red.

The protection the old sentence was reaching for is the FLOORS and the two-directional budgets below,
not the absence of a gate. Read the OUTPUT rather than the count, and see IMPROVEMENTS § 1.44 for the
triaged findings and for the four false-positive classes so the next run starts ahead of this one.

Section 1.44 measured at CONTROLLER-PREFIX level and said so. Its blind spot is a controller whose
OTHER routes are called: `/sla` looked reachable because the policy routes are, while
`POST /sla/holidays` had no caller at all (that became 1.57). This is the finer grain.

Two false-positive classes had to be closed before any number here was worth reading:
  1. Auth routes go through the auth client, not `apiGet` and friends.
  2. A path built by concatenation (`/audit-trail${qs}`) normalises with a trailing wildcard the
     route does not have, so every filtered list read as uncalled.
"""
import io, os, re, json, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dead_helpers  # noqa: E402  — the blind spot below, made countable

API = 'apps/api/src'
WEB = ['apps/web/lib', 'apps/web/app', 'apps/web/components']
VERBS = ('Get', 'Post', 'Patch', 'Put', 'Delete')

# Reached by something other than the web app, and correctly so. Each is a decision, not an omission.
NOT_WEB_CALLABLE = {
    ('GET', ''), ('GET', 'health'), ('GET', 'health/db'),   # liveness probes
    ('POST', 'auth/sso/*/callback'),                        # invoked by the identity provider
    ('GET', 'orgs/resolve'),                                # subdomain resolution, infrastructure
}


# CLOSED BY A RULING — a route that is kept ONLY so that a caller of the old act is answered with
# a named refusal rather than a 404, and one route kept for the history it still writes. ⛔ This
# is not a budget by another name: each entry carries its reason, each is asserted below to EXIST
# in the api and to be addressed by NO web code, so an entry whose route was deleted, or whose
# button came back, fails by name.
#
# MODULE 10, 2026-12-25 («قرارات ٩ تشرين الأول» رقم ٤٣ · owner decision 223/2). The office follows
# a claim and no longer assesses, approves or settles one. The brief: «Close their write routes
# with a named refusal». A closed route has no button BY THE RULING — the capability is gone, and
# what remains is the sentence that says so.
CLOSED_BY_A_RULING = {
    ('POST', 'claims/*/registration'):
        'CLAIM_REGISTRATION_REPLACED_BY_SEND — sending to the company is `POST /claims/:id/sent`',
    ('POST', 'claims/*/assessment/submit'): 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
    ('POST', 'claims/*/assessment/adjuster-progress'): 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
    ('POST', 'claims/*/assessment/decision'): 'CLAIM_ASSESSMENT_NOT_THE_OFFICES_WORK',
    ('POST', 'claims/*/settlement'): 'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
    ('POST', 'claims/*/settlement/second-approve'): 'CLAIM_SETTLEMENT_NOT_THE_OFFICES_WORK',
    # CLOSED 2026-12-25 by owner decision 229 answer 9 («Yes: close the old route with a named
    # refusal»). Until then this entry read «NOT closed, and said so … question 9 of the module
    # 10 paper»; the question is answered and the route answers its refusal with its body unread.
    ('POST', 'claims/*/documents'):
        'CLAIM_DOCUMENT_ROUTE_REPLACED — a paper is uploaded through `POST /claims/:id/papers`',
    # NOT closed — live, and offered nowhere BY THE RULING. Owner decision 229 answer 12: the old
    # follow-up alert and its button «حلّ» go from the screens and its rows stay as history. The
    # route still resolves a row (the api's own tests drive it); what the ruling removed is the
    # button, so a button that comes back fails here by name.
    ('POST', 'claims/*/follow-up-alerts/*/resolve'):
        'decision 229 answer 12 — the alert and «حلّ» are off the screens; the rows are history',
    # NOT closed — live, and offered nowhere BY THE RULING (module 13 part 0 item 5: «شغِّل الكنس»
    # is removed from a policy's claim section). The nightly job runs the same sweep and the api's
    # own tests drive this route; a button that comes back fails here by name.
    ('POST', 'claims/follow-up-sweep'):
        'module 13 part 0 item 5 — «شغِّل الكنس» is off the screens; the nightly job runs the sweep',
}

TEMPLATE = re.compile(r'\$\{[^{}]*\}')


def norm(path):
    path = path.strip('/')
    path = re.sub(r':[A-Za-z0-9_]+', '*', path)
    # Collapse `${...}` INNERMOST-FIRST, repeatedly.
    #
    # A single non-greedy pass is wrong on a nested template, and the common shape in this codebase is
    # nested: `/dashboards/claims${qs ? `?${qs}` : ''}`. `[^}]*` stops at the inner `}` and leaves
    # ` : ''}` behind, so all six dashboards read as unreachable — the fourth false-positive class, and
    # the one that would have put six live screens in a findings list.
    for _ in range(10):
        collapsed = TEMPLATE.sub('*', path)
        if collapsed == path:
            break
        path = collapsed
    path = re.sub(r'\?.*$', '', path)
    # Anything left after a stray brace, quote, backtick or `$` is template debris, not a path.
    #
    # `$` matters and is subtle. The path ARGUMENT capture stops at the first backtick, and a nested
    # template contains one: `/dashboards/claims${qs ? `?${qs}` : ''}` is captured as
    # `/dashboards/claims${qs ? ` — an INCOMPLETE template, so the collapse above cannot touch it, and
    # what survives is `dashboards/claims$`. Splitting on `$` yields the stem, which is the route.
    #
    # Order is load-bearing: complete templates are collapsed FIRST, so `/customers/${id}/ubos` becomes
    # `customers/*/ubos` and never reaches this split. Splitting on `$` first would truncate it to
    # `customers` and hide every sub-resource in the codebase.
    for junk in ('{', '}', '$', chr(39), chr(34), chr(96)):
        path = path.split(junk)[0]
    path = re.sub(r'\*+', '*', path)
    return path.strip('/')


def api_routes():
    out = []
    verb_re = re.compile(r"@(" + '|'.join(VERBS) + r")\(\s*(?:'([^']*)')?\s*\)")
    for root, _, files in os.walk(API):
        for f in files:
            if not f.endswith('.controller.ts'):
                continue
            p = os.path.join(root, f)
            src = io.open(p, encoding='utf-8', errors='replace').read()
            # FAILURE MODE 6, found 2026-10-22 while triaging the 20: this took the FIRST
            # `@Controller` in the file, so a file declaring TWO gave every route the first
            # prefix. `provider/provider.controller.ts` is such a file — `provider/brokerage-offices`
            # at the top and `provider/insurance-companies` below it — and the symptom was the
            # BROKERAGE administrator route printed TWICE in the findings while the COMPANY one
            # never appeared under its own name. A reader chasing the second row would have gone to
            # the wrong controller for a route that is not there.
            #
            # Measured before fixing: exactly ONE file in the api declares more than one
            # `@Controller`, so this corrects two labels and moves no count — both rows stay
            # unreached by this matcher, for a reason recorded in the triage rather than here.
            #
            # Attribution is POSITIONAL: each route takes the nearest preceding prefix. The
            # alternative — one prefix per file — is what was wrong.
            prefixes = [(m.start(), m.group(1)) for m in
                        re.finditer(r"@Controller\(\s*'([^']*)'", src)]
            for vm in verb_re.finditer(src):
                verb, sub = vm.group(1), vm.group(2) or ''
                prefix = ''
                for at, value in prefixes:
                    if at < vm.start():
                        prefix = value
                    else:
                        break
                full = '/'.join(x for x in (prefix, sub) if x)
                out.append((verb.upper(), norm(full), p.replace('\\', '/')))
    return out


CALL = re.compile(
    r"(api(?:Get|PostFormData|Post|Patch|Put|Delete|FetchBlob)|authFetch|apiFetch|request)"
    r"\s*<[^>]*>\s*\(|"
    r"(api(?:Get|PostFormData|Post|Patch|Put|Delete|FetchBlob)|authFetch|apiFetch|request)\s*\("
)
PATHARG = re.compile(r"^\s*([`'\"])(.*?)\1", re.S)

# FAILURE MODE 5, found 2026-09-28: PATHARG is anchored at `^`, so it only matches a first
# argument that BEGINS with a quote. A ternary does not:
#
#     apiGet(
#       category
#         ? `/knowledge-base-articles?category=${encodeURIComponent(category)}`
#         : '/knowledge-base-articles',
#     )
#
# The match failed, the call was skipped, and the path counted as addressed by nothing. This
# pass is verb-AGNOSTIC so it usually survives — some other call POSTs the same path with a
# bare literal and the path reads as reached. The VERB-AWARE pass does not: it separates GET
# from POST, so a path POSTed with a literal and GET through a ternary reads as "GET
# unreachable". That produced two false positives, and one of them had been recorded in
# CLAUDE.md as a hand-CHECKED finding (`GET /knowledge-base-articles`).
#
# So scan the whole FIRST argument for path-like literals instead of requiring it to start
# with one. Bounded at the first top-level comma, because argument two is a request body and
# a string inside it is not a path.
_STRLIT = re.compile(
    r"([`'" + '"' + r"])((?:" + (chr(92) * 2) + r".|(?!" + chr(92) + r"1)[^" + (chr(92) * 2) + r"])*)" + chr(92) + r"1",
    re.S,
)


def first_arg_paths(text):
    """Every '/'-leading string literal in the first argument of a call whose '(' was consumed."""
    depth = 0
    end = len(text)
    for i, ch in enumerate(text):
        if ch in '([{':
            depth += 1
        elif ch in ')]}':
            if depth == 0:
                end = i
                break
            depth -= 1
        elif ch == ',' and depth == 0:
            end = i
            break
    return [m.group(2) for m in _STRLIT.finditer(text[:end]) if m.group(2).startswith('/')]


# FAILURE MODE 7, found 2026-10-22 and fixed 2026-10-23: A PATH BUILT IN A HELPER.
#
#     export function invitePathFor(organizationType, organizationId) {
#       switch (organizationType) {
#         case 'BROKERAGE_OFFICE':
#           return `/provider/brokerage-offices/${organizationId}/administrator`;
#         case 'INSURANCE_COMPANY':
#           return `/provider/insurance-companies/${organizationId}/administrator`;
#       }
#     }
#     export function inviteOrganizationAdministrator(...) {
#       return apiPost<InvitedAdministrator>(invitePathFor(organizationType, organizationId), input);
#     }
#
# The first argument is a FUNCTION CALL, so it contains no string literal at all and
# `first_arg_paths` returns nothing — both administrator routes read as addressed by nothing. That
# was reported as a finding and then disproved by hand, which is what register entry 113 records,
# and it is the same family as failure mode 5 (a ternary) one step further out: the path is in the
# file, just not in the argument.
#
# ONE LEVEL, DELIBERATELY. If the first argument is a bare call to a function DECLARED IN THE SAME
# FILE, that function's own body is scanned for path literals. Two levels is not attempted and
# cross-file resolution is not attempted, because each would need a real import graph and a matcher
# that has been wrong in BOTH directions does not get to grow a new way to be confidently right.
#
# AND WHAT IS STILL INVISIBLE IS COUNTED RATHER THAN IGNORED — see `UNRESOLVED_FIRST_ARGS`. A
# matcher that cannot see something must say so: silent blindness is the shape that produced four
# wrong measurements in this repository, and a declared gap is a different thing from a hidden one.
_HELPER_CALL = re.compile(r'^\s*([A-Za-z_$][\w$]*)\s*\(')

_HELPER_DECL = (
    r'(?:export\s+)?(?:async\s+)?function\s+%s\s*[(<]'
    r'|(?:export\s+)?const\s+%s\s*(?::[^=]*)?=\s*(?:async\s*)?[(<]'
)


def _balanced_body(src, start):
    """The text from the first `{` at or after `start` to its matching `}`."""
    opened = src.find('{', start)
    if opened == -1:
        return ''
    depth = 0
    for i in range(opened, len(src)):
        if src[i] == '{':
            depth += 1
        elif src[i] == '}':
            depth -= 1
            if depth == 0:
                return src[opened:i + 1]
    return ''


def helper_paths(src, name):
    """Path literals returned by a function of this name declared in this same file."""
    pattern = _HELPER_DECL % (re.escape(name), re.escape(name))
    decl = re.search(pattern, src)
    if not decl:
        return []
    body = _balanced_body(src, decl.end())
    if not body:
        return []
    return [m.group(2) for m in _STRLIT.finditer(body) if m.group(2).startswith('/')]


def resolve_first_arg_paths(src, after_paren):
    """Path literals for one client call: in the argument, else in a same-file helper it names.

    Returns `(paths, resolved)`. `resolved` is False only when NOTHING could be read — which is
    what `UNRESOLVED_FIRST_ARGS` reports, so the matcher's remaining blindness is a number on the
    report rather than an absence nobody can see.
    """
    direct = first_arg_paths(after_paren)
    if direct:
        return direct, True
    call = _HELPER_CALL.match(after_paren)
    if call:
        borrowed = helper_paths(src, call.group(1))
        if borrowed:
            return borrowed, True
    return [], False



def web_calls():
    """Verb-agnostic: every path STRING passed as the first argument of a client call.

    Verb-agnostic on purpose. Matching the verb too would need the caller's own helper name to map
    reliably onto a method, and `apiFetch`/`request` take it as an option. The question this answers
    is "does any web code address this path at all", which is 1.44's own question.
    """
    paths = set()
    dead_paths = set()
    unresolved = 0
    # THE BLIND SPOT, MADE COUNTABLE (2026-11-05). Body spans of every exported client helper that
    # nothing calls. A path addressed only from inside one of these is addressed by code no screen
    # can run — see `dead_helpers.py` for why answering that needs no call graph. Offsets line up
    # because that module blanks comments in place rather than deleting them.
    DEAD_SPANS = dead_helpers.dead_helper_spans()
    for base in WEB:
        for root, _, files in os.walk(base):
            if 'node_modules' in root or '.next' in root:
                continue
            for f in files:
                if not f.endswith(('.ts', '.tsx')):
                    continue
                src = io.open(os.path.join(root, f), encoding='utf-8', errors='replace').read()
                spans = DEAD_SPANS.get(os.path.abspath(os.path.join(root, f)), [])
                for m in CALL.finditer(src):
                    sink = dead_paths if dead_helpers.inside_any(spans, m.start()) else paths
                    # WAS `PATHARG.match(...)`, WHICH IS ANCHORED AT `^` AND READ ONLY AN ARGUMENT
                    # BEGINNING WITH A QUOTE. Failure mode 5 was fixed for the VERB-AWARE pass and
                    # left here, so this pass still could not see a ternary or a helper — it
                    # survived on being verb-agnostic (some sibling call POSTs the same path with a
                    # bare literal, so the path read as reached), which is luck rather than
                    # correctness. Both passes share one resolver now.
                    found, resolved = resolve_first_arg_paths(src, src[m.end():])
                    if not resolved:
                        unresolved += 1
                        continue
                    for raw in found:
                        p = norm(raw)
                        if not p:
                            continue
                        sink.add(p)
                        # Also record every wildcard-free stem, so a concatenated querystring or a
                        # sub-resource does not hide the parent route.
                        stem = p
                        while stem.endswith('*'):
                            stem = stem[:-1].strip('/')
                            if stem:
                                sink.add(stem)
    # A path addressed from BOTH a live call site and a dead helper is reached. Only the paths
    # nothing live addresses belong in the declared bucket.
    return paths, dead_paths - paths, unresolved


routes = api_routes()
paths, DEAD_ONLY_PATHS, UNRESOLVED_FIRST_ARGS = web_calls()
print('api routes       :', len(routes))
print('web path shapes  :', len(paths))
# DECLARED BLINDNESS. Every client call whose first argument yielded no path even after one level of
# helper resolution. These are calls this matcher CANNOT read, so any route only they address will be
# reported as unreachable and will be a false positive. Printed rather than suppressed: the brief's
# own instruction is that silent blindness is worse than a declared gap, and this repository has paid
# four times for a matcher that reported a clean nothing.
print('unreadable calls :', UNRESOLVED_FIRST_ARGS)

def segments_match(web, api):
    """Segment-by-segment, where a wildcard on EITHER side matches anything.

    The discard client posts to `/${collection}/${id}/discard`, so its leading segment is a variable
    too. Compared literally that never matches `claims/*/discard`, and every one of the four discard
    routes read as unreachable — the third false-positive class, and the one 1.44 named as the
    method's blind spot without generalising past it.
    """
    a, b = web.split('/'), api.split('/')
    if len(a) != len(b):
        return False
    return all(x == '*' or y == '*' or x == y for x, y in zip(a, b))


def _addresses(candidates, path):
    """Does any web path shape in `candidates` address this route?"""
    if path in candidates:
        return True
    # The web may address a LONGER path whose stem is this route.
    if any(c.startswith(path + '/') for c in candidates):
        return True
    return any(segments_match(c, path) for c in candidates)


def _addresses_a_closed_route(candidates, path):
    """Does web code address THIS closed route — not merely a sibling under the same stem?

    ADDED 2026-12-27 (module 13 part 0 item 5). `POST /claims/follow-up-sweep` lost its button
    and its client helper, and `_addresses` still answered «addressed»: the web's `claims/*`
    — an id in a template — wildcard-matches a two-segment route whose second segment is a WORD.
    For the general figure that looseness is deliberate (the discard client's leading segment is
    a variable). For a route declared CLOSED it makes the declaration unprovable either way, so
    here a web wildcard stands only for an api PARAMETER, never for an api literal.

    ⚠️ What this cannot see is stated rather than hidden: a client that builds a closed route's
    literal segment from a variable would pass. No closed route is addressed that way today.
    """
    if path in candidates:
        return True
    want = path.split('/')
    for c in candidates:
        have = c.split('/')
        if len(have) != len(want):
            continue
        if all(h == w or (h != '*' and w == '*') for h, w in zip(have, want)):
            return True
    return False


# `unreached` KEEPS ITS MEANING: no web code addresses the route at all, whether or not anything
# calls that code. Measured against every shape this matcher can see, live or dead, so the figure
# below is comparable with every earlier run and the budget does not move for a reclassification.
addressed = paths | DEAD_ONLY_PATHS

unreached = []
for verb, path, f in routes:
    if (verb, path) in NOT_WEB_CALLABLE:
        continue
    if _addresses(addressed, path):
        continue
    if (verb, path) in CLOSED_BY_A_RULING:
        continue
    unreached.append((verb, path, f))

by_file = {}
for verb, path, f in unreached:
    by_file.setdefault(f.replace('apps/api/src/modules/', ''), []).append(verb + ' /' + path)

print('')
print('UNREACHED:', len(unreached), 'routes across', len(by_file), 'controllers')
print('')
for f in sorted(by_file):
    print(f)
    for r in sorted(by_file[f]):
        print('    ', r)

# ---------------------------------------------------------------------------------------------
# THE SECOND FIGURE, AND WHY IT IS NOT FOLDED INTO THE FIRST.
#
# A route whose only client helper is one NOTHING CALLS is addressed by code no screen can run. It
# was counted REACHED here for as long as this script has existed, and the blind spot was recorded
# only in the comment further down — prose a reader of the output never sees. `updateInsurer` is the
# proven case: it addresses `PATCH /insurers/:id`, nothing in `apps/web` calls it, and that route
# appeared in NEITHER findings list while the office could not edit an insurer record at all.
#
# Gated SEPARATELY rather than merged, for the reason the controller count is: these are two
# different findings with two different fixes, and they move in opposite directions. "Nobody wrote a
# client" is answered by writing one. "The client exists and no screen calls it" is answered by
# wiring a control — and merging them would let one close while the other opens with the total
# unchanged.
dead_only = [
    (verb, path, f)
    for verb, path, f in routes
    if (verb, path) not in NOT_WEB_CALLABLE
    and _addresses(DEAD_ONLY_PATHS, path)
    and not _addresses(paths, path)
    # A route closed by a ruling has no button ON PURPOSE; it is asserted below in both
    # directions and is not «a client written with no control».
    and (verb, path) not in CLOSED_BY_A_RULING
]

print('')
print('ADDRESSED ONLY FROM A HELPER NOTHING CALLS:', len(dead_only), 'route(s)')
print('')
for verb, path, f in sorted(dead_only, key=lambda r: (r[2], r[1])):
    print('    %-7s /%-45s %s' % (verb, path, f.replace('apps/api/src/modules/', '')))

_positional = [a for a in sys.argv[1:] if not a.startswith('--')]
if _positional:
    io.open(_positional[0], 'w', encoding='utf-8').write(
        json.dumps({'routes': len(routes), 'unreached': by_file}, indent=1, ensure_ascii=False))

# ---------------------------------------------------------------------------- the ratchet
#
# Decision 34's fault (3): every capability a role holds must have a route to it. This is the
# BY-PATH half; `unreachable-routes-by-verb.py` carries the other nine, and the two numbers are
# gated separately because they are found by different matchers and a single total would hide one
# matcher breaking.
#
# ## A COUPLING THAT HAS TO BE SAID OUT LOUD
#
# This file has no `if __name__ == '__main__'` guard: `unreachable-routes-by-verb.py` IMPORTS it to
# borrow `api_routes()` and `segments_match()`, which runs this whole body. That sibling fakes
# `sys.argv` to `[origin, os.devnull]`, so `--check` is absent there and the branch below cannot
# fire inside it. If that ever changes, a `sys.exit(1)` here would kill the sibling's process and
# the sibling would report nothing while exiting non-zero — which reads like its own failure.
#
# ## WHAT A MOVE MEANS, IN BOTH DIRECTIONS
#
# UP means a new route nothing calls: a capability nobody can exercise. That class shipped here for
# weeks with every gate green — the insurer screens, the email mailbox, the customer import — which
# is why it is gated rather than surveyed.
#
# DOWN means one was closed or correctly reclassified, and the budget follows it so the improvement
# cannot be silently given back.
#
# Measured 2026-10-22: 530 api routes against 399 web path shapes, 20 unreached across 11
# controllers. Matched the screen-pass measurement document.
#
# ## 20 -> 18 AND 11 -> 10 ON 2026-10-23, AND THE INSTRUMENT MOVED, NOT THE CODEBASE
#
# Re-measured after FAILURE MODE 7 was fixed: 531 api routes (the one new route this batch added)
# against 402 web path shapes, **18 unreached across 10 controllers**. Both rows that left were the
# administrator invitations, whose path `invitePathFor()` returns and `apiPost` receives as a
# function call — reported as a finding on 2026-10-22, disproved by hand the same day, and recorded
# in `docs/deferred-register.md` entry 113 as **"the true by-path figure is 18 across 10"**. That
# entry also says the budgets were LEFT at 20 and 11 deliberately, because lowering a ratchet onto
# an uncorrected instrument is worse than holding it at a number whose error is written down. The
# instrument is corrected now, so the number follows — which is the whole reason the DOWN direction
# fails too.
#
# NOTHING WAS CLOSED TO EARN THIS. Two false positives were removed. That distinction matters to
# whoever reads these two numbers next: a drop here can mean a capability was connected OR that the
# matcher stopped being wrong, and only one of those is progress on decision 34's fault (3).
#
# 18 -> 16 ON 2026-10-23, AND THIS ONE IS THE OTHER KIND OF DROP — owner decision 43, the first time
# these two numbers have moved because something was WIRED rather than because the matcher stopped
# being wrong. `GET /retention-notices/register` (the extension register) and
# `GET /retention-archive/bases` now have readers on `/retention-disposal`. The distinction the
# paragraph above insists on is therefore live: that move was an instrument correction, this one is
# progress on decision 34's fault (3), and the two must not be read as the same event.
# 16 -> 14 in the next commit of the same batch: `GET /imports/customers/batches` and
# `.../batches/:id` — the durable customer-import report, which had been a RECORDED defect since
# 2026-10-02 ("THE DURABLE REPORT HAS NO SCREEN") rather than something this triage discovered.
# 14 -> 13, the last of decision 43's three commits: `DELETE /insurers/:id/financial-strength-rating`,
# decision 93's one control on a screen that already RENDERED the value it could not clear.
#
# AND MEASURING THAT MOVE FOUND A BLIND SPOT IN THIS SCRIPT ITSELF, reported in
# `scripts/measurements/dead-client-helpers.py` and NOT fixed here. The count fell to 13 the moment
# the CLIENT FUNCTION was written, with no screen calling it — because this pass reads the path out of
# every resolvable call including the one inside a helper's own declaration. So a route is counted
# REACHED as soon as a helper addresses it, whether or not anything calls that helper, and both
# figures are an UPPER BOUND on reachability. 19 of 337 route-addressing helpers are called by
# nothing; `updateInsurer` is the proven case — it addresses `PATCH /insurers/:id`, nothing calls it,
# and that route is in NEITHER findings list.
#
# FIXED 2026-11-05, AND THE FIGURE ABOVE WAS STALE WHEN FIXED: it was 20 of 346, not 19 of 337, and
# one of the 19 (`updateLanguagePreference`) was a FALSE POSITIVE — imported as
# `patchLanguagePreference`, so a name-only matcher read a live helper as dead. See
# `dead_helpers.py`, which resolves the alias exactly and declares the bias it takes when in doubt.
# It reads 19 of 346 by the end of this batch, because `InsurerEditPanel` became the first caller
# `updateInsurer` ever had — so one of the 20 is now genuinely live.
#
# THE BLIND SPOT IS A NUMBER NOW, in both passes, and `UNREACHED_BY_PATH_BUDGET` DELIBERATELY DID
# NOT MOVE. The 13 still means what it has always meant — no web code addresses this route at all —
# measured against every path shape this matcher can see, live or dead, so the figure stays
# comparable with every run recorded above. The new bucket is counted beside it rather than folded
# in, because "nobody wrote a client" and "the client exists and no screen calls it" have different
# fixes and can move in opposite directions.
#
# 🔴 13 -> 16 ON 2026-11-11, AND IT IS AN UP MOVE THAT IS OWED BACK. Module 1's legal-values table
# (OWNER DECISION 123) adds three routes with no web caller: `GET /legal-values`,
# `GET /legal-values/:code/history` and `POST /legal-values`. That is the UP direction this gate
# exists to catch — "a capability nobody can exercise" — and it is DELIBERATE rather than an
# oversight: message 35 §6 and message 36 §6 both say that no screen ships until the owner has
# ratified every Arabic string it would need, and eleven of those cells are still hers. The routes
# exist because decision 123's criteria 1, 2, 6 and 7 are about what an office ACCOUNT may and may
# not do, and a criterion with no path cannot be planted against — `legal-value.e2e-spec.ts` is
# what they are for.
#
# SO THIS IS A DEBT WITH A NAMED CREDITOR, not a reclassification. The screens are message 37, and
# when they land this number comes back to 13 — and the DOWN direction failing is what makes that
# true rather than hoped for. Raising it without that sentence would have been the exact thing the
# paragraph above forbids.
#
# 🔴 16 -> 17 ON 2026-11-14, AND THE CREDITOR IS ONE ARABIC WORD. `POST /rbac/permissions/:code/
# dismiss` is the second half of OWNER DECISION 131: «يعطيها لدور، أو يقرّر فيها» — the office
# decides by granting a code to a role, OR by ruling on it without granting. The FIRST half needs
# no control at all, because the grant is the existing matrix checkbox. The second needs a button,
# and the button needs a label.
#
# THE ROUTE IS BUILT, ENFORCED AND TESTED: gated on `role.update`, refused at 403 without it, and
# `new-permission-mark.e2e-spec.ts` drives it end to end — revoke the grant, the mark returns;
# dismiss, the mark clears. What it has no way in from is the SCREEN.
#
# ⛔ AND THE LABEL IS NOT OURS TO WRITE. OWNER DECISION 133 ratified every string this batch
# needed and does not contain one for this control; OWNER DECISION 125's rule is that a word is
# sliced from text already shipping ON THAT SAME SCREEN or it is hers, and the permission matrix
# ships nothing that means «the office looked at this and chose not to grant it». Searched: the
# nearest shipping candidates are «إخفاء الملاحظات» and «تجاهل دون», both from the screening
# screens, and borrowing either would put a word about screening notes on a permission decision.
#
# ⟶ So this is a DEBT WITH A NAMED CREDITOR exactly as the legal-values one was: one ratified word,
#   reported to the owner as an empty cell. The day it arrives the button lands and this comes back
#   to 16 — and the DOWN direction failing is what makes that true rather than hoped for.
#
# ⚠️ The alternative was to delete the route and let the mark clear only by granting. That would
# drop half of decision 131 to satisfy a gate, and leave an administrator who has decided NOT to
# grant a code with no way to say so — the mark would stay on it for ever.
#
# 17 -> 16 ON 2026-11-15, AND THE CREDITOR PAID. OWNER DECISION 134 ratified the label —
# «إزالة علامة جديدة» — so the button exists and `POST /rbac/permissions/:code/dismiss` has a
# way in from the permission matrix. The paragraph above said this number comes back to 16 the
# day the word arrives, and the DOWN direction is what made that a commitment rather than a
# hope: this gate FAILED on the commit that wired the button, naming the figure to lower.
#
# 🔴 16 -> 17 ON 2026-11-15, AND THE CREDITOR IS ONE ARABIC WORD AGAIN.
#
# `POST /rfqs/:id/article-15-d/evidence` is OWNER DECISION 139 ruling 4: «يسجّل الموظف
# المراسلة في سجل المراسلات ويربطها بالطلب ⟵ يزول الوسم». The route is BUILT, ENFORCED on
# `rfq.communication.log`, and e2e-tested in three directions — it clears the mark, it
# refuses WhatsApp/outbound/another customer, and the database refuses to un-clear it.
#
# ⛔ WHAT IT HAS NO WAY IN FROM IS THE SCREEN, and the reason is the same one that held the
# dismiss button for a batch: THE CONTROL NEEDS A LABEL AND NO RATIFIED ONE EXISTS.
# Measured 2026-11-15: «إرفاق المراسلة» ships nowhere; «إرفاق» ships only on the DOCUMENTS
# screens (`إرفاق مستند`), and decision 125's rule is that a word is sliced from text
# already shipping ON THAT SAME SCREEN or it is the owner's. Joining «إرفاق» to «المراسلة»
# is composing, which is the one thing that rule forbids.
#
# ⟶ A DEBT WITH A NAMED CREDITOR, reported as an empty cell. The day the word arrives the
#   control lands and this comes back to 16 — and the DOWN direction failing is what makes
#   that a commitment rather than a hope, exactly as it did for the dismiss button.
#
# ⚠️ The alternative was to leave the route out until the word existed. That would have left
# the mark «بلا إثبات» permanently unclearable — decision 139's whole second half — so the
# route ships and the control waits.
# 17 -> 16 ON 2026-11-16, AND THE CREDITOR PAID FOR THE SECOND TIME RUNNING. OWNER DECISION 143
# ratified «إرفاق المراسلة» — «إرفاق» off the documents screens, «المراسلة» off the plural on
# the request screen itself, and the proposal approved whole rather than composed by us. So
# `POST /rfqs/:id/article-15-d/evidence` has a way in: the button stands on an exemption 5
# marked «بلا إثبات», beside the candidates the server says may clear it.
#
# ⟶ THE DOWN DIRECTION FAILED ON THE COMMIT THAT WIRED IT, naming both figures to lower, which
#   is what turned the paragraph above's «this comes back to 16 the day the word arrives» from a
#   hope into a commitment — for the dismiss button on 2026-11-15 and for this one today.
#
# ⚠️ AND THE SAME COMMIT ADDED A ROUTE WITHOUT ADDING TO THIS LIST:
# `GET /rfqs/:id/article-15-d/evidence-options` is what fills the picker, and it is reached by
# `listArticle15DEvidenceOptions` in `rfq-api.ts`. A new route that is NOT declared here is the
# quiet direction — this gate would have caught it at 17 against a budget of 16.
# 🔴 16 -> 17 ON 2026-11-16, AND THE CREDITOR IS ONE ARABIC WORD AGAIN — THE THIRD TIME.
#
# `GET /documents/:id/content` is OWNER DECISION 142 criterion 1's «ويُقرأ كما صدر»: the stored
# certificate, back, byte-for-byte as it was issued, with its sha256 in a header so a caller can
# check rather than trust. It is built, enforced on `document.read` — the SAME code as the row
# beside it, because the bytes are the document and a separate code would let an office be
# configured so somebody may see that a certificate exists and not the certificate — and proven
# by e2e.
#
# What it has no way in from is the SCREEN, and the reason is the familiar one. The control is a
# download button and its label does not exist: «تنزيل» ships on NINE sibling screens
# (`policyDownloadCertificate`, `comparisonDownloadButton`, `recDownloadReportButton` …) and
# «الملف» ships on this very screen as `docColFile` — and decision 125's rule is that a word is
# sliced from text already shipping ON THAT SAME SCREEN or it is the owner's. Joining «تنزيل» to
# «الملف» is composing, which is the one thing that rule forbids.
#
# ⚠️ AND NO CRITERION OF HERS IS UNMET BY THE BUTTON'S ABSENCE, which is why the route ships
# rather than waiting. Criterion 3 asks that the STAMP show on the screen that displays the
# certificate — it does, beside the file name on `/documents`, and «صدرت والتجديد قيد الدراسة»
# is ratified so nothing was owed for it. Criterion 1 asks that the file be stored and readable
# back — it is, and the e2e hashes what comes back against what went in.
#
# ⟶ A DEBT WITH A NAMED CREDITOR, reported as an empty cell. The day the word arrives the control
#   lands and this comes back to 16 — and the DOWN direction failing is what makes that a
#   commitment rather than a hope, as it has been twice now.
# ✅ 17 -> 16 ON 2026-11-16, AND THE CREDITOR PAID FOR THE THIRD TIME RUNNING. OWNER DECISION
# 148 ratified «تنزيل الملف» — «تنزيل» off seven sibling buttons, «الملف» off this screen's own
# column heading, and the JOIN approved by her rather than composed by us, which is the one step
# decision 125 reserves to the owner. So `GET /documents/:id/content` has a way in: the button
# stands on a row whose bytes this system actually stored.
#
# ⟶ THE DOWN DIRECTION FAILED ON THE COMMIT THAT WIRED IT, naming both figures to lower — which
#   is what turns «this comes back when the word arrives» from a hope into a commitment, for the
#   dismiss button, the attach button and now this one.
# ✅ 16 -> 15 -> 14 ON 2026-12-02, AND THE FOURTH TIME THIS FIGURE HAS FALLEN ON THE COMMIT THAT
# EARNED IT. OWNER DECISIONS 135 and 138 build the two legal-values screens, which take THREE
# routes off this list between them:
#
#   * `GET /legal-values` and `POST /legal-values` gain `/office-legal-values` (decision 138) —
#     the screen the 2026-11-11 note below predicted would come, in these words: «It comes back
#     to 7 with the same commit that takes the routes back to 13.»
#   * and `GET /legal-values/:code/history` STAYS unreached, deliberately. A client for it was
#     written and removed the same hour, because the dead-only figure named it as «a client
#     function written with no control» and was right: the provider screen's table IS the dated
#     history, so nothing calls it. ⛔ The ROUTE stays because `legal-value.read`'s own shipped
#     description promises the whole history to an office calling the api, and deleting a route to
#     satisfy a gate about CLIENTS is the wrong half.
#
# ⚠️ SO THE THREE NEW PROVIDER ROUTES ARRIVE REACHED, which is why this falls rather than holding:
# `/provider-legal-values` calls all three of `GET|POST /legal-values/instrument` and
# `POST /legal-values/instrument/:id/correction` on the commit that adds them. A route and its
# control in one commit is the only arrangement this gate cannot complain about.
# ⟶ 14 -> 15 on 2026-12-15 (message 73-b row 21), and this one is a route that STAYS UNREACHED
#   DELIBERATELY — the same call as `GET /legal-values/:code/history` above, for a sharper reason.
#
#   `POST /sla/holidays/occasion` entered a moving occasion from its first day, and its service
#   writes `name: occasion.nameEn` — «Eid al-Fitr (day 1 of 4)», in ENGLISH. Owner decision 200
#   ruling 5 has an occasion's name read BESIDE a date it moved, which is why row 11 made the
#   Arabic name REQUIRED on `POST /calendar/holidays`. This route predates that and cannot satisfy
#   it, so a control calling it would write exactly the rows the coordinator reported seeing.
#
#   ⛔ So the WAY IN is not built, and that is the point rather than an omission: an office enters
#     a moving occasion through the declare form, which takes the date range and the office's own
#     Arabic name, and «what this year still owes» names the occasion and its length.
#   ⛔ And the ROUTE is not deleted to satisfy a gate about CLIENTS, which is the wrong half and is
#     this list's own recorded call one entry up. Retiring it is an api decision; until somebody
#     takes it, this line is where it is recorded.
# ⚠️ 15 → 12 IN MESSAGE 75 ROW 2, lowered in the commit that earned it. Owner
#    decision 204 ruling 2 put a screen on `insurers/:insurerId/form-templates`, whose three
#    routes had been reachable from nothing since the Q9 work — decision 170's «built and
#    hidden» — and `resolved`, her ruling's FALLBACK half, which the by-verb pass is what
#    found missing. ⛔ A ratchet may only FALL.
# 10 -> 3 on 2026-12-30, module 8 (decision 241, left from module 7 item 7): six old routes nothing
# called are deleted with their reasons in `docs/module-08-walk.md`, and
# `GET /legal-values/:code/history` has its screen on `/office-legal-values`. The three left map an
# insurer's official form for EVERY office (`insurer.form.map`). They are the company's own act,
# so they wait for the company's side of the system (module 19); the office's own copy is decision 204's.
# 3 -> 0 on 2027-01-02, closing 2 item 16 (ledger ط٣١٨): the provider keeps those forms, on
# `/provider-insurer-forms`.
UNREACHED_BY_PATH_BUDGET = 0

# The second figure. 9 here against 19 in the verb-aware pass, and the gap is the point: this pass is
# verb-agnostic, so a route reads as addressed whenever ANY verb on its path is called live —
# `PATCH /insurers/:id` is hidden here by `GET /insurers/:id` and is visible only in the sibling.
# So this number is the WEAKER of the two and must not be read as the size of the class.
# 9 -> 7 IN MESSAGE 79, lowered in the commit that earned it. `/settings/org-units` grew the
# control that brings a retired department or branch back, so `POST /admin/departments/:id/reactivate`
# and its branch sibling stop being addressed-only-from-a-dead-helper. ⚠️ AND THOSE TWO HELPERS SAID
# SO THEMSELVES — `user-admin-api.ts` declared them dead «until the design batch adds the control»
# and named this very budget as the reason they exist at all. ⛔ A ratchet may only FALL.
# 7 → 6 ON 2026-12-28 (module 15 item 6): the customer file's «أعد الفحص» calls `rerunScreening`,
# so `POST /kyc-records/:id/rescreen` is no longer addressed only from a helper nothing calls.
# ⚠️ Both route budgets fall by the same one. `POST /kyc-records/:id/schedule-review` STAYS in the
# bucket on purpose: a risk review records the next date with who and why, so nothing needs it.
# 6 → 5 IN MODULE 12's LEFTOVERS (owner decision 235 question ٢٣: «المسار الذي لا يستدعيه شيء
# يُحذَف»): `POST /kyc-records/:id/schedule-review` is DELETED — the route, its service method,
# its DTO and the client helper `scheduleReview` — so it left the bucket by leaving the api.
# 5 -> 4 on 2026-12-29, module 12 item 5: `POST /service-requests/:id/assign` has its screen —
# the hand-over panel on the customer-requests list calls `assignServiceRequest`.
# 4 -> 0 on 2026-12-30, module 8: the four helpers nothing called are gone.
DEAD_ONLY_BY_PATH_BUDGET = 0
# 11 -> 10 in the same move. `provider.controller.ts` leaves the list entirely, which is also the
# controller whose TWO `@Controller` prefixes failure mode 6 collapsed into one — so the file that
# produced both of this measurement's known defects is the file both fixes remove from the findings.
#
# 10 -> 8 on 2026-10-23: `retention-notice.controller.ts` and `retention-archive.controller.ts` each
# carried exactly ONE unreached route, so wiring two routes took two controllers off the list. That
# is why this count is gated separately — two routes and two controllers moving together is a
# different fact from two routes leaving one controller, and a single total cannot tell them apart.
# 8 -> 7: `legacy-import.controller.ts` carried exactly those two and nothing else.
# 7 -> 8 on 2026-11-11, and it is ONE controller rather than three: `legal-value.controller.ts`
# carries all three of module 1's unreached routes. That is why this count is gated separately from
# the route count — three routes arriving in one new controller is a different fact from three
# arriving across three, and a single total cannot tell them apart. It comes back to 7 with the same
# commit that takes the routes back to 13.
# 8 -> 9 on 2026-11-14: `rbac/controllers/rbac.controller.ts` joins the list with exactly ONE
# unreached route, decision 131's dismissal. ⚠️ Note what this pair of figures says that neither
# alone could: module 1's legal-values move added THREE routes in ONE new controller, and this adds
# ONE route to an OLD controller that was fully reached before. Same +1 on the route count, a
# different fact about the codebase. It comes back to 8 with the button.
# 9 -> 8 on 2026-11-15, with the same commit: `rbac/controllers/rbac.controller.ts` carried
# exactly ONE unreached route and leaves the list entirely, which is why both figures move
# together here. ⚠️ They did NOT have to: a controller keeping a second unreached route would
# have moved the route count and left this one at 9, which is the case this pair exists for.
# 8 -> 9 on 2026-11-15: `rfq/rfq.controller.ts` joins the list with exactly ONE unreached
# route, decision 139's evidence attachment. ⚠️ Note what the pair says that neither figure
# alone could: ONE route arrived in an OLD controller that was fully reached before, which is
# a different fact from three arriving in one new controller. It comes back to 8 with the
# same commit that takes the routes back to 16.
# 9 -> 8 on 2026-11-16, with the same commit: `rfq/rfq.controller.ts` carried exactly ONE
# unreached route and leaves the list entirely, which is why both figures move together again.
# ⚠️ They did NOT have to, and the pair is what says so: the new evidence-options route landed
# in that same controller, so had it been unreached the route count would have come back to 17
# while this one stayed at 9 — a different codebase from this one, and a single total could not
# tell them apart.
# 8 -> 9 ON 2026-11-16: `supporting-operations/document.controller.ts` joins the list, carrying
# decision 142's read-back route. It moves with the figure above and for the same one word.
# 9 -> 8: `supporting-operations/document.controller.ts` leaves the list with the route above.
# ⚠️ 8 → 7 IN MESSAGE 75 ROW 2, lowered in the commit that earned it: the
#    office-insurer-form controller has a caller now, and the controller count is gated
#    beside the route count because the two can move in opposite directions.
# 6 -> 1 on 2026-12-30, module 8, with the fall above.
UNREACHED_CONTROLLER_BUDGET = 0

# Blank is not zero, in BOTH tables. A route parser that breaks reports zero unreached (nothing to
# compare) and a web parser that breaks reports every route unreached — so the floor is on both
# sides, and the second failure is the one that looks like a catastrophe rather than a clean run.
_MINIMUM_API_ROUTES = 400
_MINIMUM_WEB_PATHS = 300

if '--check' in sys.argv:
    _fail = False
    if len(routes) < _MINIMUM_API_ROUTES:
        print('')
        print('unreachable-routes: REFUSED — only %d api route(s) parsed against a floor of %d. '
              'The controller matcher has drifted and "0 unreached" would be meaningless.'
              % (len(routes), _MINIMUM_API_ROUTES))
        _fail = True
    if len(paths) < _MINIMUM_WEB_PATHS:
        print('')
        print('unreachable-routes: REFUSED — only %d web path shape(s) parsed against a floor of '
              '%d. With the web side empty EVERY route reads as unreachable, which is a broken '
              'parser wearing the costume of a catastrophe.' % (len(paths), _MINIMUM_WEB_PATHS))
        _fail = True

    # BOTH DIRECTIONS of `CLOSED_BY_A_RULING`: the route still exists, and nothing offers it.
    _known = {(verb, path) for verb, path, _f in routes}
    for (verb, path), why in sorted(CLOSED_BY_A_RULING.items()):
        if (verb, path) not in _known:
            print('unreachable-routes: FAILED — CLOSED_BY_A_RULING names %s /%s, which is not a '
                  'route any more. Remove the entry.' % (verb, path))
            _fail = True
        elif _addresses_a_closed_route(addressed, path):
            print('unreachable-routes: FAILED — CLOSED_BY_A_RULING names %s /%s (%s) and web code '
                  'addresses that path. A closed route has no button; remove one or the other.'
                  % (verb, path, why))
            _fail = True
    print('closed by a ruling, each asserted : %d' % len(CLOSED_BY_A_RULING))

    if not _fail:
        if len(unreached) > UNREACHED_BY_PATH_BUDGET:
            print('')
            print('unreachable-routes: FAILED — %d route(s) addressed by no web code, against a '
                  'budget of %d.' % (len(unreached), UNREACHED_BY_PATH_BUDGET))
            print('A route nothing calls is a capability nobody can exercise. Build the way in, or '
                  'record the route as redundant surface — but do not leave a role holding a code '
                  'whose act it cannot reach.')
            print('Do NOT raise the budget.')
            _fail = True
        elif len(unreached) < UNREACHED_BY_PATH_BUDGET:
            print('')
            print('unreachable-routes: FAILED — only %d remain, so lower UNREACHED_BY_PATH_BUDGET '
                  'to %d.' % (len(unreached), len(unreached)))
            print('This half is what stops the ratchet becoming a ceiling.')
            _fail = True

        if len(dead_only) != DEAD_ONLY_BY_PATH_BUDGET:
            print('')
            print('unreachable-routes: FAILED — %d route(s) addressed ONLY from a helper nothing '
                  'calls, against a declared %d. Set DEAD_ONLY_BY_PATH_BUDGET to %d if that is the '
                  'intent.' % (len(dead_only), DEAD_ONLY_BY_PATH_BUDGET, len(dead_only)))
            print('Gated in BOTH directions: a rise is a client function written with no control, '
                  'and a fall is one that was wired or deleted — neither should be silent.')
            print('The verb-aware sibling carries the larger figure; read that one first.')
            _fail = True

        if len(by_file) != UNREACHED_CONTROLLER_BUDGET:
            print('')
            print('unreachable-routes: FAILED — %d controller(s) carry an unreached route, against '
                  'a declared %d. Set UNREACHED_CONTROLLER_BUDGET to %d if that is the intent.'
                  % (len(by_file), UNREACHED_CONTROLLER_BUDGET, len(by_file)))
            print('The controller count is gated beside the route count because the two can move '
                  'in opposite directions: closing two routes in one controller and opening two in '
                  'a fresh one leaves the total unchanged and is not the same codebase.')
            _fail = True

    if _fail:
        sys.exit(1)
    print('')
    print('unreachable-routes: at its declared budget — %d route(s) across %d controller(s), '
          'plus %d addressed only from a helper nothing calls.'
          % (UNREACHED_BY_PATH_BUDGET, UNREACHED_CONTROLLER_BUDGET, DEAD_ONLY_BY_PATH_BUDGET))
