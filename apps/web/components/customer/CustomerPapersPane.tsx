'use client';

import { useState } from 'react';
import {
  addCustomerDocument,
  openCustomerDocument,
  type CustomerDocument,
  type DocumentClassification,
} from '../../lib/customer/customer-api';
import { ENUM_LABEL } from '../../lib/i18n/enum-labels';
import { useLanguage } from '../../lib/i18n/language-context';
import { useFieldErrors } from '../../lib/i18n/use-field-errors';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import { PaperOpen } from '../paper/PaperOpen';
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
import { repeatableRowStyle } from './customer.styles';

const CLASSIFICATIONS: readonly DocumentClassification[] = [
  'CONFIDENTIAL',
  'HIGHLY_CONFIDENTIAL',
];

/** THE CUSTOMER'S PAPERS: each opened by whoever reads the file, one added by whoever takes KYC. */
export function CustomerPapersPane({
  customerId,
  documents,
  canAdd,
  onAdded,
}: {
  customerId: string;
  documents: CustomerDocument[];
  canAdd: boolean;
  onAdded: () => Promise<void> | void;
}) {
  const { t } = useLanguage();
  const [adding, setAdding] = useState(false);
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [classification, setClassification] =
    useState<DocumentClassification>('CONFIDENTIAL');
  const [busy, setBusy] = useState(false);
  const labels = {
    paperId: t('m7PaperFile'),
    classification: t('customerWizardClassificationLabel'),
  };
  const errors = useFieldErrors(labels);

  async function add() {
    if (paper === null) return;
    setBusy(true);
    errors.clear();
    try {
      await addCustomerDocument(customerId, {
        paperId: paper.id,
        classification,
      });
      setPaper(null);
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
            — {t(ENUM_LABEL.DocumentClassification[d.classification])}{' '}
            <PaperOpen
              doc={d}
              fetchPaper={() => openCustomerDocument(customerId, d.id)}
              testId={`customer-paper-open-${d.id}`}
            />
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
                testId="customer-paper"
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
