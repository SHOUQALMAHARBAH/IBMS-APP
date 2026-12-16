# -*- coding: utf-8 -*-
"""DEFERRED ITEMS WITH NO REASON LEFT TO WAIT — message 74 row 9e.

## 🔴 THE REGISTER'S OWN RULE, APPLIED TO THE REGISTER

`docs/deferred-register.md` opens with the owner's standing instruction: a list «derived from the
code and not from memory … Measured, not recalled — because deferred work that lives in someone's
head is not deferred, it is forgotten work whose due date has not arrived yet.» And it states its
own staleness rule in capitals: **«If they diverge, THE CODE IS RIGHT AND THIS FILE IS STALE».**

⟶ So this script asks the one question the register cannot ask about itself: **is the thing each
  item is WAITING FOR still in the future?** An item that lands with a module whose closure paper
  is written, or whose named artefact now exists in the tree, has no reason left to wait — and a
  register that still shows it as pending is telling a planner to defer work that is already due.

## ⛔ WHAT THIS DOES NOT DO

It does not decide that an item is BUILT. It measures whether the item's own stated BLOCKER has
gone, which is a different and much narrower claim — the register's rows say «lands with module 1»
or «lands with item (f)», and this reads those words against the tree. ⚠️ An item whose blocker
has gone may still be unbuilt; that is precisely why it is worth printing, and why the output says
«no reason left to wait» rather than «done».

Run:  python scripts/measurements/deferred-still-waiting.py           # the table
      python scripts/measurements/deferred-still-waiting.py --write   # writes the doc
      python scripts/measurements/deferred-still-waiting.py --check   # the gate
      python scripts/measurements/deferred-still-waiting.py --self-test
"""
import io
import pathlib
import re
import sys

REGISTER = pathlib.Path('docs') / 'deferred-register.md'
DOC = pathlib.Path('docs') / 'deferred-with-no-reason-left.md'


def say(line: str) -> None:
    enc = sys.stdout.encoding or 'utf-8'
    sys.stdout.write(line.encode(enc, errors='replace').decode(enc, errors='replace') + '\n')


"""WHAT EACH BLOCKER MEANS, AS A PATH THAT EITHER EXISTS OR DOES NOT.

⛔ A BLOCKER IS A FILE, NOT A JUDGEMENT. «Module 1 is finished» is an opinion; `docs/module-1-closure.md`
either exists or it does not, and so does a screen's own route directory. ⚠️ Where a blocker cannot be
expressed that way it is NOT in this map, and the item simply never reports — a gate that guessed
would be worse than one that stays quiet about what it cannot see.
"""
BLOCKERS: dict[str, tuple[str, ...]] = {
    'module 1': ('docs/module-1-closure.md',),
    'the legal-values table': (
        'apps/web/app/(app)/office-legal-values',
        'apps/web/app/(app)/provider-legal-values',
    ),
    'the warned-act mechanism': ('apps/web/app/(app)/declared-acts',),
}

ROW = re.compile(r'^\|\s*(?P<item>.+?)\s*\|\s*(?P<basis>[^|]*?)\s*\|\s*(?P<lands>[^|]*?)\s*\|\s*$')


SECTION = '### Pending the item that creates them'


def rows(text: str) -> list[tuple[str, str, str]]:
    """The three-column rows of the register's «Pending the item that creates them» table.

    🔴 SCOPED TO THAT SECTION, AND THE FIRST VERSION WAS NOT. The register is 922 lines with many
    three-column tables in it — standing rules, measurements, narrative — and a bare row matcher
    read **192 «pending items»**, most of them paragraphs of prose that happened to carry two
    pipes. ⚠️ A matcher whose POPULATION is wrong reports confidently about the wrong thing, which
    is this repository's most-recorded defect class and the whole premise of message 74.
    """
    if SECTION not in text:
        return []
    body = text[text.index(SECTION) + len(SECTION) :]
    end = body.find('\n---')
    if end != -1:
        body = body[:end]
    out: list[tuple[str, str, str]] = []
    for line in body.split('\n'):
        m = ROW.match(line)
        if not m:
            continue
        item = m.group('item')
        if set(item) <= set('-: ') or item == 'Item':
            continue
        out.append((item, m.group('basis'), m.group('lands')))
    return out


def cleared(lands: str, exists) -> list[str]:
    """The blockers named in a `Lands with` cell that no longer block."""
    gone: list[str] = []
    low = lands.lower()
    # ⛔ A CELL THAT SAYS «no module» NAMES NO BLOCKER, however much prose follows it. The art. 4/a
    # slabs row says exactly that and then explains where the annex WOULD fit if it ever arrived —
    # and matching inside that explanation reported a row whose own cell says nobody is waiting.
    if 'no module' in low:
        return gone
    for name, paths in BLOCKERS.items():
        # 🔴 A WORD BOUNDARY, BECAUSE «module 14» CONTAINS «module 1». The first version used a
        # plain `in`, and reported the foreign-currency item — which waits on module 14 and says
        # so in its own cell — as having no reason left to wait. ⚠️ It would have done the same
        # for modules 15 and 16, so the error was systematic rather than one unlucky row.
        if re.search(r'\b%s\b' % re.escape(name.lower()), low) and all(
            exists(p) for p in paths
        ):
            gone.append(name)
    return gone


def findings(text: str, exists) -> list[str]:
    out: list[str] = []
    for item, _basis, lands in rows(text):
        gone = cleared(lands, exists)
        if gone:
            out.append(
                'waits on «%s», which has arrived (%s) — %s'
                % (lands, ' · '.join(gone), item[:90])
            )
    return out


def _exists(p: str) -> bool:
    return pathlib.Path(p).exists()


def _self_test() -> int:
    table = '\n'.join(
        [
            SECTION,
            '',
            '| Item | Article / decision | Lands with |',
            '|---|---|---|',
            '| A thing | art. 1 | module 1 |',
            '| Another | art. 2 | a later module |',
            '| Third | art. 3 | module 14 |',
            '| Fourth | art. 4 | no module -- see module 1 for where it would fit |',
        ]
    )
    cases = [
        ('the table parses to its four rows', len(rows(table)) == 4),
        ('the header row is not an item', rows(table)[0][0] == 'A thing'),
        ('a cleared blocker is reported', len(findings(table, lambda p: True)) == 1),
        ('an uncleared blocker is silent', findings(table, lambda p: False) == []),
        (
            'a blocker needs ALL its paths',
            cleared('the legal-values table', lambda p: p.endswith('office-legal-values')) == [],
        ),
        ('an unknown blocker never reports', cleared('a later module', lambda p: True) == []),
        # ⛔ THE TWO FALSE POSITIVES THIS GATE ACTUALLY PRODUCED, pinned so they cannot return.
        ('«module 14» is not «module 1»', cleared('module 14', lambda p: True) == []),
        (
            '«no module» names no blocker, however much prose follows',
            cleared('no module -- see module 1 for where it would fit', lambda p: True) == [],
        ),
        (
            'a table outside the pending section is not read',
            rows('| x | y | module 1 |') == [],
        ),
    ]
    failures = 0
    for name, ok in cases:
        failures += 0 if ok else 1
        say(f'  {"ok  " if ok else "FAIL"} {name}')
    say(f'self-test: {len(cases) - failures}/{len(cases)}')
    return 1 if failures else 0


def render(found: list[str], total: int) -> str:
    lines = [
        '# Deferred items with no reason left to wait',
        '',
        'GENERATED by `python scripts/measurements/deferred-still-waiting.py --write` from',
        '`docs/deferred-register.md`. Do not edit by hand.',
        '',
        "This applies the register's own rule to the register: *«derived from the code and not from",
        'memory … Measured, not recalled»*. Each row below is an item whose **stated blocker has',
        'arrived** — ⛔ which is not the same as saying the item is built. It is saying nobody is',
        'waiting for anything any more.',
        '',
        f'- rows in the pending table — **{total}**',
        f'- with no reason left to wait — **{len(found)}**',
        '',
    ]
    if found:
        lines.append('| item | why it no longer waits |')
        lines.append('|---|---|')
        for f in found:
            head, _, tail = f.partition(' — ')
            lines.append('| %s | %s |' % (tail.replace('|', '/'), head.replace('|', '/')))
    else:
        lines.append('Every pending item still waits on something that has not arrived.')
    return '\n'.join(lines)


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    text = io.open(REGISTER, encoding='utf-8').read()
    found = findings(text, _exists)
    total = len(rows(text))
    if '--write' in sys.argv:
        io.open(DOC, 'w', encoding='utf-8', newline='\n').write(render(found, total) + '\n')
        say('wrote %s' % DOC)
        return 0
    say('  pending rows %d -- no reason left to wait %d' % (total, len(found)))
    for f in found:
        say('  - ' + f)
    if '--check' in sys.argv:
        if not DOC.is_file():
            say('REFUSED -- %s is missing. Run --write.' % DOC)
            return 1
        if render(found, total) + '\n' != io.open(DOC, encoding='utf-8').read():
            say('REFUSED -- %s is stale. Run --write and commit it.' % DOC)
            return 1
        say('OK -- the measurement and the document agree.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
