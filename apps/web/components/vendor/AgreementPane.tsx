'use client';

import { useState } from 'react';
import { hasPermission } from '../../lib/auth/permissions';
import { dateBoxValue, formatDate } from '../../lib/i18n/format';
import { useLanguage } from '../../lib/i18n/language-context';
import type { TranslationKey } from '../../lib/i18n/translations';
import type { UploadedPaper } from '../../lib/paper/paper-api';
import {
  createVendorDpa,
  dpoApproveDpa,
  signDpa,
  type DataProcessingAgreement,
} from '../../lib/supporting-operations/vendor-api';
import {
  AGREEMENT_CLAUSES,
  openSignedAgreement,
  setVendorContract,
  type AgreementClause,
} from '../../lib/supporting-operations/vendor-relationship-api';
import {
  cfCardStyle,
  cfFormStyle,
  cfLineStyle,
  cfQuietStyle,
  cfRowStyle,
  cfStackStyle,
} from '../claim/claim-follow.styles';
import { CheckRow, NoteField, PanelSubmit } from '../employee/staff-form';
import { MoneyFacts } from '../finance/money-list';
import { StoredFileButton } from '../module12/Module12bShared';
import { OpenForUnsavedPaper } from '../paper/OfferedPapers';
import { PaperUpload } from '../paper/PaperUpload';
import { Badge, Button, EmptyState, Form, SidePanel } from '../ui';
import { CombinedDutyOnRecord } from '../ui/CombinedDutyOnRecord';
import { DateField } from '../ui/DateField';
import { DpaRowActions } from './DpaRowActions';
import { useVendorPanel, type VendorPaneProps } from './vendor-pane';

export const CLAUSE_LABEL: Record<AgreementClause, TranslationKey> = {
  PURPOSE_AND_SCOPE: 'c1vClause_PURPOSE_AND_SCOPE',
  SECURITY_MEASURES: 'c1vClause_SECURITY_MEASURES',
  BREACH_NOTICE: 'c1vClause_BREACH_NOTICE',
  SUB_PROCESSORS: 'c1vClause_SUB_PROCESSORS',
  EVIDENCE_OF_COMPLIANCE: 'c1vClause_EVIDENCE_OF_COMPLIANCE',
  RETURN_OR_DESTROY: 'c1vClause_RETURN_OR_DESTROY',
  CROSS_BORDER_TERMS: 'c1vClause_CROSS_BORDER_TERMS',
};

type Panel = { of: 'contract' } | { of: 'sign'; id: string };

/** The contract's start, and the agreements of PRIV-STD-04 6.4 with what each holds and lacks. */
export function AgreementPane({
  vendor,
  relationship,
  agreements,
  user,
  reload,
}: VendorPaneProps) {
  const { t, language } = useLanguage();
  const panel = useVendorPanel<Panel>(reload);
  const [declarations, setDeclarations] = useState<Record<string, string>>({});
  const ended = vendor.terminationDataReturnConfirmedAt !== null;
  const mayWrite = hasPermission(user, 'vendor.update') && !ended;
  const mayApprove = hasPermission(user, 'dpa.approve');
  const { crossBorderTransfer: outside, contractStartedOn } = relationship;

  return (
    <div style={cfStackStyle} data-testid="vendor-dpa">
      <OpenForUnsavedPaper
        onArrive={(address) => {
          const id = address.get('agreement');
          if (id && mayWrite) panel.open({ of: 'sign', id });
        }}
      />
      <section style={cfCardStyle}>
        <MoneyFacts
          facts={[
            {
              term: t('c1vContractStarted'),
              value: contractStartedOn
                ? formatDate(contractStartedOn, language)
                : t('c1vContractNone'),
              key: 'contract',
            },
            {
              term: t('c1vCross'),
              value:
                outside === null
                  ? t('c1vCrossUnknown')
                  : t(outside ? 'vendYes' : 'vendNo'),
              key: 'cross-border',
            },
          ]}
        />
        {mayWrite ? (
          <div style={cfRowStyle}>
            <Button
              variant="primary"
              onClick={() =>
                panel.send(
                  () => createVendorDpa(vendor.id),
                  t('c1vNewAgreementSaid'),
                )
              }
              loading={panel.busy && panel.panel === null}
            >
              {t('vendCreateDpaButton')}
            </Button>
            <Button
              variant="secondary"
              onClick={() => panel.open({ of: 'contract' })}
              data-testid="contract-record"
            >
              {t('c1vContractRecord')}
            </Button>
          </div>
        ) : null}
      </section>

      {agreements.length === 0 ? (
        <EmptyState
          title={t('vendNoDpas')}
          description={mayWrite ? t('c1vAgreementEmptyNext') : undefined}
        />
      ) : (
        agreements.map((a) => (
          <section key={a.id} style={cfCardStyle} data-agreement={a.id}>
            <MoneyFacts
              facts={[
                {
                  term: t('vendColSigned'),
                  value: a.signedAt
                    ? formatDate(a.signedAt, language)
                    : t('vendUnsigned'),
                  key: 'signed',
                },
                a.signedAt === null
                  ? null
                  : {
                      term: t('c1vAgreementEnds'),
                      value: a.expiresAt
                        ? formatDate(a.expiresAt, language)
                        : t('c1vAgreementNoEnd'),
                      key: 'ends',
                    },
                a.assessedByName === null
                  ? null
                  : {
                      term: t('c1vAgreementPreparedBy'),
                      value: (
                        <bdi data-dpa-assessor={a.id}>{a.assessedByName}</bdi>
                      ),
                      key: 'assessor',
                    },
                {
                  term: t('vendColDpoApproved'),
                  value: (
                    <>
                      {a.dpoApprovedByUserId ? t('vendYes') : t('vendNo')}
                      {a.dpoApprovedByName ? (
                        <div data-dpa-approver={a.id}>
                          <bdi>
                            {t('endorsementRefundApprovedBy', {
                              user: a.dpoApprovedByName,
                            })}
                          </bdi>
                        </div>
                      ) : null}
                    </>
                  ),
                  key: 'approved',
                },
              ]}
            />
            <CombinedDutyOnRecord
              act={a.combinedDutyAct}
              testId={`combined-duty-dpa-${a.id}`}
            />
            {a.signedAt ? <WhatItHolds agreement={a} /> : null}
            <div style={cfRowStyle}>
              {a.document ? (
                <StoredFileButton
                  label={t('c1vAgreementFile')}
                  fileName={`${t('c1vAgreementFile')}-${vendor.name}`}
                  fetchFile={() => openSignedAgreement(a.id)}
                  testId={`agreement-file-${a.id}`}
                />
              ) : a.signedAt ? (
                <span style={cfQuietStyle}>{t('c1vAgreementNoFile')}</span>
              ) : null}
              {ended ? null : (
                <DpaRowActions
                  dpa={a}
                  canUpdateVendor={mayWrite}
                  canDpoApprove={mayApprove}
                  viewer={user}
                  declaration={declarations[a.id] ?? ''}
                  onDeclaration={(next) =>
                    setDeclarations((now) => ({ ...now, [a.id]: next }))
                  }
                  onSign={(id) => panel.open({ of: 'sign', id })}
                  onDpoApprove={(id, reason) =>
                    panel.send(
                      () => dpoApproveDpa(id, reason),
                      t('c1vAgreementApproved'),
                    )
                  }
                />
              )}
            </div>
          </section>
        ))
      )}
      {panel.panel === null && panel.error ? (
        <p role="alert">{panel.error}</p>
      ) : null}

      <SidePanel
        open={panel.panel !== null}
        heading={t(
          panel.panel?.of === 'contract'
            ? 'c1vContractRecord'
            : 'c1vAgreementSign',
        )}
        closeLabel={t('commonClose')}
        onClose={panel.close}
        error={panel.error}
        testId="vendor-agreement-panel"
      >
        {panel.panel?.of === 'contract' ? (
          <ContractForm
            before={contractStartedOn}
            busy={panel.busy}
            onSave={(day) =>
              panel.send(
                () => setVendorContract(vendor.id, day),
                t('c1vContractSaved'),
              )
            }
          />
        ) : panel.panel?.of === 'sign' ? (
          <SignForm
            key={panel.panel.id}
            agreementId={panel.panel.id}
            vendorId={vendor.id}
            // Kept in Jordan, and the clause about leaving it is not asked.
            asked={AGREEMENT_CLAUSES.filter(
              (c) => c !== 'CROSS_BORDER_TERMS' || outside !== false,
            )}
            busy={panel.busy}
            onSave={(id, input) =>
              panel.send(() => signDpa(id, input), t('c1vAgreementSaved'))
            }
          />
        ) : null}
      </SidePanel>
      {panel.toast}
    </div>
  );
}

function WhatItHolds({ agreement: a }: { agreement: DataProcessingAgreement }) {
  const { t } = useLanguage();
  if (a.missingClauses.length === 0)
    return (
      <p style={cfQuietStyle} data-clauses="whole">
        {t('c1vAgreementWhole')}
      </p>
    );
  return (
    <div data-clauses="lacking">
      <p style={cfLineStyle}>
        <Badge tone="warning">{t('c1vAgreementIncomplete')}</Badge>{' '}
        {t('c1vAgreementLacks', {
          البنود: a.missingClauses.map((c) => t(CLAUSE_LABEL[c])).join('، '),
        })}
      </p>
      {a.missingClausesReason ? (
        <p style={cfQuietStyle} dir="auto">
          {t('c1vAgreementLacksWhy', { السبب: a.missingClausesReason })}
        </p>
      ) : null}
    </div>
  );
}

function ContractForm({
  before,
  busy,
  onSave,
}: {
  before: string | null;
  busy: boolean;
  onSave: (day: string) => void;
}) {
  const { t } = useLanguage();
  const [day, setDay] = useState(dateBoxValue(before));
  return (
    <Form
      labels={{ contractStartedOn: t('c1vContractDay') }}
      onValidSubmit={() => onSave(day)}
      style={cfFormStyle}
    >
      <DateField
        label={t('c1vContractDay')}
        name="contractStartedOn"
        required
        value={day}
        onChange={setDay}
      />
      <PanelSubmit
        label={t('c1vContractRecord')}
        busy={busy}
        testId="contract-save"
      />
    </Form>
  );
}

function SignForm({
  agreementId,
  vendorId,
  asked,
  busy,
  onSave,
}: {
  agreementId: string;
  vendorId: string;
  asked: readonly AgreementClause[];
  busy: boolean;
  onSave: (id: string, input: Parameters<typeof signDpa>[1]) => void;
}) {
  const { t } = useLanguage();
  const [paper, setPaper] = useState<UploadedPaper | null>(null);
  const [signedOn, setSignedOn] = useState('');
  const [expiresOn, setExpiresOn] = useState('');
  const [clauses, setClauses] = useState<readonly AgreementClause[]>([]);
  const [reason, setReason] = useState('');
  const missing = asked.filter((c) => !clauses.includes(c));
  return (
    <Form
      labels={{
        paperId: t('c1vAgreementPaper'),
        signedOn: t('c1vAgreementSignedOn'),
        expiresOn: t('c1vAgreementExpiresOn'),
        missingClausesReason: t('c1vAgreementMissingWhy'),
      }}
      onValidSubmit={() =>
        paper &&
        onSave(agreementId, {
          paperId: paper.id,
          signedOn,
          ...(expiresOn ? { expiresOn } : {}),
          clauses,
          ...(missing.length > 0
            ? { missingClausesReason: reason.trim() }
            : {}),
        })
      }
      style={cfFormStyle}
      data-testid="sign-form"
    >
      <PaperUpload
        label={t('c1vAgreementPaper')}
        name="paperId"
        required
        value={paper}
        onChange={setPaper}
        formAddress={`/vendors/${vendorId}?tab=dpa&agreement=${agreementId}`}
        testId="agreement-paper"
      />
      <DateField
        label={t('c1vAgreementSignedOn')}
        name="signedOn"
        required
        notFuture
        value={signedOn}
        onChange={setSignedOn}
      />
      <DateField
        label={t('c1vAgreementExpiresOn')}
        hint={t('c1vAgreementExpiresHint')}
        name="expiresOn"
        min={signedOn || undefined}
        value={expiresOn}
        onChange={setExpiresOn}
      />
      <p style={cfLineStyle}>{t('c1vAgreementAsk')}</p>
      {asked.map((clause) => (
        <CheckRow
          key={clause}
          checked={clauses.includes(clause)}
          onChange={(on) =>
            setClauses((now) =>
              AGREEMENT_CLAUSES.filter((c) =>
                c === clause ? on : now.includes(c),
              ),
            )
          }
          testId={`clause-${clause}`}
        >
          {t(CLAUSE_LABEL[clause])}
        </CheckRow>
      ))}
      {missing.length > 0 && clauses.length > 0 ? (
        <p style={cfQuietStyle}>
          {t('c1vAgreementMissingHint', {
            البنود: missing.map((c) => t(CLAUSE_LABEL[c])).join('، '),
          })}
        </p>
      ) : null}
      {missing.length > 0 ? (
        <NoteField
          label={t('c1vAgreementMissingWhy')}
          name="missingClausesReason"
          required
          minLength={10}
          value={reason}
          onChange={setReason}
          testId="missing-clauses-reason"
        />
      ) : null}
      <PanelSubmit
        label={t('c1vAgreementSave')}
        busy={busy}
        testId="sign-save"
      />
    </Form>
  );
}
