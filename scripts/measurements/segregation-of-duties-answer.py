# -*- coding: utf-8 -*-
"""🔴 FOR EVERY MAKER/CHECKER PAIR: DOES ONE SEEDED ROLE HOLD BOTH HALVES?

    python scripts/measurements/segregation-of-duties-answer.py              # the table
    python scripts/measurements/segregation-of-duties-answer.py --self-test  # prove it can move

## WHY THIS EXISTS, AND WHY IT IS A MEASUREMENT RATHER THAN A GATE

`docs/deferred-register.md` has carried this question as «owed to module 1» since the maker/checker
registry was built, and message 68 §3 states the consequence of not answering it:

    **Until it is computed nothing may claim the system enforces separation of duties.**

That sentence is exact. The registry, the eighteen CHECK constraints and `assertDifferentActors`
all enforce **the same PERSON cannot do both halves**. Not one of them says anything about whether
the same ROLE may — and a role whose holders can perform both halves is an office where separation
of duties rests entirely on there being two people in it. Two people with one role is not
segregation; it is a staffing accident.

## ⛔ IT CHANGES NOTHING AND IT IS NOT A GATE, WHICH IS THE OWNER'S OWN INSTRUCTION

«Do **not** change any role's grants; report.» A role holding both halves is not automatically a
defect — decision 131 makes grants the OFFICE's, and several pairs are deliberately one role's work
in both halves (a manager reviews and approves; `needs-assessment.approve` is on BOTH sides of the
pair decision 193 ruling 1 added, and the DUTY-SEGREGATION MODE is what decides it per office).
⟶ So this prints the answer and names which, and the decision about any row is hers.

## HOW IT COUNTS, DECLARED HERE RATHER THAN RESTATED ANYWHERE

  * THE PAIRS come from `apps/api/src/common/maker-checker-pairs.config.ts`, read as TEXT —
    `scripts/` has no import path into the api, and a second hand-written list is the copy that
    drifts.
  * THE GRANTS come from `apps/web/e2e/fixtures/role-permissions.ts`, which is GENERATED FROM THE
    SEEDED DATABASE. ⛔ Not `packages/db/prisma/seed-data/permissions.ts`, which is the seed's
    INPUT: message 67-D measured a grant that the input no longer gives and the database still
    held, so the input would answer a different question from the one asked here.
  * A ROLE HOLDS A HALF if the code is in its grant list. Both halves in one role is a hit.

⚠️ AND THE TWELVE ARE THE SEEDED ROLES OF THE DEMO OFFICE. A real new office gets
`OFFICE_ADMINISTRATOR` and nothing else (decision 131), so this answers «what does the ready-made
grid do» and not «what will every office do». That is stated in the output rather than implied.
"""
import io
import os
import re
import sys

for _s in (sys.stdout, sys.stderr):
    try:
        _s.reconfigure(encoding='utf-8')
    except (AttributeError, OSError):
        pass

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
PAIRS_FILE = os.path.join(REPO, 'apps', 'api', 'src', 'common', 'maker-checker-pairs.config.ts')
GRANTS_FILE = os.path.join(REPO, 'apps', 'web', 'e2e', 'fixtures', 'role-permissions.ts')


def strip_comments(src):
    return re.sub(r'//[^\n]*', '', re.sub(r'/\*[\s\S]*?\*/', '', src))


def read_pairs(text):
    """Every registry entry's entity, label, constraint and its two permissions."""
    body = strip_comments(text)
    out = []
    for block in re.findall(r'\{\s*(entityType:[\s\S]*?)\n  \},', body):
        def field(name):
            m = re.search(r"\b%s:\s*'([^']*)'" % name, block)
            return m.group(1) if m else None
        entity = field('entityType')
        if entity is None:
            continue
        out.append({
            'entity': entity,
            'label': field('pairLabel'),
            'constraint': field('dbCheckConstraint'),
            'maker': field('makerPermission'),
            'checker': field('checkerPermission'),
        })
    return out


def read_grants(text):
    """role -> the set of codes it is GRANTED, from the generated fixture.

    ⚠️ BOTH QUOTE STYLES, AND THE FILE REALLY USES BOTH. `prettier` leaves the generator's
    double-quoted role KEYS alone and normalises the code strings inside each array to SINGLE
    quotes — so `"([^"]+)"` finds every role and not one of its codes. The first version did
    exactly that and reported «0 of 17 pairs have a role holding both halves», which is the most
    reassuring possible way to measure nothing: it read twelve roles, passed the non-vacuity
    floor, and gave every one of them an empty grant set.
    ⟶ This repository's recorded quote-style blindness (message 65 §15), in reverse.
    """
    m = re.search(r'ROLE_PERMISSIONS: Record<[^=]*=\s*\{([\s\S]*?)\n\};', text)
    if m is None:
        return {}
    out = {}
    for role, codes in re.findall(r'["\']([A-Z_]+)["\']:\s*\[([\s\S]*?)\]', m.group(1)):
        out[role] = set(re.findall(r'["\']([a-z][a-z0-9.\-]*)["\']', codes))
    return out


def measure(pairs_text, grants_text):
    pairs = read_pairs(pairs_text)
    grants = read_grants(grants_text)
    rows = []
    for p in pairs:
        both = sorted(
            r for r, codes in grants.items()
            if p['maker'] in codes and p['checker'] in codes
        )
        rows.append((p, both))
    return pairs, grants, rows


def report():
    pairs_text = io.open(PAIRS_FILE, encoding='utf-8').read()
    grants_text = io.open(GRANTS_FILE, encoding='utf-8').read()
    pairs, grants, rows = measure(pairs_text, grants_text)

    # NON-VACUITY FIRST, BOTH SIDES. A matcher that stops matching reports «no role holds both
    # halves of anything», which is the most reassuring possible way to measure nothing.
    if len(pairs) < 15 or len(grants) < 10:
        print('segregation-of-duties-answer: REFUSED — read %d pair(s) and %d role(s), which is '
              'below the floor this answer is only meaningful above. The matcher is broken, not '
              'the grid.' % (len(pairs), len(grants)))
        return 1
    """
    ⚠️ A PAIR WITH NO PERMISSION ON ONE SIDE IS REPORTED, NOT REFUSED — AND THE FIRST VERSION
    REFUSED, WHICH WAS WRONG ABOUT A REGISTRY THAT IS RIGHT.

    `AccessRecertificationItem`'s maker is the SUBJECT of the review, and the registry's own
    header says what that means: *«no permission exists and none CAN — a person does not need a
    grant to be the one whose access is reviewed»*. So «does one role hold both halves» has no
    answer there because the question does not apply, which is a different thing from a gap.

    ⛔ Refusing the whole run on it would have made this measurement unobtainable for the
    seventeen pairs the question DOES apply to — and that is how the question stayed unanswered.
    """
    not_applicable = [p for p in pairs if not p['maker'] or not p['checker']]
    answerable = [p for p in pairs if p['maker'] and p['checker']]
    rows = [r for r in rows if r[0]['maker'] and r[0]['checker']]
    if len(answerable) < 15:
        print('segregation-of-duties-answer: REFUSED — only %d pair(s) carry a permission on both '
              'sides, which is below the floor. The matcher is broken, not the registry.'
              % len(answerable))
        return 1

    print()
    print('  SEPARATION OF DUTIES — DOES ONE SEEDED ROLE HOLD BOTH HALVES OF A PAIR?')
    print('  docs/deferred-register.md, owed to module 1. MEASURE AND REPORT ONLY.')
    print()
    print('  pairs in the registry              %3d' % len(pairs))
    print('    the question applies to          %3d' % len(answerable))
    for p in not_applicable:
        print('    NOT APPLICABLE  %-46s %s' % (
            p['constraint'] or p['entity'],
            'the maker is the SUBJECT of the review — no code exists and none can'
            if not p['maker'] else 'no checker code recorded',
        ))
    # AND THE GRANT TOTAL IS PRINTED BESIDE THE ROLE COUNT, because the first version printed
    # neither and its own «0 of 17» was indistinguishable from twelve roles holding nothing.
    print('  seeded roles read from the fixture %3d   (the DEMO office; a real new office gets'
          % len(grants))
    print('                                           OFFICE_ADMINISTRATOR alone — decision 131)')
    print('  grants read across those roles   %4d' % sum(len(c) for c in grants.values()))
    same = [r for r in rows if r[1]]
    print('  pairs where ONE role holds both    %3d' % len(same))
    print('  pairs where NO role holds both     %3d' % (len(rows) - len(same)))
    print()
    print('  %-52s %-56s %s' % ('PAIR (the DB CHECK constraint)', 'maker -> checker permission', 'roles holding BOTH'))
    print('  %s' % ('-' * 150))
    for p, both in sorted(rows, key=lambda r: (not r[1], r[0]['constraint'] or '')):
        perms = '%s -> %s' % (p['maker'], p['checker'])
        if p['maker'] == p['checker']:
            perms = '%s (ONE code, both halves)' % p['maker']
        print('  %-52s %-56s %s' % (
            (p['constraint'] or p['entity'])[:52],
            perms[:56],
            ', '.join(both) if both else '— none —',
        ))
    print()
    print('  ⟶ THE ANSWER, AND IT IS NOT «YES» OR «NO» FOR THE WHOLE SYSTEM.')
    print('    %d of %d pairs have at least one seeded role whose holders can perform BOTH halves.'
          % (len(same), len(rows)))
    print('    For those, segregation rests on the office having TWO PEOPLE in that role — which is')
    print('    what `assertDifferentActors` and the %d CHECK constraints enforce, and all they do.'
          % sum(1 for p in pairs if p['constraint']))
    print('    ⛔ NOTHING HERE IS CHANGED. Grants are the office\'s (decision 131), and several of')
    print('    these pairs are deliberately one role in both halves — a manager reviews and')
    print('    approves, and the office\'s DUTY-SEGREGATION MODE is what decides whether one person')
    print('    may. The decision about any row is the owner\'s.')
    print()
    return 0


def self_test():
    """Prove the figures MOVE — a column that cannot be made to move is not a measurement."""
    pairs_text = io.open(PAIRS_FILE, encoding='utf-8').read()
    grants_text = io.open(GRANTS_FILE, encoding='utf-8').read()
    _p, _g, rows = measure(pairs_text, grants_text)
    base = sum(1 for r in rows if r[1])
    failures = []

    # 1. REMOVE a code from every role: no pair can then have a role holding both halves.
    #    Done IN MEMORY, so a failing self-test cannot leave the tree dirty.
    victim = None
    for p, both in rows:
        if both:
            victim = p['checker']
            break
    if victim is None:
        failures.append('no pair currently has a role holding both halves, so the plant below '
                        'would prove the parser reads a list and not that the answer is true of '
                        'anything. REPORTED rather than passed.')
    else:
        # ⚠️ QUOTE-AGNOSTIC, because the plant itself got this wrong first: it replaced
        # `"code",` and the fixture writes its codes in SINGLE quotes, so the plant changed
        # nothing and the self-test reported «the grant side is not being read» about a reader
        # that was working. A plant that cannot plant is worse than no plant — it accuses the
        # measurement of the self-test's own defect.
        planted = re.sub(r'["\']%s["\'],?' % re.escape(victim), '', grants_text)
        _p2, _g2, rows2 = measure(pairs_text, planted)
        after = sum(1 for r in rows2 if r[1])
        if after >= base:
            failures.append('removing «%s» from every role left the both-halves count at %d '
                            '(was %d) — the grant side is not being read' % (victim, after, base))
        else:
            print('  ok   removing «%s» from every role moved the count %d -> %d'
                  % (victim, base, after))

    # 2. BREAK the pairs file: the floor must refuse rather than report a clean nothing.
    _p3, _g3, rows3 = measure('export const MAKER_CHECKER_REGISTRY = [];', grants_text)
    if rows3:
        failures.append('an empty registry still produced %d row(s)' % len(rows3))
    else:
        print('  ok   an empty registry produces no rows, and the floor in report() refuses it')

    print()
    if failures:
        for f in failures:
            print('  FAIL %s' % f)
        return 1
    print('  self-test: the figures move with both of their inputs')
    return 0


if __name__ == '__main__':
    sys.exit(self_test() if '--self-test' in sys.argv else report())
