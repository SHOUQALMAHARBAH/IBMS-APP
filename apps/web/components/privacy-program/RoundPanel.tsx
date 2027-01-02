'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  recordRound,
  type CheckResult,
  type Round,
} from '../../lib/privacy-program/privacy-rounds-api';
import { cfFormStyle, cfQuietStyle } from '../claim/claim-follow.styles';
import {
  ChoiceField,
  NoteField,
  PanelSubmit,
  useAct,
} from '../employee/staff-form';
import { DateField, Form, SidePanel } from '../ui';
import { todayForDateInput } from '../ui/Field';
import { ResultFields } from './ResultFields';
import { ROUND_WORDS } from './rounds-words';

/** One round that was done. The place that waits most is chosen already. */
export function RoundPanel({
  round,
  onClose,
  onSaved,
}: {
  round: Round;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('c1rSaveError');
  const [placeId, setPlaceId] = useState(round.places[0]?.id ?? '');
  const [doneOn, setDoneOn] = useState(todayForDateInput());
  const [result, setResult] = useState<CheckResult | ''>('');
  const [findings, setFindings] = useState('');
  const [action, setAction] = useState('');

  // An office with no branches, or no departments, does it once for the whole office.
  const places = round.places.filter((place) => place.id !== null);
  const placeField =
    round.unit === 'BRANCH'
      ? { name: 'branchId', label: t('c1rFieldBranch') }
      : { name: 'departmentId', label: t('c1rFieldDepartment') };

  const save = () =>
    run(async () => {
      if (result === '') return;
      const fault = result === 'FAULT_FOUND';
      await recordRound({
        kind: round.kind,
        doneOn,
        ...(places.length === 0 ? {} : { [placeField.name]: placeId }),
        result,
        ...(fault ? { findings: findings.trim() } : {}),
        ...(fault && action.trim() ? { actionTaken: action.trim() } : {}),
      });
      onSaved();
    });

  return (
    <SidePanel
      open
      heading={t(ROUND_WORDS[round.kind].name)}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="round-panel"
    >
      <Form
        style={cfFormStyle}
        labels={{
          [placeField.name]: placeField.label,
          doneOn: t('c1rFieldDay'),
          result: t('c1rFieldResult'),
          findings: t('c1rFieldFindings'),
          actionTaken: t('c1rFieldAction'),
        }}
        onValidSubmit={() => void save()}
      >
        <p style={cfQuietStyle}>{t(ROUND_WORDS[round.kind].about)}</p>
        {places.length === 0 ? null : (
          <ChoiceField
            label={placeField.label}
            name={placeField.name}
            required
            value={placeId}
            onChange={setPlaceId}
            options={places.map((place) => ({
              value: place.id ?? '',
              label: place.name ?? t('commonEmptyField'),
            }))}
            emptyLabel={t('c1rChoose')}
            testId="round-place"
          />
        )}
        <DateField
          label={t('c1rFieldDay')}
          name="doneOn"
          value={doneOn}
          onChange={setDoneOn}
          notFuture
          required
          testId="round-day"
        />
        <ResultFields
          result={result}
          onResult={setResult}
          note={findings}
          onNote={setFindings}
          noteName="findings"
          noteLabel={t('c1rFieldFindings')}
          noteHint={t('c1rFieldFindingsHint')}
        />
        {result === 'FAULT_FOUND' ? (
          <NoteField
            label={t('c1rFieldAction')}
            name="actionTaken"
            minLength={3}
            value={action}
            onChange={setAction}
            testId="round-action"
          />
        ) : null}
        <PanelSubmit
          label={t('c1rSaveRound')}
          busy={busy}
          testId="round-save"
        />
      </Form>
    </SidePanel>
  );
}
