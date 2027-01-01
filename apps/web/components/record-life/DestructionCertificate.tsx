'use client';

import { useState } from 'react';
import {
  formatDate,
  formatDateTime,
  formatNumber,
} from '../../lib/i18n/format';
import { ltrIsolate } from '../../lib/i18n/bidi';
import { useLanguage } from '../../lib/i18n/language-context';
import {
  answersOf,
  boxName,
  type FormValues,
} from '../../lib/operation-form/operation-form';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  getCertificateForm,
  openOutsideCertificate,
  type CertificateForm as CertificateTemplate,
  type DisposalBatch,
  type IssueCertificate,
} from '../../lib/record-life/disposal-api';
import {
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { ChoiceField, PanelSubmit } from '../employee/staff-form';
import {
  MoneyFacts,
  MoneyLoadFailed,
  useMoneyData,
} from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import {
  OperationFormAnswers,
  OperationFormFields,
} from '../operation-form/OperationFormFields';
import { OperationPaperButton } from '../operation-form/OperationPaperPanel';
import { PaperUpload } from '../paper/PaperUpload';
import { Form, SkeletonList } from '../ui';

/** The names and days of its signers stand above the answers, with the serial. */
const SIGNERS = [
  'destruction.executorSigner.name',
  'destruction.executorSigner.date',
  'destruction.manager.name',
  'destruction.manager.date',
  'officer.name',
  'officer.date',
];

/** PRIV-FRM-10 as it stands on a batch: its number, who signed it, and what it says. */
export function CertificateOnBatch({ batch }: { batch: DisposalBatch }) {
  const { t, language } = useLanguage();
  const { certificate } = batch;
  if (!certificate) return null;
  const outside = certificate.vendorPaperName !== null;
  return (
    <section style={cfStackStyle} data-testid={`certificate-${batch.id}`}>
      <MoneyFacts
        facts={[
          ...(certificate.serialNumber === null
            ? []
            : [
                {
                  term: t('c1vCertNumber'),
                  value: ltrIsolate(
                    `${certificate.serialYear}/${formatNumber(certificate.serialNumber, language)}`,
                  ),
                  key: 'serial',
                },
              ]),
          {
            term: t('c1vCertIssuedBy'),
            value: t('c1vCertByOn', {
              الاسم: certificate.issuedByName ?? '—',
              التاريخ: formatDate(certificate.issuedAt, language),
            }),
            key: 'issued',
          },
          {
            term: t('c1vCertSecond'),
            value: certificate.secondSignedAt
              ? t('c1vCertByOn', {
                  الاسم: certificate.secondSignedByName ?? '—',
                  التاريخ: formatDateTime(certificate.secondSignedAt, language),
                })
              : t(outside ? 'c1vCertSecondIsTheirs' : 'c1vCertSecondMissing'),
            key: 'second',
          },
        ]}
      />
      <OperationFormAnswers answers={certificate.answers} leaveOut={SIGNERS} />
      {certificate.vendorPaperName ? (
        <StoredFileButton
          label={t('c1vCertTheirs')}
          fileName={certificate.vendorPaperName}
          fetchFile={() => openOutsideCertificate(batch.id)}
          testId={`outside-certificate-${batch.id}`}
        />
      ) : null}
      <div>
        <OperationPaperButton
          operation="DESTRUCTION"
          recordId={batch.id}
          address="/retention-disposal?tab=batches"
          size="sm"
        />
      </div>
    </section>
  );
}

/** What the system cannot know of a destruction; the rest it writes itself. */
export function CertificateForm(props: {
  busy: boolean;
  onIssue: (body: IssueCertificate) => void;
}) {
  const { t } = useLanguage();
  const { data, failed, reload } = useMoneyData(
    getCertificateForm,
    'c1vCertFormFailed',
  );
  if (failed)
    return <MoneyLoadFailed title={failed} onRetry={() => void reload()} />;
  return data ? (
    <Boxes template={data} {...props} />
  ) : (
    <SkeletonList rows={6} label={t('commonLoading')} />
  );
}

function Boxes({
  template: { form, outsideParties },
  busy,
  onIssue,
}: {
  template: CertificateTemplate;
  busy: boolean;
  onIssue: (body: IssueCertificate) => void;
}) {
  const { t } = useLanguage();
  const [by, setBy] = useState<'OFFICE' | 'OUTSIDE' | ''>('');
  const [vendorId, setVendorId] = useState('');
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [values, setValues] = useState<FormValues>({});
  const outside = by === 'OUTSIDE';
  const choices = [
    { value: 'OFFICE' as const, label: t('c1vCertByOffice') },
    // Only a party of the register can be named: with none, the office did it.
    ...(outsideParties.length > 0
      ? [{ value: 'OUTSIDE' as const, label: t('c1vCertByOutside') }]
      : []),
  ];
  return (
    <Form
      labels={{
        ...Object.fromEntries(form.boxes.map((b) => [boxName(b.key), b.label])),
        destroyedBy: t('c1vCertBy'),
        vendorId: t('c1vCertParty'),
        paperId: t('c1vCertTheirs'),
      }}
      onValidSubmit={() =>
        onIssue({
          answers: answersOf(form, values),
          ...(outside ? { vendorId, paperId: paper?.id } : {}),
        })
      }
      style={cfFormStyle}
      data-testid="certificate-form"
    >
      <p style={cfLineStyle}>{t('c1vCertIntro')}</p>
      <ChoiceField
        label={t('c1vCertBy')}
        name="destroyedBy"
        required
        value={by}
        onChange={setBy}
        hint={outsideParties.length === 0 ? t('c1vCertNoParties') : undefined}
        options={choices}
        emptyLabel={t('m10ChooseOne')}
        testId="certificate-by"
      />
      {outside ? (
        <>
          <ChoiceField
            label={t('c1vCertParty')}
            name="vendorId"
            required
            value={vendorId}
            onChange={setVendorId}
            options={outsideParties.map(({ id, name }) => ({
              value: id,
              label: name,
            }))}
            emptyLabel={t('m10ChooseOne')}
            testId="certificate-party"
          />
          <PaperUpload
            label={t('c1vCertTheirs')}
            name="paperId"
            required
            value={paper}
            onChange={setPaper}
            formAddress="/retention-disposal?tab=batches"
            testId="certificate-paper"
          />
        </>
      ) : null}
      <OperationFormFields
        template={form}
        values={values}
        onChange={(key, value) =>
          setValues((now) => ({ ...now, [key]: value }))
        }
      />
      <p style={cfQuietStyle}>
        {t(outside ? 'c1vCertNextOutside' : 'c1vCertNextOffice')}
      </p>
      <PanelSubmit
        label={t('rdIssueCertificateButton')}
        busy={busy}
        testId="certificate-issue"
      />
    </Form>
  );
}
