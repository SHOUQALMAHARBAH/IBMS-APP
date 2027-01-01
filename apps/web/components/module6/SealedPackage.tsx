'use client';

import { useState } from 'react';
import { nameWithKind, saveBlob } from '../../lib/download-blob';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import {
  downloadWholeRfqPackage,
  type SendReadinessLine,
} from '../../lib/rfq/module-6-api';
import { ActForm, Button, Field, Note, TextArea, TextInput } from '../ui';
import {
  m6CheckLabelStyle,
  m6CheckStyle,
  m6StackStyle,
} from './module6.styles';

/**
 * Decision 252/6 — an answer about his health is not written in a file by itself. The package says how many it
 * leaves out, and the whole one is opened by the code and a written reason. What was handed over is then said
 * once, because the register of transfers names every box that left.
 */
export function SealedPackage({
  line,
  companyName,
  handedOver,
  onHandedOver,
}: {
  line: SendReadinessLine;
  companyName: string;
  handedOver: boolean;
  onHandedOver: (yes: boolean) => void;
}) {
  const { t } = useLanguage();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const paper = line.signedPaper === true;
  const labels = {
    reason: t(paper ? 'm6SignedPaperReason' : 'm6SealedReason'),
  };
  const errors = useFieldErrors(labels);
  const id = line.submissionId;
  if ((line.sealedBoxes ?? 0) === 0) return null;

  async function download() {
    setBusy(true);
    errors.clear();
    try {
      const blob = await downloadWholeRfqPackage(id, reason);
      saveBlob(blob, nameWithKind(blob, companyName));
      setAsking(false);
      setReason('');
      onHandedOver(true);
    } catch (err) {
      errors.capture(err, 'm6PackageError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div style={m6StackStyle} data-testid={`rfq-sealed-${id}`}>
      <Note tone="warning">
        {paper
          ? t('m6SignedPaperNote')
          : t('m6SealedLeftOut', { العدد: line.sealedBoxes ?? 0 })}
        {line.mayOpenSealed ? '' : ` ${t('m6SealedNeedsCode')}`}
      </Note>
      {!line.mayOpenSealed || line.status !== 'READY_TO_SEND' ? null : asking ? (
        <ActForm
          labels={labels}
          onValidSubmit={download}
          submitLabel={t(
            paper ? 'm6SignedPaperDownload' : 'm6SealedDownload',
          )}
          busyLabel={t('commonWorking')}
          busy={busy}
          variant="secondary"
          serverError={errors.fieldError}
          submitTestId={`rfq-sealed-download-${id}`}
        >
          <Field
            label={labels.reason}
            name="reason"
            required
            hint={t(paper ? 'c1aShareReasonHint' : 'm6SealedReasonHint')}
            error={errors.fieldError('reason')}
          >
            {(props) => (
              <TextArea
                {...props}
                name="reason"
                dir="auto"
                rows={2}
                required
                minLength={10}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                data-testid={`rfq-sealed-reason-${id}`}
              />
            )}
          </Field>
          {errors.banner ? <p role="alert">{errors.banner}</p> : null}
        </ActForm>
      ) : (
        <div>
          <Button
            variant="secondary"
            onClick={() => setAsking(true)}
            data-testid={`rfq-sealed-open-${id}`}
          >
            {t(paper ? 'm6SignedPaperOpen' : 'm6SealedOpen')}
          </Button>
        </div>
      )}
      {line.status === 'READY_TO_SEND' && !paper ? (
        <label style={m6CheckLabelStyle}>
          <TextInput
            type="checkbox"
            style={m6CheckStyle}
            checked={handedOver}
            onChange={(e) => onHandedOver(e.target.checked)}
            data-testid={`rfq-sealed-handed-${id}`}
          />
          <span>{t('m6SealedHanded', { الشركة: companyName })}</span>
        </label>
      ) : null}
    </div>
  );
}
