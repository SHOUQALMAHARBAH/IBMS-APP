'use client';

import { useState } from 'react';
import type { NumberSeries } from '../../lib/finance/money-api';
import { SERIES_LABEL } from '../../lib/finance/money-words';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import {
  askOpening,
  downloadOpeningTemplate,
  type OpeningAnswer,
  type OpeningProblem,
} from '../../lib/ledger/ledger-api';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, NoteField, PanelSubmit } from '../employee/staff-form';
import { DateField, Form } from '../ui';
import { RefusedLines, TemplateAndFile } from './RefusedLines';

const PROBLEM_LABEL: Record<OpeningProblem, TranslationKey> = {
  CODE_MISSING: 'c1LedImpCodeMissing',
  CODE_UNKNOWN: 'c1LedImpCodeUnknown',
  CODE_TWICE_IN_THE_FILE: 'c1LedImpCodeTwice',
  ACCOUNT_RETIRED: 'c1LedImpRetired',
  ACCOUNT_GATHERS: 'c1LedImpGathers',
  BOTH_SIDES: 'c1LedImpBoth',
  AMOUNT_WRONG: 'c1LedImpAmount',
};

/** Owner decision 252/9 — the balances the office begins with, out of its own chart in Excel. */
export function OpeningForm({
  busy,
  onSend,
  onSent,
}: {
  busy: boolean;
  onSend: (send: () => Promise<void>) => void;
  onSent: () => Promise<void>;
}) {
  const { t } = useLanguage();
  const [series, setSeries] = useState<NumberSeries | ''>('');
  const [entryDate, setEntryDate] = useState('');
  const [description, setDescription] = useState(t('c1LedOpeningText'));
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<OpeningAnswer | null>(null);
  return (
    <Form
      labels={{
        series: t('m14sSeries'),
        entryDate: t('c1LedOpeningDay'),
        description: t('c1LedOpeningWhat'),
        file: t('m14sImportFile'),
      }}
      style={cfFormStyle}
      onValidSubmit={() => {
        if (file === null) return;
        onSend(async () => {
          setResult(null);
          const answer = await askOpening({
            series: series as NumberSeries,
            entryDate,
            description: description.trim(),
            file,
          });
          if (answer.request === null) setResult(answer);
          else await onSent();
        });
      }}
    >
      <p style={cfLineStyle}>{t('c1LedOpeningIntro')}</p>
      <p style={cfQuietStyle}>{t('c1LedOpeningOnce')}</p>
      <p style={cfQuietStyle}>{t('c1LedOpeningDebts')}</p>
      <ChoiceField
        label={t('m14sSeries')}
        name="series"
        required
        value={series}
        onChange={setSeries}
        options={(['GENERAL', 'LIFE'] as const).map((value) => ({
          value,
          label: t(SERIES_LABEL[value]),
        }))}
        emptyLabel={t('m10ChooseOne')}
        testId="opening-series"
      />
      <DateField
        label={t('c1LedOpeningDay')}
        hint={t('c1LedOpeningDayHint')}
        name="entryDate"
        required
        notFuture
        value={entryDate}
        onChange={setEntryDate}
        testId="opening-day"
      />
      <NoteField
        label={t('c1LedOpeningWhat')}
        name="description"
        required
        minLength={10}
        value={description}
        onChange={setDescription}
        testId="opening-description"
      />
      <TemplateAndFile
        template={t('c1LedOpeningTemplate')}
        fileName={t('c1LedOpening')}
        fetchFile={downloadOpeningTemplate}
        file={file}
        onChoose={setFile}
        testId="opening"
      />
      <PanelSubmit
        label={t('c1LedOpeningSend')}
        busy={busy}
        testId="opening-send"
      />
      {result ? (
        <RefusedLines
          result={result}
          words={PROBLEM_LABEL}
          testId="opening-refused"
        />
      ) : null}
    </Form>
  );
}
