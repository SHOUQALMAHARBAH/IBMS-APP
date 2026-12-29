'use client';

import { useState } from 'react';
import {
  addCustomerDocument,
  openCustomerDocument,
  sayCustomerDocumentKind,
  type CustomerDocument,
  type CustomerPaperKind,
  type DocumentClassification,
} from '../../lib/customer/customer-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { PaperOpen } from '../paper/PaperOpen';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import {
  ActForm,
  Button,
  Card,
  EmptyState,
  Field,
  FormCell,
  FormGrid,
  Select,
  SidePanel,
} from '../ui';
import { CustomerPaperKindField } from './CustomerPaperKindField';
import { IdentityPaperOpen } from './IdentityPaperOpen';
import { repeatableRowStyle } from './customer.styles';

const CLASSIFICATIONS: readonly DocumentClassification[] = [
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
];

/**
 * A PAPER NOBODY HAS SAID THE KIND OF — whoever takes the file's papers says it, once.
 *
 * Until then it is treated as an identity paper (the api's own default), so a paper filed before
 * the kind was asked is not opened more easily than a picture of the card.
 */
function SayPaperKind({
  customerId,
  documentId,
  onSaid,
}: {
  customerId: string;
  documentId: string;
  onSaid: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [kind, setKind] = useState<CustomerPaperKind | ''>('');
  const [busy, setBusy] = useState(false);
  const labels = { kind: t('customerPaperKindLabel') };
  const errors = useFieldErrors(labels);

  async function say() {
    if (kind === '') return;
    setBusy(true);
    errors.clear();
    try {
      await sayCustomerDocumentKind(customerId, documentId, kind);
      await onSaid();
    } catch (err) {
      errors.capture(err, 'customerPaperKindSaveError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <ActForm
      labels={labels}
      onValidSubmit={() => void say()}
      submitLabel={t('customerPaperKindSave')}
      busy={busy}
      variant="secondary"
      size="sm"
      serverError={errors.fieldError}
      submitTestId={`customer-paper-kind-save-${documentId}`}
      data-customer-paper-say-kind={documentId}
    >
      <CustomerPaperKindField
        value={kind}
        onChange={setKind}
        hint={t('customerPaperKindNotSaidHint')}
        error={errors.fieldError('kind')}
        testId={`customer-paper-kind-${documentId}`}
      />
      {errors.banner ? <p role="alert">{errors.banner}</p> : null}
    </ActForm>
  );
}

/** THE CUSTOMER'S PAPERS: each opened by whoever reads the file, one added by whoever takes KYC. */
export function CustomerPapersPane({
  customerId,
  documents,
  canAdd,
  canReveal,
  onAdded,
}: {
  customerId: string;
  documents: CustomerDocument[];
  canAdd: boolean;
  /** Holds the code that shows the full national number: the picture of the card shows it too. */
  canReveal: boolean;
  onAdded: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [adding, setAdding] = useState(false);
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [classification, setClassification] =
    useState<DocumentClassification>('CONFIDENTIAL');
  const [kind, setKind] = useState<CustomerPaperKind | ''>('');
  const [busy, setBusy] = useState(false);
  const labels = {
    paperId: t('m7PaperFile'),
    kind: t('customerPaperKindLabel'),
    classification: t('customerWizardClassificationLabel'),
  };
  const errors = useFieldErrors(labels);

  async function add() {
    if (paper === null || kind === '') return;
    setBusy(true);
    errors.clear();
    try {
      await addCustomerDocument(customerId, {
        paperId: paper.id,
        classification,
        kind,
      });
      setPaper(null);
      setKind('');
      setAdding(false);
      await onAdded();
    } catch (err) {
      errors.capture(err, 'm7PaperUploadError');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div data-testid="customer-pane-documents">
      {/* Opened from the bell for a paper left behind: the same panel, with the paper offered in it. */}
      {canAdd ? <OpenForUnsavedPaper onArrive={() => setAdding(true)} /> : null}
      <Card title={t('customerDocumentsHeading')}>
        {canAdd ? (
          <Button
            type="button"
            size="sm"
            onClick={() => setAdding(true)}
            data-testid="customer-paper-add"
          >
            {t('m7PaperAdd')}
          </Button>
        ) : null}
        {documents.length === 0 ? (
          <EmptyState title={t('customerDocumentsNone')} />
        ) : null}
        {documents.map((d) => (
          <div key={d.id} style={repeatableRowStyle}>
            <strong>
              <bdi>{d.fileName}</bdi>
            </strong>{' '}
            — {t(ENUM_LABEL.DocumentClassification[d.classification])}
            {/* A row from before papers were uploaded has no file and so no kind to speak of. */}
            {d.category === 'CUSTOMER_PAPER' ? (
              <span data-customer-paper-kind={d.id}>
                {' — '}
                {d.customerPaperKind === null
                  ? t('customerPaperKindNotSaid')
                  : t(ENUM_LABEL.CustomerPaperKind[d.customerPaperKind])}
              </span>
            ) : null}{' '}
            {d.opensWithReason ? (
              <IdentityPaperOpen
                customerId={customerId}
                doc={d}
                mayReveal={canReveal}
              />
            ) : (
              <PaperOpen
                doc={d}
                fetchPaper={() => openCustomerDocument(customerId, d.id)}
                testId={`customer-paper-open-${d.id}`}
              />
            )}
            {canAdd &&
            d.category === 'CUSTOMER_PAPER' &&
            d.customerPaperKind === null ? (
              <SayPaperKind
                customerId={customerId}
                documentId={d.id}
                onSaid={onAdded}
              />
            ) : null}
          </div>
        ))}
      </Card>
      <SidePanel
        open={adding}
        heading={t('m7PaperAdd')}
        closeLabel={t('commonClose')}
        onClose={() => setAdding(false)}
        error={errors.banner}
        testId="customer-paper-panel"
      >
        <ActForm
          labels={labels}
          onValidSubmit={() => void add()}
          submitLabel={t('m7PaperAddSubmit')}
          busy={busy}
          serverError={errors.fieldError}
          submitTestId="customer-paper-submit"
        >
          <FormGrid>
            <FormCell span={12}>
              <PaperUpload
                label={labels.paperId}
                name="paperId"
                required
                value={paper}
                onChange={setPaper}
                error={errors.fieldError('paperId')}
                formAddress={`/customers/${customerId}?pane=documents`}
                testId="customer-paper"
              />
            </FormCell>
            <FormCell span={12}>
              <CustomerPaperKindField
                value={kind}
                onChange={setKind}
                hint={t('customerPaperKindHint')}
                error={errors.fieldError('kind')}
                testId="customer-paper-kind"
              />
            </FormCell>
            <FormCell span={12}>
              <Field label={labels.classification} name="classification">
                {(props) => (
                  <Select
                    {...props}
                    name="classification"
                    value={classification}
                    onChange={(e) =>
                      setClassification(
                        e.target.value as DocumentClassification,
                      )
                    }
                  >
                    {CLASSIFICATIONS.map((c) => (
                      <option key={c} value={c}>
                        {t(ENUM_LABEL.DocumentClassification[c])}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
            </FormCell>
          </FormGrid>
        </ActForm>
      </SidePanel>
    </div>
  );
}
