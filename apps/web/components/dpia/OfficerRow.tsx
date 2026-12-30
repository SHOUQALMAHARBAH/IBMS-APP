'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import { formatDate } from '../../lib/i18n/format';
import {
  downloadDpiaOfficerPaper,
  signDpiaOfficerRowOnPaper,
  type DpiaAssessment,
  type DpiaOfficer,
  type DpiaOfficialForm,
} from '../../lib/pdpl/dpia-assessment-api';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { PaperUpload } from '../paper/PaperUpload';
import { OpenPaperButton } from '../regulatory-returns/shared';
import {
  ActForm,
  Button,
  Field,
  Note,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { dfLineStyle, dfOutsideStyle } from './dpia.styles';

/** Where the office records its officer: the last tab of the staff screen. */
const OFFICER_RECORD = '/office-staff?tab=officer';
const OFFICER_ROW = 'OFFICER_RECOMMENDATION';

/**
 * OWNER DECISION 242/5 — THE OFFICER'S ROW IS THE OFFICER'S.
 *
 * Below the form's frame, on its signatures tab: who signs that row, and the one act this reader has
 * about it. An officer from inside the office signs it himself, from the ordinary signing panel; an
 * officer from outside signs on paper, and whoever may sign uploads that paper here. Where neither
 * can happen yet, the line says what is missing and where it is put right.
 *
 * Once the row is signed on paper, it says who uploaded the paper and when, and opens it.
 */
export function OfficerRow({
  record,
  officer,
  canSign,
  onUpload,
}: {
  record: DpiaAssessment;
  officer: DpiaOfficer | null;
  canSign: boolean;
  onUpload: () => void;
}) {
  const { t, language } = useLanguage();
  const signed = record.signatures.find((s) => s.row === OFFICER_ROW);

  if (signed !== undefined) {
    if (signed.onPaper === null) return null;
    return (
      <div style={dfOutsideStyle} data-dpia-officer-row="on-paper">
        <p style={dfLineStyle}>
          {t('m18bDpiaOfficerOnPaper', {
            المراقب: signed.nameShown,
            الرافع:
              signed.onPaper.uploadedByName ?? t('m18bDpiaUploaderUnknown'),
            التاريخ: formatDate(signed.onPaper.uploadedAt, language),
          })}
        </p>
        <OpenPaperButton
          label={t('m18bDpiaOfficerPaperOpen')}
          fileName={null}
          fallbackName={t('m18bDpiaOfficerPaperFile')}
          fetchPaper={() => downloadDpiaOfficerPaper(record.id)}
          testId="dpia-officer-paper-open"
        />
      </div>
    );
  }
  // Nothing is signed before the assessment is closed, and the tab already says so.
  if (record.stage !== 'SIGNING') return null;

  const toRecord = (
    <Link href={OFFICER_RECORD} data-testid="dpia-officer-record">
      {t('m18bDpiaOfficerOpenRecord')}
    </Link>
  );
  const state =
    officer === null
      ? 'none'
      : officer.placement === 'OUTSIDE'
        ? 'outside'
        : !officer.hasAccount
          ? 'no-account'
          : officer.isReader
            ? 'yours'
            : 'his';
  const name = officer?.fullName ?? '';

  return (
    <div style={dfOutsideStyle} data-dpia-officer-row={state}>
      <p style={dfLineStyle}>
        <strong>{t('m18bDpiaOfficerRowHeading')}</strong>
      </p>
      {state === 'none' ? (
        <Note tone="warning">
          <p style={dfLineStyle}>{t('m18bDpiaOfficerNone')}</p>
          {toRecord}
        </Note>
      ) : state === 'no-account' ? (
        <Note tone="warning">
          <p style={dfLineStyle}>
            {t('m18bDpiaOfficerNoAccount', { الاسم: name })}
          </p>
          {toRecord}
        </Note>
      ) : state === 'his' ? (
        <Note tone="info">
          {t('m18bDpiaOfficerSignsHimself', { الاسم: name })}
        </Note>
      ) : state === 'yours' ? (
        <Note tone="info">{t('m18bDpiaOfficerIsYou')}</Note>
      ) : canSign ? (
        <>
          <p style={dfLineStyle}>
            {t('m18bDpiaOfficerOutside', { الاسم: name })}
          </p>
          <div>
            <Button
              variant="secondary"
              onClick={onUpload}
              data-testid="dpia-officer-paper"
            >
              {t('m18bDpiaOfficerPaperUpload')}
            </Button>
          </div>
        </>
      ) : (
        <Note tone="info">
          {t('m18bDpiaOfficerOutsideAsk', { الاسم: name })}
        </Note>
      )}
    </div>
  );
}

/** OWNER DECISION 242/5 — the paper an officer from outside the office signed, uploaded for him. */
export function OfficerPaperPanel({
  open,
  form,
  record,
  officer,
  onClose,
  onSigned,
}: {
  open: boolean;
  form: DpiaOfficialForm;
  record: DpiaAssessment;
  officer: DpiaOfficer;
  onClose: () => void;
  onSigned: (after: DpiaAssessment) => void;
}) {
  const { t } = useLanguage();
  const words = form.documentation;
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [job, setJob] = useState(t('m18bDpiaOfficerPaperJobDefault'));
  const [summary, setSummary] = useState('');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const save = async () => {
    if (paper === null) return;
    setBusy(true);
    setError(null);
    try {
      onSigned(
        await signDpiaOfficerRowOnPaper(record.id, {
          paperId: paper.id,
          jobShown: job.trim(),
          summary: summary.trim(),
          ...(notes.trim() ? { notes: notes.trim() } : {}),
        }),
      );
    } catch (err) {
      setError(actionErrorText(err, t, 'm11dDpiaActError'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SidePanel
      open={open}
      heading={t('m18bDpiaOfficerPaperUpload')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="dpia-officer-paper-panel"
    >
      <ActForm
        labels={{
          officerPaper: t('m18bDpiaOfficerPaperField'),
          job: t('m18bDpiaOfficerPaperJob'),
          summary: words.summary,
        }}
        onValidSubmit={save}
        variant="primary"
        submitLabel={t('m18bDpiaOfficerPaperSave')}
        busy={busy}
        submitTestId="dpia-officer-paper-save"
      >
        <p style={dfLineStyle}>
          <bdi>{officer.fullName}</bdi>
          {' · '}
          {words.rows[OFFICER_ROW]}
        </p>
        <Note tone="info">{t('m18bDpiaOfficerPaperExplain')}</Note>
        <PaperUpload
          label={t('m18bDpiaOfficerPaperField')}
          name="officerPaper"
          required
          value={paper}
          onChange={setPaper}
          formAddress={`/dpia-assessments/${record.id}`}
          testId="dpia-officer-paper-file"
        />
        <Field label={t('m18bDpiaOfficerPaperJob')} name="job" required>
          {(p) => (
            <TextInput
              {...p}
              name="job"
              dir="auto"
              required
              maxLength={120}
              value={job}
              onChange={(e) => setJob(e.target.value)}
              data-testid="dpia-officer-paper-job"
            />
          )}
        </Field>
        <Field label={words.summary} name="summary" required>
          {(p) => (
            <TextArea
              {...p}
              name="summary"
              dir="auto"
              rows={5}
              required
              maxLength={8000}
              value={summary}
              onChange={(e) => setSummary(e.target.value)}
              data-testid="dpia-officer-paper-summary"
            />
          )}
        </Field>
        <Field label={words.notes} name="notes">
          {(p) => (
            <TextArea
              {...p}
              name="notes"
              dir="auto"
              rows={3}
              maxLength={4000}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              data-testid="dpia-officer-paper-notes"
            />
          )}
        </Field>
      </ActForm>
    </SidePanel>
  );
}
