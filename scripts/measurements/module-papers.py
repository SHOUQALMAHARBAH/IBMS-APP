# -*- coding: utf-8 -*-
"""EVERY RECORDED ITEM IN ITS OWN MODULE'S PAPER — generated, never copied by hand.

## 🔴 THE REGISTER SAYS WHAT TO DO WITH ITSELF, AND MESSAGE 74 ROW 9e IS THAT INSTRUCTION

`docs/recorded-for-later-modules-2026-12-15.md` opens with the owner's rule — «سجل كلشي كلشي بمحله
ولا تضيعه عشان نبنيه ان شاء الله بمديوله» — and its own how-to-use paragraph says: *«ورسالة ٧٤
تنسخ كل قسم إلى ورقة مديوله في المستودع (`docs/modules/module-NN-…md`، قسم «قرارات مسجَّلة لهذا
المديول»)»*.

⟶ So this script SLICES the register and writes one paper per module. ⛔ Nothing is retyped: a
  hand-copied item is a second home for one fact, free to disagree with the first — which is the
  defect this repository has recorded under that name more than once (a migration and a seed that
  disagree about one table; an api config and a screen's own map disagreeing about where a count
  comes from).

## ⛔ AND IT REFUSES IF A LINE LANDS NOWHERE

`--check` reads the register, reads every paper, and fails if a line of the register is missing
from its module's paper, if a paper carries a line the register does not have, or if a module
section has no paper at all. ⚠️ **The register is the source and the papers are the copy**, so a
disagreement is always resolved by regenerating rather than by editing a paper.

Run:  python scripts/measurements/module-papers.py --write      # writes docs/modules/*.md
      python scripts/measurements/module-papers.py --check      # the gate
      python scripts/measurements/module-papers.py --self-test
"""
import io
import pathlib
import re
import sys

REGISTER = pathlib.Path('docs') / 'recorded-for-later-modules-2026-12-15.md'
PAPERS = pathlib.Path('docs') / 'modules'
HEADING = 'قرارات مسجَّلة لهذا المديول'

# The Arabic-Indic digits the register's own headings use.
AR_DIGITS = '٠١٢٣٤٥٦٧٨٩'


def say(line: str) -> None:
    """Print on a console that cannot encode Arabic — the recorded cp1252 fault."""
    enc = sys.stdout.encoding or 'utf-8'
    sys.stdout.write(line.encode(enc, errors='replace').decode(enc, errors='replace') + '\n')


def _latin(number: str) -> str:
    return ''.join(str(AR_DIGITS.index(c)) if c in AR_DIGITS else c for c in number)


def sections(text: str) -> list[tuple[str, str, list[str]]]:
    """(slug, heading, lines) for every `## ` section of the register.

    ⚠️ A SECTION WITHOUT A MODULE NUMBER STILL GETS A PAPER. «ينتظر الاستضافة», «ينتظر الإدارة»
    and «شُطب بقرار» are not modules, and they are the three the register would most easily lose:
    nobody opens them at the start of a module, which is exactly why they need a home of their own.
    """
    out: list[tuple[str, str, list[str]]] = []
    current: tuple[str, str] | None = None
    body: list[str] = []
    for line in text.split('\n'):
        if line.startswith('## '):
            if current is not None:
                out.append((current[0], current[1], body))
            heading = line[3:].strip()
            m = re.match(r'مديول\s+([٠-٩]+)\s*—\s*(.+)$', heading)
            if m:
                slug = 'module-%02d' % int(_latin(m.group(1)))
            else:
                slug = {
                    'ينتظر الاستضافة': 'waiting-on-hosting',
                    'ينتظر الإدارة': 'waiting-on-management',
                    'شُطب بقرار': 'struck-by-decision',
                }.get(heading.split('(')[0].strip(), '')
                if not slug:
                    slug = 'section-%d' % (len(out) + 1)
            current = (slug, heading)
            body = []
        elif current is not None:
            body.append(line)
    if current is not None:
        out.append((current[0], current[1], body))
    return out


def items(body: list[str]) -> list[str]:
    """The register's own content lines, verbatim.

    🔴 BULLETS *AND* PROSE, AND THE PROSE HALF IS A DEFECT THIS SCRIPT HAD. The first version
    took only lines opening with «- », and the register's last THREE sections are paragraphs:
    «ينتظر الاستضافة», «ينتظر الإدارة» and «شُطب بقرار». They were reported as «no items» and
    landed in no paper at all — which is exactly the loss row 9e exists to prevent, and the three
    sections least likely to be noticed missing, because nobody opens them at the start of a module.
    """
    return [ln.rstrip() for ln in body if ln.strip()]


def paper_for(slug: str) -> pathlib.Path | None:
    """The EXISTING paper for a module, by its number.

    🔴 `docs/modules/` ALREADY HOLDS THE MODULE PAPERS, each with a long descriptive name —
    `module-05-insurers-agreements-and-forms.md` and the like. My first version of this script
    wrote `module-05.md` BESIDE it, which is the second-home defect this file's own header argues
    against, committed by the script written to prevent it. ⟶ The section is written INTO the paper
    that already exists, and a module with no paper is REPORTED rather than given a bare new one.
    """
    if not PAPERS.is_dir():
        return None
    for path in sorted(PAPERS.glob('%s-*.md' % slug)):
        return path
    exact = PAPERS / ('%s.md' % slug)
    return exact if exact.is_file() else None


BLOCK_START = '<!-- recorded-for-later: generated, do not edit by hand -->'
BLOCK_END = '<!-- /recorded-for-later -->'


def block(lines: list[str]) -> str:
    """The «قرارات مسجَّلة لهذا المديول» section, between two markers so it can be rewritten."""
    return '\n'.join(
        [
            BLOCK_START,
            '',
            '## %s' % HEADING,
            '',
            '**مولَّد** من `docs/recorded-for-later-modules-2026-12-15.md` بأمر',
            '`python scripts/measurements/module-papers.py --write`. **لا يُحرَّر بخط اليد** —',
            'السجلّ هو المصدر وهذه نسخة منه، فإن اختلفا يُعاد التوليد ولا تُعدَّل هذه الفقرة.',
            '',
            '> **القاعدة (الإدارة، ١٥ ك١):** «سجل كلشي كلشي بمحله ولا تضيعه عشان نبنيه ان شاء الله',
            '> بمديوله.»',
            '',
        ]
        + lines
        + ['', BLOCK_END]
    )


def with_block(existing: str, lines: list[str]) -> str:
    """The paper with its recorded-items block replaced, or appended if it has none."""
    fresh = block(lines)
    if BLOCK_START in existing and BLOCK_END in existing:
        head = existing[: existing.index(BLOCK_START)]
        tail = existing[existing.index(BLOCK_END) + len(BLOCK_END) :]
        return head + fresh + tail
    return existing.rstrip('\n') + '\n\n---\n\n' + fresh + '\n'


def findings(text: str) -> list[str]:
    out: list[str] = []
    seen: set[str] = set()
    for slug, heading, body in sections(text):
        want = items(body)
        if not want:
            continue
        seen.add(slug)
        path = paper_for(slug)
        if path is None:
            out.append(
                '%s has no paper under %s. The register says message 74 writes its section into '
                "the module's own paper." % (heading, PAPERS)
            )
            continue
        have = io.open(path, encoding='utf-8').read()
        if HEADING not in have:
            out.append('%s carries no «%s» section' % (path, HEADING))
        for line in want:
            if line not in have:
                out.append('%s is missing a register line: %s' % (path, line[:60]))
        # ⛔ THE REVERSE CHECK READS THE GENERATED BLOCK ONLY, NOT THE WHOLE PAPER. A module paper
        # is a long document of its own, and once `items()` learned to take prose as well as
        # bullets, reading the file whole reported every line the module's author ever wrote as «a
        # line the register does not have». ⚠️ The gate was accusing the thing it is there to serve.
        if BLOCK_START in have and BLOCK_END in have:
            inside = have[have.index(BLOCK_START) : have.index(BLOCK_END)]
            for line in items(inside.split('\n')):
                if line not in want and line not in block([]):
                    out.append(
                        '%s carries a line the register does not have: %s' % (path, line[:60])
                    )
    # ⛔ NO SWEEP OVER EVERY PAPER. `docs/modules/` holds papers for modules the register says
    # nothing about yet — 13, 14, 17, the walkthrough — and a paper without a recorded item is an
    # ordinary module paper rather than a stale copy. The first version of this check reported five
    # of them as stale, which is a gate inventing work.
    return out


def _self_test() -> int:
    reg = '\n'.join(
        [
            '# x',
            '## مديول ٥ — شركات التأمين',
            '- بند أول',
            '- بند ثانٍ',
            '## ينتظر الاستضافة (شيء)',
            '- بند ثالث',
        ]
    )
    got = sections(reg)
    cases = [
        ('a numbered module becomes module-NN', got[0][0] == 'module-05'),
        ('a named section gets its own slug', got[1][0] == 'waiting-on-hosting'),
        ('its items are its content lines', items(got[0][2]) == ['- بند أول', '- بند ثانٍ'],),
        ('and PROSE counts too', items(['نصّ بلا شرطة']) == ['نصّ بلا شرطة']),
        ('the heading survives whole', got[0][1] == 'مديول ٥ — شركات التأمين'),
        ('a block carries the Arabic section heading', HEADING in block(items(got[0][2]))),
        ('and every item it was given', all(i in block(items(got[0][2])) for i in items(got[0][2]))),
        ('appending keeps the paper that was there', 'ORIGINAL' in with_block('ORIGINAL', ['- x'])),
        ('a second run REPLACES rather than stacks',
         with_block(with_block('ORIGINAL', ['- x']), ['- y']).count(BLOCK_START) == 1),
        ('Arabic-Indic digits convert', _latin('١٥') == '15'),
    ]
    failures = 0
    for name, ok in cases:
        failures += 0 if ok else 1
        say(f'  {"ok  " if ok else "FAIL"} {name}')
    say(f'self-test: {len(cases) - failures}/{len(cases)}')
    return 1 if failures else 0


def main() -> int:
    if '--self-test' in sys.argv:
        return _self_test()
    text = io.open(REGISTER, encoding='utf-8').read()
    if '--write' in sys.argv:
        PAPERS.mkdir(parents=True, exist_ok=True)
        n = 0
        for slug, heading, body in sections(text):
            lines = items(body)
            if not lines:
                continue
            path = paper_for(slug)
            if path is None:
                say('  SKIPPED %s -- no paper under %s' % (heading, PAPERS))
                continue
            existing = io.open(path, encoding='utf-8').read()
            io.open(path, 'w', encoding='utf-8', newline='\n').write(
                with_block(existing, lines)
            )
            n += 1
        say('wrote %d paper(s) under %s' % (n, PAPERS))
        return 0
    bad = findings(text)
    total = sum(len(items(b)) for _, _, b in sections(text))
    say('  sections %d -- recorded lines %d' % (len(sections(text)), total))
    if '--check' in sys.argv:
        if bad:
            say('REFUSED -- %d finding(s):' % len(bad))
            for b in bad[:30]:
                say('  - ' + b)
            return 1
        say('OK -- every recorded line is in its module\'s own paper.')
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
