'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  checkSampleItem,
  type CheckResult,
  type SampleItem,
  type SampleKind,
} from '../../lib/privacy-program/privacy-rounds-api';
import { cfFormStyle } from '../claim/claim-follow.styles';
import { PanelSubmit, useAct } from '../employee/staff-form';
import { osArticleStyle } from '../staff/office-staff.styles';
import { Form, SidePanel } from '../ui';
import { ResultFields } from './ResultFields';

/** The answer for one thing of a sample, with the procedure's own words above the boxes. */
export function CheckPanel({
  item,
  kind,
  title,
  onClose,
  onSaved,
}: {
  item: SampleItem;
  kind: SampleKind;
  title: string;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { t } = useLanguage();
  const { busy, error, run } = useAct('c1rCheckError');
  const [result, setResult] = useState<CheckResult | ''>('');
  const [note, setNote] = useState('');
  const forms = kind === 'APPLICATION_FORMS';

  const save = () =>
    run(async () => {
      if (result === '') return;
      await checkSampleItem(item.id, {
        result,
        ...(result === 'FAULT_FOUND' ? { note: note.trim() } : {}),
      });
      onSaved();
    });

  return (
    <SidePanel
      open
      heading={t('c1rCheckTitle')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="sample-check-panel"
    >
      <Form
        style={cfFormStyle}
        labels={{ result: t('c1rFieldResult'), note: t('c1rFieldNote') }}
        onValidSubmit={() => void save()}
      >
        <strong>
          <bdi>{title}</bdi>
        </strong>
        <blockquote style={osArticleStyle}>
          {t(forms ? 'c1rFormsQuestion' : 'c1rSharesQuestion')}
        </blockquote>
        <ResultFields
          result={result}
          onResult={setResult}
          note={note}
          onNote={setNote}
          noteName="note"
          noteLabel={t('c1rFieldNote')}
          noteHint={t(
            forms ? 'c1rFieldNoteFormsHint' : 'c1rFieldNoteSharesHint',
          )}
        />
        <PanelSubmit
          label={t('c1rSaveCheck')}
          busy={busy}
          testId="sample-check-save"
        />
      </Form>
    </SidePanel>
  );
}
