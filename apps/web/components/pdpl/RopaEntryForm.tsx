'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  LEGAL_BASES,
  type LegalBasis,
  type RopaEntry,
  type RopaEntryBody,
} from '../../lib/pdpl/ropa-entry-api';
import {
  cfFormStyle,
  cfListStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  TextField,
} from '../employee/staff-form';
import { Field, Form, TextInput } from '../ui';
import { DepartmentField } from './OwnerDepartment';

export const LEGAL_BASIS_WORD: Record<LegalBasis, TranslationKey> = {
  CONTRACT: 'c1vBasis_CONTRACT',
  CONSENT: 'c1vBasis_CONSENT',
  LEGAL_OBLIGATION: 'c1vBasis_LEGAL_OBLIGATION',
  CONTRACT_AND_LEGAL_OBLIGATION: 'c1vBasis_CONTRACT_AND_LEGAL_OBLIGATION',
};

const BASIS_EXAMPLES: readonly TranslationKey[] = [
  'c1vBasisExample1',
  'c1vBasisExample2',
  'c1vBasisExample3',
  'c1vBasisExample4',
  'c1vBasisExample5',
  'c1vBasisExample6',
];

// The Arabic comma is the one on an Arabic keyboard: without it a whole list was one entry.
const splitList = (value: string): string[] =>
  value
    .split(/[,،]/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);

const joined = (values: readonly string[]) => values.join('، ');

export function RopaEntryForm({
  before,
  busy,
  onSave,
}: {
  /** The line being corrected, or null while a new one is written. */
  before: RopaEntry | null;
  busy: boolean;
  onSave: (body: RopaEntryBody) => void;
}) {
  const { t } = useLanguage();
  const [activity, setActivity] = useState(before?.processingActivity ?? '');
  const [department, setDepartment] = useState(
    before?.ownerDepartment?.id ?? '',
  );
  const [data, setData] = useState(joined(before?.categoriesOfData ?? []));
  const [people, setPeople] = useState(joined(before?.subjectCategories ?? []));
  const [purpose, setPurpose] = useState(before?.purpose ?? '');
  const [basis, setBasis] = useState<LegalBasis | ''>(before?.legalBasis ?? '');
  const [recipients, setRecipients] = useState(
    joined(before?.recipients ?? []),
  );
  const [abroad, setAbroad] = useState<'YES' | 'NO' | ''>(
    before?.crossBorderTransfer == null
      ? ''
      : before.crossBorderTransfer
        ? 'YES'
        : 'NO',
  );
  const [security, setSecurity] = useState(before?.securityControls ?? '');
  const [months, setMonths] = useState(
    before?.retentionPeriodMonths?.toString() ?? '',
  );

  // A list nobody touched is sent as it was, never cut again at a comma inside one of its words.
  const listOf = (typed: string, was: readonly string[] | undefined) =>
    was && typed === joined(was) ? [...was] : splitList(typed);

  return (
    <Form
      labels={{
        processingActivity: t('ropaActivityLabel'),
        ownerDepartmentId: t('c1vOwnerDepartment'),
        categoriesOfData: t('ropaDataCategoriesLabel'),
        subjectCategories: t('c1vSubjects'),
        purpose: t('ropaPurposeLabel'),
        legalBasis: t('c1vBasis'),
        recipients: t('ropaRecipientsLabel'),
        crossBorderTransfer: t('c1vAbroad'),
        securityControls: t('c1vSecurity'),
        retentionPeriodMonths: t('ropaRetentionMonthsLabel'),
      }}
      onValidSubmit={() => {
        if (basis === '') return;
        onSave({
          processingActivity: activity.trim(),
          ownerDepartmentId: department || undefined,
          categoriesOfData: listOf(data, before?.categoriesOfData),
          subjectCategories: listOf(people, before?.subjectCategories),
          purpose: purpose.trim(),
          legalBasis: basis,
          recipients: listOf(recipients, before?.recipients),
          crossBorderTransfer: abroad === 'YES',
          securityControls: security.trim(),
          retentionPeriodMonths: months.trim()
            ? Number(months)
            : before
              ? null
              : undefined,
        });
      }}
      style={cfFormStyle}
      data-testid="ropa-form"
    >
      <TextField
        label={t('ropaActivityLabel')}
        hint={t('c1RopaActivityHint')}
        name="processingActivity"
        required
        maxLength={300}
        value={activity}
        onChange={setActivity}
        testId="ropa-activity"
      />
      <DepartmentField value={department} onChange={setDepartment} />
      <TextField
        label={t('ropaDataCategoriesLabel')}
        hint={t('c1RopaDataHint')}
        name="categoriesOfData"
        required
        maxLength={2000}
        value={data}
        onChange={setData}
        testId="ropa-data"
      />
      <TextField
        label={t('c1vSubjects')}
        hint={t('c1vSubjectsHint')}
        name="subjectCategories"
        required
        maxLength={2000}
        value={people}
        onChange={setPeople}
        testId="ropa-subjects"
      />
      <TextField
        label={t('ropaPurposeLabel')}
        hint={t('c1RopaPurposeHint')}
        name="purpose"
        required
        maxLength={1000}
        value={purpose}
        onChange={setPurpose}
        testId="ropa-purpose"
      />
      <ChoiceField
        label={t('c1vBasis')}
        name="legalBasis"
        required
        value={basis}
        onChange={setBasis}
        options={LEGAL_BASES.map((value) => ({
          value,
          label: t(LEGAL_BASIS_WORD[value]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="ropa-basis"
      />
      <details data-testid="ropa-basis-examples">
        <summary>{t('c1vBasisExamples')}</summary>
        <ul style={cfListStyle}>
          {BASIS_EXAMPLES.map((key) => (
            <li key={key} style={cfQuietStyle}>
              {t(key)}
            </li>
          ))}
        </ul>
      </details>
      <TextField
        label={t('ropaRecipientsLabel')}
        hint={t('c1RopaRecipientsHint')}
        name="recipients"
        required
        maxLength={2000}
        value={recipients}
        onChange={setRecipients}
        testId="ropa-recipients"
      />
      <ChoiceField
        label={t('c1vAbroad')}
        name="crossBorderTransfer"
        required
        value={abroad}
        onChange={setAbroad}
        options={[
          { value: 'NO', label: t('commonNo') },
          { value: 'YES', label: t('commonYes') },
        ]}
        emptyLabel={t('m10ChooseOne')}
        testId="ropa-abroad"
      />
      <NoteField
        label={t('c1vSecurity')}
        hint={t('c1vSecurityHint')}
        name="securityControls"
        required
        value={security}
        onChange={setSecurity}
        testId="ropa-security"
      />
      <Field label={t('ropaRetentionMonthsLabel')} name="retentionPeriodMonths">
        {(p) => (
          <TextInput
            {...p}
            name="retentionPeriodMonths"
            type="number"
            min={1}
            value={months}
            onChange={(e) => setMonths(e.target.value)}
          />
        )}
      </Field>
      <PanelSubmit
        label={t(before ? 'commonSave' : 'ropaAddButton')}
        busy={busy}
        testId="ropa-save"
      />
    </Form>
  );
}
