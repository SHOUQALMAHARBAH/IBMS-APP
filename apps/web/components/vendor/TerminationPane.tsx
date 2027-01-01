'use client';

import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { formatDateTime } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  revokeVendorAccess,
  terminateVendor,
} from '../../lib/supporting-operations/vendor-api';
import {
  DISPOSAL_CHECKS,
  fileVendorReturnProof,
  openVendorReturnProof,
  setVendorDisposalChecks,
  type DisposalCheck,
} from '../../lib/supporting-operations/vendor-relationship-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfHeadingStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, PanelSubmit } from '../employee/staff-form';
import { StoredFileButton } from '../module12/Module12bShared';
import { PaperUpload } from '../paper/PaperUpload';
import { Button, Form, Note, VISUALLY_HIDDEN } from '../ui';
import { plainFieldsetStyle } from './vendor.styles';
import { useVendorPanel, type VendorPaneProps } from './vendor-pane';

export const DISPOSAL_CHECK_LABEL: Record<DisposalCheck, TranslationKey> = {
  CERTIFICATE_PER_BATCH: 'c1vCheck_CERTIFICATE_PER_BATCH',
  METHOD_FITS_GRADE: 'c1vCheck_METHOD_FITS_GRADE',
  CUSTODY_RECORDS: 'c1vCheck_CUSTODY_RECORDS',
  SIGNS_CONFIDENTIALITY: 'c1vCheck_SIGNS_CONFIDENTIALITY',
};

/** The end of the work: the tick of whoever ends it, and beside it what the vendor itself wrote. */
export function TerminationPane({
  vendor,
  relationship,
  user,
  reload,
}: VendorPaneProps) {
  const { t, language } = useLanguage();
  const act = useVendorPanel<never>(reload);
  const [attested, setAttested] = useState(false);
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const endedAt = vendor.terminationDataReturnConfirmedAt;
  const mayEnd = hasPermission(user, 'vendor.deactivate');
  const formAddress = `/vendors/${vendor.id}?tab=termination`;

  return (
    <div style={cfStackStyle} data-testid="vendor-termination">
      <section style={cfCardStyle}>
        {endedAt === null && mayEnd ? (
          <Form
            labels={{ returnProofPaperId: t('c1vEndProof') }}
            onValidSubmit={() =>
              act.send(
                () => terminateVendor(vendor.id, attested, paper?.id),
                t('c1vEndDone'),
              )
            }
            style={cfFormStyle}
          >
            <CheckRow
              checked={attested}
              onChange={setAttested}
              testId="end-attestation"
            >
              {t('vendTerminateAttestation', { vendor: vendor.name })}
            </CheckRow>
            <PaperUpload
              label={t('c1vEndProof')}
              name="returnProofPaperId"
              value={paper}
              onChange={setPaper}
              formAddress={formAddress}
              testId="end-proof"
            />
            <p style={cfQuietStyle}>{t('c1vEndProofLater')}</p>
            <div style={cfRowStyle}>
              <Button
                type="submit"
                variant="primary"
                disabled={!attested}
                loading={act.busy}
              >
                {t('vendTerminateButton')}
              </Button>
            </div>
          </Form>
        ) : null}
        <p>
          {t('vendTerminationConfirmed')}{' '}
          {endedAt ? formatDateTime(endedAt, language) : t('vendNotTerminated')}
        </p>
        <p>
          {t('vendAccessRevoked')}{' '}
          {vendor.accessRevokedAt
            ? formatDateTime(vendor.accessRevokedAt, language)
            : t('vendNotRevoked')}
        </p>
        {endedAt !== null && vendor.accessRevokedAt === null && mayEnd ? (
          <div style={cfRowStyle}>
            <Button
              variant="primary"
              loading={act.busy}
              onClick={() =>
                act.send(
                  () => revokeVendorAccess(vendor.id),
                  t('c1vAccessRevoked'),
                )
              }
            >
              {t('vendRevokeAccessButton')}
            </Button>
          </div>
        ) : null}
        {relationship.returnProof ? (
          <StoredFileButton
            label={t('c1vEndProof')}
            fileName={`${t('c1vEndProof')}-${vendor.name}`}
            fetchFile={() => openVendorReturnProof(vendor.id)}
            testId="end-proof-open"
          />
        ) : endedAt === null ? null : (
          <>
            <Note tone="warning">{t('c1vEndProofMissing')}</Note>
            {mayEnd ? (
              <Form
                labels={{ paperId: t('c1vEndProof') }}
                onValidSubmit={() =>
                  paper &&
                  act.send(
                    () => fileVendorReturnProof(vendor.id, paper.id),
                    t('c1vEndProofSaved'),
                  )
                }
                style={cfFormStyle}
              >
                <PaperUpload
                  label={t('c1vEndProof')}
                  name="paperId"
                  required
                  value={paper}
                  onChange={setPaper}
                  formAddress={formAddress}
                  testId="end-proof-later"
                />
                <PanelSubmit
                  label={t('c1vEndProofAdd')}
                  busy={act.busy}
                  testId="end-proof-save"
                />
              </Form>
            ) : null}
          </>
        )}
        {act.error ? <p role="alert">{act.error}</p> : null}
      </section>
      {act.toast}
    </div>
  );
}

/** PRIV-STD-03, annex B: what is checked of whoever destroys the office's records. */
export function DisposalChecks({
  vendor,
  relationship,
  user,
  reload,
}: VendorPaneProps) {
  const { t } = useLanguage();
  const act = useVendorPanel<never>(reload);
  const [checks, setChecks] = useState<readonly DisposalCheck[]>(
    relationship.disposalChecks,
  );
  const mayWrite =
    hasPermission(user, 'vendor.update') &&
    vendor.terminationDataReturnConfirmedAt === null;
  return (
    <section style={cfCardStyle} data-testid="vendor-disposal-checks">
      <h3 style={cfHeadingStyle}>{t('c1vChecks')}</h3>
      <p style={cfQuietStyle}>{t('c1vChecksHint')}</p>
      <fieldset disabled={!mayWrite} style={plainFieldsetStyle}>
        <legend style={VISUALLY_HIDDEN}>{t('c1vChecks')}</legend>
        {DISPOSAL_CHECKS.map((check) => (
          <CheckRow
            key={check}
            checked={checks.includes(check)}
            onChange={(on) =>
              setChecks((now) =>
                DISPOSAL_CHECKS.filter((c) =>
                  c === check ? on : now.includes(c),
                ),
              )
            }
            testId={`check-${check}`}
          >
            {t(DISPOSAL_CHECK_LABEL[check])}
          </CheckRow>
        ))}
      </fieldset>
      {mayWrite ? (
        <div style={cfRowStyle}>
          <Button
            variant="secondary"
            loading={act.busy}
            onClick={() =>
              act.send(
                () => setVendorDisposalChecks(vendor.id, checks),
                t('c1vChecksSaved'),
              )
            }
            data-testid="checks-save"
          >
            {t('c1vChecksSave')}
          </Button>
        </div>
      ) : null}
      {act.error ? <p role="alert">{act.error}</p> : null}
      {act.toast}
    </section>
  );
}
