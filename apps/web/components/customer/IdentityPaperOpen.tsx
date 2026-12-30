'use client';

import { useState } from 'react';
import { isPermissionRefused } from '../../lib/auth/api-client';
import { revealCustomerDocument } from '../../lib/customer/customer-api';
import { saveBlob } from '../../lib/download-blob';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import { ActForm, Button, Field, TextArea } from '../ui';
import { cfQuietStyle } from '../claim/claim-follow.styles';
import { repeatableRowStyle } from './customer.styles';

/** What the api asks of the reason: the same two limits the number's own reveal has. */
const REASON_MIN = 10;
const REASON_MAX = 1000;

/**
 * THE PICTURE OF AN IDENTITY CARD OR A PASSPORT — opened the way the national number is shown
 * (module 8, owner decision 241/6): a press, a written reason, then the paper. The reason is
 * recorded before the file leaves the api.
 *
 * A reader who does not hold the code is told why in words and is offered no button — whether the
 * screen knew it before the press, or the api said so after it.
 */
export function IdentityPaperOpen({
  customerId,
  doc,
  mayReveal,
}: {
  customerId: string;
  doc: { id: string; fileName: string; customerPaperKind: string | null };
  mayReveal: boolean;
}) {
  const { t } = useLanguage();
  const [refused, setRefused] = useState(false);
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const labels = { reason: t('customerPaperOpenReason') };
  const errors = useFieldErrors(labels);

  async function open() {
    setBusy(true);
    errors.clear();
    try {
      const blob = await revealCustomerDocument(customerId, doc.id, reason);
      saveBlob(blob, doc.fileName);
      setAsking(false);
      setReason('');
    } catch (err) {
      // By the api's own code, never by the number: an old session answers 403 too.
      if (isPermissionRefused(err)) setRefused(true);
      else errors.capture(err, 'm7PaperOpenError');
    } finally {
      setBusy(false);
    }
  }

  if (!mayReveal || refused) {
    return (
      <p
        role="note"
        style={cfQuietStyle}
        data-identity-paper-needs-code={doc.id}
      >
        {t(
          doc.customerPaperKind === null
            ? 'customerPaperUnsaidNeedsRevealCode'
            : 'customerPaperNeedsRevealCode',
        )}
      </p>
    );
  }
  if (!asking) {
    return (
      <Button
        type="button"
        variant="secondary"
        size="sm"
        data-testid={`customer-paper-open-${doc.id}`}
        onClick={() => setAsking(true)}
      >
        {t('m7PaperOpen')}
      </Button>
    );
  }
  return (
    <ActForm
      labels={labels}
      onValidSubmit={() => void open()}
      submitLabel={t('customerPaperOpenConfirm')}
      busy={busy}
      variant="secondary"
      size="sm"
      serverError={errors.fieldError}
      style={repeatableRowStyle}
      submitTestId={`customer-paper-reveal-${doc.id}`}
      data-identity-paper-reason={doc.id}
    >
      <Field
        label={labels.reason}
        name="reason"
        required
        hint={t('customerPaperOpenReasonHint')}
        error={errors.fieldError('reason')}
      >
        {(props) => (
          <TextArea
            {...props}
            name="reason"
            dir="auto"
            rows={2}
            required
            minLength={REASON_MIN}
            maxLength={REASON_MAX}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            data-testid={`customer-paper-reason-${doc.id}`}
          />
        )}
      </Field>
      {errors.banner ? (
        <p role="alert" data-identity-paper-refused={doc.id}>
          {errors.banner}
        </p>
      ) : null}
    </ActForm>
  );
}
