import { writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { defaultForms } from './default-forms.config';
it('x', () => {
  const f = defaultForms();
  writeFileSync(
    '/tmp/claude-0/s/296494002469/scratchpad/defaults.json',
    JSON.stringify(f),
  );
  writeFileSync(
    '/tmp/claude-0/s/296494002469/scratchpad/grades.txt',
    f
      .map(
        (x) =>
          x.defaultKey +
          ' H:' +
          x.headerText +
          ' F:' +
          x.footerText +
          '\n' +
          x.items
            .filter((i) => i.grade)
            .map(
              (i) =>
                `${i.grade} ${i.gradeFloor ?? '-'} ${i.kind} ${i.dataType} ${i.label.slice(0, 50)} {${i.hint ?? ''}}`,
            )
            .join('\n'),
      )
      .join('\n'),
  );
});
