'use client';

import { useState } from 'react';

import type {
  Approver,
  StandardRow,
  StandardsIssue,
} from '../../lib/office-standard/office-standard-api';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  cfFormStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfTightStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, PanelSubmit, TextField } from '../employee/staff-form';
import { Form } from '../ui';
import { DateField } from '../ui/DateField';
import { todayForDateInput } from '../ui/Field';

/** The three people of the paper's own table, in its order. */
const LINES = [
  ['c1tPreparedName', 'c1tPreparedTitle'],
  ['c1tReviewedName', 'c1tReviewedTitle'],
  ['c1tApprovedName', 'c1tApprovedTitle'],
] as const satisfies readonly (readonly [TranslationKey, TranslationKey])[];

/** Issues papers in the office's own name: one day and the same three people for all that are ticked. */
export function IssueStandardsForm({
  papers,
  approvers: startWith,
  busy,
  onSend,
}: {
  papers: readonly Pick<StandardRow, 'key' | 'title' | 'inForce'>[];
  approvers?: readonly Approver[];
  busy: boolean;
  onSend: (input: StandardsIssue) => void;
}) {
  const { t } = useLanguage();
  const one = papers.length === 1;
  const [chosen, setChosen] = useState(
    () =>
      new Set(
        papers.filter((p) => one || !p.inForce).map(({ key }) => key),
      ) as ReadonlySet<string>,
  );
  const [noneChosen, setNoneChosen] = useState(false);
  const [issuedOn, setIssuedOn] = useState(() => todayForDateInput());
  const [people, setPeople] = useState<Approver[]>(() =>
    LINES.map((_, i) => startWith?.[i] ?? { name: '', title: '' }),
  );
  const write = (line: number, change: Partial<Approver>) =>
    setPeople((now) =>
      now.map((person, i) => (i === line ? { ...person, ...change } : person)),
    );
  const tick = (key: string, on: boolean) => {
    setNoneChosen(false);
    setChosen(
      new Set([...chosen].filter((k) => k !== key).concat(on ? key : [])),
    );
  };
  return (
    <Form
      labels={{
        issuedOn: t('c1tColIssuedOn'),
        ...Object.fromEntries(
          LINES.flatMap(([name, title], i) => [
            [`approvers.${i}.name`, t(name)],
            [`approvers.${i}.title`, t(title)],
          ]),
        ),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        setNoneChosen(chosen.size === 0);
        if (chosen.size === 0) return;
        onSend({
          papers: papers
            .filter(({ key }) => chosen.has(key))
            .map(({ key, inForce }) => ({
              key,
              afterVersion: inForce?.version ?? 0,
            })),
          issuedOn,
          approvers: people.map(({ name, title }) => ({
            name: name.trim(),
            title: title.trim(),
          })),
        });
      }}
    >
      <p style={cfQuietStyle}>{t('c1tIssueIntro')}</p>
      {one ? null : (
        <div
          role="group"
          aria-label={t('c1tIssueWhich')}
          style={cfTightStackStyle}
          data-testid="standards-to-issue"
        >
          <p style={cfHeadingStyle}>{t('c1tIssueWhich')}</p>
          {papers.map(({ key, title }) => (
            <CheckRow
              key={key}
              checked={chosen.has(key)}
              onChange={(on) => tick(key, on)}
              testId={`standard-to-issue-${key}`}
            >
              {title}
            </CheckRow>
          ))}
          {noneChosen ? <p role="alert">{t('c1tIssueNoneChosen')}</p> : null}
        </div>
      )}
      <DateField
        label={t('c1tColIssuedOn')}
        name="issuedOn"
        value={issuedOn}
        onChange={setIssuedOn}
        notFuture
        required
        testId="standard-issued-on"
      />
      {LINES.map(([name, title], i) => (
        <div key={name} style={cfTightStackStyle}>
          <TextField
            label={t(name)}
            name={`approvers.${i}.name`}
            required
            maxLength={120}
            value={people[i].name}
            onChange={(next) => write(i, { name: next })}
            testId={`standard-approver-${i}-name`}
          />
          <TextField
            label={t(title)}
            name={`approvers.${i}.title`}
            required
            maxLength={120}
            value={people[i].title}
            onChange={(next) => write(i, { title: next })}
            testId={`standard-approver-${i}-title`}
          />
        </div>
      ))}
      <PanelSubmit
        label={t('c1tIssue')}
        busy={busy}
        testId="standards-issue-save"
      />
    </Form>
  );
}
