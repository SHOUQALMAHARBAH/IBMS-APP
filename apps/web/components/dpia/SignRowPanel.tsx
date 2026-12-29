'use client';

import { useState } from 'react';
import { useLanguage } from '../../lib/i18n/language-context';
import { actionErrorText } from '../../lib/i18n/action-error';
import {
  DPIA_ROWS_WITH_NOTES,
  signDpiaRow,
  type DpiaAssessment,
  type DpiaOfficialForm,
  type DpiaSignatureRow,
} from '../../lib/pdpl/dpia-assessment-api';
import {
  ActForm,
  Field,
  Note,
  Select,
  SidePanel,
  TextArea,
  TextInput,
} from '../ui';
import { Ltr } from '../ui/Ltr';
import {
  CombinedDutyReasonField,
  combinedDutyTooShort,
  needsCombinedDutyDeclaration,
} from '../ui/CombinedDutyReasonField';
import { dfLineStyle, dfOutsideStyle } from './dpia.styles';

/** MODULE 11 item 9 — one person signs one row of the form's last table. */
export function SignRowPanel({
  open,
  form,
  record,
  signer,
  user,
  onClose,
  onSigned,
}: {
  open: boolean;
  form: DpiaOfficialForm;
  record: DpiaAssessment;
  signer: { nameShown: string | null; jobShown: string | null };
  user: {
    id: string;
    email: string;
    dutySegregationMode?: 'SEGREGATED' | 'COMBINED';
  };
  onClose: () => void;
  onSigned: (after: DpiaAssessment) => void;
}) {
  const { t } = useLanguage();
  const [row, setRow] = useState<DpiaSignatureRow | ''>('');
  const [job, setJob] = useState(signer.jobShown ?? '');
  const [notes, setNotes] = useState('');
  const [summary, setSummary] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const words = form.documentation;
  const unsigned = form.signatureRows.filter(
    (r) => !record.signatures.some((s) => s.row === r),
  );
  const mine = record.signatures.some((s) => s.signedByUserId === user.id);
  const declares = needsCombinedDutyDeclaration({
    mode: user.dutySegregationMode,
    makerUserId: mine ? user.id : null,
    currentUserId: user.id,
    alreadyDecided: false,
  });
  const takesNotes = DPIA_ROWS_WITH_NOTES.some((r) => r === row);
  const takesSummary = row === 'OFFICER_RECOMMENDATION';

  const sign = async () => {
    if (row === '') return;
    setBusy(true);
    setError(null);
    try {
      onSigned(
        await signDpiaRow(record.id, {
          row,
          jobShown: job.trim(),
          ...(takesNotes && notes.trim() ? { notes: notes.trim() } : {}),
          ...(takesSummary ? { summary: summary.trim() } : {}),
          ...(declares ? { combinedDutyReason: reason.trim() } : {}),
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
      heading={t('m11dDpiaSign')}
      closeLabel={t('commonClose')}
      onClose={onClose}
      error={error}
      testId="dpia-sign-panel"
    >
      {mine && !declares ? (
        <Note tone="warning" data-testid="dpia-sign-refused">
          {t('m11dDpiaSignRefused')}
        </Note>
      ) : (
        <ActForm
          labels={{
            row: t('m11dDpiaSignRow'),
            job: t('m11dDpiaSignJob'),
            summary: words.summary,
          }}
          onValidSubmit={sign}
          variant="primary"
          submitLabel={t('m11dDpiaSignConfirm')}
          busy={busy}
          blockedReason={
            declares && combinedDutyTooShort(reason)
              ? t('m11dDpiaSignSecond')
              : null
          }
          submitTestId="dpia-sign-confirm"
        >
          <p style={dfLineStyle}>{t('m11dDpiaSignExplain')}</p>
          <Field label={t('m11dDpiaSignRow')} name="row" required>
            {(p) => (
              <Select
                {...p}
                name="row"
                required
                value={row}
                onChange={(e) => {
                  const picked = unsigned.find((r) => r === e.target.value);
                  setRow(picked ?? '');
                }}
                data-testid="dpia-sign-row"
              >
                <option value="">{t('m11dDpiaSignRowChoose')}</option>
                {unsigned.map((r) => (
                  <option key={r} value={r}>
                    {words.rows[r]}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <p style={dfLineStyle}>
            {`${t('m11dDpiaSignName')}: `}
            {signer.nameShown === null ? (
              <Ltr>{user.email}</Ltr>
            ) : (
              <bdi>{signer.nameShown}</bdi>
            )}
          </p>
          <Field label={t('m11dDpiaSignJob')} name="job" required>
            {(p) => (
              <TextInput
                {...p}
                name="job"
                dir="auto"
                required
                maxLength={120}
                value={job}
                onChange={(e) => setJob(e.target.value)}
                data-testid="dpia-sign-job"
              />
            )}
          </Field>
          {takesSummary ? (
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
                  data-testid="dpia-sign-summary"
                />
              )}
            </Field>
          ) : null}
          {takesNotes ? (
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
                  data-testid="dpia-sign-notes"
                />
              )}
            </Field>
          ) : null}
          {declares ? (
            <div style={dfOutsideStyle}>
              <Note tone="info">{t('m11dDpiaSignSecond')}</Note>
              <CombinedDutyReasonField
                id={record.id}
                value={reason}
                onChange={setReason}
              />
            </div>
          ) : null}
        </ActForm>
      )}
    </SidePanel>
  );
}
